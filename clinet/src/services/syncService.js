import api from './api';

export const syncService = {
  sendRequest: async (recipientId) => {
    const { data } = await api.post('/sync-requests', { recipientId });
    return data;
  },

  getRequests: async () => {
    const { data } = await api.get('/sync-requests');
    return data;
  },

  respondToRequest: async (requestId, action) => {
    const { data } = await api.put(`/sync-requests/${requestId}/respond`, { action });
    return data;
  },
};
