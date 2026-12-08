import { useEffect, useMemo, useState } from 'react';
import { Archive, ArrowLeft, Search, Users, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { chatService } from '../../services/chatService';
import { formatSidebarTime } from '../../utils/formatDate';
import ProfilePicture from '../profile/ProfilePicture';
import CreateGroupModal from './CreateGroupModal';
import '../../styles/chatList.css';

const ChatList = ({
  conversations = [],
  activeConversation,
  onSelectConversation,
  onConversationCreated,
  viewingArchived = false,
  setViewingArchived,
  keepChatsArchived = true,
  onToggleKeepArchived,
}) => {
  const { user } = useAuth();
  const { onlineUserIds, isBrowserOnline } = useSocket();
  const currentUserId = String(user?._id || user?.id || '');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchState, setSearchState] = useState({ query: '', results: [], loading: false });
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [startingUserId, setStartingUserId] = useState(null);
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  const cleanedSearchQuery = searchQuery.trim().replace(/^@+/, '');
  const isSearchActive = Boolean(cleanedSearchQuery && isBrowserOnline);
  const searchResults =
    isSearchActive && searchState.query === cleanedSearchQuery ? searchState.results : [];
  const searching =
    isSearchActive && (searchState.query !== cleanedSearchQuery || searchState.loading);

  // Separate active chats from archived chats and track existing 1-on-1 partner IDs
  const { activeChats, archivedChats, existingPartnerIds } = useMemo(() => {
    const active = [];
    const archived = [];
    const partnerIds = new Set();

    conversations.forEach((conv) => {
      if (!conv.isGroup) {
        const partner = conv.participants?.find(
          (p) => String(typeof p === 'object' ? p._id || p.id : p) !== currentUserId
        );
        const pId = String(typeof partner === 'object' ? partner?._id || partner?.id || '' : partner || '');
        if (pId) partnerIds.add(pId);
      }

      const isArch = (conv.archivedBy || []).some(
        (entry) => String(typeof entry === 'object' ? entry._id : entry) === currentUserId
      );
      if (isArch) {
        archived.push(conv);
      } else {
        active.push(conv);
      }
    });

    return { activeChats: active, archivedChats: archived, existingPartnerIds: partnerIds };
  }, [conversations, currentUserId]);

  // Filter out users who already have an existing conversation so nobody appears twice
  const filteredSuggestedUsers = useMemo(() => {
    return suggestedUsers.filter((person) => {
      const pId = String(person._id || person.id || '');
      return pId && pId !== currentUserId && !existingPartnerIds.has(pId);
    });
  }, [suggestedUsers, currentUserId, existingPartnerIds]);

  useEffect(() => {
    if (!isBrowserOnline) return;
    chatService
      .searchUsers('')
      .then((res) => {
        if (res?.success) {
          setSuggestedUsers(res.data?.users || res.users || []);
        }
      })
      .catch(() => {});
  }, [isBrowserOnline]);

  useEffect(() => {
    if (!cleanedSearchQuery || !isBrowserOnline) {
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      if (active) {
        setSearchState((prev) => ({
          query: cleanedSearchQuery,
          results: prev.query === cleanedSearchQuery ? prev.results : [],
          loading: true,
        }));
      }

      try {
        const res = await chatService.searchUsers(cleanedSearchQuery);
        if (active && res?.success) {
          setSearchState({
            query: cleanedSearchQuery,
            results: res.data?.users || res.users || [],
            loading: false,
          });
        }
      } catch (error) {
        console.error('User search failed:', error);
        if (active) {
          setSearchState({
            query: cleanedSearchQuery,
            results: [],
            loading: false,
          });
        }
      }
    }, 280);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cleanedSearchQuery, isBrowserOnline]);

  const handleStartChatWithUser = async (targetUser) => {
    const targetId = String(targetUser?._id || targetUser?.id || '');
    if (!targetId || startingUserId) return;

    // If a conversation already exists in state, open it immediately
    const existingConv = conversations.find(
      (c) =>
        !c.isGroup &&
        c.participants?.some(
          (p) => String(typeof p === 'object' ? p._id || p.id : p) === targetId
        )
    );
    if (existingConv) {
      setSearchQuery('');
      setSearchState({ query: '', results: [], loading: false });
      onSelectConversation?.(existingConv);
      return;
    }

    setStartingUserId(targetId);
    try {
      const res = await chatService.accessOrCreateConversation(targetId);
      const createdConv =
        res?.data?.conversation ||
        res?.conversation ||
        (res?.data?._id ? res.data : null) ||
        (res?._id ? res : null);

      if (createdConv && createdConv._id) {
        // Ensure participants array includes full targetUser object for immediate UI rendering
        const normalizedConv = {
          ...createdConv,
          participants:
            Array.isArray(createdConv.participants) &&
            createdConv.participants.some((p) => typeof p === 'object' && p.name)
              ? createdConv.participants
              : [user, targetUser].filter(Boolean),
        };

        setSearchQuery('');
        setSearchState({ query: '', results: [], loading: false });
        onConversationCreated?.(normalizedConv);
        onSelectConversation?.(normalizedConv);
      } else {
        console.error('Unexpected conversation payload:', res);
      }
    } catch (error) {
      console.error('Could not start conversation:', error);
    } finally {
      setStartingUserId(null);
    }
  };

  const getOtherParticipant = (conversation) => {
    return (
      conversation.participants?.find(
        (p) => String(typeof p === 'object' ? p._id || p.id : p) !== currentUserId
      ) || {}
    );
  };

  const renderConversationRow = (conv, isInsideArchive = false) => {
    const isGroup = Boolean(conv.isGroup);
    const partner = isGroup ? null : getOtherParticipant(conv);
    const displayName = isGroup ? conv.groupName : partner?.name || 'User';
    const displayAvatar = isGroup ? conv.groupAvatar : partner?.avatar;
    const isOnline = !isGroup && onlineUserIds.includes(partner?._id);
    const unread = conv.unreadCounts?.[currentUserId] || 0;
    const isActive = activeConversation?._id === conv._id;

    let previewText = isGroup
      ? `${conv.participants?.length || 0} members`
      : 'Tap to send a message';

    if (conv.lastMessage) {
      const senderPrefix =
        isGroup && conv.lastMessage.sender?.name ? `${conv.lastMessage.sender.name}: ` : '';
      if (conv.lastMessage.type === 'image') previewText = `${senderPrefix}Photo`;
      else if (conv.lastMessage.type === 'video') previewText = `${senderPrefix}Video`;
      else if (conv.lastMessage.type === 'audio') previewText = `${senderPrefix}Voice Note`;
      else if (conv.lastMessage.type === 'file') previewText = `${senderPrefix}Document`;
      else if (conv.lastMessage.type === 'sticker') previewText = `${senderPrefix}Sticker`;
      else if (conv.lastMessage.type === 'call') previewText = conv.lastMessage.content || 'Call';
      else previewText = `${senderPrefix}${conv.lastMessage.content}`;
    }

    return (
      <div
        key={conv._id}
        className={`synq-chat-item ${isActive ? 'active' : ''}`}
        onClick={() => onSelectConversation(conv)}
      >
        <ProfilePicture
          src={displayAvatar}
          name={displayName}
          size={46}
          isOnline={isOnline}
        />
        <div className="synq-chat-meta">
          <div className="synq-chat-top">
            <span className="synq-chat-name synq-chat-name-row">
              {displayName}
              {isGroup && (
                <span className="synq-group-badge">
                  Group
                </span>
              )}
            </span>
            <span className="synq-chat-time">
              {formatSidebarTime(conv.lastMessage?.createdAt || conv.updatedAt)}
            </span>
          </div>
          <div className="synq-chat-bottom">
            <span className="synq-chat-preview">{previewText}</span>
            {unread > 0 && (
              <span
                className={`synq-unread-badge ${isInsideArchive ? 'archived' : ''}`}
              >
                {unread}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside className={`synq-sidebar ${activeConversation ? 'mobile-hidden' : ''}`}>
      <div className="synq-sidebar-header">
        {viewingArchived ? (
          <div className="synq-sidebar-title-row synq-archived-header-row">
            <div className="synq-archived-header-left">
              <button
                type="button"
                className="synq-icon-btn"
                onClick={() => setViewingArchived?.(false)}
                title="Back to Messages"
              >
                <ArrowLeft size={19} />
              </button>
              <h2>Archived ({archivedChats.length})</h2>
            </div>
          </div>
        ) : (
          <>
            <div className="synq-sidebar-title-row">
              <h2>Messages</h2>
              <div className="synq-sidebar-header-actions">
                <button
                  type="button"
                  className="synq-new-group-btn"
                  onClick={() => setShowCreateGroup(true)}
                  title="Create a New Group"
                >
                  <Users size={13} /> New Group
                </button>

                {!isBrowserOnline ? (
                  <span className="synq-offline-pill">Offline Mode</span>
                ) : (
                  user?.username && <span className="synq-user-chip">@{user.username}</span>
                )}
              </div>
            </div>

            <div className="synq-search-box">
              <Search size={16} className="synq-search-icon" />
              <input
                type="text"
                placeholder="Search by @username or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="synq-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="synq-chat-list">
        {viewingArchived ? (
          <>
            <div className="synq-keep-archived-card">
              <div className="synq-keep-archived-info">
                <div className="synq-keep-archived-title">Keep chats archived</div>
                <div className="synq-keep-archived-desc">
                  Stay archived when new messages arrive
                </div>
              </div>
              <input
                type="checkbox"
                className="synq-keep-archived-checkbox"
                checked={keepChatsArchived}
                onChange={(e) => onToggleKeepArchived?.(e.target.checked)}
              />
            </div>

            {archivedChats.length === 0 ? (
              <p className="synq-chatlist-empty-msg">
                No archived chats yet. Open any chat and use the three-dots menu to archive it.
              </p>
            ) : (
              archivedChats.map((conv) => renderConversationRow(conv, true))
            )}
          </>
        ) : searchQuery.trim() ? (
          <>
            <div className="synq-section-label">
              {searching ? 'Searching Synq directory...' : `Search Results (${searchResults.length})`}
            </div>
            {searchResults.length === 0 && !searching ? (
              <p className="synq-chatlist-search-empty">
                No user found matching "{searchQuery}". Ask your friend to register on Synq first!
              </p>
            ) : (
              searchResults.map((person) => {
                const pid = String(person._id || person.id || '');
                const isStarting = startingUserId === pid;
                return (
                  <div
                    key={pid}
                    className={`synq-chat-item clickable ${isStarting ? 'starting' : ''}`}
                    onClick={() => handleStartChatWithUser(person)}
                  >
                    <ProfilePicture
                      src={person.avatar}
                      name={person.name}
                      size={46}
                      isOnline={onlineUserIds.includes(pid)}
                    />
                    <div className="synq-chat-meta">
                      <div className="synq-chat-name">{person.name}</div>
                      <div className="synq-chat-preview">@{person.username}</div>
                    </div>
                    <button
                      type="button"
                      className="synq-start-chat-pill"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartChatWithUser(person);
                      }}
                    >
                      {isStarting ? 'Opening...' : 'Chat'}
                    </button>
                  </div>
                );
              })
            )}
          </>
        ) : (
          <>
            {/* Mobile-Only WhatsApp-Style Archived Row (Hidden when count === 0) */}
            {archivedChats.length > 0 && (
              <div
                className="synq-chat-item synq-mobile-only-archive-banner"
                onClick={() => setViewingArchived?.(true)}
              >
                <div className="synq-archive-banner-icon">
                  <Archive size={18} />
                </div>
                <div className="synq-chat-meta">
                  <div className="synq-chat-top synq-archive-banner-top">
                    <span className="synq-chat-name">Archived</span>
                    <span className="synq-archive-banner-count">
                      {archivedChats.length}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeChats.length > 0 && (
              <>
                <div className="synq-section-label">Recent Chats</div>
                {activeChats.map((conv) => renderConversationRow(conv, false))}
              </>
            )}

            {filteredSuggestedUsers.length > 0 && (
              <>
                <div className={`synq-section-label ${activeChats.length > 0 ? 'spaced' : ''}`}>
                  Discover People on Synq
                </div>
                {filteredSuggestedUsers.map((person) => {
                  const pid = String(person._id || person.id || '');
                  const isStarting = startingUserId === pid;
                  return (
                    <div
                      key={pid}
                      className={`synq-chat-item clickable ${isStarting ? 'starting' : ''}`}
                      onClick={() => handleStartChatWithUser(person)}
                    >
                      <ProfilePicture
                        src={person.avatar}
                        name={person.name}
                        size={44}
                        isOnline={onlineUserIds.includes(pid)}
                      />
                      <div className="synq-chat-meta">
                        <div className="synq-chat-name">{person.name}</div>
                        <div className="synq-chat-preview">@{person.username}</div>
                      </div>
                      <button
                        type="button"
                        className="synq-start-chat-pill"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartChatWithUser(person);
                        }}
                      >
                        {isStarting ? 'Opening...' : 'Message'}
                      </button>
                    </div>
                  );
                })}
              </>
            )}

            {activeChats.length === 0 && archivedChats.length === 0 && filteredSuggestedUsers.length === 0 && (
              <p className="synq-chatlist-empty-msg">
                No other users registered yet. Create a second account in an Incognito window to test live chat!
              </p>
            )}
          </>
        )}
      </div>

      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        onGroupCreated={(newGroup) => {
          onConversationCreated?.(newGroup);
          onSelectConversation?.(newGroup);
        }}
      />
    </aside>
  );
};

export default ChatList;