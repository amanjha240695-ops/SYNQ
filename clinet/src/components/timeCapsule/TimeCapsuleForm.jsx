import { useState } from 'react';
import { chatService } from '../../services/chatService';
import { OCCASION_LIST } from '../../utils/occasionThemes';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/timeCapsule.css';

const toLocalDatetimeInput = (isoString) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const TimeCapsuleForm = ({
  conversationId,
  receiverId,
  existingCapsule = null,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(existingCapsule?._id);

  const [occasion, setOccasion] = useState(existingCapsule?.occasion || 'birthday');
  const [content, setContent] = useState(existingCapsule?.content || '');
  const [unlockAt, setUnlockAt] = useState(
    existingCapsule?.unlockAt ? toLocalDatetimeInput(existingCapsule.unlockAt) : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!content.trim() || !unlockAt) {
      setError('Please enter your message and select a future date and time.');
      return;
    }

    if (content.trim().length > 1000) {
      setError('Message must be 1000 characters or fewer.');
      return;
    }

    const chosenDate = new Date(unlockAt);
    if (chosenDate.getTime() <= Date.now()) {
      setError('Unlock date and time must be in the future.');
      return;
    }

    try {
      setSubmitting(true);
      const selectedTheme = OCCASION_LIST.find((o) => o.id === occasion);

      if (isEditing) {
        const res = await chatService.updateTimeCapsule(existingCapsule._id, {
          occasion,
          title: selectedTheme?.label || 'Time Capsule',
          content: content.trim(),
          unlockAt: chosenDate.toISOString(),
        });
        if (res.success && res.data?.capsule) {
          onSaved(res.data.capsule, true);
        }
      } else {
        const res = await chatService.createTimeCapsule({
          conversationId,
          receiverId,
          occasion,
          title: selectedTheme?.label || 'Time Capsule',
          content: content.trim(),
          unlockAt: chosenDate.toISOString(),
        });
        if (res.success && res.data?.capsule) {
          onSaved(res.data.capsule, false);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save time capsule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={isEditing ? 'Edit Sealed Time Capsule' : 'Send a Time Capsule'}
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && <div className="auth-error">{error}</div>}

        <div className="auth-field">
          <label>Occasion Theme</label>
          <select
            className="auth-input"
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
          >
            {OCCASION_LIST.map((item) => (
              <option key={item.id} value={item.id}>
                {item.emoji} {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="auth-field">
          <label>Unlock Date & Time (Your Local Timezone)</label>
          <input
            type="datetime-local"
            className="auth-input"
            value={unlockAt}
            onChange={(e) => setUnlockAt(e.target.value)}
          />
        </div>

        <div className="auth-field">
          <div className="synq-capsule-char-row">
            <label>Hidden Message</label>
            <span className="synq-capsule-char-count">
              {content.length}/1000
            </span>
          </div>
          <textarea
            rows={4}
            maxLength={1000}
            className="auth-input"
            placeholder="Write your message... The receiver cannot open or inspect it until the unlock time."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>

        <div className="synq-capsule-modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : isEditing ? 'Update Capsule' : 'Seal & Send Gift'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default TimeCapsuleForm;