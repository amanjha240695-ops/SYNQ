import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { chatService } from '../services/chatService';
import { syncService } from '../services/syncService';
import api from '../services/api';
import { getLocalConversations, saveConversationsToLocal } from '../database/stores/messagesStore';
import { playMessageReceiveSound } from '../utils/soundEngine';
import MainLayout from '../components/layout/MainLayout';
import Sidebar from '../components/layout/Sidebar';
import ChatWindow from '../components/chat/ChatWindow';
import CallScreen from '../components/calls/CallScreen';

// Deduplicate conversations cleanly by _id without dropping newly created chats
const deduplicateConversations = (list = []) => {
  const seenConvIds = new Set();
  const sorted = [...list].sort(
    (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
  );

  return sorted.filter((conv) => {
    const convId = String(conv?._id || '');
    if (!convId || seenConvIds.has(convId)) return false;
    seenConvIds.add(convId);
    return true;
  });
};

const Chat = () => {
  const { user, updateUser } = useAuth();
  const { socket, isBrowserOnline } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUserId = String(user?._id || user?.id || '');

  const [conversations, setConversations] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [callState, setCallState] = useState(null);
  const [keepChatsArchivedOverride, setKeepChatsArchivedOverride] = useState(null);

  const [incomingSyncRequests, setIncomingSyncRequests] = useState([]);
  const [syncStatusMap, setSyncStatusMap] = useState({});
  const [respondingSyncId, setRespondingSyncId] = useState(null);

  const viewingArchived = searchParams.get('view') === 'archived';
  const keepChatsArchived =
    keepChatsArchivedOverride !== null
      ? keepChatsArchivedOverride
      : user?.keepChatsArchived !== undefined
        ? Boolean(user.keepChatsArchived)
        : true;

  const handleOpenArchived = () => {
    setSearchParams({ view: 'archived' });
  };

  const handleOpenAllChats = () => {
    setSearchParams({});
  };

  const refreshConversationsFromServer = useCallback(async () => {
    if (!isBrowserOnline) return;
    try {
      const convRes = await chatService.getConversations();
      if (convRes.success) {
        const clean = deduplicateConversations(convRes.data.conversations || []);
        setConversations(clean);
        await saveConversationsToLocal(clean);
      }
    } catch (error) {
      console.error('Failed to refresh conversations:', error);
    }
  }, [isBrowserOnline]);

  const refreshSyncRequests = useCallback(async () => {
    if (!isBrowserOnline || !currentUserId) return;
    try {
      const res = await syncService.getRequests();
      if (res?.success) {
        setIncomingSyncRequests(res.data?.incomingPending || []);
        setSyncStatusMap(res.data?.statusMap || {});
      }
    } catch (error) {
      console.error('Failed to fetch sync requests:', error);
    }
  }, [isBrowserOnline, currentUserId]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const cached = await getLocalConversations();
        if (cached.length > 0) {
          setConversations(deduplicateConversations(cached));
        }

        if (isBrowserOnline) {
          const [convRes, blockRes] = await Promise.all([
            chatService.getConversations(),
            chatService.getBlockedUsers(),
          ]);

          if (convRes.success) {
            const clean = deduplicateConversations(convRes.data.conversations || []);
            setConversations(clean);
            await saveConversationsToLocal(clean);
          }

          if (blockRes.success) {
            setBlockedUsers(blockRes.data.blockedUsers || []);
          }

          await refreshSyncRequests();
        }
      } catch (error) {
        console.error('Error loading chat data:', error);
      }
    };

    loadData();
  }, [isBrowserOnline, refreshSyncRequests]);

  useEffect(() => {
    if (!socket || !currentUserId) return;

    const handleSyncRequestReceived = ({ request } = {}) => {
      if (!request) return;
      const senderId = String(request.sender?._id || request.sender || '');
      const recipientId = String(request.recipient?._id || request.recipient || '');
      if (recipientId !== currentUserId) return;

      playMessageReceiveSound();
      setIncomingSyncRequests((prev) => {
        if (prev.some((item) => String(item._id) === String(request._id))) return prev;
        return [request, ...prev];
      });
      if (senderId) {
        setSyncStatusMap((prev) => ({ ...prev, [senderId]: 'pending_received' }));
      }
    };

    const handleSyncRequestResponded = ({ request, status } = {}) => {
      if (!request) return;
      const senderId = String(request.sender?._id || request.sender || '');
      const recipientId = String(request.recipient?._id || request.recipient || '');
      const nextStatus = status || request.status;

      if (senderId === currentUserId && recipientId) {
        setSyncStatusMap((prev) => ({ ...prev, [recipientId]: nextStatus }));
      }
    };

    socket.on('sync:request_received', handleSyncRequestReceived);
    socket.on('sync:request_responded', handleSyncRequestResponded);

    return () => {
      socket.off('sync:request_received', handleSyncRequestReceived);
      socket.off('sync:request_responded', handleSyncRequestResponded);
    };
  }, [socket, currentUserId]);

  useEffect(() => {
    if (!socket || !currentUserId) return;

    const handleIncomingCall = ({ from, caller, offer, callType }) => {
      const isBlockedCaller = blockedUsers.some(
        (b) => String(typeof b === 'object' ? b._id : b) === String(from)
      );
      if (isBlockedCaller) return;

      const matchingConv = conversations.find(
        (c) =>
          !c.isGroup &&
          c.participants?.some((p) => String(p._id || p.id) === String(from))
      );
      const isArchivedChat = (matchingConv?.archivedBy || []).some(
        (entry) => String(typeof entry === 'object' ? entry._id : entry) === currentUserId
      );
      if (isArchivedChat) return;

      setCallState({
        isIncoming: true,
        targetUser: caller || { _id: from, name: 'Synq User' },
        offer,
        callType,
      });
    };

    const handleSidebarMessageReceive = (incoming) => {
      const senderId = String(
        typeof incoming.sender === 'object' ? incoming.sender?._id : incoming.sender
      );
      const isFromOther = senderId && senderId !== currentUserId;
      const isCurrentlyOpen = activeConversation?._id === incoming.conversationId;

      setConversations((prev) => {
        const target = prev.find((c) => c._id === incoming.conversationId);
        if (!target) {
          if (isFromOther && !isCurrentlyOpen) {
            playMessageReceiveSound();
          }
          refreshConversationsFromServer();
          return prev;
        }

        const isArchivedForMe = (target.archivedBy || []).some(
          (entry) => String(typeof entry === 'object' ? entry._id : entry) === currentUserId
        );

        if (isFromOther && !isArchivedForMe && !isCurrentlyOpen) {
          playMessageReceiveSound();
        }

        const updatedList = prev.map((c) => {
          if (c._id !== incoming.conversationId) return c;

          const prevUnread = c.unreadCounts?.[currentUserId] || 0;
          const nextUnread = isFromOther && !isCurrentlyOpen ? prevUnread + 1 : 0;

          let nextArchivedBy = c.archivedBy || [];
          if (isFromOther && isArchivedForMe && !keepChatsArchived) {
            nextArchivedBy = nextArchivedBy.filter(
              (entry) => String(typeof entry === 'object' ? entry._id : entry) !== currentUserId
            );
          }

          return {
            ...c,
            lastMessage: incoming,
            updatedAt: incoming.createdAt || new Date().toISOString(),
            archivedBy: nextArchivedBy,
            unreadCounts: {
              ...(c.unreadCounts || {}),
              [currentUserId]: nextUnread,
            },
          };
        });

        return deduplicateConversations(updatedList);
      });
    };

    const handleGroupCreatedSocket = (newGroup) => {
      setConversations((prev) => deduplicateConversations([newGroup, ...prev]));
    };

    const handleGroupUpdatedSocket = (updatedGroup) => {
      setConversations((prev) =>
        prev.map((c) => (c._id === updatedGroup._id ? updatedGroup : c))
      );
      setActiveConversation((prev) =>
        prev?._id === updatedGroup._id ? updatedGroup : prev
      );
    };

    const handleGroupRemovedSocket = ({ groupId }) => {
      setConversations((prev) => prev.filter((c) => c._id !== groupId));
      setActiveConversation((prev) => (prev?._id === groupId ? null : prev));
    };

    socket.on('call:incoming', handleIncomingCall);
    socket.on('message:receive', handleSidebarMessageReceive);
    socket.on('group:created', handleGroupCreatedSocket);
    socket.on('group:updated', handleGroupUpdatedSocket);
    socket.on('group:removed', handleGroupRemovedSocket);

    return () => {
      socket.off('call:incoming', handleIncomingCall);
      socket.off('message:receive', handleSidebarMessageReceive);
      socket.off('group:created', handleGroupCreatedSocket);
      socket.off('group:updated', handleGroupUpdatedSocket);
      socket.off('group:removed', handleGroupRemovedSocket);
    };
  }, [
    socket,
    currentUserId,
    blockedUsers,
    conversations,
    activeConversation?._id,
    keepChatsArchived,
    refreshConversationsFromServer,
  ]);

  const handleSendSyncRequest = async (targetUser) => {
    const targetId = String(targetUser?._id || targetUser?.id || targetUser || '');
    if (!targetId) return;

    const res = await syncService.sendRequest(targetId);
    if (res?.success) {
      const nextStatus = res.data?.relationStatus || 'pending_sent';
      setSyncStatusMap((prev) => ({ ...prev, [targetId]: nextStatus }));
    }
  };

  const handleRespondSyncRequest = async (requestId, action) => {
    if (!requestId || respondingSyncId) return;
    setRespondingSyncId(requestId);
    try {
      const res = await syncService.respondToRequest(requestId, action);
      if (res?.success) {
        const reqDoc = res.data?.request;
        const senderId = String(reqDoc?.sender?._id || reqDoc?.sender || '');
        const nextStatus = action === 'accept' ? 'accepted' : 'declined';

        setIncomingSyncRequests((prev) =>
          prev.filter((item) => String(item._id) !== String(requestId))
        );
        if (senderId) {
          setSyncStatusMap((prev) => ({ ...prev, [senderId]: nextStatus }));
        }
      }
    } catch (error) {
      console.error('Failed to respond to sync request:', error);
    } finally {
      setRespondingSyncId(null);
    }
  };

  const activePartnerSyncStatus = useMemo(() => {
    if (!activeConversation || activeConversation.isGroup) return 'accepted';
    const partner = activeConversation.participants?.find(
      (p) => String(p._id || p.id) !== currentUserId
    );
    const partnerId = String(partner?._id || partner?.id || '');
    if (!partnerId) return 'none';
    return syncStatusMap[partnerId] || 'none';
  }, [activeConversation, currentUserId, syncStatusMap]);

  const isActiveSyncAccepted =
    !activeConversation ||
    activeConversation.isGroup ||
    activePartnerSyncStatus === 'accepted';

  const handleSelectConversation = (conv) => {
    setActiveConversation(conv);
    if (conv?._id && currentUserId) {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conv._id
            ? {
                ...c,
                unreadCounts: {
                  ...(c.unreadCounts || {}),
                  [currentUserId]: 0,
                },
              }
            : c
        )
      );
    }
  };

  const handleConversationCreated = (newConv) => {
    setConversations((prev) => {
      const next = deduplicateConversations([newConv, ...prev]);
      saveConversationsToLocal(next).catch(() => {});
      return next;
    });
  };

  const handleConversationUpdated = (updatedConv) => {
    setConversations((prev) =>
      prev.map((c) => (c._id === updatedConv._id ? updatedConv : c))
    );
    setActiveConversation((prev) =>
      prev?._id === updatedConv._id ? updatedConv : prev
    );
  };

  const handleMessageSentUpdate = useCallback((conversationId, latestMessage) => {
    setConversations((prev) =>
      deduplicateConversations(
        prev.map((c) =>
          c._id === conversationId
            ? { ...c, lastMessage: latestMessage, updatedAt: latestMessage.createdAt }
            : c
        )
      )
    );
  }, []);

  // Instant optimistic archive / unarchive update with server rollback on failure
  const handleToggleArchive = async (conversationId) => {
    const previousSnapshot = conversations;

    const toggleConvLocally = (conv) => {
      if (conv._id !== conversationId) return conv;
      const existing = (conv.archivedBy || []).map((entry) =>
        String(typeof entry === 'object' ? entry._id : entry)
      );
      const currentlyArchived = existing.includes(currentUserId);
      const nextArchived = currentlyArchived
        ? existing.filter((id) => id !== currentUserId)
        : Array.from(new Set([...existing, currentUserId]));
      return { ...conv, archivedBy: nextArchived };
    };

    const nextConversations = conversations.map(toggleConvLocally);
    setConversations(nextConversations);

    if (activeConversation?._id === conversationId) {
      setActiveConversation((prev) => (prev ? toggleConvLocally(prev) : null));
    }

    saveConversationsToLocal(nextConversations).catch(() => {});

    try {
      const res = await chatService.toggleArchiveConversation(conversationId);
      if (!res?.success) {
        setConversations(previousSnapshot);
        saveConversationsToLocal(previousSnapshot).catch(() => {});
      }
    } catch (error) {
      console.error('Failed to sync archive state:', error);
      setConversations(previousSnapshot);
      saveConversationsToLocal(previousSnapshot).catch(() => {});
    }
  };

  const handleToggleKeepArchivedSetting = async (nextValue) => {
    setKeepChatsArchivedOverride(nextValue);
    try {
      const { data } = await api.put('/users/profile', { keepChatsArchived: nextValue });
      if (data?.success && data?.data?.user && updateUser) {
        updateUser(data.data.user);
        setKeepChatsArchivedOverride(null);
      }
    } catch (error) {
      console.error('Failed to save archive preference:', error);
    }
  };

  const handleToggleBlock = async (targetUserId) => {
    try {
      const res = await chatService.toggleBlockUser(targetUserId);
      if (res.success) {
        setBlockedUsers(res.data.blockedUsers || []);
        await refreshConversationsFromServer();
      }
    } catch (error) {
      console.error('Failed to toggle block:', error);
    }
  };

  const handleStartCall = (callType) => {
    if (!activeConversation || activeConversation.isGroup || !isActiveSyncAccepted) return;
    const partner = activeConversation.participants?.find(
      (p) => String(p._id || p.id) !== currentUserId
    );
    if (!partner) return;

    setCallState({
      isIncoming: false,
      targetUser: partner,
      callType,
    });
  };

  const archivedCount = conversations.filter((conv) =>
    (conv.archivedBy || []).some(
      (entry) => String(typeof entry === 'object' ? entry._id : entry) === currentUserId
    )
  ).length;

  return (
    <MainLayout
      archivedCount={archivedCount}
      viewingArchived={viewingArchived}
      onOpenArchived={handleOpenArchived}
      onOpenAllChats={handleOpenAllChats}
      incomingSyncRequests={incomingSyncRequests}
      onRespondSyncRequest={handleRespondSyncRequest}
      respondingSyncId={respondingSyncId}
    >
      <Sidebar
        conversations={conversations}
        blockedUsers={blockedUsers}
        activeConversation={activeConversation}
        onSelectConversation={handleSelectConversation}
        onConversationCreated={handleConversationCreated}
        onSendSyncRequest={handleSendSyncRequest}
        syncStatusMap={syncStatusMap}
        viewingArchived={viewingArchived}
        setViewingArchived={(val) => (val ? handleOpenArchived() : handleOpenAllChats())}
        keepChatsArchived={keepChatsArchived}
        onToggleKeepArchived={handleToggleKeepArchivedSetting}
        onUnblockUser={handleToggleBlock}
      />

      <ChatWindow
        conversation={activeConversation}
        blockedUsers={blockedUsers}
        isSyncAccepted={isActiveSyncAccepted}
        syncStatus={activePartnerSyncStatus}
        onToggleArchive={handleToggleArchive}
        onToggleBlock={handleToggleBlock}
        onBackMobile={() => setActiveConversation(null)}
        onMessageSentUpdate={handleMessageSentUpdate}
        onStartCall={handleStartCall}
        onGroupCreated={(newGroup) => {
          handleConversationCreated(newGroup);
          setActiveConversation(newGroup);
        }}
        onConversationUpdated={handleConversationUpdated}
      />

      <CallScreen
        callState={callState}
        onCloseCall={() => setCallState(null)}
        isSyncAccepted={isActiveSyncAccepted}
        syncStatus={activePartnerSyncStatus}
      />
    </MainLayout>
  );
};

export default Chat;
