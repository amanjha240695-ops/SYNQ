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

    const handleConnect = () => {
      setIsConnected(true);
      syncPendingMessages(clientSocket);
    };

    const handleDisconnect = () => {
      setIsConnected(false);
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
    clientSocket.on('users:online', handleOnlineUsers);
    clientSocket.on('user:status', handleUserStatus);
    clientSocket.on('notification:new', handleNewNotification);

    return () => {
      clientSocket.off('connect', handleConnect);
      clientSocket.off('disconnect', handleDisconnect);
      clientSocket.off('users:online', handleOnlineUsers);
      clientSocket.off('user:status', handleUserStatus);
      clientSocket.off('notification:new', handleNewNotification);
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
