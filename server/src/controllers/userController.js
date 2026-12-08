const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const sendResponse = require('../utils/apiResponse');

/**
 * @desc    Search users by username, full name, or email (excluding current user)
 * @route   GET /api/users/search?q=query
 * @access  Private
 */
const searchUsers = async (req, res, next) => {
  try {
    const rawQuery = (req.query.q || '').trim().replace(/^@+/, '');
    const escapedQuery = rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const filter = {
      _id: { $ne: req.user._id },
    };

    if (escapedQuery) {
      filter.$or = [
        { username: { $regex: escapedQuery, $options: 'i' } },
        { name: { $regex: escapedQuery, $options: 'i' } },
        { email: { $regex: escapedQuery, $options: 'i' } },
      ];
    }

    const users = await User.find(filter)
      .select('name username avatar bio isOnline lastSeen')
      .sort({ isOnline: -1, createdAt: -1 })
      .limit(20);

    return sendResponse(res, 200, true, 'Users fetched successfully', { users });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a user's public profile by username or ID
 * @route   GET /api/users/:identifier
 * @access  Private
 */
const getUserProfile = async (req, res, next) => {
  try {
    const identifier = req.params.identifier.replace(/^@+/, '');
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(identifier);

    const user = await User.findOne(
      isObjectId ? { _id: identifier } : { username: identifier.toLowerCase() }
    ).select('name username avatar bio isOnline lastSeen createdAt');

    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    return sendResponse(res, 200, true, 'User profile fetched', { user });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update current user's name, bio, or archive preference
 * @route   PUT /api/users/profile
 * @access  Private
 */
const updateUserProfile = async (req, res, next) => {
  try {
    const { name, bio, keepChatsArchived } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    if (name && name.trim().length >= 2) {
      user.name = name.trim();
    }

    if (typeof bio === 'string') {
      user.bio = bio.trim().slice(0, 160);
    }

    if (typeof keepChatsArchived === 'boolean') {
      user.keepChatsArchived = keepChatsArchived;
    }

    await user.save();

    return sendResponse(res, 200, true, 'Profile updated successfully', {
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        dateOfBirth: user.dateOfBirth,
        avatar: user.avatar,
        bio: user.bio,
        blockedUsers: user.blockedUsers,
        keepChatsArchived: user.keepChatsArchived,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Toggle block/unblock for a target user with exact block-window timestamps
 *          and clean up any orphan unread badges or ghost entries on unblock.
 * @route   PUT /api/users/block/:userId
 * @access  Private
 */
const toggleBlockUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user._id.toString();

    if (userId === currentUserId) {
      res.status(400);
      return next(new Error('You cannot block yourself'));
    }

    const currentUser = await User.findById(req.user._id);
    const alreadyBlocked = currentUser.blockedUsers.some((id) => id.toString() === userId);
    const now = new Date();

    if (alreadyBlocked) {
      // Unblock user and close the active block window timestamp
      currentUser.blockedUsers = currentUser.blockedUsers.filter((id) => id.toString() !== userId);

      for (let i = currentUser.blockHistory.length - 1; i >= 0; i -= 1) {
        if (
          currentUser.blockHistory[i].blockedUser.toString() === userId &&
          !currentUser.blockHistory[i].unblockedAt
        ) {
          currentUser.blockHistory[i].unblockedAt = now;
          break;
        }
      }

      // Clean up any ghost unread counters or blocked-window messages in their 1-to-1 chat
      const directConv = await Conversation.findOne({
        isGroup: false,
        participants: { $all: [req.user._id, userId], $size: 2 },
      });

      if (directConv) {
        const realUnread = await Message.countDocuments({
          conversationId: directConv._id,
          sender: userId,
          status: { $ne: 'read' },
        });
        directConv.unreadCounts.set(currentUserId, realUnread);

        const latestValidMsg = await Message.findOne({
          conversationId: directConv._id,
        }).sort({ createdAt: -1 });
        directConv.lastMessage = latestValidMsg ? latestValidMsg._id : null;

        await directConv.save();
      }
    } else {
      // Block user and record start timestamp
      currentUser.blockedUsers.push(userId);
      currentUser.blockHistory.push({
        blockedUser: userId,
        blockedAt: now,
        unblockedAt: null,
      });
    }

    await currentUser.save();
    await currentUser.populate('blockedUsers', 'name username avatar');

    return sendResponse(
      res,
      200,
      true,
      alreadyBlocked ? 'User unblocked' : 'User blocked',
      { blockedUsers: currentUser.blockedUsers }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get list of users blocked by the current user
 * @route   GET /api/users/blocked/list
 * @access  Private
 */
const getBlockedUsers = async (req, res, next) => {
  try {
    const currentUser = await User.findById(req.user._id).populate(
      'blockedUsers',
      'name username avatar'
    );

    return sendResponse(res, 200, true, 'Blocked users fetched', {
      blockedUsers: currentUser?.blockedUsers || [],
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchUsers,
  getUserProfile,
  updateUserProfile,
  toggleBlockUser,
  getBlockedUsers,
};