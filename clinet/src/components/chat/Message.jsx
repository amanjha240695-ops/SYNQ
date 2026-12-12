import { useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatMessageTime } from '../../utils/formatDate';
import { MESSAGE_TYPES } from '../../utils/constants';
import '../../styles/message.css';

// Convert raw byte counts into a compact human-readable file size string
const formatFileSize = (bytes) => {
  if (!bytes || bytes <= 0) return 'Document';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Render an individual chat message bubble, media card, or call history item
const Message = ({ message, isGroup = false, onCallBack, onCancelUpload }) => {
  const { user } = useAuth();
  const [showReceipts, setShowReceipts] = useState(false);

  const senderObj = typeof message.sender === 'object' ? message.sender : null;
  const senderId = String(senderObj?._id || senderObj?.id || message.sender || '');
  const currentUserId = String(user?._id || user?.id || '');
  const isSent = senderId === currentUserId;
  const isUploading = Boolean(message.isUploading);

  const handleSilentDownload = async (e, url, fileName = 'synq-document') => {
    e.stopPropagation();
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
      console.error('File download failed:', err);
    }
  };

  if (message.type === MESSAGE_TYPES.CALL) {
    const callType = message.callInfo?.callType || 'audio';
    const callStatus = message.callInfo?.status || 'completed';
    const isMissedOrDeclined = ['missed', 'declined', 'no_answer'].includes(callStatus);

    let titleText = message.content || 'Call';
    if (!isSent && isMissedOrDeclined) {
      titleText = `Missed ${callType} call`;
    } else if (!isSent && callStatus === 'completed') {
      titleText = `Incoming ${callType} call`;
    } else if (isSent && callStatus === 'completed') {
      titleText = `Outgoing ${callType} call`;
    }

    // Avoid repeating the exact same status text in both the title and subtitle
    const hasDistinctSubText =
      Boolean(message.content) &&
      message.content.trim().toLowerCase() !== titleText.trim().toLowerCase();

    return (
      <div className={`synq-msg-row ${isSent ? 'sent' : 'received'}`}>
        <div className="synq-msg-bubble synq-msg-call-bubble">
          <div className={`synq-msg-call-icon ${isMissedOrDeclined ? 'missed' : ''}`}>
            {isMissedOrDeclined ? (
              <PhoneMissed size={18} />
            ) : callType === 'video' ? (
              <Video size={18} />
            ) : isSent ? (
              <PhoneOutgoing size={18} />
            ) : (
              <PhoneIncoming size={18} />
            )}
          </div>

          <div className="synq-msg-call-info">
            <div className="synq-msg-call-title">{titleText}</div>
            <div className="synq-msg-call-sub">
              {hasDistinctSubText
                ? `${message.content} • ${formatMessageTime(message.createdAt)}`
                : formatMessageTime(message.createdAt)}
            </div>
          </div>

          {onCallBack && (
            <button
              type="button"
              onClick={() => onCallBack(callType)}
              className="synq-msg-callback-btn"
            >
              Call
            </button>
          )}
        </div>
      </div>
    );
  }

  const receipts = message.deliveryReceipts || [];
  const allReadInGroup =
    isGroup && receipts.length > 0 && receipts.every((r) => r.status === 'read');
  const canToggleReceipts = isGroup && isSent && receipts.length > 0;

  const renderCancelUploadOverlay = () => (
    <div className="synq-media-upload-overlay">
      <div className="synq-media-ring-wrap">
        <div className="synq-media-ring" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCancelUpload?.(message.clientTempId);
          }}
          title="Cancel upload"
          aria-label="Cancel upload"
          className="synq-media-cancel-btn"
        >
          <X size={16} />
        </button>
      </div>
      <span className="synq-media-pct">{message.uploadProgress || 0}% • Cancel</span>
    </div>
  );

  return (
    <div className={`synq-msg-row ${isSent ? 'sent' : 'received'}`}>
      <div
        className={`synq-msg-bubble ${canToggleReceipts ? 'clickable' : ''}`}
        onClick={() => canToggleReceipts && setShowReceipts((p) => !p)}
      >
        {isGroup && !isSent && senderObj?.name && (
          <div className="synq-msg-sender-name">
            {senderObj.name}
          </div>
        )}

        {message.type === MESSAGE_TYPES.IMAGE && (
          <>
            {message.isMediaExpired || !message.mediaUrl ? (
              <em className="synq-msg-expired-note">
                This photo expired after 30 days.
              </em>
            ) : (
              <>
                <div className="synq-media-box">
                  <img src={message.mediaUrl} alt="Shared media" className="synq-msg-media" />
                  {isUploading && renderCancelUploadOverlay()}
                </div>
                {message.content && <div className="synq-msg-text">{message.content}</div>}
                {!isUploading && (
                  <div className="synq-expiry-note">Saved for 30 days. Download to keep permanently.</div>
                )}
              </>
            )}
          </>
        )}

        {message.type === MESSAGE_TYPES.VIDEO && (
          <>
            {message.isMediaExpired || !message.mediaUrl ? (
              <em className="synq-msg-expired-note">
                This video expired after 30 days.
              </em>
            ) : (
              <>
                <div className="synq-media-box">
                  <video src={message.mediaUrl} controls={!isUploading} className="synq-msg-media" />
                  {isUploading && renderCancelUploadOverlay()}
                </div>
                {message.content && <div className="synq-msg-text">{message.content}</div>}
                {!isUploading && (
                  <div className="synq-expiry-note">Saved for 30 days. Download to keep permanently.</div>
                )}
              </>
            )}
          </>
        )}

        {message.type === MESSAGE_TYPES.FILE && (
          <>
            {message.isMediaExpired || !message.mediaUrl ? (
              <em className="synq-msg-expired-note">
                This document expired after 30 days.
              </em>
            ) : (
              <div>
                <div className="synq-msg-file-card">
                  <FileText size={22} className="synq-msg-file-icon" />
                  <div className="synq-msg-file-info">
                    <div className="synq-msg-file-name">
                      {message.fileName || 'Document'}
                    </div>
                    <div className="synq-msg-file-size">
                      {isUploading
                        ? `Uploading... ${message.uploadProgress || 0}%`
                        : formatFileSize(message.fileSize)}
                    </div>
                  </div>
                  {isUploading ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCancelUpload?.(message.clientTempId);
                      }}
                      title="Cancel upload"
                      className="synq-msg-file-btn cancel"
                    >
                      <X size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleSilentDownload(e, message.mediaUrl, message.fileName || 'synq-document')
                      }
                      title="Download document"
                      className="synq-msg-file-btn"
                    >
                      <Download size={15} />
                    </button>
                  )}
                </div>
                {message.content && (
                  <div className="synq-msg-text synq-msg-caption-spaced">{message.content}</div>
                )}
              </div>
            )}
          </>
        )}

        {message.type === MESSAGE_TYPES.AUDIO && message.mediaUrl && (
          <div>
            <audio src={message.mediaUrl} controls className="synq-msg-audio-player" />
            {message.content && (
              <div className="synq-msg-text synq-msg-audio-caption">{message.content}</div>
            )}
          </div>
        )}

        {message.type === MESSAGE_TYPES.STICKER && message.mediaUrl && (
          <img src={message.mediaUrl} alt="Sticker" className="synq-msg-sticker" />
        )}

        {(message.type === MESSAGE_TYPES.TEXT || message.type === MESSAGE_TYPES.TIME_CAPSULE) && (
          <div className="synq-msg-text">{message.content}</div>
        )}

        {showReceipts && isGroup && isSent && receipts.length > 0 && (
          <div className="synq-msg-receipts-box">
            {receipts.map((r, i) => (
              <div key={i} className="synq-msg-receipt-row">
                <span>{r.user?.name || 'Member'}</span>
                <span className="synq-msg-receipt-status">{r.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="synq-msg-footer">
        <span>{formatMessageTime(message.createdAt)}</span>
        {isSent && (
          <>
            {isUploading ? (
              <span className="synq-msg-status-inline">
                <Clock size={12} /> Sending...
              </span>
            ) : message.isPending ? (
              <span title="Pending sync (offline)" className="synq-msg-status-inline">
                <Clock size={12} /> Pending
              </span>
            ) : message.status === 'read' || allReadInGroup ? (
              <CheckCheck size={14} color="var(--brand-accent)" />
            ) : (
              <Check size={14} />
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Message;
