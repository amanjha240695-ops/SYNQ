const mongoose = require('mongoose');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const sendResponse = require('../utils/apiResponse');
const { MESSAGE_TYPES } = require('../constants/messageTypes');
const { validateMessageInput } = require('../validators/messageValidator');
const { deleteFromCloudinary } = require('../services/cloudinaryService');
const { checkCanInteract } = require('./syncRequestController');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_MESSAGE_LIMIT = 100;
const MAX_TEXT_LENGTH = 5000;

// Verify that an ID is a valid Mongo ObjectId and belongs to conversation participants
const findAuthorizedConversation = async (conversationId, userId) => {
  if (!mongoose.isValidObjectId(conversationId)) {
    return { status: 400, message: 'Invalid conversation ID' };
  }

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    return { status: 404, message: 'Conversation not found' };
  }

  const isMember = (conversation.participants || []).some(
    (id) => id.toString() === userId.toString()
  );
  if (!isMember) {
    return { status: 403, message: 'Access denied to this conversation' };
  }

  return { conversation };
};

// Check whether a message timestamp falls inside any active or past block window
const isWithinBlockWindow = (receiverDoc, senderIdStr, messageTimestamp) => {
  if (!receiverDoc) return false;

  const currentlyBlocked = (receiverDoc.blockedUsers || []).some(
    (id) => id.toString() === senderIdStr
  );
  if (currentlyBlocked) return true;

  const msgTime = new Date(messageTimestamp || Date.now()).getTime();
  return (receiverDoc.blockHistory || []).some((win) => {
    if (win.blockedUser.toString() !== senderIdStr) return false;
    const start = new Date(win.blockedAt).getTime();
    const end = win.unblockedAt ? new Date(win.unblockedAt).getTime() : Infinity;
    return msgTime >= start && msgTime <= end;
  });
};

const getConversationMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), MAX_MESSAGE_LIMIT);
    const skip = (page - 1) * limit;

    const { status, message, conversation } = await findAuthorizedConversation(
      conversationId,
      req.user._id
    );
    if (!conversation) {
      res.status(status);
      return next(new Error(message));
    }

    const messages = await Message.find({ conversationId })
      .populate('sender', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .populate('deliveryReceipts.user', 'name username avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return sendResponse(res, 200, true, 'Messages fetched', {
      messages: messages.reverse(),
      page,
    });
  } catch (error) {
    next(error);
  }
};

const sendMessage = async (req, res, next) => {
  try {
    const {
      conversationId,
      receiverId = null,
      type = MESSAGE_TYPES.TEXT,
      content = '',
      mediaUrl = '',
      mediaPublicId = '',
      fileName = '',
      fileSize = 0,
      callInfo = null,
      clientTempId = '',
      createdAt = null,
    } = req.body;

    if (!conversationId) {
      res.status(400);
      return next(new Error('conversationId is required'));
    }

    const { status, message: authError, conversation } = await findAuthorizedConversation(
      conversationId,
      req.user._id
    );
    if (!conversation) {
      res.status(status);
      return next(new Error(authError));
    }

    const isCallLog = type === MESSAGE_TYPES.CALL && callInfo;
    if (!isCallLog) {
      const { isValid, errors } = validateMessageInput({
        conversationId,
        receiverId: conversation.isGroup ? null : receiverId,
        isGroup: conversation.isGroup,
        type,
        content,
        mediaUrl,
      });

      if (!isValid) {
        res.status(400);
        return next(new Error(errors.join(' ')));
      }

      if (type === MESSAGE_TYPES.TEXT && String(content).trim().length > MAX_TEXT_LENGTH) {
        res.status(400);
        return next(new Error(`Message cannot exceed ${MAX_TEXT_LENGTH} characters.`));
      }
    }

    const senderIdStr = req.user._id.toString();

    const resolvedReceiverId =
      !conversation.isGroup &&
      (receiverId ||
        conversation.participants?.find((id) => id.toString() !== senderIdStr)?.toString() ||
        null);

    if (!conversation.isGroup && resolvedReceiverId) {
      if (!mongoose.isValidObjectId(resolvedReceiverId)) {
        res.status(400);
        return next(new Error('Invalid receiverId'));
      }

      const receiverIsMember = (conversation.participants || []).some(
        (id) => id.toString() === resolvedReceiverId.toString()
      );
      if (!receiverIsMember) {
        res.status(403);
        return next(new Error('Receiver does not belong to this conversation'));
      }

      const [senderDoc, receiverDoc] = await Promise.all([
        User.findById(req.user._id).select('blockedUsers'),
        User.findById(resolvedReceiverId).select('blockedUsers blockHistory'),
      ]);

      const senderBlockedReceiver = (senderDoc?.blockedUsers || []).some(
        (id) => id.toString() === resolvedReceiverId.toString()
      );
      if (senderBlockedReceiver) {
        res.status(403);
        return next(new Error('Unblock this contact first to send messages.'));
      }

      // Enforce Sync permission for direct chats
      const syncCheck = await checkCanInteract(senderIdStr, resolvedReceiverId);
      if (!syncCheck.allowed) {
        // If declined, do not deliver or display the message to the recipient
        if (syncCheck.status === 'declined') {
          const declinedSilentMessage = {
            _id: `declined_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            conversationId,
            sender: {
              _id: req.user._id,
              name: req.user.name,
              username: req.user.username,
              avatar: req.user.avatar,
            },
            receiver: resolvedReceiverId,
            type,
            content,
            mediaUrl,
            mediaPublicId,
            fileName,
            fileSize,
            clientTempId,
            status: 'sent',
            createdAt: createdAt || new Date().toISOString(),
          };

          return sendResponse(res, 201, true, 'Message sent', {
            message: declinedSilentMessage,
          });
        }

        res.status(403);
        return next(
          new Error('Sync request must be accepted before sending messages.')
        );
      }

      // Silently drop messages (and queued offline messages) sent during a block window
      // without informing the blocked sender or creating unread badges/notifications
      const receiverBlockedSender = isWithinBlockWindow(
        receiverDoc,
        senderIdStr,
        createdAt || Date.now()
      );

      if (receiverBlockedSender) {
        const silentAckMessage = {
          _id: `dropped_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          conversationId,
          sender: {
            _id: req.user._id,
            name: req.user.name,
            username: req.user.username,
            avatar: req.user.avatar,
          },
          receiver: resolvedReceiverId,
          type,
          content,
          mediaUrl,
          mediaPublicId,
          fileName,
          fileSize,
          clientTempId,
          status: 'sent',
          createdAt: createdAt || new Date().toISOString(),
        };

        return sendResponse(res, 201, true, 'Message sent', {
          message: silentAckMessage,
        });
      }
    }

    const otherMembers = conversation.participants.filter(
      (id) => id.toString() !== senderIdStr
    );

    const memberDocs = await User.find({
      _id: { $in: otherMembers },
    }).select('_id isOnline keepChatsArchived blockedUsers blockHistory');

    // Filter out any group member who has blocked the sender
    const eligibleMembers = memberDocs.filter(
      (member) => !isWithinBlockWindow(member, senderIdStr, createdAt || Date.now())
    );

    const onlineSet = new Set(
      eligibleMembers.filter((u) => u.isOnline).map((u) => u._id.toString())
    );

    const deliveryReceipts = eligibleMembers.map((member) => ({
      user: member._id,
      status: onlineSet.has(member._id.toString()) ? 'delivered' : 'sent',
      updatedAt: new Date(),
    }));

    const mediaExpiresAt = ['image', 'video'].includes(type)
      ? new Date(Date.now() + THIRTY_DAYS_MS)
      : null;

    const message = await Message.create({
      conversationId,
      sender: req.user._id,
      receiver: conversation.isGroup ? null : resolvedReceiverId,
      type,
      content: typeof content === 'string' ? content.trim() : '',
      mediaUrl,
      mediaPublicId,
      mediaExpiresAt,
      fileName,
      fileSize,
      deliveryReceipts,
      ...(callInfo ? { callInfo } : {}),
      clientTempId,
      status: 'sent',
    });

    eligibleMembers.forEach((member) => {
      const key = member._id.toString();
      const prevCount = conversation.unreadCounts.get(key) || 0;
      conversation.unreadCounts.set(key, prevCount + 1);

      // Unarchive chat automatically only if user disabled "Keep chats archived"
      const isArchivedForMember = (conversation.archivedBy || []).some(
        (id) => id.toString() === key
      );
      if (isArchivedForMember && member.keepChatsArchived === false) {
        conversation.archivedBy = conversation.archivedBy.filter(
          (id) => id.toString() !== key
        );
      }
    });

    conversation.lastMessage = message._id;
    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate('sender', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .populate('deliveryReceipts.user', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(senderIdStr).emit('message:receive', populatedMessage);
      eligibleMembers.forEach((member) => {
        io.to(member._id.toString()).emit('message:receive', populatedMessage);
      });
    }

    return sendResponse(res, 201, true, 'Message sent', { message: populatedMessage });
  } catch (error) {
    next(error);
  }
};

const markMessagesAsRead = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const userIdStr = req.user._id.toString();

    const { status, message: authError, conversation } = await findAuthorizedConversation(
      conversationId,
      req.user._id
    );
    if (!conversation) {
      res.status(status);
      return next(new Error(authError));
    }

    await Message.updateMany(
      {
        conversationId,
        sender: { $ne: req.user._id },
        status: { $ne: 'read' },
      },
      { $set: { status: 'read' } }
    );

    await Message.updateMany(
      {
        conversationId,
        'deliveryReceipts.user': req.user._id,
      },
      {
        $set: {
          'deliveryReceipts.$.status': 'read',
          'deliveryReceipts.$.updatedAt': new Date(),
        },
      }
    );

    // Recalculate real unread count to guarantee zero ghost badges
    const remainingUnread = await Message.countDocuments({
      conversationId,
      sender: { $ne: req.user._id },
      status: { $ne: 'read' },
    });

    await Conversation.findByIdAndUpdate(conversationId, {
      $set: { [`unreadCounts.${userIdStr}`]: remainingUnread },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${conversationId}`).emit('messages:read-receipt', {
        conversationId,
        userId: userIdStr,
      });
    }

    return sendResponse(res, 200, true, 'Messages marked as read');
  } catch (error) {
    next(error);
  }
};

const deleteMessages = async (req, res, next) => {
  try {
    const { messageIds = [], conversationId } = req.body;

    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      res.status(400);
      return next(new Error('No message IDs provided'));
    }

    const validMessageIds = messageIds.filter((id) => mongoose.isValidObjectId(id));
    if (validMessageIds.length === 0) {
      res.status(400);
      return next(new Error('No valid message IDs provided'));
    }

    const { status, message: authError, conversation } = await findAuthorizedConversation(
      conversationId,
      req.user._id
    );
    if (!conversation) {
      res.status(status);
      return next(new Error(authError));
    }

    // Only allow deleting messages sent by the authenticated user within this conversation
    const ownedMessages = await Message.find({
      _id: { $in: validMessageIds },
      conversationId,
      sender: req.user._id,
    });

    const deletedIds = ownedMessages.map((msg) => msg._id.toString());

    for (const msg of ownedMessages) {
      if (msg.mediaPublicId) {
        try {
          await deleteFromCloudinary(
            msg.mediaPublicId,
            msg.type === MESSAGE_TYPES.VIDEO ? 'video' : 'image'
          );
        } catch (cloudErr) {
          console.error('Cloudinary cleanup failed for deleted message:', cloudErr.message);
        }
      }
    }

    if (deletedIds.length > 0) {
      await Message.deleteMany({
        _id: { $in: deletedIds },
        conversationId,
        sender: req.user._id,
      });
    }

    const io = req.app.get('io');
    if (io && conversationId && deletedIds.length > 0) {
      io.to(`chat:${conversationId}`).emit('messages:deleted', {
        conversationId,
        messageIds: deletedIds,
      });
    }

    return sendResponse(res, 200, true, 'Selected items deleted', { messageIds: deletedIds });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getConversationMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessages,
};
