import { useEffect, useMemo, useState } from 'react';
import { FileText, Music } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/media.css';

const formatBytes = (bytes) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const MediaPreview = ({ file, type, uploading, progress, errorMessage, onCancel, onSend }) => {
  const [caption, setCaption] = useState('');

  // Derive object URL for preview rendering so state is not set synchronously inside an effect
  const previewUrl = useMemo(() => {
    if (!file) return '';
    return URL.createObjectURL(file);
  }, [file]);

  // Revoke generated object URLs when file changes or component unmounts
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSend(caption);
  };

  const modalTitle =
    type === 'video'
      ? 'Send Video'
      : type === 'file'
      ? 'Send Document'
      : type === 'audio'
      ? 'Send Audio File'
      : 'Send Photo';

  return (
    <Modal isOpen={Boolean(file)} onClose={onCancel} title={modalTitle}>
      <form onSubmit={handleSubmit}>
        {errorMessage && (
          <div className="auth-error synq-media-preview-error">
            {errorMessage}
          </div>
        )}

        <div className="synq-media-preview-stage">
          {type === 'video' ? (
            <video
              src={previewUrl}
              controls
              className="synq-media-preview-player"
            />
          ) : type === 'file' || type === 'audio' ? (
            <div className="synq-media-preview-doc-card">
              <div className="synq-media-preview-doc-icon">
                {type === 'audio' ? <Music size={24} /> : <FileText size={24} />}
              </div>
              <div className="synq-media-preview-doc-info">
                <div className="synq-media-preview-doc-name">
                  {file?.name || 'Document'}
                </div>
                <div className="synq-media-preview-doc-size">
                  {formatBytes(file?.size)}
                </div>
              </div>
            </div>
          ) : (
            <img
              src={previewUrl}
              alt="Preview"
              className="synq-media-preview-player"
            />
          )}
        </div>

        <p className="synq-media-preview-note">
          Note: Shared files and media are stored for 30 days on Synq servers. Recipients can download them anytime.
        </p>

        <input
          type="text"
          className="auth-input synq-media-preview-caption-input"
          placeholder="Add an optional caption or note..."
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          disabled={uploading}
        />

        {uploading && (
          <div className="synq-media-preview-progress-wrap">
            <div className="synq-media-preview-progress-track">
              <div
                className="synq-media-preview-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="synq-media-preview-progress-label">
              Uploading... {progress}%
            </span>
          </div>
        )}

        <div className="synq-media-preview-actions">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={uploading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={uploading}>
            {uploading ? 'Uploading...' : 'Send'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default MediaPreview;