import { io } from 'socket.io-client';
import { SOCKET_URL } from '../utils/constants';
import { getAuthToken } from '../services/api';

/**
 * Create a configured Socket.IO client instance using token auth and cookie credentials.
 * The token is read from the same storage helper that api.js uses, at the moment the socket
 * is created, so the socket and the REST API always send the same JWT.
 * @returns {import('socket.io-client').Socket}
 */
export const createSocketClient = () => {
  const token = getAuthToken() || '';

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
