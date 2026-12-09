import api, { setAuthToken } from './api';

export const authService = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    // Save the JWT so later requests work even when cross-site cookies are blocked
    setAuthToken(data?.data?.token || data?.token);
    return data;
  },

  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    // Save the JWT so later requests work even when cross-site cookies are blocked
    setAuthToken(data?.data?.token || data?.token);
    return data;
  },

  getCurrentUser: async () => {
    const { data } = await api.get('/auth/me');
    return data;
  },

  checkUsername: async (username) => {
    const { data } = await api.get(`/auth/check-username/${encodeURIComponent(username)}`);
    return data;
  },

  updateProfile: async (payload) => {
    const { data } = await api.put('/users/profile', payload);
    return data;
  },
};