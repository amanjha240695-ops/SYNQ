const TimeCapsule = require('../models/TimeCapsule');

/**
 * Checks every 5 seconds for Time Capsules whose unlock time has arrived
 * and broadcasts the full unlocked message live to both sender and receiver.
 */
const startTimeCapsuleJob = (io) => {
  setInterval(async () => {
    try {
      const now = new Date();
      const dueCapsules = await TimeCapsule.find({
        isUnlocked: false,
        unlockAt: { $lte: now },
      })
        .populate('sender', 'name username avatar')
        .populate('receiver', 'name username avatar');

      for (const capsule of dueCapsules) {
        capsule.isUnlocked = true;
        capsule.unlockedAt = now;
        await capsule.save();

        if (io) {
          io.to(`chat:${capsule.conversationId.toString()}`).emit('capsule:unlocked', capsule);
          io.to(capsule.receiver._id.toString()).emit('capsule:unlocked', capsule);
          io.to(capsule.sender._id.toString()).emit('capsule:unlocked', capsule);
          io.to(capsule.receiver._id.toString()).emit('notification:new', {
            type: 'time_capsule_unlocked',
            conversationId: capsule.conversationId.toString(),
            title: 'A gift is waiting for you!',
            body: `${capsule.sender.name}'s Time Capsule just unlocked!`,
            createdAt: now,
          });
        }
      }
    } catch (error) {
      console.error('Time capsule scheduler error:', error.message);
    }
  }, 5000);
};

// Support both default import and destructured import
module.exports = startTimeCapsuleJob;
module.exports.startTimeCapsuleJob = startTimeCapsuleJob;
module.exports.startTimeCapsuleScheduler = startTimeCapsuleJob;