const mongoose = require('mongoose');

const syncRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending',
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate request documents for the same ordered sender-recipient pair
syncRequestSchema.index({ sender: 1, recipient: 1 }, { unique: true });

module.exports = mongoose.model('SyncRequest', syncRequestSchema);
