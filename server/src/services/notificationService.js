/**
 * Emits a real-time notification event to a target user room via Socket.IO.
 * @param {object} io - Socket.IO server instance
 * @param {string} userId - Recipient user ID
 * @param {object} notification - Notification payload
 */
const sendRealtimeNotification = (io, userId, notification) => {
  if (!io || !userId) return;

  io.to(userId.toString()).emit('notification:new', {
    ...notification,
    createdAt: new Date().toISOString(),
  });
};

module.exports = { sendRealtimeNotification };