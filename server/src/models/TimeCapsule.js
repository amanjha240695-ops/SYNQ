const mongoose = require('mongoose');

const OCCASION_KEYS = [
  'birthday',
  'anniversary',
  'valentines',
  'holi',
  'diwali',
  'chhath',
  'eid',
  'bakrid',
  'christmas',
  'newyear',
  'other',
];

const capsuleContributionSchema = new mongoose.Schema(
  {
    contributor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'audio'],
      default: 'text',
    },
    content: {
      type: String,
      trim: true,
      maxlength: [1000, 'Contribution text cannot exceed 1000 characters'],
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
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const timeCapsuleSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    isShared: {
      type: Boolean,
      default: false,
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
    occasion: {
      type: String,
      enum: OCCASION_KEYS,
      default: 'other',
    },
    title: {
      type: String,
      trim: true,
      default: 'Time Capsule',
    },
    content: {
      type: String,
      required: [true, 'Time capsule message is required'],
      trim: true,
      maxlength: [1000, 'Time capsule message cannot exceed 1000 characters'],
    },
    contributions: [capsuleContributionSchema],
    unlockAt: {
      type: Date,
      required: [true, 'Unlock date and time is required'],
      index: true,
    },
    isUnlocked: {
      type: Boolean,
      default: false,
      index: true,
    },
    unlockedAt: {
      type: Date,
      default: null,
    },
    hasSeenReveal: {
      type: Boolean,
      default: false,
    },
    seenBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

const TimeCapsule = mongoose.model('TimeCapsule', timeCapsuleSchema);

module.exports = TimeCapsule;