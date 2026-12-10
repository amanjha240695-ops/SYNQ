import { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Ban,
  FolderOpen,
  MoreVertical,
  Phone,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useSocket } from '../../hooks/useSocket';
import ProfilePicture from '../profile/ProfilePicture';
import '../../styles/chatHeader.css';

// Render conversation header with compact mobile mood badge, call controls, and chat menu
const ChatHeader = ({
  conversation,
  partner,
  isTyping = false,
  detectedMoodLabel = 'Calm',
  isArchived = false,
  isBlocked = false,
  onToggleArchive,
  onToggleBlock,
  onBackMobile,
  onStartCall,
  onOpenCreateGroup,
  onOpenMediaLinksDocs,
  onOpenGroupInfo,
}) => {
  const { onlineUserIds } = useSocket();
  const { autoMoodEnabled, toggleAutoMood } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const isGroup = Boolean(conversation?.isGroup);

  if (!conversation && !partner) return null;

  const isOnline = !isGroup && partner?._id ? onlineUserIds.includes(partner._id) : false;
  const displayName = isGroup ? conversation.groupName : partner?.name || 'User';
  const displayAvatar = isGroup ? conversation.groupAvatar : partner?.avatar;
  const moodBadgeText = autoMoodEnabled ? detectedMoodLabel : 'Off';

  return (
    <header className="synq-chat-header">
      <div className="synq-header-user">
        <button
          type="button"
          className="synq-icon-btn"
          onClick={onBackMobile}
          aria-label="Back to chats"
        >
          <ArrowLeft size={20} />
        </button>

        <div
          className="synq-header-profile-trigger"
          onClick={() => (isGroup ? onOpenGroupInfo?.() : onOpenMediaLinksDocs?.())}
        >
          <ProfilePicture src={displayAvatar} name={displayName} size={40} isOnline={isOnline} />

          <div className="synq-header-info">
            <div className="synq-header-name">{displayName}</div>
            <div className={`synq-header-subtext ${isTyping ? 'typing' : ''}`}>
              {isGroup
                ? `${conversation.participants?.length || 0} members • Tap for info`
                : isBlocked
                ? 'Blocked contact'
                : isTyping
                ? 'Typing...'
                : isOnline
                ? 'Online'
                : `@${partner?.username || ''}`}
            </div>
          </div>
        </div>
      </div>

      <div className="synq-header-actions synq-header-actions-wrap">
        <button
          type="button"
          className={`synq-mood-pill ${autoMoodEnabled ? 'on' : ''}`}
          onClick={toggleAutoMood}
          title={autoMoodEnabled ? `Mood: ${detectedMoodLabel} (Tap to toggle)` : 'Mood Off (Tap to toggle)'}
          aria-label={`Mood: ${moodBadgeText}`}
        >
          <Sparkles size={13} />
          <span className="synq-mood-label-desktop">
            {autoMoodEnabled ? `Mood: ${detectedMoodLabel}` : 'Mood Off'}
          </span>
          <span className="synq-mood-label-mobile">{moodBadgeText}</span>
        </button>

        {!isGroup && !isBlocked && (
          <>
            <button
              type="button"
              className="synq-icon-btn"
              onClick={() => onStartCall?.('audio')}
              title="Audio Call"
            >
              <Phone size={18} />
            </button>

            <button
              type="button"
              className="synq-icon-btn"
              onClick={() => onStartCall?.('video')}
              title="Video Call"
            >
              <Video size={18} />
            </button>
          </>
        )}

        <button
          type="button"
          className="synq-icon-btn"
          onClick={() => setMenuOpen((prev) => !prev)}
          title="More options"
          aria-label="More options"
        >
          <MoreVertical size={19} />
        </button>

        {menuOpen && (
          <div className="synq-header-menu">
            <button
              type="button"
              className="synq-header-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenMediaLinksDocs?.();
              }}
            >
              <FolderOpen size={16} /> Media, links and docs
            </button>

            {isGroup && (
              <button
                type="button"
                className="synq-header-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenGroupInfo?.();
                }}
              >
                <Users size={16} /> Group Info & Members
              </button>
            )}

            <button
              type="button"
              className="synq-header-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenCreateGroup?.();
              }}
            >
              <UserPlus size={16} /> Create a Group
            </button>

            <button
              type="button"
              className="synq-header-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onToggleArchive?.();
              }}
            >
              <Archive size={16} /> {isArchived ? 'Unarchive Chat' : 'Archive Chat'}
            </button>

            {!isGroup && (
              <button
                type="button"
                className="synq-header-menu-item danger"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleBlock?.();
                }}
              >
                <Ban size={16} /> {isBlocked ? 'Unblock User' : 'Block User'}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

export default ChatHeader;
