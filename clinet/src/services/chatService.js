import api from './api';

export const chatService = {
  searchUsers: async (query = '') => {
    const { data } = await api.get(`/users/search?q=${encodeURIComponent(query)}`);
    return data;
  },

  getConversations: async () => {
    const { data } = await api.get('/chats');
    return data;
  },

  accessOrCreateConversation: async (participantId) => {
    const { data } = await api.post('/chats', { userId: participantId });
    return data;
  },

  toggleArchiveConversation: async (conversationId) => {
    const { data } = await api.put(`/chats/${conversationId}/archive`);
    return data;
  },

  getBlockedUsers: async () => {
    const { data } = await api.get('/users/blocked/list');
    return data;
  },

  toggleBlockUser: async (targetUserId) => {
    const { data } = await api.put(`/users/block/${targetUserId}`);
    return data;
  },

  getMessages: async (conversationId, page = 1, limit = 100) => {
    const { data } = await api.get(`/messages/${conversationId}?page=${page}&limit=${limit}`);
    return data;
  },

  sendMessageApi: async (payload) => {
    const { data } = await api.post('/messages', payload);
    return data;
  },

  markConversationRead: async (conversationId) => {
    const { data } = await api.put(`/messages/${conversationId}/read`);
    return data;
  },

  deleteMessages: async (conversationId, messageIds) => {
    const { data } = await api.post('/messages/delete', { conversationId, messageIds });
    return data;
  },

  createTimeCapsule: async (payload) => {
    const { data } = await api.post('/time-capsules', payload);
    return data;
  },

  getTimeCapsules: async (conversationId) => {
    const { data } = await api.get(`/time-capsules/${conversationId}`);
    return data;
  },

  updateTimeCapsule: async (capsuleId, payload) => {
    const { data } = await api.put(`/time-capsules/${capsuleId}`, payload);
    return data;
  },

  cancelTimeCapsule: async (capsuleId) => {
    const { data } = await api.delete(`/time-capsules/${capsuleId}`);
    return data;
  },

  markCapsuleRevealSeen: async (capsuleId) => {
    const { data } = await api.put(`/time-capsules/${capsuleId}/seen`);
    return data;
  },

  contributeToSharedCapsule: async (capsuleId, payload) => {
    const { data } = await api.post(`/time-capsules/${capsuleId}/contribute`, payload);
    return data;
  },

  createGroup: async (payload) => {
    const { data } = await api.post('/groups', payload);
    return data;
  },

  renameGroup: async (groupId, payload) => {
    const { data } = await api.put(`/groups/${groupId}/rename`, payload);
    return data;
  },

  addGroupMembers: async (groupId, memberIds) => {
    const { data } = await api.post(`/groups/${groupId}/members`, { memberIds });
    return data;
  },

  removeGroupMember: async (groupId, memberId) => {
    const { data } = await api.delete(`/groups/${groupId}/members/${memberId}`);
    return data;
  },

  toggleGroupAdmin: async (groupId, memberId) => {
    const { data } = await api.put(`/groups/${groupId}/admins/${memberId}`);
    return data;
  },

  getSharedAssets: async (conversationId) => {
    const { data } = await api.get(`/groups/${conversationId}/shared-assets`);
    return data;
  },
};