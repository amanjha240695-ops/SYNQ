import api from './api';

const ADMIN_TOKEN_KEY = 'synq_admin_token';
const ADMIN_USER_KEY = 'synq_admin_user';

// Read stored admin bearer token from session storage
const getAdminToken = () => {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
};

// Build request config with dedicated admin authorization header
const getAdminAuthConfig = (extraConfig = {}) => {
  const token = getAdminToken();
  return {
    ...extraConfig,
    headers: {
      ...(extraConfig.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
};

// Helper methods for managing separate admin login sessions
export const adminAuthStorage = {
  setSession(token, admin) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    sessionStorage.setItem(ADMIN_USER_KEY, JSON.stringify(admin || {}));
  },
  clearSession() {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_USER_KEY);
  },
  getToken() {
    return getAdminToken();
  },
  getAdmin() {
    try {
      const raw = sessionStorage.getItem(ADMIN_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
};

// Admin dashboard, authentication, and user review service endpoints
export const adminService = {
  async loginAdmin(identifier, password) {
    const response = await api.post('/auth/admin-login', { identifier, password });
    const data = response.data?.data || response.data;
    if (data?.adminToken) {
      adminAuthStorage.setSession(data.adminToken, data.admin);
    }
    return data;
  },

  async getDashboardOverview() {
    const response = await api.get('/admin/overview', getAdminAuthConfig());
    return response.data;
  },

  async getReviews(params = {}) {
    const response = await api.get('/admin/reviews', getAdminAuthConfig({ params }));
    return response.data;
  },

  async getReports(params = {}) {
    const response = await api.get('/admin/reports', getAdminAuthConfig({ params }));
    return response.data;
  },

  async getAppSettings() {
    const response = await api.get('/admin/settings', getAdminAuthConfig());
    return response.data;
  },

  async updateAppSettings(payload) {
    const response = await api.patch('/admin/settings', payload, getAdminAuthConfig());
    return response.data;
  },

  async submitAppReview(payload) {
    const response = await api.post('/reviews', payload);
    return response.data;
  },
};