import { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import '../../styles/admin.css';

const SOURCE_LABELS = {
  random_popup: 'Random Popup',
  share_flow: 'Share Flow',
  download_page: 'Download Section',
  in_app: 'In-App Prompt',
};

const AdminReviewsList = ({ reviews = [] }) => {
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');

  const filteredReviews = useMemo(() => {
    return reviews.filter((item) => {
      const matchesRating =
        ratingFilter === 'all' || Number(item.rating) === Number(ratingFilter);
      const matchesSource =
        sourceFilter === 'all' || item.source === sourceFilter;
      return matchesRating && matchesSource;
    });
  }, [reviews, ratingFilter, sourceFilter]);

  return (
    <div className="synq-admin-panel">
      <div className="synq-admin-panel-header">
        <div>
          <h2 className="synq-admin-panel-title">User Reviews & Enhancement Feedback</h2>
          <p className="synq-admin-panel-desc">
            Reviews collected from random popups, share prompts, and the download section to guide upgrades.
          </p>
        </div>

        <div className="synq-admin-filter-row">
          <select
            className="synq-admin-select"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
          >
            <option value="all">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>

          <select
            className="synq-admin-select"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          >
            <option value="all">All Trigger Sources</option>
            <option value="random_popup">Random Popup</option>
            <option value="share_flow">Share Flow</option>
            <option value="download_page">Download Section</option>
            <option value="in_app">In-App Prompt</option>
          </select>
        </div>
      </div>

      {filteredReviews.length === 0 ? (
        <div className="synq-admin-empty">
          No user reviews match the selected filters yet.
        </div>
      ) : (
        <div className="synq-admin-reviews-list">
          {filteredReviews.map((review, idx) => (
            <div key={review._id || idx} className="synq-admin-review-card">
              <div className="synq-admin-review-top">
                <span className="synq-admin-review-author">
                  {review.user?.name || review.userName || 'Synq User'}
                </span>
                <div className="synq-admin-review-badges">
                  <span className="synq-admin-badge">
                    <Star size={12} /> {review.rating || 5} / 5
                  </span>
                  <span className="synq-admin-badge">
                    {SOURCE_LABELS[review.source] || review.source || 'In-App'}
                  </span>
                  {review.category && (
                    <span className="synq-admin-badge">{review.category}</span>
                  )}
                </div>
              </div>

              <p className="synq-admin-review-comment">{review.comment}</p>

              <div className="synq-admin-review-footer">
                <span>
                  {review.user?.username ? `@${review.user.username}` : 'Verified Session'}
                </span>
                <span>
                  {review.createdAt
                    ? new Date(review.createdAt).toLocaleString()
                    : 'Recent'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminReviewsList;