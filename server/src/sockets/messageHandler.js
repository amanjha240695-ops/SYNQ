const mongoose = require('mongoose');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const { validateMessageInput } = require('../validators/messageValidator');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// Verify that a user ID is a valid ObjectId and belongs to a conversation's participants
const isConversationParticipant = async (conversationId, userId) => {
  if (!mongoose.isValidObjectId(conversationId)) {
    return null;
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    return null;
  }
  const allowed = (conversation.participants || []).some(
    (id) => id.toString() === userId.toString()
  );
  return allowed ? conversation : null;
};

// Register real-time messaging, typing indicators, and read-receipt handlers
const registerMessageHandlers = (io, socket) => {
  const currentUserId = socket.user._id.toString();

  socket.on('chat:join', async (conversationId) => {
    try {
      const conversation = await isConversationParticipant(conversationId, currentUserId);
      if (!conversation) return;
      socket.join(`chat:${conversationId}`);
    } catch (error) {
      console.error('Socket chat:join error:', error);
    }
  });

  socket.on('chat:leave', (conversationId) => {
    if (conversationId) {
      socket.leave(`chat:${conversationId}`);
    }
  });

  socket.on('message:send', async (payload = {}, callback) => {
    try {
      const {
        conversationId,
        receiverId,
        type = 'text',
        content = '',
        mediaUrl = '',
        mediaPublicId = '',
        clientTempId = '',
      } = payload;

      const { isValid, errors } = validateMessageInput({
        conversationId,
        receiverId,
        type,
        content,
        mediaUrl,
      });

      if (!isValid) {
        if (typeof callback === 'function') {
          callback({ success: false, message: errors.join(' ') });
        }
        return;
      }

      if (type === 'text' && String(content).trim().length > 5000) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Message cannot exceed 5000 characters.' });
        }
        return;
      }

      const conversation = await isConversationParticipant(conversationId, currentUserId);
      if (!conversation) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Unauthorized conversation' });
        }
        return;
      }

      const receiverIsMember = (conversation.participants || []).some(
        (id) => id.toString() === receiverId.toString()
      );
      if (!receiverIsMember) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Receiver is not a conversation participant' });
        }
        return;
      }

      // Enforce block check at backend socket level
      const [senderDoc, receiverDoc] = await Promise.all([
        User.findById(currentUserId).select('blockedUsers'),
        User.findById(receiverId).select('blockedUsers'),
      ]);

      const isBlocked =
        (senderDoc?.blockedUsers || []).some((id) => id.toString() === receiverId) ||
        (receiverDoc?.blockedUsers || []).some((id) => id.toString() === currentUserId);

      if (isBlocked) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Message blocked due to privacy settings.' });
        }
        return;
      }

      const mediaExpiresAt = ['image', 'video'].includes(type)
        ? new Date(Date.now() + THIRTY_DAYS_MS)
        : null;

      const newMessage = await Message.create({
        conversationId,
        sender: currentUserId,
        receiver: receiverId,
        type,
        content: typeof content === 'string' ? content.trim() : '',
        mediaUrl,
        mediaPublicId,
        mediaExpiresAt,
        clientTempId,
        status: 'delivered',
      });

      const currentUnread = conversation.unreadCounts.get(receiverId) || 0;
      conversation.unreadCounts.set(receiverId, currentUnread + 1);
      conversation.lastMessage = newMessage._id;
      await conversation.save();

      const populatedMessage = await Message.findById(newMessage._id)
        .populate('sender', 'name username avatar')
        .populate('receiver', 'name username avatar');

      io.to(`chat:${conversationId}`).emit('message:receive', populatedMessage);
      io.to(receiverId).emit('message:receive', populatedMessage);
      io.to(receiverId).emit('notification:new', {
        type: 'message',
        conversationId,
        title: populatedMessage.sender.name,
        body: type === 'text' ? populatedMessage.content : `Sent a ${type}`,
        createdAt: populatedMessage.createdAt,
      });

      if (typeof callback === 'function') {
        callback({ success: true, message: populatedMessage });
      }
    } catch (error) {
      console.error('Socket message:send error:', error);
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Failed to send message' });
      }
    }
  });

  socket.on('typing:start', async ({ conversationId, receiverId } = {}) => {
    try {
      if (!conversationId || !receiverId) return;
      const conversation = await isConversationParticipant(conversationId, currentUserId);
      if (!conversation) return;

      const receiverIsMember = (conversation.participants || []).some(
        (id) => id.toString() === receiverId.toString()
      );
      if (!receiverIsMember) return;

      io.to(receiverId).emit('typing:start', {
        conversationId,
        userId: currentUserId,
      });
    } catch (error) {
      console.error('Socket typing:start error:', error);
    }
  });

  socket.on('typing:stop', async ({ conversationId, receiverId } = {}) => {
    try {
      if (!conversationId || !receiverId) return;
      const conversation = await isConversationParticipant(conversationId, currentUserId);
      if (!conversation) return;

      const receiverIsMember = (conversation.participants || []).some(
        (id) => id.toString() === receiverId.toString()
      );
      if (!receiverIsMember) return;

      io.to(receiverId).emit('typing:stop', {
        conversationId,
        userId: currentUserId,
      });
    } catch (error) {
      console.error('Socket typing:stop error:', error);
    }
  });

  socket.on('messages:read', async ({ conversationId, senderId } = {}) => {
    try {
      if (!conversationId) return;
      const conversation = await isConversationParticipant(conversationId, currentUserId);
      if (!conversation) return;

      await Message.updateMany(
        {
          conversationId,
          receiver: currentUserId,
          status: { $ne: 'read' },
        },
        { $set: { status: 'read' } }
      );

      await Conversation.findByIdAndUpdate(conversationId, {
        $set: { [`unreadCounts.${currentUserId}`]: 0 },
      });

      if (senderId) {
        const senderIsMember = (conversation.participants || []).some(
          (id) => id.toString() === senderId.toString()
        );
        if (senderIsMember) {
          io.to(senderId).emit('messages:read-update', {
            conversationId,
            readBy: currentUserId,
          });
        }
      }
    } catch (error) {
      console.error('Socket messages:read error:', error);
    }
  });
};

module.exports = { registerMessageHandlers };