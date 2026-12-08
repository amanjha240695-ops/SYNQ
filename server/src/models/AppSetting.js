const mongoose = require('mongoose');

// Stores global app settings and download/share visit counters
const appSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global_config',
    },
    randomReviewPopupEnabled: {
      type: Boolean,
      default: true,
    },
    downloadReviewPromptEnabled: {
      type: Boolean,
      default: true,
    },
    downloadVisits: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AppSetting', appSettingSchema);