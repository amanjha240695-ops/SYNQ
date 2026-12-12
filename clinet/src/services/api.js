import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

export const TOKEN_STORAGE_KEY = 'synq_auth_token';

// Save the JWT returned by login/register so it can be sent as a Bearer header
export const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.setItem('synq_token', token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem('synq_token');
    }
  } catch {
    // Ignore storage errors (private mode or blocked storage)
  }
};

// Read the saved JWT, if any
export const getAuthToken = () => {
  try {
    return (
      localStorage.getItem(TOKEN_STORAGE_KEY) ||
      localStorage.getItem('synq_token') ||
      localStorage.getItem('token') ||
      null
    );
  } catch {
    return null;
  }
};

// Shared Axios client configured with base API URL and cookie credentials
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// Strip invalid signal values that lack addEventListener before Axios dispatch,
// and attach the Bearer token so auth works even when cross-site cookies are blocked
api.interceptors.request.use((config) => {
  if (config.signal && typeof config.signal.addEventListener !== 'function') {
    delete config.signal;
  }

  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default api;
