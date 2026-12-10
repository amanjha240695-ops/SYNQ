import { createContext, useCallback, useEffect, useState } from 'react';
import { createSocketClient } from '../config/socket';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getPendingOfflineMessages,
  removePendingOfflineMessage,
} from '../database/syncQueue/messageQueue';
import { saveMessagesToLocal } from '../database/stores/messagesStore';

export const SocketContext = createContext(null);

// Provide authenticated Socket.IO client instance, presence state, and offline queue sync
export const SocketProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const isBrowserOnline = useOnlineStatus();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Automatically flush queued offline messages from IndexedDB once socket reconnects
  const syncPendingMessages = useCallback(async (activeSocket) => {
    if (!activeSocket || !activeSocket.connected) return;

    try {
      const pendingItems = await getPendingOfflineMessages();
      if (!pendingItems.length) return;

      for (const item of pendingItems) {
        activeSocket.emit('message:send', item, async (ack) => {
          if (ack?.success && ack.message) {
            await removePendingOfflineMessage(item.clientTempId);
            await saveMessagesToLocal([ack.message]);
            window.dispatchEvent(
              new CustomEvent('synq:message-synced', {
                detail: { tempId: item.clientTempId, message: ack.message },
              })
            );
          }
        });
      }
    } catch (error) {
      console.error('Failed to sync offline messages:', error);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSocket(null);
      setIsConnected(false);
      setOnlineUserIds([]);
      return;
    }

    const clientSocket = createSocketClient();
    setSocket(clientSocket);
    clientSocket.connect();

    // Track whether this is the first connection so reconnects can trigger a message resync
    let hasConnectedOnce = false;

    const handleConnect = () => {
      setIsConnected(true);
      syncPendingMessages(clientSocket);

      // Tell open chat screens to refetch anything missed while the socket was down
      if (hasConnectedOnce) {
        window.dispatchEvent(new CustomEvent('synq:socket-resumed'));
      }
      hasConnectedOnce = true;
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    // Log connection failures so auth/CORS/cookie problems on phones become visible in the console
    const handleConnectError = (error) => {
      console.error('Socket connect error:', error?.message || error);
    };

    // Mobile browsers freeze background tabs; force a reconnect and resync when the app returns
    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;

      if (!clientSocket.connected) {
        clientSocket.connect();
      } else {
        window.dispatchEvent(new CustomEvent('synq:socket-resumed'));
      }
    };

    const handleOnlineUsers = (ids) => {
      const normalizedIds = Array.isArray(ids) ? ids.map((id) => String(id)) : [];
      setOnlineUserIds(normalizedIds);
    };

    const handleUserStatus = ({ userId, isOnline }) => {
      const normalizedId = String(userId || '');
      if (!normalizedId) return;

      setOnlineUserIds((prev) => {
        if (isOnline) {
          return prev.includes(normalizedId) ? prev : [...prev, normalizedId];
        }
        return prev.filter((id) => id !== normalizedId);
      });
    };

    const handleNewNotification = (notif) => {
      setNotifications((prev) => [{ id: Date.now(), ...notif }, ...prev.slice(0, 29)]);
    };

    clientSocket.on('connect', handleConnect);
    clientSocket.on('disconnect', handleDisconnect);
    clientSocket.on('connect_error', handleConnectError);
    clientSocket.on('users:online', handleOnlineUsers);
    clientSocket.on('user:status', handleUserStatus);
    clientSocket.on('notification:new', handleNewNotification);

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      clientSocket.off('connect', handleConnect);
      clientSocket.off('disconnect', handleDisconnect);
      clientSocket.off('connect_error', handleConnectError);
      clientSocket.off('users:online', handleOnlineUsers);
      clientSocket.off('user:status', handleUserStatus);
      clientSocket.off('notification:new', handleNewNotification);

      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);

      clientSocket.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [isAuthenticated, syncPendingMessages]);

  // Trigger sync whenever browser regains internet connectivity
  useEffect(() => {
    if (isBrowserOnline && socket?.connected) {
      syncPendingMessages(socket);
    }
  }, [isBrowserOnline, socket, syncPendingMessages]);

  const clearNotifications = () => setNotifications([]);

  return (
    <SocketContext.Provider
      value={{
        socket: isAuthenticated ? socket : null,
        isConnected: isAuthenticated ? isConnected : false,
        isBrowserOnline,
        onlineUserIds: isAuthenticated ? onlineUserIds : [],
        notifications: isAuthenticated ? notifications : [],
        clearNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};
