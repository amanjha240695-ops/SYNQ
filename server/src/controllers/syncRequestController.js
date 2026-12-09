const SyncRequest = require('../models/SyncRequest');
const User = require('../models/User');
const sendResponse = require('../utils/apiResponse');

const getSocketIo = (req) => req.app.get('io');

/**
 * Send a "Sync with me" request from current user to target user.
 * @route POST /api/sync-requests
 */
const sendSyncRequest = async (req, res, next) => {
  try {
    const senderId = String(req.user._id);
    const recipientId = String(req.body.recipientId || req.body.targetUserId || '');

    if (!recipientId) {
      res.status(400);
      return next(new Error('Recipient user ID is required'));
    }

    if (senderId === recipientId) {
      res.status(400);
      return next(new Error('You cannot send a sync request to yourself'));
    }

    const recipientUser = await User.findById(recipientId).select('_id name username avatar');
    if (!recipientUser) {
      res.status(404);
      return next(new Error('Target user not found'));
    }

    // Check if the other user already sent a pending or accepted request
    const reverseReq = await SyncRequest.findOne({
      sender: recipientId,
      recipient: senderId,
    });

    if (reverseReq && reverseReq.status === 'accepted') {
      return sendResponse(res, 200, true, 'Already synced with this user', {
        request: reverseReq,
        relationStatus: 'accepted',
      });
    }

    let existing = await SyncRequest.findOne({
      sender: senderId,
      recipient: recipientId,
    });

    if (existing) {
      if (existing.status === 'accepted') {
        return sendResponse(res, 200, true, 'Already synced with this user', {
          request: existing,
          relationStatus: 'accepted',
        });
      }

      if (existing.status === 'declined') {
        res.status(403);
        return next(new Error('Your sync request was declined by this user'));
      }

      return sendResponse(res, 200, true, 'Sync request already pending', {
        request: existing,
        relationStatus: 'pending_sent',
      });
    }

    existing = await SyncRequest.create({
      sender: senderId,
      recipient: recipientId,
      status: 'pending',
    });

    const populated = await SyncRequest.findById(existing._id)
      .populate('sender', 'name username avatar')
      .populate('recipient', 'name username avatar');

    const io = getSocketIo(req);
    if (io) {
      io.to(recipientId).emit('sync:request_received', {
        request: populated,
      });
    }

    return sendResponse(res, 201, true, 'Sync with me request sent', {
      request: populated,
      relationStatus: 'pending_sent',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch incoming pending sync requests (notifications) and outgoing request statuses.
 * @route GET /api/sync-requests
 */
const getSyncRequests = async (req, res, next) => {
  try {
    const userId = String(req.user._id);

    const incomingPending = await SyncRequest.find({
      recipient: userId,
      status: 'pending',
    })
      .populate('sender', 'name username avatar isOnline')
      .sort({ createdAt: -1 });

    const allRelated = await SyncRequest.find({
      $or: [{ sender: userId }, { recipient: userId }],
    })
      .populate('sender', 'name username avatar')
      .populate('recipient', 'name username avatar')
      .sort({ updatedAt: -1 });

    // Build a quick lookup map for frontend UI buttons (keyed by other user's ID)
    const statusMap = {};
    allRelated.forEach((doc) => {
      const sId = String(doc.sender?._id || doc.sender);
      const rId = String(doc.recipient?._id || doc.recipient);

      if (sId === userId) {
        if (doc.status === 'pending') statusMap[rId] = 'pending_sent';
        else if (doc.status === 'accepted') statusMap[rId] = 'accepted';
        else if (doc.status === 'declined') statusMap[rId] = 'declined';
      } else if (rId === userId) {
        if (doc.status === 'pending') statusMap[sId] = 'pending_received';
        else if (doc.status === 'accepted') statusMap[sId] = 'accepted';
        else if (doc.status === 'declined') statusMap[sId] = 'declined_by_me';
      }
    });

    return sendResponse(res, 200, true, 'Sync requests fetched', {
      incomingPending,
      allRelated,
      statusMap,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Accept or decline an incoming sync request.
 * @route PUT /api/sync-requests/:requestId/respond
 */
const respondToSyncRequest = async (req, res, next) => {
  try {
    const userId = String(req.user._id);
    const { requestId } = req.params;
    const action = String(req.body.action || '').toLowerCase();

    if (!['accept', 'decline'].includes(action)) {
      res.status(400);
      return next(new Error('Action must be either "accept" or "decline"'));
    }

    const syncReq = await SyncRequest.findById(requestId);
    if (!syncReq) {
      res.status(404);
      return next(new Error('Sync request not found'));
    }

    if (String(syncReq.recipient) !== userId) {
      res.status(403);
      return next(new Error('Only the recipient can respond to this sync request'));
    }

    syncReq.status = action === 'accept' ? 'accepted' : 'declined';
    syncReq.respondedAt = new Date();
    await syncReq.save();

    const populated = await SyncRequest.findById(syncReq._id)
      .populate('sender', 'name username avatar')
      .populate('recipient', 'name username avatar');

    const io = getSocketIo(req);
    const senderRoomId = String(syncReq.sender);
    if (io) {
      io.to(senderRoomId).emit('sync:request_responded', {
        request: populated,
        status: syncReq.status,
      });
    }

    return sendResponse(
      res,
      200,
      true,
      action === 'accept' ? 'Sync request accepted' : 'Sync request declined',
      {
        request: populated,
        status: syncReq.status,
      }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Reusable helper used by chat/message/socket controllers to verify if two users
 * are allowed to message or call each other.
 */
const checkCanInteract = async (userAId, userBId) => {
  const a = String(userAId);
  const b = String(userBId);
  if (!a || !b) return { allowed: false, status: 'none' };
  if (a === b) return { allowed: true, status: 'self' };

  const match = await SyncRequest.findOne({
    $or: [
      { sender: a, recipient: b },
      { sender: b, recipient: a },
    ],
  });

  if (!match) {
    return { allowed: false, status: 'none' };
  }

  if (match.status === 'accepted') {
    return { allowed: true, status: 'accepted' };
  }

  return { allowed: false, status: match.status };
};

module.exports = {
  sendSyncRequest,
  getSyncRequests,
  respondToSyncRequest,
  checkCanInteract,
};
