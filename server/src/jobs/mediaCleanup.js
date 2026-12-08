const cron = require('node-cron');
const Message = require('../models/Message');
const MESSAGE_TYPES = require('../constants/messageTypes');
const { deleteFromCloudinary } = require('../services/cloudinaryService');

/**
 * Starts a daily cron job at midnight to purge chat media older than 30 days from Cloudinary.
 */
const startMediaCleanupJob = () => {
  // Runs every day at 00:00 (midnight)
  cron.schedule('0 0 * * *', async () => {
    try {
      const now = new Date();
      const expiredMessages = await Message.find({
        type: { $in: [MESSAGE_TYPES.IMAGE, MESSAGE_TYPES.VIDEO] },
        isMediaExpired: false,
        mediaExpiresAt: { $lte: now },
      });

      if (expiredMessages.length === 0) return;

      for (const msg of expiredMessages) {
        if (msg.mediaPublicId) {
          const resourceType = msg.type === MESSAGE_TYPES.VIDEO ? 'video' : 'image';
          await deleteFromCloudinary(msg.mediaPublicId, resourceType);
        }

        msg.mediaUrl = '';
        msg.isMediaExpired = true;
        await msg.save();
      }

      console.log(`[MediaCleanup] Purged ${expiredMessages.length} expired media files.`);
    } catch (error) {
      console.error('[MediaCleanup] Error cleaning up expired media:', error.message);
    }
  });
};

module.exports = startMediaCleanupJob;