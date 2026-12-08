const mongoose = require('mongoose');

// Stores user ratings and enhancement feedback for Synq
const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true,
    },
    category: {
      type: String,
      enum: ['enhancement', 'performance', 'ui_css', 'bug_report', 'general'],
      default: 'enhancement',
    },
    source: {
      type: String,
      enum: ['random_popup', 'share_flow', 'download_page', 'in_app'],
      default: 'in_app',
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Review', reviewSchema);