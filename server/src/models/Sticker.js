const mongoose = require('mongoose');

const stickerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    imageUrl: {
      type: String,
      required: true,
    },
    publicId: {
      type: String,
      default: '',
    },
    isCustom: {
      type: Boolean,
      default: false,
    },
    overlayText: {
      type: String,
      default: '',
      maxlength: 40,
    },
  },
  {
    timestamps: true,
  }
);

const Sticker = mongoose.model('Sticker', stickerSchema);

module.exports = Sticker;