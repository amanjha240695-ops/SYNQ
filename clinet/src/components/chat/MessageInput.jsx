import { useRef, useState } from 'react';
import EmojiPicker from 'emoji-picker-react';
import { Clock, Image, Lock, Paperclip, Send, Smile, Sticker, Video } from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import { useTheme } from '../../context/ThemeContext';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/message.css';

const MessageInput = ({
  onSendText,
  onSelectMediaFile,
  onOpenStickerPicker,
  onOpenTimeCapsule,
  onTypingChange,
  isSyncLocked = false,
  syncLockMessage = 'Send a "Sync with me" request and wait for acceptance to unlock chat.',
}) => {
  const { isBrowserOnline } = useSocket();
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [offlineMediaModal, setOfflineMediaModal] = useState(false);

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const docInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const handleTextChange = (e) => {
    if (isSyncLocked) return;
    setText(e.target.value);

    if (onTypingChange) {
      onTypingChange(true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        onTypingChange(false);
      }, 1500);
    }
  };

  const handleEmojiClick = (emojiData) => {
    if (isSyncLocked) return;
    setText((prev) => prev + emojiData.emoji);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSyncLocked) return;
    if (!text.trim()) return;
    onSendText(text.trim());
    setText('');
    setShowEmojis(false);
    if (onTypingChange) onTypingChange(false);
  };

  const handleMediaTrigger = (type) => {
    if (isSyncLocked) return;
    if (!isBrowserOnline) {
      setOfflineMediaModal(true);
      return;
    }
    if (type === 'image') imageInputRef.current?.click();
    if (type === 'video') videoInputRef.current?.click();
    if (type === 'file') docInputRef.current?.click();
  };

  const handleFileChosen = (e, mediaType) => {
    if (isSyncLocked) return;
    const file = e.target.files?.[0];
    if (file) {
      const resolvedType =
        mediaType === 'file' && file.type?.startsWith('audio/') ? 'audio' : mediaType;
      onSelectMediaFile(file, resolvedType);
    }
    e.target.value = '';
  };

  if (isSyncLocked) {
    return (
      <div className="synq-composer-wrap">
        <div className="synq-sync-lock-bar">
          <Lock size={16} />
          <span>{syncLockMessage}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="synq-composer-wrap">
      {showEmojis && (
        <div className="synq-emoji-picker-popover">
          <EmojiPicker
            theme={theme === 'dark' ? 'dark' : 'light'}
            onEmojiClick={handleEmojiClick}
            width={320}
            height={360}
            searchPlaceholder="Search emojis..."
            lazyLoadEmojis={true}
          />
        </div>
      )}

      <form className="synq-composer-bar" onSubmit={handleSubmit}>
        <button
          type="button"
          className="synq-icon-btn"
          onClick={() => setShowEmojis((prev) => !prev)}
          title="Emojis"
        >
          <Smile size={20} color={showEmojis ? 'var(--brand-accent)' : undefined} />
        </button>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={onOpenStickerPicker}
          title="Stickers & Custom Stickers"
        >
          <Sticker size={20} />
        </button>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={() => handleMediaTrigger('image')}
          title="Share Photo"
        >
          <Image size={20} />
        </button>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={() => handleMediaTrigger('video')}
          title="Share Video"
        >
          <Video size={20} />
        </button>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={() => handleMediaTrigger('file')}
          title="Share Document or Audio File"
        >
          <Paperclip size={20} />
        </button>

        <button
          type="button"
          className="synq-icon-btn"
          onClick={onOpenTimeCapsule}
          title="Schedule Time Capsule Message"
        >
          <Clock size={20} />
        </button>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => handleFileChosen(e, 'image')}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => handleFileChosen(e, 'video')}
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.rar,audio/*"
          hidden
          onChange={(e) => handleFileChosen(e, 'file')}
        />

        <input
          type="text"
          className="synq-composer-input"
          placeholder={isBrowserOnline ? 'Write a message...' : 'Offline — messages will auto-sync...'}
          value={text}
          onChange={handleTextChange}
        />

        <button type="submit" className="synq-send-btn" aria-label="Send message">
          <Send size={17} />
        </button>
      </form>

      <Modal
        isOpen={offlineMediaModal}
        onClose={() => setOfflineMediaModal(false)}
        title="Internet Connection Required"
      >
        <p className="synq-offline-media-text">
          You are currently offline. Please connect to the internet first to upload and share media or documents.
        </p>
        <div className="synq-offline-media-actions">
          <Button variant="primary" onClick={() => setOfflineMediaModal(false)}>
            Understood
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default MessageInput;
