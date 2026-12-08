import { io } from 'socket.io-client';
import { SOCKET_URL } from '../utils/constants';

/**
 * Create a configured Socket.IO client instance using httpOnly cookie credentials.
 * @returns {import('socket.io-client').Socket}
 */
export const createSocketClient = () => {
  return io(SOCKET_URL, {
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
  });
};