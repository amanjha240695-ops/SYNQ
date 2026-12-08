import { useState } from 'react';
import { Image as ImageIcon, Mic, Type } from 'lucide-react';
import { chatService } from '../../services/chatService';
import { uploadService } from '../../services/uploadService';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/timeCapsule.css';

const SharedCapsuleContributeModal = ({ capsuleId, onClose, onContributed }) => {
  const [contribType, setContribType] = useState('text'); // 'text' | 'image' | 'audio'
  const [textContent, setTextContent] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      setSubmitting(true);
      let mediaUrl = '';
      let mediaPublicId = '';

      if (contribType === 'text') {
        if (!textContent.trim()) {
          setError('Please write your message first.');
          setSubmitting(false);
          return;
        }
      } else {
        if (!selectedFile) {
          setError(`Please select a ${contribType === 'image' ? 'photo' : 'voice/audio file'}.`);
          setSubmitting(false);
          return;
        }
        const uploaded = await uploadService.uploadMediaToCloudinary(selectedFile);
        mediaUrl = uploaded.secureUrl;
        mediaPublicId = uploaded.publicId || '';
      }

      const res = await chatService.contributeToSharedCapsule(capsuleId, {
        type: contribType,
        content: textContent.trim(),
        mediaUrl,
        mediaPublicId,
      });

      if (res.success && res.data?.capsule) {
        onContributed(res.data.capsule);
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add your memory.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Add Memory to Shared Time Capsule">
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && <div className="auth-error">{error}</div>}

        <p className="synq-capsule-privacy-note">
          Your contribution stays completely hidden from all other group members until the capsule unlocks!
        </p>

        <div className="synq-capsule-type-row">
          <Button
            type="button"
            variant={contribType === 'text' ? 'primary' : 'secondary'}
            onClick={() => setContribType('text')}
          >
            <Type size={15} /> Message
          </Button>
          <Button
            type="button"
            variant={contribType === 'image' ? 'primary' : 'secondary'}
            onClick={() => setContribType('image')}
          >
            <ImageIcon size={15} /> Photo
          </Button>
          <Button
            type="button"
            variant={contribType === 'audio' ? 'primary' : 'secondary'}
            onClick={() => setContribType('audio')}
          >
            <Mic size={15} /> Voice Note
          </Button>
        </div>

        {contribType !== 'text' && (
          <div className="auth-field">
            <label>{contribType === 'image' ? 'Choose Photo' : 'Choose Voice / Audio File'}</label>
            <input
              type="file"
              accept={contribType === 'image' ? 'image/*' : 'audio/*'}
              className="auth-input"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
          </div>
        )}

        <div className="auth-field">
          <label>{contribType === 'text' ? 'Your Hidden Wish / Memory' : 'Caption (Optional)'}</label>
          <textarea
            rows={3}
            maxLength={1000}
            className="auth-input"
            placeholder="Write something special for when the box opens..."
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
          />
        </div>

        <div className="synq-capsule-modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Adding...' : 'Seal My Memory'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default SharedCapsuleContributeModal;