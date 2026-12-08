import api from './api';

export const authService = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },

  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload);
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