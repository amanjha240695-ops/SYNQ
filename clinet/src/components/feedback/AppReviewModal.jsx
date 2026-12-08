import { useState } from 'react';
import { Star } from 'lucide-react';
import { adminService } from '../../services/adminService';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/admin.css';

const RATING_OPTIONS = [1, 2, 3, 4, 5];

const AppReviewModal = ({
  isOpen,
  onClose,
  triggerSource = 'random_popup',
  onReviewSubmitted,
}) => {
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState('enhancement');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const resetAndClose = () => {
    setError('');
    setSubmitted(false);
    setComment('');
    setRating(5);
    setCategory('enhancement');
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!comment.trim()) {
      setError('Please share your feedback or enhancement idea before submitting.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await adminService.submitAppReview({
        rating,
        category,
        source: triggerSource,
        comment: comment.trim(),
      });

      if (res?.success) {
        setSubmitted(true);
        onReviewSubmitted?.(res.data?.review);
        setTimeout(() => {
          resetAndClose();
        }, 900);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit review right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={resetAndClose} title="Rate & Review Synq">
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && <div className="auth-error">{error}</div>}

        {submitted ? (
          <div className="synq-admin-empty">
            Thank you! Your review has been sent to the Admin Panel for app enhancement.
          </div>
        ) : (
          <>
            <div className="auth-field">
              <label>How would you rate your experience?</label>
              <div className="synq-review-stars-row">
                {RATING_OPTIONS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    className={`synq-review-star-btn ${rating >= value ? 'active' : ''}`}
                  >
                    <Star size={15} /> {value}
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-field">
              <label>What should we focus on?</label>
              <select
                className="auth-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="enhancement">Feature / UI Enhancement</option>
                <option value="performance">Speed & Performance</option>
                <option value="ui_css">Design & Layout (CSS)</option>
                <option value="bug_report">Bug or Issue</option>
                <option value="general">General Feedback</option>
              </select>
            </div>

            <div className="auth-field">
              <label>Your Review / Suggestion</label>
              <textarea
                rows={4}
                maxLength={600}
                className="auth-input"
                placeholder="Tell us what you like or what we should upgrade next..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            <div className="synq-review-modal-actions">
              <Button type="button" variant="secondary" onClick={resetAndClose} disabled={submitting}>
                Later
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Review'}
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
};

export default AppReviewModal;