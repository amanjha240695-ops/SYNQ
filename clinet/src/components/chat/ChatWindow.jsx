import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useTheme } from '../../context/ThemeContext';
import { chatService } from '../../services/chatService';
import { uploadService } from '../../services/uploadService';
import {
  deleteLocalMessagesByIds,
  getLocalMessagesByConversation,
  saveMessagesToLocal,
} from '../../database/stores/messagesStore';
import { enqueueOfflineMessage } from '../../database/syncQueue/messageQueue';
import { MESSAGE_TYPES, MOOD_THEMES } from '../../utils/constants';
import { playMessageReceiveSound, playMessageSendSound } from '../../utils/soundEngine';
import { SynqLogo } from '../layout/Navbar';
import ChatHeader from './ChatHeader';
import CreateGroupModal from './CreateGroupModal';
import ChatInfoDrawer from './ChatInfoDrawer';
import MediaLinksDocsPage from './MediaLinksDocsPage';
import Message from './Message';
import MessageInput from './MessageInput';
import MediaPreview from '../media/MediaPreview';
import StickerPicker from '../stickers/StickerPicker';
import TimeCapsuleForm from '../timeCapsule/TimeCapsuleForm';
import CapsuleMessage from '../timeCapsule/CapsuleMessage';
import Loader from '../common/Loader';
import Button from '../common/Button';
import '../../styles/chatWindow.css';
 
// Infer conversation mood from recent non-sensitive text messages
const detectConversationMood = (messages = []) => {
  const recentText = messages
    .slice(-15)
    .filter((m) => m.type === MESSAGE_TYPES.TEXT && m.content)
    .map((m) => m.content.toLowerCase())
    .join(' ');
 
  if (!recentText) return 'neutral';
 
  const blockedPatterns = /\b(nude|nudity|explicit|nsfw|sex|porn|private|secret|password|bank|otp)\b/i;
  if (blockedPatterns.test(recentText)) return 'neutral';
 
  const moodScores = { love: 0, anger: 0, happy: 0, sad: 0 };
  const rules = {
    love: ['love', 'pyaar', 'pyar', 'ishq', 'dil', 'jaan', 'miss you', 'sweetheart', 'darling', '❤️', '💕', '💖', '😍', '🥰', '😘', '🌹', '🫶'],
    anger: ['hate', 'gussa', 'angry', 'pagal', 'bakwas', 'stop', 'shut up', 'irritate', 'fight', '😠', '😡', '🤬', '😤', '💢'],
    happy: ['happy', 'khush', 'haha', 'lol', 'party', 'congrats', 'awesome', 'maza', 'mast', '😀', '😄', '😂', '🤣', '😊', '🥳', '🎉', '🔥', '✨'],
    sad: ['sad', 'udaas', 'dukh', 'cry', 'alone', 'stress', 'tension', 'sorry', 'miss', '😞', '😔', '🥺', '😢', '😭', '💔'],
  };
 
  Object.entries(rules).forEach(([mood, triggers]) => {
    triggers.forEach((token) => {
      if (recentText.includes(token)) moodScores[mood] += 1;
    });
  });
 
  let topMood = 'neutral';
  let maxScore = 0;
  Object.entries(moodScores).forEach(([mood, score]) => {
    if (score > maxScore) {
      maxScore = score;
      topMood = mood;
    }
  });
 
  return maxScore >= 1 ? topMood : 'neutral';
};
 
const ChatWindow = ({
  conversation,
  blockedUsers = [],
  isSyncAccepted = true,
  syncStatus = 'accepted',
  onToggleArchive,
  onToggleBlock,
  onBackMobile,
  onMessageSentUpdate,
  onStartCall,
  onConversationUpdated,
  onGroupCreated,
}) => {
  const { user } = useAuth();
  const { socket, isBrowserOnline } = useSocket();
  const { autoMoodEnabled } = useTheme();
  const currentUserId = String(user?._id || user?.id || '');
  const conversationId = String(conversation?._id || '');
 
  const [messages, setMessages] = useState([]);
  const [capsules, setCapsules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [page, setPage] = useState(1);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);
 
  const [pendingMedia, setPendingMedia] = useState(null);
  const [mediaError, setMediaError] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [showCapsuleForm, setShowCapsuleForm] = useState(false);
  const [editingCapsule, setEditingCapsule] = useState(null);
 
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showMediaLinksDocs, setShowMediaLinksDocs] = useState(false);
 
  // Track active upload AbortControllers by clientTempId for immediate cancellation
  const uploadControllersRef = useRef({});
 
  // Per-conversation scroll state and unread marker refs
  const messagesAreaRef = useRef(null);
  const unreadDividerRef = useRef(null);
  const savedScrollPositionsRef = useRef({});
  const positionedForConvRef = useRef(null);
  const isUserNearBottomRef = useRef(true);
 
  // Keep latest values in refs so socket event callbacks never use stale closures
  const isArchivedRef = useRef(false);
  const onMessageSentUpdateRef = useRef(onMessageSentUpdate);
  const onConversationUpdatedRef = useRef(onConversationUpdated);
 
  const [firstUnreadMessageId, setFirstUnreadMessageId] = useState(null);
  const [showJumpBottomBtn, setShowJumpBottomBtn] = useState(false);
  const [newMessagesWhileAwayCount, setNewMessagesWhileAwayCount] = useState(0);
 
  const isGroup = Boolean(conversation?.isGroup);
  const isSyncLocked = !isGroup && !isSyncAccepted;
  const syncLockMessage =
    syncStatus === 'declined'
      ? 'Sync request was declined. Messaging and calling remain locked.'
      : 'Send a "Sync with me" request and wait for acceptance to unlock chat and calls.';
 
  const partner = useMemo(() => {
    if (isGroup) return null;
    return (
      conversation?.participants?.find(
        (p) => String(p._id || p.id) !== currentUserId
      ) || null
    );
  }, [conversation, currentUserId, isGroup]);
 
  const isArchived = useMemo(() => {
    return (conversation?.archivedBy || []).some(
      (entry) => String(typeof entry === 'object' ? entry._id : entry) === currentUserId
    );
  }, [conversation, currentUserId]);
 
  useEffect(() => {
    isArchivedRef.current = isArchived;
  }, [isArchived]);
 
  useEffect(() => {
    onMessageSentUpdateRef.current = onMessageSentUpdate;
  }, [onMessageSentUpdate]);
 
  useEffect(() => {
    onConversationUpdatedRef.current = onConversationUpdated;
  }, [onConversationUpdated]);
 
  const isBlocked = useMemo(() => {
    if (isGroup || !partner?._id) return false;
    return blockedUsers.some(
      (b) => String(typeof b === 'object' ? b._id : b) === String(partner._id)
    );
  }, [blockedUsers, partner, isGroup]);
 
  const currentMoodKey = useMemo(() => {
    if (!autoMoodEnabled) return 'neutral';
    return detectConversationMood(messages);
  }, [messages, autoMoodEnabled]);
 
  const activeMood = MOOD_THEMES[currentMoodKey] || MOOD_THEMES.neutral;
 
  const timelineItems = useMemo(() => {
    const msgItems = messages.map((m) => ({
      kind: 'message',
      key: m._id || m.clientTempId,
      createdAt: new Date(m.createdAt || 0).getTime(),
      data: m,
    }));
 
    const capItems = capsules.map((c) => ({
      kind: 'capsule',
      key: `cap_${c._id}`,
      createdAt: new Date(c.createdAt || 0).getTime(),
      data: c,
    }));
 
    return [...msgItems, ...capItems].sort((a, b) => a.createdAt - b.createdAt);
  }, [messages, capsules]);
 
  const scrollToBottomInstant = useCallback(() => {
    const el = messagesAreaRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isUserNearBottomRef.current = true;
    setShowJumpBottomBtn(false);
    setNewMessagesWhileAwayCount(0);
    if (conversationId) {
      savedScrollPositionsRef.current[conversationId] = {
        scrollTop: el.scrollTop,
        wasAtBottom: true,
      };
    }
  }, [conversationId]);
 
  const handleJumpToBottomClick = () => {
    const el = messagesAreaRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isUserNearBottomRef.current = true;
    setShowJumpBottomBtn(false);
    setNewMessagesWhileAwayCount(0);
    setFirstUnreadMessageId(null);
  };
 
  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || loadingOlder || !hasMoreOlder || !isBrowserOnline) return;
    const el = messagesAreaRef.current;
    if (!el) return;
 
    setLoadingOlder(true);
    const prevScrollHeight = el.scrollHeight;
    const prevScrollTop = el.scrollTop;
    const nextPage = page + 1;
 
    try {
      const res = await chatService.getMessages(conversationId, nextPage, 50);
      if (res.success) {
        const olderBatch = res.data?.messages || [];
        if (olderBatch.length === 0) {
          setHasMoreOlder(false);
        } else {
          setPage(nextPage);
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => String(m._id)));
            const uniqueOlder = olderBatch.filter((m) => !existingIds.has(String(m._id)));
            return [...uniqueOlder, ...prev];
          });
          await saveMessagesToLocal(olderBatch);
 
          requestAnimationFrame(() => {
            if (messagesAreaRef.current) {
              const newScrollHeight = messagesAreaRef.current.scrollHeight;
              messagesAreaRef.current.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);
            }
          });
        }
      }
    } catch (err) {
      console.error('Failed to load older messages:', err);
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, loadingOlder, hasMoreOlder, isBrowserOnline, page]);
 
  // Refetch the latest page and merge it in, to recover messages missed while the socket was down
  const syncLatestMessages = useCallback(async () => {
    if (!conversationId || !isBrowserOnline) return;
 
    try {
      const res = await chatService.getMessages(conversationId, 1, 60);
      if (!res.success) return;
 
      const latest = res.data?.messages || [];
      if (latest.length === 0) return;
 
      setMessages((prev) => {
        const next = [...prev];
        latest.forEach((incoming) => {
          const index = next.findIndex(
            (m) =>
              (m._id && incoming._id && String(m._id) === String(incoming._id)) ||
              (incoming.clientTempId && m.clientTempId === incoming.clientTempId)
          );
          if (index >= 0) {
            next[index] = incoming;
          } else {
            next.push(incoming);
          }
        });
        return next;
      });
 
      await saveMessagesToLocal(latest);
 
      const hasUnreadFromOthers = latest.some((m) => {
        const sId = String(typeof m.sender === 'object' ? m.sender?._id : m.sender);
        return sId !== currentUserId && m.status !== 'read';
      });
      if (hasUnreadFromOthers) {
        chatService.markConversationRead(conversationId).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to resync latest messages:', err);
    }
  }, [conversationId, isBrowserOnline, currentUserId]);
 
  const handleMessagesScroll = () => {
    const el = messagesAreaRef.current;
    if (!el || !conversationId) return;
 
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 80;
    isUserNearBottomRef.current = nearBottom;
 
    savedScrollPositionsRef.current[conversationId] = {
      scrollTop: el.scrollTop,
      wasAtBottom: nearBottom,
    };
 
    if (nearBottom) {
      setShowJumpBottomBtn(false);
      setNewMessagesWhileAwayCount(0);
    } else {
      setShowJumpBottomBtn(true);
    }
 
    if (el.scrollTop < 60 && hasMoreOlder && !loadingOlder && !loading) {
      loadOlderMessages();
    }
  };
 
  useEffect(() => {
    if (!conversationId) return;
 
    let isMounted = true;
    positionedForConvRef.current = null;
 
    const loadConversationData = async () => {
      setIsPartnerTyping(false);
      setPage(1);
      setHasMoreOlder(true);
      setNewMessagesWhileAwayCount(0);
      setFirstUnreadMessageId(null);
      setLoading(true);
 
      try {
        const cached = await getLocalMessagesByConversation(conversationId);
        if (isMounted && cached.length > 0) {
          const firstUnread = cached.find((m) => {
            const sId = String(typeof m.sender === 'object' ? m.sender?._id : m.sender);
            return sId !== currentUserId && m.status !== 'read';
          });
          if (firstUnread) setFirstUnreadMessageId(firstUnread._id);
          setMessages(cached);
        } else if (isMounted) {
          setMessages([]);
        }
 
        if (isBrowserOnline) {
          const [msgRes, capRes] = await Promise.all([
            chatService.getMessages(conversationId, 1, 60),
            chatService.getTimeCapsules(conversationId),
          ]);
 
          if (isMounted && msgRes.success) {
            const fetched = msgRes.data.messages || [];
            if (fetched.length < 60) setHasMoreOlder(false);
 
            const firstUnread = fetched.find((m) => {
              const sId = String(typeof m.sender === 'object' ? m.sender?._id : m.sender);
              return sId !== currentUserId && m.status !== 'read';
            });
            if (firstUnread) setFirstUnreadMessageId(firstUnread._id);
 
            setMessages(fetched);
            await saveMessagesToLocal(fetched);
          }
 
          if (isMounted && capRes.success) {
            setCapsules(capRes.data.capsules || []);
          }
 
          await chatService.markConversationRead(conversationId);
        }
      } catch (error) {
        console.error('Failed to load conversation messages:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
 
    void loadConversationData();
 
    const joinRoom = () => {
      if (socket) {
        socket.emit('chat:join', conversationId);
      }
    };
 
    joinRoom();
    if (socket) {
      socket.on('connect', joinRoom);
    }
 
    return () => {
      isMounted = false;
      setIsPartnerTyping(false);
      if (socket) {
        socket.off('connect', joinRoom);
        socket.emit('chat:leave', conversationId);
      }
    };
  }, [conversationId, isBrowserOnline, socket, currentUserId]);
 
  // When the socket resumes (app foregrounded or reconnected), rejoin the room and recover missed messages
  useEffect(() => {
    if (!conversationId) return;
 
    const handleSocketResumed = () => {
      if (socket?.connected) {
        socket.emit('chat:join', conversationId);
      }
      void syncLatestMessages();
    };
 
    window.addEventListener('synq:socket-resumed', handleSocketResumed);
    return () => window.removeEventListener('synq:socket-resumed', handleSocketResumed);
  }, [socket, conversationId, syncLatestMessages]);
 
  useLayoutEffect(() => {
    const el = messagesAreaRef.current;
    if (!el || !conversationId || timelineItems.length === 0) return;
 
    if (positionedForConvRef.current !== conversationId) {
      const saved = savedScrollPositionsRef.current[conversationId];
 
      if (firstUnreadMessageId && unreadDividerRef.current) {
        unreadDividerRef.current.scrollIntoView({ behavior: 'auto', block: 'center' });
        isUserNearBottomRef.current = false;
        setShowJumpBottomBtn(true);
      } else if (saved && !saved.wasAtBottom) {
        el.scrollTop = saved.scrollTop;
        isUserNearBottomRef.current = false;
        setShowJumpBottomBtn(true);
      } else {
        scrollToBottomInstant();
      }
 
      positionedForConvRef.current = conversationId;
    } else if (isUserNearBottomRef.current) {
      scrollToBottomInstant();
    }
  }, [conversationId, timelineItems.length, firstUnreadMessageId, scrollToBottomInstant]);
 
  useEffect(() => {
    if (!socket || !conversationId) return;
 
    const handleReceiveMessage = async (incoming) => {
      if (!incoming) return;
      const incomingConvId = String(incoming.conversationId || '');
      if (incomingConvId !== conversationId) return;
 
      const senderId = String(
        typeof incoming.sender === 'object' ? incoming.sender?._id : incoming.sender || ''
      );
      const isFromOther = Boolean(senderId && senderId !== currentUserId);
 
      if (isFromOther && !isArchivedRef.current) {
        playMessageReceiveSound();
      }
 
      setMessages((prev) => {
        const exists = prev.some(
          (m) =>
            (m._id && incoming._id && String(m._id) === String(incoming._id)) ||
            (incoming.clientTempId && m.clientTempId === incoming.clientTempId)
        );
        if (exists) {
          return prev.map((m) =>
            (incoming.clientTempId && m.clientTempId === incoming.clientTempId) ||
            (m._id && incoming._id && String(m._id) === String(incoming._id))
              ? incoming
              : m
          );
        }
        return [...prev, incoming];
      });
 
      if (isFromOther) {
        isUserNearBottomRef.current = true;
        if (!isUserNearBottomRef.current) {
          setNewMessagesWhileAwayCount((c) => c + 1);
          setShowJumpBottomBtn(true);
        }
        chatService.markConversationRead(conversationId).catch(() => {});
      }
 
      await saveMessagesToLocal([incoming]).catch(() => {});
      onMessageSentUpdateRef.current?.(conversationId, incoming);
    };
 
    const handleMessagesDeleted = async ({ conversationId: deletedConvId, messageIds = [] }) => {
      if (String(deletedConvId) === conversationId) {
        setMessages((prev) => prev.filter((m) => !messageIds.includes(String(m._id))));
        await deleteLocalMessagesByIds(messageIds).catch(() => {});
      }
    };
 
    const handleTypingStart = ({ conversationId: typingConvId, userId }) => {
      if (String(typingConvId) === conversationId && String(userId) !== currentUserId) {
        setIsPartnerTyping(true);
      }
    };
 
    const handleTypingStop = ({ conversationId: typingConvId, userId }) => {
      if (String(typingConvId) === conversationId && String(userId) !== currentUserId) {
        setIsPartnerTyping(false);
      }
    };
 
    const handleCapsuleCreated = (capsule) => {
      if (String(capsule.conversationId) === conversationId) {
        if (!isArchivedRef.current) playMessageReceiveSound();
        setCapsules((prev) => {
          if (prev.some((c) => String(c._id) === String(capsule._id))) return prev;
          return [...prev, capsule];
        });
      }
    };
 
    const handleCapsuleUpdated = (updated) => {
      if (String(updated.conversationId) === conversationId) {
        setCapsules((prev) =>
          prev.map((c) => (String(c._id) === String(updated._id) ? updated : c))
        );
      }
    };
 
    const handleCapsuleCancelled = ({ capsuleId }) => {
      setCapsules((prev) => prev.filter((c) => String(c._id) !== String(capsuleId)));
    };
 
    const handleCapsuleUnlocked = (unlocked) => {
      if (String(unlocked.conversationId) === conversationId) {
        setCapsules((prev) =>
          prev.map((c) => (String(c._id) === String(unlocked._id) ? unlocked : c))
        );
      }
    };
 
    const handleGroupUpdated = (updatedGroup) => {
      if (String(updatedGroup._id) === conversationId) {
        onConversationUpdatedRef.current?.(updatedGroup);
      }
    };
 
    socket.on('message:receive', handleReceiveMessage);
    socket.on('messages:deleted', handleMessagesDeleted);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('capsule:created', handleCapsuleCreated);
    socket.on('capsule:updated', handleCapsuleUpdated);
    socket.on('capsule:cancelled', handleCapsuleCancelled);
    socket.on('capsule:unlocked', handleCapsuleUnlocked);
    socket.on('group:updated', handleGroupUpdated);
 
    return () => {
      socket.off('message:receive', handleReceiveMessage);
      socket.off('messages:deleted', handleMessagesDeleted);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('capsule:created', handleCapsuleCreated);
      socket.off('capsule:updated', handleCapsuleUpdated);
      socket.off('capsule:cancelled', handleCapsuleCancelled);
      socket.off('capsule:unlocked', handleCapsuleUnlocked);
      socket.off('group:updated', handleGroupUpdated);
    };
  }, [socket, conversationId, currentUserId]);
 
  useEffect(() => {
    const handleSynced = (e) => {
      const { tempId, message } = e.detail;
      setMessages((prev) => prev.map((m) => (m.clientTempId === tempId ? message : m)));
    };
    window.addEventListener('synq:message-synced', handleSynced);
    return () => window.removeEventListener('synq:message-synced', handleSynced);
  }, []);
 
  const dispatchMessage = async ({
    type = MESSAGE_TYPES.TEXT,
    content = '',
    mediaUrl = '',
    mediaPublicId = '',
    fileName = '',
    fileSize = 0,
  }) => {
    if (!conversationId || (!isGroup && !partner?._id) || isBlocked || isSyncLocked) return;
 
    playMessageSendSound();
    isUserNearBottomRef.current = true;
 
    const clientTempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg = {
      _id: clientTempId,
      clientTempId,
      conversationId,
      sender: user,
      receiver: isGroup ? null : partner,
      type,
      content,
      mediaUrl,
      mediaPublicId,
      fileName,
      fileSize,
      createdAt: new Date().toISOString(),
      status: 'sent',
      isPending: !isBrowserOnline,
    };
 
    setMessages((prev) => [...prev, optimisticMsg]);
    await saveMessagesToLocal([optimisticMsg]);
    onMessageSentUpdate?.(conversationId, optimisticMsg);
 
    const payload = {
      conversationId,
      receiverId: isGroup ? null : String(partner._id),
      type,
      content,
      mediaUrl,
      mediaPublicId,
      fileName,
      fileSize,
      clientTempId,
    };
 
    if (!isBrowserOnline) {
      await enqueueOfflineMessage(payload);
      return;
    }
 
    try {
      const res = await chatService.sendMessageApi(payload);
      if (res.success && res.data?.message) {
        setMessages((prev) =>
          prev.map((m) => (m.clientTempId === clientTempId ? res.data.message : m))
        );
        await saveMessagesToLocal([res.data.message]);
      }
    } catch (err) {
      console.error('Send message failed:', err);
    }
  };
 
  // Cancel an active upload immediately and discard its optimistic message item
  const handleCancelMediaUpload = useCallback((clientTempId) => {
    if (!clientTempId) return;
    const controller = uploadControllersRef.current[clientTempId];
    if (controller) {
      controller.abort();
      delete uploadControllersRef.current[clientTempId];
    }
    setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId));
  }, []);
 
  const handleConfirmMediaUpload = async (caption) => {
    if (!pendingMedia || !conversationId || (!isGroup && !partner?._id) || isBlocked || isSyncLocked) return;
 
    const fileToUpload = pendingMedia.file;
    const mediaType = pendingMedia.type;
    const localObjectUrl = URL.createObjectURL(fileToUpload);
    const clientTempId = `temp_media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
 
    const abortController = new AbortController();
    uploadControllersRef.current[clientTempId] = abortController;
 
    setPendingMedia(null);
    setMediaError('');
    playMessageSendSound();
    isUserNearBottomRef.current = true;
 
    const optimisticMediaMsg = {
      _id: clientTempId,
      clientTempId,
      conversationId,
      sender: user,
      receiver: isGroup ? null : partner,
      type: mediaType,
      content: caption,
      mediaUrl: localObjectUrl,
      fileName: fileToUpload.name || '',
      fileSize: fileToUpload.size || 0,
      createdAt: new Date().toISOString(),
      status: 'sent',
      isUploading: true,
      uploadProgress: 0,
    };
 
    setMessages((prev) => [...prev, optimisticMediaMsg]);
    onMessageSentUpdate?.(conversationId, optimisticMediaMsg);
 
    try {
      const uploaded = await uploadService.uploadMediaToCloudinary(
        fileToUpload,
        (pct) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientTempId === clientTempId ? { ...m, uploadProgress: pct } : m
            )
          );
        },
        abortController.signal
      );
 
      if (abortController.signal.aborted) return;
 
      if (!uploaded?.secureUrl) {
        throw new Error('Invalid media URL returned from upload service.');
      }
 
      const payload = {
        conversationId,
        receiverId: isGroup ? null : String(partner._id),
        type: mediaType,
        content: caption,
        mediaUrl: uploaded.secureUrl,
        mediaPublicId: uploaded.publicId || '',
        fileName: fileToUpload.name || '',
        fileSize: fileToUpload.size || 0,
        clientTempId,
      };
 
      const res = await chatService.sendMessageApi(payload);
      if (res.success && res.data?.message) {
        setMessages((prev) =>
          prev.map((m) => (m.clientTempId === clientTempId ? res.data.message : m))
        );
        await saveMessagesToLocal([res.data.message]);
        onMessageSentUpdate?.(conversationId, res.data.message);
      }
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId));
      if (!error?.isCanceled && !abortController.signal.aborted) {
        console.error('Background media upload failed:', error);
        setMediaError(error.message || 'Media upload failed. Please try again.');
        setPendingMedia({ file: fileToUpload, type: mediaType });
      }
    } finally {
      delete uploadControllersRef.current[clientTempId];
      URL.revokeObjectURL(localObjectUrl);
    }
  };
 
  const handleTypingChange = (isTyping) => {
    if (!socket?.connected || !conversationId || isBlocked || isSyncLocked) return;
    socket.emit(isTyping ? 'typing:start' : 'typing:stop', {
      conversationId,
      receiverId: isGroup ? null : String(partner?._id || ''),
    });
  };
 
  const handleGuardedStartCall = useCallback(
    (callType) => {
      if (isSyncLocked) return;
      onStartCall?.(callType);
    },
    [isSyncLocked, onStartCall]
  );
 
  if (!conversation) {
    return (
      <section className="synq-chat-main mobile-hidden synq-chat-empty-state">
        <div className="synq-welcome-card">
          <div className="auth-logo-badge synq-welcome-logo">
            <SynqLogo size={28} />
          </div>
          <h3 className="synq-welcome-title">Welcome to Synq</h3>
          <p className="synq-welcome-desc">
            <strong>Connect. Share. Belong.</strong>
            <br />
            Select a conversation from the sidebar, search any <code>@username</code>, or create a group with friends.
          </p>
          <Button variant="primary" onClick={() => setShowCreateGroup(true)}>
            Create a New Group
          </Button>
        </div>
 
        <CreateGroupModal
          isOpen={showCreateGroup}
          onClose={() => setShowCreateGroup(false)}
          onGroupCreated={onGroupCreated}
        />
      </section>
    );
  }
 
  return (
    <section className={`synq-chat-main mood-${currentMoodKey} ${!conversation ? 'mobile-hidden' : ''}`}>
      <ChatHeader
        conversation={conversation}
        partner={partner}
        isTyping={isPartnerTyping}
        detectedMoodLabel={activeMood.label}
        isArchived={isArchived}
        isBlocked={isBlocked}
        onToggleArchive={() => onToggleArchive?.(conversationId)}
        onToggleBlock={() => partner && onToggleBlock?.(String(partner._id))}
        onBackMobile={onBackMobile}
        onStartCall={handleGuardedStartCall}
        onOpenCreateGroup={() => setShowCreateGroup(true)}
        onOpenMediaLinksDocs={() => setShowMediaLinksDocs(true)}
        onOpenGroupInfo={() => setShowGroupInfo(true)}
      />
 
      <div
        className="synq-messages-area"
        ref={messagesAreaRef}
        onScroll={handleMessagesScroll}
      >
        {loadingOlder && (
          <div className="synq-older-loader-bar">
            Loading older messages...
          </div>
        )}
 
        {loading && timelineItems.length === 0 ? (
          <Loader text="Loading conversation..." />
        ) : (
          timelineItems.flatMap((item) => {
            const elements = [];
            const isFirstUnread =
              item.kind === 'message' &&
              firstUnreadMessageId &&
              String(item.data._id) === String(firstUnreadMessageId);
 
            if (isFirstUnread) {
              elements.push(
                <div
                  key={`unread_${item.key}`}
                  ref={unreadDividerRef}
                  className="synq-unread-divider-pill"
                >
                  Unread messages
                </div>
              );
            }
 
            if (item.kind === 'capsule') {
              elements.push(
                <CapsuleMessage
                  key={item.key}
                  capsule={item.data}
                  onEditCapsule={(target) => {
                    setEditingCapsule(target);
                    setShowCapsuleForm(true);
                  }}
                  onCancelCapsule={async (capsuleId) => {
                    await chatService.cancelTimeCapsule(capsuleId);
                    setCapsules((prev) => prev.filter((c) => String(c._id) !== String(capsuleId)));
                  }}
                  onRefreshCapsules={async () => {
                    const capRes = await chatService.getTimeCapsules(conversationId);
                    if (capRes.success) setCapsules(capRes.data.capsules || []);
                  }}
                  onCapsuleUpdated={(updatedCap) => {
                    setCapsules((prev) =>
                      prev.map((c) => (String(c._id) === String(updatedCap._id) ? updatedCap : c))
                    );
                  }}
                />
              );
            } else {
              elements.push(
                <Message
                  key={item.key}
                  message={item.data}
                  isGroup={isGroup}
                  onCallBack={!isGroup && !isSyncLocked ? onStartCall : undefined}
                  onCancelUpload={handleCancelMediaUpload}
                />
              );
            }
 
            return elements;
          })
        )}
      </div>
 
      {showJumpBottomBtn && (
        <button
          type="button"
          onClick={handleJumpToBottomClick}
          aria-label="Jump to latest messages"
          className={`synq-jump-bottom-btn ${newMessagesWhileAwayCount > 0 ? 'has-new' : ''}`}
        >
          <ArrowDown size={16} />
          {newMessagesWhileAwayCount > 0 && (
            <span>
              {newMessagesWhileAwayCount} new message{newMessagesWhileAwayCount > 1 ? 's' : ''}
            </span>
          )}
        </button>
      )}
 
      {isBlocked ? (
        <div className="synq-blocked-banner">
          <p className="synq-blocked-banner-text">
            You have blocked <strong>{partner?.name}</strong>. Unblock them to send messages again.
          </p>
          <Button variant="secondary" onClick={() => onToggleBlock?.(String(partner._id))}>
            Unblock {partner?.name}
          </Button>
        </div>
      ) : (
        <>
          {showStickers && !isSyncLocked && (
            <StickerPicker
              onClose={() => setShowStickers(false)}
              onSelectSticker={(stickerUrl) => {
                dispatchMessage({ type: MESSAGE_TYPES.STICKER, mediaUrl: stickerUrl });
                setShowStickers(false);
              }}
            />
          )}
 
          <MessageInput
            isSyncLocked={isSyncLocked}
            syncLockMessage={syncLockMessage}
            onSendText={(txt) => dispatchMessage({ type: MESSAGE_TYPES.TEXT, content: txt })}
            onSelectMediaFile={(file, type) => {
              setMediaError('');
              setPendingMedia({ file, type });
            }}
            onOpenStickerPicker={() => setShowStickers((prev) => !prev)}
            onOpenTimeCapsule={() => {
              setEditingCapsule(null);
              setShowCapsuleForm(true);
            }}
            onTypingChange={handleTypingChange}
          />
        </>
      )}
 
      {pendingMedia && !isSyncLocked && (
        <MediaPreview
          file={pendingMedia.file}
          type={pendingMedia.type}
          uploading={false}
          progress={0}
          errorMessage={mediaError}
          onCancel={() => {
            setMediaError('');
            setPendingMedia(null);
          }}
          onSend={handleConfirmMediaUpload}
        />
      )}
 
      {showCapsuleForm && !isSyncLocked && (
        <TimeCapsuleForm
          conversationId={conversationId}
          receiverId={isGroup ? null : String(partner?._id || '')}
          existingCapsule={editingCapsule}
          onClose={() => {
            setShowCapsuleForm(false);
            setEditingCapsule(null);
          }}
          onSaved={(savedCapsule, isEdit) => {
            playMessageSendSound();
            setCapsules((prev) =>
              isEdit
                ? prev.map((c) => (String(c._id) === String(savedCapsule._id) ? savedCapsule : c))
                : [...prev, savedCapsule]
            );
            setShowCapsuleForm(false);
            setEditingCapsule(null);
          }}
        />
      )}
 
      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        onGroupCreated={onGroupCreated}
      />
 
      <ChatInfoDrawer
        isOpen={showGroupInfo}
        onClose={() => setShowGroupInfo(false)}
        conversation={conversation}
        onConversationUpdated={onConversationUpdated}
      />
 
      <MediaLinksDocsPage
        isOpen={showMediaLinksDocs}
        onClose={() => setShowMediaLinksDocs(false)}
        conversation={conversation}
        onMessagesDeleted={(deletedIds) => {
          setMessages((prev) => prev.filter((m) => !deletedIds.includes(String(m._id))));
        }}
      />
    </section>
  );
};
 
export default ChatWindow;
