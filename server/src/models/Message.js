const mongoose = require('mongoose');
const { MESSAGE_TYPES } = require('../constants/messageTypes');

const deliveryReceiptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
    },
    type: {
      type: String,
      enum: Object.values(MESSAGE_TYPES),
      default: MESSAGE_TYPES.TEXT,
    },
    content: {
      type: String,
      trim: true,
      default: '',
    },
    mediaUrl: {
      type: String,
      default: '',
    },
    mediaPublicId: {
      type: String,
      default: '',
    },
    fileName: {
      type: String,
      default: '',
    },
    deliveryReceipts: [deliveryReceiptSchema],
    callInfo: {
      callType: {
        type: String,
        enum: ['audio', 'video'],
        default: 'audio',
      },
      status: {
        type: String,
        enum: ['completed', 'missed', 'declined', 'no_answer'],
        default: 'completed',
      },
      durationSec: {
        type: Number,
        default: 0,
      },
    },
    mediaExpiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    isMediaExpired: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
    clientTempId: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model('Message', messageSchema);

module.exports = Message;