const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { MESSAGE_TYPES } = require('../constants/messageTypes');
const { registerPresenceHandlers } = require('./presenceHandler');
const { registerMessageHandlers } = require('./messageHandler');
const { checkCanInteract } = require('../controllers/syncRequestController');

// Extract a named cookie value from the raw Cookie header without external dependencies
const parseCookieValue = (cookieHeader, targetName) => {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === targetName) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }

  return null;
};

// Check directional block status between caller and callee
const getBlockStatus = async (callerId, calleeId) => {
  const [caller, callee] = await Promise.all([
    User.findById(callerId).select('blockedUsers'),
    User.findById(calleeId).select('blockedUsers'),
  ]);

  if (!caller || !callee) {
    return { callerBlockedCallee: true, calleeBlockedCaller: true };
  }

  const callerBlockedCallee = (caller.blockedUsers || []).some(
    (id) => id.toString() === calleeId.toString()
  );
  const calleeBlockedCaller = (callee.blockedUsers || []).some(
    (id) => id.toString() === callerId.toString()
  );

  return { callerBlockedCallee, calleeBlockedCaller };
};

// Verify that two users share a valid conversation, have an accepted Sync, and neither blocked the other
const canSignalPeer = async (userId, peerId) => {
  if (!mongoose.isValidObjectId(peerId) || userId.toString() === peerId.toString()) {
    return false;
  }

  const { callerBlockedCallee, calleeBlockedCaller } = await getBlockStatus(userId, peerId);
  if (callerBlockedCallee || calleeBlockedCaller) {
    return false;
  }

  const syncPermission = await checkCanInteract(userId, peerId);
  if (!syncPermission.allowed) {
    return false;
  }

  const conversation = await Conversation.findOne({
    participants: { $all: [userId, peerId] },
  }).select('_id');

  return Boolean(conversation);
};

// Initialize Socket.IO authentication middleware and event handlers
const initializeSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const cookieToken = parseCookieValue(socket.handshake.headers?.cookie, 'synq_token');
      const token = socket.handshake.auth?.token || bearerToken || cookieToken;

      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      if (user.isSuspended) {
        return next(new Error('Authentication error: Account is suspended'));
      }

      socket.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userRoomId = socket.user._id.toString();
    // Join personal room so direct user-targeted events (like Sync requests) arrive reliably
    socket.join(userRoomId);
    console.log(`Authenticated socket connected: ${socket.user.username} (${socket.id})`);

    registerPresenceHandlers(io, socket);
    registerMessageHandlers(io, socket);

    // WebRTC call signaling relay with Sync, silent block, and silent archive enforcement
    socket.on('call:offer', async ({ to, offer, callType } = {}) => {
      try {
        if (!mongoose.isValidObjectId(to) || socket.user._id.toString() === to.toString()) {
          return;
        }

        const { callerBlockedCallee, calleeBlockedCaller } = await getBlockStatus(
          socket.user._id,
          to
        );

        // Notify caller when they have blocked the target contact
        if (callerBlockedCallee) {
          socket.emit('call:blocked', {
            message: 'Unblock this contact first to place a call.',
          });
          return;
        }

        // Silently drop call attempts when the recipient has blocked the caller
        if (calleeBlockedCaller) {
          return;
        }

        // Enforce accepted Sync status before placing a direct call
        const syncPermission = await checkCanInteract(socket.user._id, to);
        if (!syncPermission.allowed) {
          socket.emit('call:blocked', {
            message:
              syncPermission.status === 'declined'
                ? 'Sync request was declined. Calling remains locked.'
                : 'Send a "Sync with me" request and get it accepted to place calls.',
          });
          return;
        }

        // Check whether the recipient has archived the direct conversation
        const directConv = await Conversation.findOne({
          isGroup: false,
          participants: { $all: [socket.user._id, to], $size: 2 },
        });

        const isArchivedForRecipient = (directConv?.archivedBy || []).some(
          (id) => id.toString() === to.toString()
        );

        // Log missed call quietly without ringing when archived by recipient
        if (isArchivedForRecipient && directConv) {
          const missedCallMsg = await Message.create({
            conversationId: directConv._id,
            sender: socket.user._id,
            receiver: to,
            type: MESSAGE_TYPES.CALL,
            content: `Missed ${callType || 'audio'} call`,
            callInfo: {
              callType: callType || 'audio',
              status: 'missed',
              durationSec: 0,
            },
            status: 'delivered',
          });

          const prevCount = directConv.unreadCounts.get(to.toString()) || 0;
          directConv.unreadCounts.set(to.toString(), prevCount + 1);
          directConv.lastMessage = missedCallMsg._id;
          await directConv.save();

          const populatedMissed = await Message.findById(missedCallMsg._id).populate(
            'sender',
            'name username avatar'
          );
          io.to(to.toString()).emit('message:receive', populatedMissed);
          return;
        }

        io.to(to.toString()).emit('call:incoming', {
          from: socket.user._id,
          caller: {
            _id: socket.user._id,
            name: socket.user.name,
            username: socket.user.username,
            avatar: socket.user.avatar,
          },
          offer,
          callType,
        });
      } catch (err) {
        console.error('Call offer error:', err);
      }
    });

    socket.on('call:answer', async ({ to, answer } = {}) => {
      try {
        if (!(await canSignalPeer(socket.user._id, to))) return;
        io.to(to.toString()).emit('call:accepted', { from: socket.user._id, answer });
      } catch (err) {
        console.error('Call answer error:', err);
      }
    });

    socket.on('call:ice-candidate', async ({ to, candidate } = {}) => {
      try {
        if (!(await canSignalPeer(socket.user._id, to))) return;
        io.to(to.toString()).emit('call:ice-candidate', { from: socket.user._id, candidate });
      } catch (err) {
        console.error('Call ICE candidate error:', err);
      }
    });

    socket.on('call:decline', async ({ to } = {}) => {
      try {
        if (!(await canSignalPeer(socket.user._id, to))) return;
        io.to(to.toString()).emit('call:declined', { from: socket.user._id });
      } catch (err) {
        console.error('Call decline error:', err);
      }
    });

    socket.on('call:end', async ({ to } = {}) => {
      try {
        if (!(await canSignalPeer(socket.user._id, to))) return;
        io.to(to.toString()).emit('call:ended', { from: socket.user._id });
      } catch (err) {
        console.error('Call end error:', err);
      }
    });
  });
};

module.exports = initializeSocket;
