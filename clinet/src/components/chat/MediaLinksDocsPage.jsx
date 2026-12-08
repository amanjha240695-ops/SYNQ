import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Forward,
  Globe,
  Link2,
  Music,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import api from '../../services/api';
import { chatService } from '../../services/chatService';
import {
  deleteLocalMessagesByIds,
  getLocalConversations,
  getLocalMessagesByConversation,
  saveMessagesToLocal,
} from '../../database/stores/messagesStore';
import { MESSAGE_TYPES } from '../../utils/constants';
import ProfilePicture from '../profile/ProfilePicture';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/chatModals.css';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const getSquareThumbnailUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/w_320,h_320,c_fill,q_auto,f_auto/');
  }
  return url;
};

const formatVideoDuration = (sec) => {
  if (!sec || Number.isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

const formatFileSize = (bytes) => {
  if (!bytes || bytes <= 0) return 'Document';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const extractDomainTitle = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Shared Link';
  }
};

const VideoGridThumbnail = ({
  item,
  isSelected,
  onPress,
  onLongPressStart,
  onLongPressEnd,
}) => {
  const [durationLabel, setDurationLabel] = useState('');

  return (
    <div
      onClick={onPress}
      onTouchStart={onLongPressStart}
      onTouchEnd={onLongPressEnd}
      onMouseDown={onLongPressStart}
      onMouseUp={onLongPressEnd}
      onMouseLeave={onLongPressEnd}
      className={`synq-mld-grid-cell video ${isSelected ? 'selected' : ''}`}
    >
      <video
        src={item.mediaUrl}
        muted
        preload="metadata"
        onLoadedMetadata={(e) => setDurationLabel(formatVideoDuration(e.currentTarget.duration))}
        className={`synq-mld-grid-video ${isSelected ? 'selected' : ''}`}
      />

      <div className="synq-mld-video-duration">
        <span className="synq-mld-video-duration-inner">
          <Play size={13} fill="#FFFFFF" /> {durationLabel || '0:00'}
        </span>
      </div>

      {isSelected && (
        <div className="synq-mld-check-badge">
          <CheckCircle2 size={20} fill="#FFFFFF" />
        </div>
      )}
    </div>
  );
};

const LinkPreviewRow = ({
  link,
  isSelected,
  isBrowserOnline,
  onPress,
  onLongPressStart,
  onLongPressEnd,
}) => {
  const [meta, setMeta] = useState({
    title: link.title,
    image: '',
  });
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!isBrowserOnline || !link.url) return;
    let active = true;

    api
      .get(`/groups/link-preview?url=${encodeURIComponent(link.url)}`)
      .then((res) => {
        if (active && res.data?.success && res.data?.data) {
          setImgFailed(false);
          setMeta({
            title: res.data.data.title || link.title,
            image: res.data.data.image || '',
          });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [link.url, link.title, isBrowserOnline]);

  return (
    <div
      onTouchStart={onLongPressStart}
      onTouchEnd={onLongPressEnd}
      onMouseDown={onLongPressStart}
      onMouseUp={onLongPressEnd}
      onClick={onPress}
      className={`synq-mld-row-card ${isSelected ? 'selected' : ''}`}
    >
      <div className="synq-mld-link-thumb">
        {meta.image && !imgFailed ? (
          <img
            src={meta.image}
            alt={meta.title}
            onError={() => setImgFailed(true)}
            className="synq-mld-link-thumb-img"
          />
        ) : (
          <Globe size={22} />
        )}
      </div>

      <div className="synq-mld-row-info">
        <div className="synq-mld-row-title">{meta.title}</div>
        <div className="synq-mld-row-url">{link.url}</div>
        <div className="synq-mld-row-meta">
          {new Date(link.createdAt).toLocaleDateString()} • {link.senderName}
        </div>
      </div>

      {isSelected ? (
        <CheckCircle2 size={20} color="var(--brand-accent)" />
      ) : (
        <Link2 size={16} color="var(--text-secondary)" />
      )}
    </div>
  );
};

const MediaLinksDocsContent = ({ onClose, conversation, onMessagesDeleted }) => {
  const { user } = useAuth();
  const { isBrowserOnline } = useSocket();
  const conversationId = conversation._id;

  const [activeTab, setActiveTab] = useState('media');
  const [localMessages, setLocalMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  const [lightboxIndex, setLightboxIndex] = useState(null);
  const lightboxIndexRef = useRef(null);
  const pointerStartXRef = useRef(null);

  const [selectedIds, setSelectedIds] = useState([]);
  const longPressTimerRef = useRef(null);
  const didLongPressRef = useRef(false);

  const [showForwardModal, setShowForwardModal] = useState(false);
  const [allChats, setAllChats] = useState([]);
  const [forwarding, setForwarding] = useState(false);

  useEffect(() => {
    lightboxIndexRef.current = lightboxIndex;
  }, [lightboxIndex]);

  const isSelectionMode = selectedIds.length > 0;
  const isGroup = Boolean(conversation?.isGroup);
  const partner = !isGroup
    ? conversation?.participants?.find((p) => p._id !== user?._id)
    : null;
  const headerTitle = isGroup ? conversation.groupName : partner?.name || 'Chat';

  useEffect(() => {
    window.history.pushState({ synqMediaPage: true }, '');
    const handlePopState = () => {
      if (lightboxIndexRef.current !== null) {
        setLightboxIndex(null);
        window.history.pushState({ synqMediaPage: true }, '');
      } else {
        onClose();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [onClose]);

  const handleHeaderBack = () => {
    if (isSelectionMode) {
      setSelectedIds([]);
      return;
    }
    if (window.history.state?.synqMediaPage) {
      window.history.back();
    } else {
      onClose();
    }
  };

  useEffect(() => {
    let active = true;

    const fetchMessages = async () => {
      setLoading(true);
      try {
        const cached = await getLocalMessagesByConversation(conversationId);
        if (active) {
          setLocalMessages(cached);
        }

        if (isBrowserOnline) {
          const res = await chatService.getMessages(conversationId, 1, 250);
          if (active && res.success && Array.isArray(res.data?.messages)) {
            setLocalMessages(res.data.messages);
            await saveMessagesToLocal(res.data.messages);
          }
        }
      } catch (err) {
        console.error('Failed to load IndexedDB media:', err);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchMessages();

    return () => {
      active = false;
    };
  }, [conversationId, isBrowserOnline]);

  const mediaItems = useMemo(() => {
    const latestTimestamp = localMessages.reduce(
      (maxTs, m) => Math.max(maxTs, new Date(m.createdAt || 0).getTime()),
      0
    );

    return localMessages
      .filter((m) => {
        if (m.type !== MESSAGE_TYPES.IMAGE && m.type !== MESSAGE_TYPES.VIDEO) return false;
        if (m.isMediaExpired || !m.mediaUrl) return false;
        const itemTs = new Date(m.createdAt || 0).getTime();
        return latestTimestamp - itemTs <= THIRTY_DAYS_MS;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [localMessages]);

  const mediaByMonth = useMemo(() => {
    const groups = [];
    const map = new Map();

    mediaItems.forEach((item, flatIdx) => {
      const monthLabel = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
      }).format(new Date(item.createdAt || 0));

      if (!map.has(monthLabel)) {
        const groupObj = { month: monthLabel, items: [] };
        map.set(monthLabel, groupObj);
        groups.push(groupObj);
      }
      map.get(monthLabel).items.push({ ...item, flatIdx });
    });

    return groups;
  }, [mediaItems]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight' && lightboxIndex < mediaItems.length - 1) {
        setLightboxIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && lightboxIndex > 0) {
        setLightboxIndex((prev) => prev - 1);
      } else if (e.key === 'Escape') {
        setLightboxIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, mediaItems.length]);

  const linkItems = useMemo(() => {
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const list = [];

    [...localMessages]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .forEach((m) => {
        if (!m.content) return;
        const matches = m.content.match(urlRegex);
        if (matches) {
          matches.forEach((url, idx) => {
            list.push({
              key: `${m._id}_link_${idx}`,
              messageId: m._id,
              url,
              title: extractDomainTitle(url),
              createdAt: m.createdAt,
              senderName: m.sender?.name || 'Member',
            });
          });
        }
      });

    return list;
  }, [localMessages]);

  const docItems = useMemo(() => {
    const latestTimestamp = localMessages.reduce(
      (maxTs, m) => Math.max(maxTs, new Date(m.createdAt || 0).getTime()),
      0
    );

    return localMessages
      .filter((m) => {
        if (m.type !== MESSAGE_TYPES.FILE && m.type !== MESSAGE_TYPES.AUDIO) return false;
        if (m.isMediaExpired || !m.mediaUrl) return false;
        const itemTs = new Date(m.createdAt || 0).getTime();
        return latestTimestamp - itemTs <= THIRTY_DAYS_MS;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [localMessages]);

  const startLongPress = useCallback((id) => {
    if (!id) return;
    didLongPressRef.current = false;
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    }, 450);
  }, []);

  const cancelLongPress = useCallback(() => {
    clearTimeout(longPressTimerRef.current);
  }, []);

  const toggleItemSelection = useCallback((id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleItemAction = useCallback(
    (id, normalAction) => {
      if (didLongPressRef.current) {
        didLongPressRef.current = false;
        return;
      }
      if (isSelectionMode) {
        toggleItemSelection(id);
      } else {
        normalAction();
      }
    },
    [isSelectionMode, toggleItemSelection]
  );

  const handleDeleteSelected = async () => {
    if (!selectedIds.length) return;
    const toDelete = [...selectedIds];
    try {
      if (isBrowserOnline) {
        await chatService.deleteMessages(conversationId, toDelete);
      }
      await deleteLocalMessagesByIds(toDelete);
      setLocalMessages((prev) => prev.filter((m) => !toDelete.includes(m._id)));
      onMessagesDeleted?.(toDelete);
      setSelectedIds([]);
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleOpenForward = async () => {
    const convs = await getLocalConversations();
    setAllChats(convs);
    setShowForwardModal(true);
  };

  const handleForwardToChat = async (targetConv) => {
    if (!selectedIds.length || forwarding) return;
    setForwarding(true);
    try {
      const itemsToForward = localMessages.filter((m) => selectedIds.includes(m._id));
      const targetPartner = !targetConv.isGroup
        ? targetConv.participants?.find((p) => p._id !== user?._id)
        : null;

      for (const item of itemsToForward) {
        await chatService.sendMessageApi({
          conversationId: targetConv._id,
          receiverId: targetPartner?._id || null,
          type: item.type,
          content: item.content || '',
          mediaUrl: item.mediaUrl || '',
          mediaPublicId: item.mediaPublicId || '',
          fileName: item.fileName || '',
          fileSize: item.fileSize || 0,
        });
      }

      setShowForwardModal(false);
      setSelectedIds([]);
    } catch (err) {
      console.error('Forward failed:', err);
    } finally {
      setForwarding(false);
    }
  };

  const handleSilentDownload = async (url, fileName = 'synq-file') => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error('Download error:', err);
    }
  };

  const activeLightboxItem =
    lightboxIndex !== null && mediaItems[lightboxIndex] ? mediaItems[lightboxIndex] : null;

  return createPortal(
    <div className="synq-mld-portal">
      <header className={`synq-mld-header ${isSelectionMode ? 'selecting' : ''}`}>
        <div className="synq-mld-header-left">
          <button
            type="button"
            className="synq-icon-btn synq-mld-back-btn"
            onClick={handleHeaderBack}
            aria-label="Back to chat"
          >
            <ArrowLeft size={21} />
          </button>
          <div className="synq-mld-title-wrap">
            <h2 className="synq-mld-title">
              {isSelectionMode ? `${selectedIds.length} selected` : headerTitle}
            </h2>
            {!isSelectionMode && (
              <div className="synq-mld-subtitle">
                {isBrowserOnline ? 'IndexedDB Synced' : 'Offline Mode • Local Storage'}
              </div>
            )}
          </div>
        </div>

        {isSelectionMode ? (
          <div className="synq-mld-selection-actions">
            <button
              type="button"
              onClick={handleOpenForward}
              className="synq-mld-action-pill forward"
            >
              <Forward size={15} /> Forward
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="synq-mld-action-pill delete"
            >
              <Trash2 size={15} /> Delete
            </button>
          </div>
        ) : (
          mediaItems.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([mediaItems[0]._id])}
              title="Select items to forward or delete"
              className="synq-mld-select-btn"
            >
              <CheckSquare size={14} /> Select
            </button>
          )
        )}
      </header>

      <nav className="synq-mld-tabs">
        {[
          { id: 'media', label: `Media (${mediaItems.length})` },
          { id: 'links', label: `Links (${linkItems.length})` },
          { id: 'docs', label: `Docs (${docItems.length})` },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedIds([]);
              }}
              className={`synq-mld-tab-btn ${isActive ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      <main className="synq-mld-main">
        {loading && localMessages.length === 0 ? (
          <p className="synq-mld-loading">
            Loading from local IndexedDB...
          </p>
        ) : (
          <>
            {activeTab === 'media' && (
              <>
                {mediaByMonth.length === 0 ? (
                  <div className="synq-mld-empty">
                    <p className="synq-mld-empty-title">No media yet</p>
                    <p className="synq-mld-empty-desc">
                      Photos and videos shared in this chat will appear here for 30 days.
                    </p>
                  </div>
                ) : (
                  mediaByMonth.map((group) => (
                    <div key={group.month} className="synq-mld-month-group">
                      <div className="synq-mld-month-label">
                        {group.month}
                      </div>

                      <div className="synq-mld-grid">
                        {group.items.map((item) => {
                          const isSelected = selectedIds.includes(item._id);
                          const onPress = () =>
                            handleItemAction(item._id, () => setLightboxIndex(item.flatIdx));

                          if (item.type === MESSAGE_TYPES.VIDEO) {
                            return (
                              <VideoGridThumbnail
                                key={item._id}
                                item={item}
                                isSelected={isSelected}
                                onPress={onPress}
                                onLongPressStart={() => startLongPress(item._id)}
                                onLongPressEnd={cancelLongPress}
                              />
                            );
                          }

                          return (
                            <div
                              key={item._id}
                              onClick={onPress}
                              onTouchStart={() => startLongPress(item._id)}
                              onTouchEnd={cancelLongPress}
                              onMouseDown={() => startLongPress(item._id)}
                              onMouseUp={cancelLongPress}
                              onMouseLeave={cancelLongPress}
                              className={`synq-mld-grid-cell ${isSelected ? 'selected' : ''}`}
                            >
                              <img
                                src={getSquareThumbnailUrl(item.mediaUrl)}
                                alt={item.content || 'Media thumbnail'}
                                loading="lazy"
                                className={`synq-mld-grid-img ${isSelected ? 'selected' : ''}`}
                              />
                              {isSelected && (
                                <div className="synq-mld-check-badge">
                                  <CheckCircle2 size={20} fill="#FFFFFF" />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {activeTab === 'links' && (
              <>
                {linkItems.length === 0 ? (
                  <div className="synq-mld-empty">
                    <p className="synq-mld-empty-title">No links shared yet</p>
                    <p className="synq-mld-empty-desc">
                      Web links shared in this chat will appear here with page previews.
                    </p>
                  </div>
                ) : (
                  linkItems.map((link) => (
                    <LinkPreviewRow
                      key={link.key}
                      link={link}
                      isSelected={selectedIds.includes(link.messageId)}
                      isBrowserOnline={isBrowserOnline}
                      onLongPressStart={() => startLongPress(link.messageId)}
                      onLongPressEnd={cancelLongPress}
                      onPress={() =>
                        handleItemAction(link.messageId, () =>
                          window.open(link.url, '_blank', 'noopener,noreferrer')
                        )
                      }
                    />
                  ))
                )}
              </>
            )}

            {activeTab === 'docs' && (
              <>
                {docItems.length === 0 ? (
                  <div className="synq-mld-empty">
                    <p className="synq-mld-empty-title">No documents yet</p>
                    <p className="synq-mld-empty-desc">
                      PDFs, documents, and files shared in this chat appear here.
                    </p>
                  </div>
                ) : (
                  docItems.map((doc) => {
                    const isSelected = selectedIds.includes(doc._id);
                    const label =
                      doc.fileName ||
                      doc.content ||
                      (doc.type === MESSAGE_TYPES.AUDIO ? 'Voice Recording' : 'Shared Document');
                    const isAudio = doc.type === MESSAGE_TYPES.AUDIO;

                    return (
                      <div
                        key={doc._id}
                        onTouchStart={() => startLongPress(doc._id)}
                        onTouchEnd={cancelLongPress}
                        onMouseDown={() => startLongPress(doc._id)}
                        onMouseUp={cancelLongPress}
                        onClick={() =>
                          handleItemAction(doc._id, () =>
                            handleSilentDownload(doc.mediaUrl, label)
                          )
                        }
                        className={`synq-mld-row-card ${isSelected ? 'selected' : ''}`}
                      >
                        <div className="synq-mld-doc-icon-box">
                          {isAudio ? (
                            <Music size={22} />
                          ) : label.endsWith('.zip') ? (
                            <FileArchive size={22} />
                          ) : label.endsWith('.xlsx') || label.endsWith('.csv') ? (
                            <FileSpreadsheet size={22} />
                          ) : (
                            <FileText size={22} />
                          )}
                        </div>

                        <div className="synq-mld-row-info">
                          <div className="synq-mld-row-title">{label}</div>
                          <div className="synq-mld-doc-meta">
                            {formatFileSize(doc.fileSize)} • {new Date(doc.createdAt).toLocaleDateString()}
                          </div>
                        </div>

                        {isSelected ? (
                          <CheckCircle2 size={20} color="var(--brand-accent)" />
                        ) : (
                          <Download size={17} color="var(--text-secondary)" />
                        )}
                      </div>
                    );
                  })
                )}
              </>
            )}
          </>
        )}
      </main>

      {activeLightboxItem && (
        <div
          onTouchStart={(e) => {
            pointerStartXRef.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (pointerStartXRef.current === null) return;
            const deltaX = e.changedTouches[0].clientX - pointerStartXRef.current;
            pointerStartXRef.current = null;
            if (deltaX < -50 && lightboxIndex < mediaItems.length - 1) {
              setLightboxIndex((prev) => prev + 1);
            } else if (deltaX > 50 && lightboxIndex > 0) {
              setLightboxIndex((prev) => prev - 1);
            }
          }}
          onMouseDown={(e) => {
            pointerStartXRef.current = e.clientX;
          }}
          onMouseUp={(e) => {
            if (pointerStartXRef.current === null) return;
            const deltaX = e.clientX - pointerStartXRef.current;
            pointerStartXRef.current = null;
            if (deltaX < -60 && lightboxIndex < mediaItems.length - 1) {
              setLightboxIndex((prev) => prev + 1);
            } else if (deltaX > 60 && lightboxIndex > 0) {
              setLightboxIndex((prev) => prev - 1);
            }
          }}
          className="synq-mld-viewer"
        >
          <div className="synq-mld-viewer-topbar">
            <div>
              <div className="synq-mld-viewer-sender">
                {activeLightboxItem.sender?.name || headerTitle}
              </div>
              <div className="synq-mld-viewer-sub">
                {lightboxIndex + 1} / {mediaItems.length} •{' '}
                {new Date(activeLightboxItem.createdAt).toLocaleString()}
              </div>
            </div>

            <div className="synq-mld-viewer-actions">
              <button
                type="button"
                onClick={() =>
                  handleSilentDownload(
                    activeLightboxItem.mediaUrl,
                    `synq-media-${lightboxIndex + 1}`
                  )
                }
                className="synq-mld-viewer-save-btn"
              >
                <Download size={15} /> Save
              </button>

              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close full-screen viewer"
                className="synq-mld-viewer-close-btn"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="synq-mld-viewer-stage">
            {lightboxIndex > 0 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((prev) => prev - 1)}
                aria-label="Previous media"
                className="synq-mld-viewer-nav prev"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            {activeLightboxItem.type === MESSAGE_TYPES.IMAGE ? (
              <img
                src={activeLightboxItem.mediaUrl}
                alt="Full preview"
                draggable={false}
                className="synq-mld-viewer-media"
              />
            ) : (
              <video
                src={activeLightboxItem.mediaUrl}
                controls
                autoPlay
                className="synq-mld-viewer-media video"
              />
            )}

            {lightboxIndex < mediaItems.length - 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((prev) => prev + 1)}
                aria-label="Next media"
                className="synq-mld-viewer-nav next"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>
        </div>
      )}

      <Modal
        isOpen={showForwardModal}
        onClose={() => setShowForwardModal(false)}
        title={`Forward ${selectedIds.length} item(s) to...`}
      >
        <div className="synq-forward-list">
          {allChats.map((chat) => {
            const p = !chat.isGroup ? chat.participants?.find((x) => x._id !== user?._id) : null;
            const label = chat.isGroup ? chat.groupName : p?.name || 'User';
            return (
              <div
                key={chat._id}
                onClick={() => handleForwardToChat(chat)}
                className="synq-forward-row"
              >
                <div className="synq-forward-row-left">
                  <ProfilePicture src={chat.isGroup ? chat.groupAvatar : p?.avatar} name={label} size={36} />
                  <span className="synq-forward-row-name">{label}</span>
                </div>
                <Button variant="accent" className="synq-forward-send-btn">
                  Send
                </Button>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>,
    document.body
  );
};

const MediaLinksDocsPage = ({ isOpen, onClose, conversation, onMessagesDeleted }) => {
  if (!isOpen || !conversation?._id) return null;

  return (
    <MediaLinksDocsContent
      key={conversation._id}
      onClose={onClose}
      conversation={conversation}
      onMessagesDeleted={onMessagesDeleted}
    />
  );
};

export default MediaLinksDocsPage;