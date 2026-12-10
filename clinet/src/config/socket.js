import { io } from 'socket.io-client';
import { SOCKET_URL } from '../utils/constants';

// Resolve auth token from storage so cross-origin Socket.IO handshakes pass authentication
const getAuthToken = () => {
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('synq_token') ||
    localStorage.getItem('accessToken') ||
    ''
  );
};

/**
 * Create a configured Socket.IO client instance using token auth and cookie credentials.
 * @returns {import('socket.io-client').Socket}
 */
export const createSocketClient = () => {
  const token = getAuthToken();

  return io(SOCKET_URL, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
  });
};
