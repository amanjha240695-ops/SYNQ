const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const sendResponse = require('../utils/apiResponse');

const MAX_GROUP_MEMBERS = 45;

// Verify that the requesting user is a group admin
const ensureGroupAdmin = (conversation, userId) => {
  return (conversation.groupAdmins || []).some(
    (adminId) => adminId.toString() === userId.toString()
  );
};

// Verify that a user belongs to the group's participants
const ensureGroupMember = (conversation, userId) => {
  return (conversation.participants || []).some(
    (participantId) => participantId.toString() === userId.toString()
  );
};

/**
 * Create a new group chat (up to 45 members).
 * Route: POST /api/groups
 * Access: Private
 */
const createGroup = async (req, res, next) => {
  try {
    const { groupName, groupDescription = '', memberIds = [], groupAvatar = '' } = req.body;

    if (!groupName || !groupName.trim()) {
      res.status(400);
      return next(new Error('Group name is required'));
    }

    const validMemberIds = (Array.isArray(memberIds) ? memberIds : [])
      .filter((id) => mongoose.isValidObjectId(id))
      .map((id) => id.toString());

    const uniqueMembers = Array.from(
      new Set([req.user._id.toString(), ...validMemberIds])
    );

    if (uniqueMembers.length < 2) {
      res.status(400);
      return next(new Error('Please select at least 1 other contact to create a group'));
    }

    if (uniqueMembers.length > MAX_GROUP_MEMBERS) {
      res.status(400);
      return next(new Error(`A group can have at most ${MAX_GROUP_MEMBERS} members`));
    }

    const unreadMap = {};
    uniqueMembers.forEach((id) => {
      unreadMap[id] = 0;
    });

    const group = await Conversation.create({
      isGroup: true,
      groupName: groupName.trim(),
      groupDescription: groupDescription.trim(),
      groupAvatar,
      participants: uniqueMembers,
      groupAdmins: [req.user._id],
      createdBy: req.user._id,
      unreadCounts: unreadMap,
    });

    const populated = await Conversation.findById(group._id)
      .populate('participants', 'name username avatar isOnline lastSeen')
      .populate('groupAdmins', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      uniqueMembers.forEach((memberId) => {
        io.to(memberId).emit('group:created', populated);
      });
    }

    return sendResponse(res, 201, true, 'Group created successfully', {
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Rename group or update description (Group Admin only).
 * Route: PUT /api/groups/:groupId/rename
 * Access: Private (Admin)
 */
const renameGroup = async (req, res, next) => {
  try {
    const { groupId } = req.params;
    const { groupName, groupDescription } = req.body;

    if (!mongoose.isValidObjectId(groupId)) {
      res.status(400);
      return next(new Error('Invalid group ID'));
    }

    const group = await Conversation.findById(groupId);
    if (!group || !group.isGroup) {
      res.status(404);
      return next(new Error('Group not found'));
    }

    if (!ensureGroupAdmin(group, req.user._id)) {
      res.status(403);
      return next(new Error('Only a group admin can rename the group'));
    }

    if (groupName && groupName.trim()) {
      group.groupName = groupName.trim();
    }
    if (groupDescription !== undefined) {
      group.groupDescription = groupDescription.trim();
    }

    await group.save();

    const populated = await Conversation.findById(group._id)
      .populate('participants', 'name username avatar isOnline lastSeen')
      .populate('groupAdmins', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${groupId}`).emit('group:updated', populated);
    }

    return sendResponse(res, 200, true, 'Group details updated', {
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Add new members to a group (Group Admin only, max 45 total).
 * Route: POST /api/groups/:groupId/members
 * Access: Private (Admin)
 */
const addGroupMembers = async (req, res, next) => {
  try {
    const { groupId } = req.params;
    const { memberIds = [] } = req.body;

    if (!mongoose.isValidObjectId(groupId)) {
      res.status(400);
      return next(new Error('Invalid group ID'));
    }

    const group = await Conversation.findById(groupId);
    if (!group || !group.isGroup) {
      res.status(404);
      return next(new Error('Group not found'));
    }

    if (!ensureGroupAdmin(group, req.user._id)) {
      res.status(403);
      return next(new Error('Only a group admin can add members'));
    }

    const validMemberIds = (Array.isArray(memberIds) ? memberIds : [])
      .filter((id) => mongoose.isValidObjectId(id))
      .map((id) => id.toString());

    const existingIds = new Set(group.participants.map((id) => id.toString()));
    validMemberIds.forEach((id) => existingIds.add(id));

    if (existingIds.size > MAX_GROUP_MEMBERS) {
      res.status(400);
      return next(new Error(`Group limit is ${MAX_GROUP_MEMBERS} members`));
    }

    group.participants = Array.from(existingIds);
    await group.save();

    const populated = await Conversation.findById(group._id)
      .populate('participants', 'name username avatar isOnline lastSeen')
      .populate('groupAdmins', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${groupId}`).emit('group:updated', populated);
      validMemberIds.forEach((id) => io.to(id).emit('group:created', populated));
    }

    return sendResponse(res, 200, true, 'Members added to group', {
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Remove a member from group (Admin only) or leave group (Self).
 * Route: DELETE /api/groups/:groupId/members/:memberId
 * Access: Private
 */
const removeGroupMember = async (req, res, next) => {
  try {
    const { groupId, memberId } = req.params;

    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      res.status(400);
      return next(new Error('Invalid group or member ID'));
    }

    const group = await Conversation.findById(groupId);

    if (!group || !group.isGroup) {
      res.status(404);
      return next(new Error('Group not found'));
    }

    const isSelfLeave = memberId.toString() === req.user._id.toString();
    if (!isSelfLeave && !ensureGroupAdmin(group, req.user._id)) {
      res.status(403);
      return next(new Error('Only a group admin can remove members'));
    }

    if (isSelfLeave && !ensureGroupMember(group, req.user._id)) {
      res.status(403);
      return next(new Error('You are not a member of this group'));
    }

    group.participants = group.participants.filter(
      (id) => id.toString() !== memberId.toString()
    );
    group.groupAdmins = group.groupAdmins.filter(
      (id) => id.toString() !== memberId.toString()
    );

    // Promote oldest remaining member if no admin remains
    if (group.groupAdmins.length === 0 && group.participants.length > 0) {
      group.groupAdmins = [group.participants[0]];
    }

    await group.save();

    const populated = await Conversation.findById(group._id)
      .populate('participants', 'name username avatar isOnline lastSeen')
      .populate('groupAdmins', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${groupId}`).emit('group:updated', populated);
      io.to(memberId.toString()).emit('group:removed', { groupId });
    }

    return sendResponse(res, 200, true, isSelfLeave ? 'Left group' : 'Member removed', {
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Promote or demote a member as Group Admin (Admin only).
 * Route: PUT /api/groups/:groupId/admins/:memberId
 * Access: Private (Admin)
 */
const toggleGroupAdmin = async (req, res, next) => {
  try {
    const { groupId, memberId } = req.params;

    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      res.status(400);
      return next(new Error('Invalid group or member ID'));
    }

    const group = await Conversation.findById(groupId);

    if (!group || !group.isGroup) {
      res.status(404);
      return next(new Error('Group not found'));
    }

    if (!ensureGroupAdmin(group, req.user._id)) {
      res.status(403);
      return next(new Error('Only a group admin can manage admin roles'));
    }

    if (!ensureGroupMember(group, memberId)) {
      res.status(400);
      return next(new Error('Target user is not a member of this group'));
    }

    const alreadyAdmin = ensureGroupAdmin(group, memberId);
    if (alreadyAdmin) {
      group.groupAdmins = group.groupAdmins.filter(
        (id) => id.toString() !== memberId.toString()
      );
    } else {
      group.groupAdmins.push(memberId);
    }

    await group.save();

    const populated = await Conversation.findById(group._id)
      .populate('participants', 'name username avatar isOnline lastSeen')
      .populate('groupAdmins', 'name username avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${groupId}`).emit('group:updated', populated);
    }

    return sendResponse(res, 200, true, 'Admin role updated', {
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch all shared Photos, Videos, Links, and Files/Audio for any conversation.
 * Route: GET /api/groups/:conversationId/shared-assets
 * Access: Private
 */
const getConversationSharedAssets = async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    if (!mongoose.isValidObjectId(conversationId)) {
      res.status(400);
      return next(new Error('Invalid conversation ID'));
    }

    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      res.status(404);
      return next(new Error('Conversation not found'));
    }

    if (!ensureGroupMember(conversation, req.user._id)) {
      res.status(403);
      return next(new Error('Access denied to this conversation'));
    }

    const messages = await Message.find({ conversationId })
      .populate('sender', 'name username avatar')
      .sort({ createdAt: -1 });

    const photos = [];
    const videos = [];
    const files = [];
    const links = [];

    const urlRegex = /(https?:\/\/[^\s]+)/gi;

    messages.forEach((msg) => {
      if (msg.type === 'image' && msg.mediaUrl && !msg.isMediaExpired) {
        photos.push({
          _id: msg._id,
          url: msg.mediaUrl,
          caption: msg.content,
          sender: msg.sender,
          createdAt: msg.createdAt,
        });
      } else if (msg.type === 'video' && msg.mediaUrl && !msg.isMediaExpired) {
        videos.push({
          _id: msg._id,
          url: msg.mediaUrl,
          caption: msg.content,
          sender: msg.sender,
          createdAt: msg.createdAt,
        });
      } else if ((msg.type === 'file' || msg.type === 'audio') && msg.mediaUrl && !msg.isMediaExpired) {
        files.push({
          _id: msg._id,
          type: msg.type,
          url: msg.mediaUrl,
          fileName: msg.fileName || msg.content || (msg.type === 'audio' ? 'Voice Note' : 'Document'),
          sender: msg.sender,
          createdAt: msg.createdAt,
        });
      }

      if (msg.content) {
        const matchedUrls = msg.content.match(urlRegex);
        if (matchedUrls) {
          matchedUrls.forEach((linkUrl) => {
            links.push({
              _id: `${msg._id}_${linkUrl}`,
              url: linkUrl,
              context: msg.content,
              sender: msg.sender,
              createdAt: msg.createdAt,
            });
          });
        }
      }
    });

    return sendResponse(res, 200, true, 'Shared media, links, and files fetched', {
      photos,
      videos,
      links,
      files,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createGroup,
  renameGroup,
  addGroupMembers,
  removeGroupMember,
  toggleGroupAdmin,
  getConversationSharedAssets,
};