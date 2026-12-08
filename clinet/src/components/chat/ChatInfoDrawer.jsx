import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  LogOut,
  Play,
  Search,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { chatService } from '../../services/chatService';
import ProfilePicture from '../profile/ProfilePicture';
import Button from '../common/Button';
import '../../styles/chatModals.css';

const ChatInfoDrawerContent = ({ onClose, conversation, onConversationUpdated }) => {
  const { user } = useAuth();
  const isGroup = Boolean(conversation?.isGroup);

  const [activeTab, setActiveTab] = useState(isGroup ? 'members' : 'photos');
  const [assets, setAssets] = useState({ photos: [], videos: [], links: [], files: [] });
  const [loadingAssets, setLoadingAssets] = useState(true);

  // In-app full-screen lightbox state (prevents opening raw Cloudinary URLs in a new browser tab)
  const [lightboxMedia, setLightboxMedia] = useState(null);

  // Group Admin editing state
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(conversation?.groupName || '');
  const [memberSearch, setMemberSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [actionError, setActionError] = useState('');

  const isGroupAdmin =
    isGroup &&
    (conversation?.groupAdmins || []).some(
      (admin) => (typeof admin === 'object' ? admin._id : admin) === user?._id
    );

  useEffect(() => {
    if (!conversation?._id) return;

    let active = true;
    chatService
      .getSharedAssets(conversation._id)
      .then((res) => {
        if (active && res.success) {
          setAssets(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setLoadingAssets(false);
        }
      });

    return () => {
      active = false;
    };
  }, [conversation?._id]);

  // Download media silently via Blob so raw storage URLs are never exposed in browser tabs
  const handleDirectDownload = async (url, suggestedName = 'synq-media') => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = suggestedName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error('Download failed:', err);
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const res = await chatService.renameGroup(conversation._id, { groupName: newName.trim() });
      if (res.success && res.data?.conversation) {
        onConversationUpdated?.(res.data.conversation);
        setIsRenaming(false);
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to rename group.');
    }
  };

  const handleSearchNewMember = async (q) => {
    setMemberSearch(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await chatService.searchUsers(q.trim());
      if (res.success) {
        const existingIds = new Set((conversation.participants || []).map((p) => p._id));
        setSearchResults((res.data.users || []).filter((u) => !existingIds.has(u._id)));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddMember = async (memberId) => {
    try {
      setActionError('');
      const res = await chatService.addGroupMembers(conversation._id, [memberId]);
      if (res.success && res.data?.conversation) {
        onConversationUpdated?.(res.data.conversation);
        setMemberSearch('');
        setSearchResults([]);
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to add member.');
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      setActionError('');
      const res = await chatService.removeGroupMember(conversation._id, memberId);
      if (res.success && res.data?.conversation) {
        onConversationUpdated?.(res.data.conversation);
        if (memberId === user?._id) onClose();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Action failed.');
    }
  };

  const handleToggleAdmin = async (memberId) => {
    try {
      setActionError('');
      const res = await chatService.toggleGroupAdmin(conversation._id, memberId);
      if (res.success && res.data?.conversation) {
        onConversationUpdated?.(res.data.conversation);
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update admin status.');
    }
  };

  const activeLightboxItem =
    lightboxMedia && lightboxMedia.items[lightboxMedia.index]
      ? lightboxMedia.items[lightboxMedia.index]
      : null;

  return (
    <div className="synq-drawer-overlay">
      {/* Full-Window Top Header */}
      <header className="synq-drawer-header">
        <div className="synq-drawer-header-left">
          <button
            type="button"
            className="synq-icon-btn"
            onClick={onClose}
            aria-label="Back to chat"
            title="Back to chat"
          >
            <ArrowLeft size={21} />
          </button>
          <div>
            <h2 className="synq-drawer-title">
              {isGroup ? `${conversation.groupName} • Group Info & Media` : 'Media, Links & Docs'}
            </h2>
            <p className="synq-drawer-subtitle">
              {isGroup
                ? `${conversation.participants?.length || 0} members`
                : 'Shared photos, videos, links, and files in this conversation'}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={onClose}
          title="Close"
        >
          <X size={20} />
        </button>
      </header>

      {/* Main Full-Window Scrollable Container */}
      <div className="synq-drawer-body">
        {actionError && <div className="auth-error synq-drawer-error">{actionError}</div>}

        {/* Group Banner & Admin Rename */}
        {isGroup && (
          <div className="synq-group-banner">
            {isRenaming ? (
              <form onSubmit={handleRenameSubmit} className="synq-group-rename-form">
                <input
                  type="text"
                  className="auth-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={60}
                />
                <Button type="submit" variant="primary">
                  Save
                </Button>
                <Button type="button" variant="secondary" onClick={() => setIsRenaming(false)}>
                  Cancel
                </Button>
              </form>
            ) : (
              <div className="synq-group-banner-row">
                <div>
                  <div className="synq-group-banner-title">{conversation.groupName}</div>
                  {conversation.groupDescription && (
                    <div className="synq-group-banner-desc">
                      {conversation.groupDescription}
                    </div>
                  )}
                  <div className="synq-group-banner-count">
                    {conversation.participants?.length || 0} / 45 members
                  </div>
                </div>
                {isGroupAdmin && (
                  <Button variant="secondary" onClick={() => setIsRenaming(true)}>
                    <Edit3 size={15} /> Rename Group
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="synq-drawer-tabs">
          {isGroup && (
            <Button
              variant={activeTab === 'members' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('members')}
            >
              <Users size={15} /> Members ({conversation.participants?.length || 0})
            </Button>
          )}
          <Button
            variant={activeTab === 'photos' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('photos')}
          >
            <ImageIcon size={15} /> Photos ({assets.photos.length})
          </Button>
          <Button
            variant={activeTab === 'videos' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('videos')}
          >
            <Film size={15} /> Videos ({assets.videos.length})
          </Button>
          <Button
            variant={activeTab === 'links' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('links')}
          >
            <Link2 size={15} /> Links ({assets.links.length})
          </Button>
          <Button
            variant={activeTab === 'files' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('files')}
          >
            <FileText size={15} /> Files & Voice ({assets.files.length})
          </Button>
        </div>

        {/* TAB 1: GROUP MEMBERS & ADMIN CONTROLS */}
        {isGroup && activeTab === 'members' && (
          <div className="synq-members-card">
            {isGroupAdmin && (
              <div className="synq-member-search-section">
                <div className="synq-modal-search-wrap">
                  <Search size={16} className="synq-modal-search-icon" />
                  <input
                    type="text"
                    className="auth-input synq-modal-search-input"
                    placeholder="Add new member by name or @username..."
                    value={memberSearch}
                    onChange={(e) => handleSearchNewMember(e.target.value)}
                  />
                </div>

                {searchResults.length > 0 && (
                  <div className="synq-member-search-results">
                    {searchResults.map((candidate) => (
                      <div key={candidate._id} className="synq-member-candidate-row">
                        <span className="synq-member-candidate-name">
                          {candidate.name} (@{candidate.username})
                        </span>
                        <Button
                          variant="accent"
                          className="synq-member-add-btn"
                          onClick={() => handleAddMember(candidate._id)}
                        >
                          <UserPlus size={14} /> Add
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              {(conversation.participants || []).map((member) => {
                const memberIsAdmin = (conversation.groupAdmins || []).some(
                  (a) => (typeof a === 'object' ? a._id : a) === member._id
                );

                return (
                  <div key={member._id} className="synq-member-row">
                    <div className="synq-member-info">
                      <ProfilePicture src={member.avatar} name={member.name} size={40} />
                      <div>
                        <div className="synq-member-name-line">
                          {member.name} {member._id === user?._id && '(You)'}
                          {memberIsAdmin && (
                            <span className="synq-admin-pill">
                              Admin
                            </span>
                          )}
                        </div>
                        <div className="synq-modal-user-handle">
                          @{member.username}
                        </div>
                      </div>
                    </div>

                    {isGroupAdmin && member._id !== user?._id && (
                      <div className="synq-member-actions">
                        <button
                          type="button"
                          onClick={() => handleToggleAdmin(member._id)}
                          title={memberIsAdmin ? 'Dismiss Admin' : 'Make Group Admin'}
                          className="synq-member-admin-btn"
                        >
                          <Shield size={15} color="var(--brand-primary)" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member._id)}
                          title="Remove from Group"
                          className="synq-member-remove-btn"
                        >
                          <UserMinus size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="synq-leave-group-row">
              <Button
                variant="secondary"
                className="synq-leave-group-btn"
                onClick={() => handleRemoveMember(user._id)}
              >
                <LogOut size={16} /> Leave Group
              </Button>
            </div>
          </div>
        )}

        {/* TAB 2: SHARED PHOTOS */}
        {activeTab === 'photos' && (
          <div>
            {loadingAssets ? (
              <p className="synq-assets-loading">Loading photos...</p>
            ) : assets.photos.length === 0 ? (
              <p className="synq-assets-empty">
                No active photos shared in this chat yet.
              </p>
            ) : (
              <div className="synq-photos-grid">
                {assets.photos.map((item, idx) => (
                  <div
                    key={item._id}
                    onClick={() =>
                      setLightboxMedia({
                        type: 'image',
                        index: idx,
                        items: assets.photos,
                      })
                    }
                    className="synq-photo-tile"
                  >
                    <img
                      src={item.url}
                      alt={item.caption || 'Shared photo'}
                      className="synq-photo-tile-img"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SHARED VIDEOS */}
        {activeTab === 'videos' && (
          <div>
            {assets.videos.length === 0 ? (
              <p className="synq-assets-empty">
                No active videos shared in this chat yet.
              </p>
            ) : (
              <div className="synq-videos-grid">
                {assets.videos.map((item, idx) => (
                  <div
                    key={item._id}
                    onClick={() =>
                      setLightboxMedia({
                        type: 'video',
                        index: idx,
                        items: assets.videos,
                      })
                    }
                    className="synq-video-tile"
                  >
                    <video
                      src={item.url}
                      muted
                      preload="metadata"
                      className="synq-video-tile-thumb"
                    />
                    <div className="synq-video-play-overlay">
                      <div className="synq-video-play-circle">
                        <Play size={20} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SHARED LINKS */}
        {activeTab === 'links' && (
          <div>
            {assets.links.length === 0 ? (
              <p className="synq-assets-empty">
                No links shared in this conversation yet.
              </p>
            ) : (
              assets.links.map((item) => (
                <a
                  key={item._id}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="synq-shared-link-card"
                >
                  <span className="synq-shared-link-text">
                    {item.url}
                  </span>
                  <ExternalLink size={16} />
                </a>
              ))
            )}
          </div>
        )}

        {/* TAB 5: SHARED FILES & VOICE NOTES */}
        {activeTab === 'files' && (
          <div>
            {assets.files.length === 0 ? (
              <p className="synq-assets-empty">
                No documents or voice notes shared yet.
              </p>
            ) : (
              assets.files.map((item) => (
                <div key={item._id} className="synq-shared-file-card">
                  <div className="synq-shared-file-info">
                    <div className="synq-shared-file-name">{item.fileName}</div>
                    <div className="synq-shared-file-meta">
                      Shared by {item.sender?.name || 'Member'}
                    </div>
                    {item.type === 'audio' && (
                      <audio src={item.url} controls className="synq-shared-audio-player" />
                    )}
                  </div>

                  <Button
                    variant="secondary"
                    onClick={() => handleDirectDownload(item.url, item.fileName || 'synq-file')}
                  >
                    <Download size={15} /> Save
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* IN-APP FULLSCREEN LIGHTBOX VIEWER */}
      {activeLightboxItem && (
        <div className="synq-lightbox-overlay">
          {/* Lightbox Top Bar */}
          <div className="synq-lightbox-topbar">
            <div>
              <div className="synq-lightbox-sender">
                {activeLightboxItem.sender?.name || 'Synq Media'}
              </div>
              <div className="synq-lightbox-counter">
                {lightboxMedia.index + 1} of {lightboxMedia.items.length}
              </div>
            </div>

            <div className="synq-lightbox-actions">
              <button
                type="button"
                onClick={() =>
                  handleDirectDownload(
                    activeLightboxItem.url,
                    `synq-${lightboxMedia.type}-${lightboxMedia.index + 1}`
                  )
                }
                className="synq-lightbox-download-btn"
              >
                <Download size={15} /> Download
              </button>

              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="synq-lightbox-close-btn"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Center Media Stage */}
          <div className="synq-lightbox-stage">
            {lightboxMedia.index > 0 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxMedia((prev) => ({ ...prev, index: prev.index - 1 }))
                }
                className="synq-lightbox-nav-btn prev"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            {lightboxMedia.type === 'image' ? (
              <img
                src={activeLightboxItem.url}
                alt={activeLightboxItem.caption || 'Preview'}
                className="synq-lightbox-media"
              />
            ) : (
              <video
                src={activeLightboxItem.url}
                controls
                autoPlay
                className="synq-lightbox-media video"
              />
            )}

            {lightboxMedia.index < lightboxMedia.items.length - 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxMedia((prev) => ({ ...prev, index: prev.index + 1 }))
                }
                className="synq-lightbox-nav-btn next"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {activeLightboxItem.caption && (
            <div className="synq-lightbox-caption">
              {activeLightboxItem.caption}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const ChatInfoDrawer = ({ isOpen, onClose, conversation, onConversationUpdated }) => {
  if (!isOpen || !conversation?._id) return null;

  const drawerKey = `${conversation._id}-${conversation.groupName || ''}`;

  return (
    <ChatInfoDrawerContent
      key={drawerKey}
      onClose={onClose}
      conversation={conversation}
      onConversationUpdated={onConversationUpdated}
    />
  );
};

export default ChatInfoDrawer;