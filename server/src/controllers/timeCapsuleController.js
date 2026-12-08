const TimeCapsule = require('../models/TimeCapsule');
const Conversation = require('../models/Conversation');
const sendResponse = require('../utils/apiResponse');

/**
 * Masks secret content & other members' contributions before server unlock time.
 * Ensures nobody can inspect other members' memories in browser DevTools early.
 */
const serializeCapsuleForUser = (capsuleDoc, viewerId) => {
  const obj = capsuleDoc.toObject ? capsuleDoc.toObject() : { ...capsuleDoc };
  const viewerStr = viewerId.toString();
  const senderId = typeof obj.sender === 'object' ? obj.sender._id?.toString() : obj.sender?.toString();
  const isSender = senderId === viewerStr;
  const nowUnlocked = obj.isUnlocked || new Date(obj.unlockAt).getTime() <= Date.now();

  if (!nowUnlocked) {
    if (!isSender) {
      obj.content = '';
    }
    if (Array.isArray(obj.contributions)) {
      obj.contributions = obj.contributions.map((item) => {
        const contribId =
          typeof item.contributor === 'object'
            ? item.contributor._id?.toString()
            : item.contributor?.toString();
        if (contribId === viewerStr) {
          return item; // Contributor can preview their own added memory
        }
        return {
          _id: item._id,
          contributor: item.contributor,
          type: item.type,
          content: '', // Hidden from all other members until unlock time
          mediaUrl: '',
          addedAt: item.addedAt,
        };
      });
    }
  }

  return obj;
};

/**
 * @desc    Create a new 1-to-1 or Shared Group Time Capsule
 * @route   POST /api/time-capsules
 * @access  Private
 */
const createTimeCapsule = async (req, res, next) => {
  try {
    const {
      conversationId,
      receiverId = null,
      occasion = 'other',
      title = 'Time Capsule',
      content,
      unlockAt,
    } = req.body;

    if (!conversationId || !content || !unlockAt) {
      res.status(400);
      return next(new Error('conversationId, content, and unlockAt are required'));
    }

    if (content.trim().length > 1000) {
      res.status(400);
      return next(new Error('Message must be 1000 characters or fewer'));
    }

    const unlockDate = new Date(unlockAt);
    if (Number.isNaN(unlockDate.getTime()) || unlockDate.getTime() <= Date.now()) {
      res.status(400);
      return next(new Error('Unlock date and time must be in the future'));
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.participants.includes(req.user._id)) {
      res.status(403);
      return next(new Error('Access denied to this conversation'));
    }

    const isShared = Boolean(conversation.isGroup);

    const capsule = await TimeCapsule.create({
      conversationId,
      isShared,
      sender: req.user._id,
      receiver: isShared ? null : receiverId,
      occasion,
      title: title.trim() || 'Time Capsule',
      content: content.trim(),
      contributions: isShared
        ? [
            {
              contributor: req.user._id,
              type: 'text',
              content: content.trim(),
              addedAt: new Date(),
            },
          ]
        : [],
      unlockAt: unlockDate,
    });

    const populated = await TimeCapsule.findById(capsule._id)
      .populate('sender', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .populate('contributions.contributor', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      const otherParticipants = conversation.participants.filter(
        (id) => id.toString() !== req.user._id.toString()
      );
      otherParticipants.forEach((memberId) => {
        const safePayload = serializeCapsuleForUser(populated, memberId);
        io.to(memberId.toString()).emit('capsule:created', safePayload);
      });
    }

    return sendResponse(res, 201, true, 'Time capsule sealed successfully', {
      capsule: serializeCapsuleForUser(populated, req.user._id),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Add a personal memory (text, photo, or voice note) to a Shared Group Time Capsule before unlock
 * @route   POST /api/time-capsules/:capsuleId/contribute
 * @access  Private
 */
const addCapsuleContribution = async (req, res, next) => {
  try {
    const { capsuleId } = req.params;
    const { type = 'text', content = '', mediaUrl = '', mediaPublicId = '' } = req.body;

    const capsule = await TimeCapsule.findById(capsuleId);
    if (!capsule || !capsule.isShared) {
      res.status(404);
      return next(new Error('Shared time capsule not found'));
    }

    if (capsule.isUnlocked || new Date(capsule.unlockAt).getTime() <= Date.now()) {
      res.status(400);
      return next(new Error('This capsule has already unlocked'));
    }

    const conversation = await Conversation.findById(capsule.conversationId);
    if (!conversation || !conversation.participants.includes(req.user._id)) {
      res.status(403);
      return next(new Error('Only group members can contribute'));
    }

    if (type === 'text' && !content.trim()) {
      res.status(400);
      return next(new Error('Please enter a message to add'));
    }

    if ((type === 'image' || type === 'audio') && !mediaUrl) {
      res.status(400);
      return next(new Error('Media upload URL is required'));
    }

    capsule.contributions.push({
      contributor: req.user._id,
      type,
      content: content.trim(),
      mediaUrl,
      mediaPublicId,
      addedAt: new Date(),
    });

    await capsule.save();

    const populated = await TimeCapsule.findById(capsule._id)
      .populate('sender', 'name username avatar')
      .populate('contributions.contributor', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      conversation.participants.forEach((memberId) => {
        const safePayload = serializeCapsuleForUser(populated, memberId);
        io.to(memberId.toString()).emit('capsule:updated', safePayload);
      });
    }

    return sendResponse(res, 200, true, 'Memory added to shared capsule', {
      capsule: serializeCapsuleForUser(populated, req.user._id),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all Time Capsules for a conversation
 * @route   GET /api/time-capsules/:conversationId
 * @access  Private
 */
const getConversationCapsules = async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.participants.includes(req.user._id)) {
      res.status(403);
      return next(new Error('Access denied to this conversation'));
    }

    await TimeCapsule.updateMany(
      {
        conversationId,
        isUnlocked: false,
        unlockAt: { $lte: new Date() },
      },
      {
        $set: { isUnlocked: true, unlockedAt: new Date() },
      }
    );

    const capsules = await TimeCapsule.find({ conversationId })
      .populate('sender', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .populate('contributions.contributor', 'name username avatar')
      .sort({ createdAt: 1 });

    const safeCapsules = capsules.map((cap) => serializeCapsuleForUser(cap, req.user._id));

    return sendResponse(res, 200, true, 'Time capsules fetched', { capsules: safeCapsules });
  } catch (error) {
    next(error);
  }
};

const updateTimeCapsule = async (req, res, next) => {
  try {
    const { capsuleId } = req.params;
    const { content, unlockAt, occasion, title } = req.body;

    const capsule = await TimeCapsule.findById(capsuleId);
    if (!capsule) {
      res.status(404);
      return next(new Error('Time capsule not found'));
    }

    if (capsule.sender.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('Only the creator can edit this time capsule'));
    }

    if (capsule.isUnlocked || new Date(capsule.unlockAt).getTime() <= Date.now()) {
      res.status(400);
      return next(new Error('Cannot edit a time capsule after it has unlocked'));
    }

    if (content !== undefined) {
      if (!content.trim() || content.trim().length > 1000) {
        res.status(400);
        return next(new Error('Message must be between 1 and 1000 characters'));
      }
      capsule.content = content.trim();
    }

    if (unlockAt !== undefined) {
      const nextDate = new Date(unlockAt);
      if (Number.isNaN(nextDate.getTime()) || nextDate.getTime() <= Date.now()) {
        res.status(400);
        return next(new Error('Unlock time must be in the future'));
      }
      capsule.unlockAt = nextDate;
    }

    if (occasion) capsule.occasion = occasion;
    if (title) capsule.title = title.trim();

    await capsule.save();

    const populated = await TimeCapsule.findById(capsule._id)
      .populate('sender', 'name username avatar')
      .populate('receiver', 'name username avatar')
      .populate('contributions.contributor', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${capsule.conversationId.toString()}`).emit(
        'capsule:updated',
        serializeCapsuleForUser(populated, req.user._id)
      );
    }

    return sendResponse(res, 200, true, 'Time capsule updated', {
      capsule: serializeCapsuleForUser(populated, req.user._id),
    });
  } catch (error) {
    next(error);
  }
};

const cancelTimeCapsule = async (req, res, next) => {
  try {
    const { capsuleId } = req.params;
    const capsule = await TimeCapsule.findById(capsuleId);

    if (!capsule) {
      res.status(404);
      return next(new Error('Time capsule not found'));
    }

    if (capsule.sender.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('Only the creator can cancel this time capsule'));
    }

    if (capsule.isUnlocked || new Date(capsule.unlockAt).getTime() <= Date.now()) {
      res.status(400);
      return next(new Error('Cannot cancel a time capsule after it has unlocked'));
    }

    const conversationId = capsule.conversationId.toString();
    await capsule.deleteOne();

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${conversationId}`).emit('capsule:cancelled', { capsuleId, conversationId });
    }

    return sendResponse(res, 200, true, 'Time capsule cancelled', { capsuleId });
  } catch (error) {
    next(error);
  }
};

const markCapsuleRevealSeen = async (req, res, next) => {
  try {
    const { capsuleId } = req.params;
    const capsule = await TimeCapsule.findById(capsuleId);
    if (!capsule) {
      res.status(404);
      return next(new Error('Time capsule not found'));
    }

    if (capsule.isShared) {
      if (!capsule.seenBy.some((id) => id.toString() === req.user._id.toString())) {
        capsule.seenBy.push(req.user._id);
        await capsule.save();
      }
    } else if (capsule.receiver?.toString() === req.user._id.toString()) {
      capsule.hasSeenReveal = true;
      await capsule.save();
    }

    return sendResponse(res, 200, true, 'Reveal marked as seen', { capsuleId });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createTimeCapsule,
  addCapsuleContribution,
  getConversationCapsules,
  updateTimeCapsule,
  cancelTimeCapsule,
  markCapsuleRevealSeen,
};