const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const sendResponse = require('../utils/apiResponse');
const { checkCanInteract } = require('./syncRequestController');

/**
 * Create or retrieve a 1-to-1 conversation with another user after verifying
 * that their Sync request has been accepted.
 * Route: POST /api/chats
 * Access: Private
 */
const accessOrCreateConversation = async (req, res, next) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      res.status(400);
      return next(new Error('Target userId is required'));
    }

    if (!mongoose.isValidObjectId(userId)) {
      res.status(400);
      return next(new Error('Invalid target userId'));
    }

    if (userId.toString() === req.user._id.toString()) {
      res.status(400);
      return next(new Error('You cannot start a conversation with yourself'));
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      res.status(404);
      return next(new Error('Target user not found'));
    }

    // Enforce Sync acceptance before allowing a 1-to-1 conversation
    const permission = await checkCanInteract(req.user._id, userId);
    if (!permission.allowed) {
      res.status(403);
      return next(
        new Error(
          permission.status === 'declined'
            ? 'Sync request was declined. Chat remains locked.'
            : 'Send a "Sync with me" request first. Chat unlocks only after it is accepted.'
        )
      );
    }

    let conversation = await Conversation.findOne({
      participants: { $all: [req.user._id, userId], $size: 2 },
    })
      .populate('participants', 'name username avatar bio isOnline lastSeen')
      .populate('lastMessage');

    if (conversation) {
      return sendResponse(res, 200, true, 'Conversation retrieved', { conversation });
    }

    const newConversation = await Conversation.create({
      participants: [req.user._id, userId],
      unreadCounts: {
        [req.user._id.toString()]: 0,
        [userId.toString()]: 0,
      },
    });

    conversation = await Conversation.findById(newConversation._id).populate(
      'participants',
      'name username avatar bio isOnline lastSeen'
    );

    return sendResponse(res, 201, true, 'Conversation created', { conversation });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch all conversations for the logged-in user sorted by recent activity.
 * Route: GET /api/chats
 * Access: Private
 */
const getUserConversations = async (req, res, next) => {
  try {
    const conversations = await Conversation.find({
      participants: req.user._id,
    })
      .populate('participants', 'name username avatar bio isOnline lastSeen')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'name username' },
      })
      .sort({ updatedAt: -1 });

    return sendResponse(res, 200, true, 'Conversations fetched', { conversations });
  } catch (error) {
    next(error);
  }
};

/**
 * Toggle archive/unarchive state of a conversation for the current user.
 * Route: PUT /api/chats/:conversationId/archive
 * Access: Private
 */
const toggleArchiveConversation = async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    if (!mongoose.isValidObjectId(conversationId)) {
      res.status(400);
      return next(new Error('Invalid conversation ID'));
    }

    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      res.status(404);
      return next(new Error('Conversation not found'));
    }

    const isMember = (conversation.participants || []).some(
      (id) => id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      res.status(403);
      return next(new Error('Access denied to this conversation'));
    }

    const userIdStr = req.user._id.toString();
    const isArchived = conversation.archivedBy.some((id) => id.toString() === userIdStr);

    if (isArchived) {
      conversation.archivedBy = conversation.archivedBy.filter((id) => id.toString() !== userIdStr);
    } else {
      conversation.archivedBy.push(req.user._id);
    }

    await conversation.save();

    return sendResponse(
      res,
      200,
      true,
      isArchived ? 'Chat unarchived' : 'Chat archived',
      { conversationId, isArchived: !isArchived }
    );
  } catch (error) {
    next(error);
  }
};

module.exports = {
  accessOrCreateConversation,
  getUserConversations,
  toggleArchiveConversation,
};
