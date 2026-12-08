const mongoose = require('mongoose');
const { MESSAGE_TYPES } = require('../constants/messageTypes');

/**
 * Validate outgoing message payload fields before saving.
 * Allows null receiverId for group conversations while validating non-empty receiver IDs.
 */
const validateMessageInput = ({
  conversationId,
  receiverId,
  isGroup = false,
  type = MESSAGE_TYPES.TEXT,
  content,
  mediaUrl,
}) => {
  const errors = [];

  if (!conversationId) {
    errors.push('Conversation ID is required.');
  }

  if (!isGroup && !receiverId) {
    errors.push('Receiver ID is required.');
  }

  if (receiverId && !mongoose.isValidObjectId(receiverId)) {
    errors.push('Invalid receiver ID.');
  }

  if (!Object.values(MESSAGE_TYPES).includes(type)) {
    errors.push('Invalid message type.');
  }

  if (type === MESSAGE_TYPES.TEXT && (!content || !content.trim())) {
    errors.push('Text message content cannot be empty.');
  }

  const mediaRequiredTypes = [
    MESSAGE_TYPES.IMAGE,
    MESSAGE_TYPES.VIDEO,
    MESSAGE_TYPES.STICKER,
    MESSAGE_TYPES.FILE,
    MESSAGE_TYPES.AUDIO,
  ].filter(Boolean);

  if (mediaRequiredTypes.includes(type) && !mediaUrl) {
    errors.push('Media URL is required for media messages.');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

module.exports = { validateMessageInput };