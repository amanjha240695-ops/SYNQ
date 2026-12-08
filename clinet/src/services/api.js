import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

// Shared Axios client configured with base API URL and cookie credentials
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// Strip invalid signal values that lack addEventListener before Axios dispatch
api.interceptors.request.use((config) => {
  if (config.signal && typeof config.signal.addEventListener !== 'function') {
    delete config.signal;
  }
  return config;
});

export default api;