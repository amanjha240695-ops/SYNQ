const User = require('../models/User');

// Map tracking userId -> Set of active socketIds (supports multiple tabs/devices)
const onlineUsers = new Map();

/**
 * Registers online/offline presence listeners for a connected socket.
 * @param {object} io - Socket.IO server instance
 * @param {object} socket - Connected client socket
 */
const registerPresenceHandlers = (io, socket) => {
  const userId = socket.user._id.toString();

  // Add socket to active user sessions
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socket.id);

  // Join personal room named after userId for targeted notifications and messages
  socket.join(userId);

  // Mark user online in database and broadcast presence update
  User.findByIdAndUpdate(userId, { isOnline: true }).catch(() => {});
  io.emit('user:status', { userId, isOnline: true });

  // Send currently online user IDs to the newly connected client
  socket.emit('users:online', Array.from(onlineUsers.keys()));

  socket.on('disconnect', async () => {
    const userSockets = onlineUsers.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        onlineUsers.delete(userId);
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen }).catch(() => {});
        io.emit('user:status', { userId, isOnline: false, lastSeen });
      }
    }
  });
};

module.exports = { registerPresenceHandlers, onlineUsers };