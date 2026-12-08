const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const MESSAGE_TYPES = require('../constants/messageTypes');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Creates a new message, updates conversation metadata, and sets 30-day expiry for media.
 * @param {object} data - Message creation parameters
 * @returns {Promise<object>} Populated message document
 */
const createMessageRecord = async ({
  conversationId,
  senderId,
  receiverId,
  type = MESSAGE_TYPES.TEXT,
  content = '',
  mediaUrl = '',
  mediaPublicId = '',
  clientTempId = '',
}) => {
  const isMedia = [MESSAGE_TYPES.IMAGE, MESSAGE_TYPES.VIDEO].includes(type);

  const message = await Message.create({
    conversationId,
    sender: senderId,
    receiver: receiverId,
    type,
    content: content.trim(),
    mediaUrl,
    mediaPublicId,
    mediaExpiresAt: isMedia ? new Date(Date.now() + THIRTY_DAYS_MS) : null,
    clientTempId,
  });

  // Update conversation's lastMessage and increment unread counter for receiver
  const conversation = await Conversation.findById(conversationId);
  if (conversation) {
    conversation.lastMessage = message._id;
    const currentUnread = conversation.unreadCounts.get(receiverId.toString()) || 0;
    conversation.unreadCounts.set(receiverId.toString(), currentUnread + 1);
    await conversation.save();
  }

  return await Message.findById(message._id)
    .populate('sender', 'name username avatar')
    .populate('receiver', 'name username avatar');
};

/**
 * Marks all unread messages in a conversation as read for a given recipient.
 * @param {string} conversationId - Conversation ObjectId
 * @param {string} userId - Reader's user ObjectId
 */
const markConversationMessagesAsRead = async (conversationId, userId) => {
  await Message.updateMany(
    {
      conversationId,
      receiver: userId,
      status: { $ne: 'read' },
    },
    {
      $set: { status: 'read' },
    }
  );

  const conversation = await Conversation.findById(conversationId);
  if (conversation) {
    conversation.unreadCounts.set(userId.toString(), 0);
    await conversation.save();
  }
};

module.exports = {
  createMessageRecord,
  markConversationMessagesAsRead,
};