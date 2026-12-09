import { Check, UserCheck, X } from 'lucide-react';

const NotificationPanel = ({
  incomingRequests = [],
  onRespondRequest,
  respondingId = null,
}) => {
  if (!incomingRequests.length) {
    return (
      <div className="synq-notification-empty">
        No pending Sync requests right now.
      </div>
    );
  }

  return (
    <div className="synq-notification-list">
      {incomingRequests.map((reqItem) => {
        const reqId = reqItem._id;
        const sender = reqItem.sender || {};
        const isBusy = respondingId === reqId;

        return (
          <div key={reqId} className="synq-notification-card">
            <div className="synq-notification-info">
              <UserCheck size={18} />
              <div>
                <div className="synq-notification-title">
                  <strong>{sender.name || 'User'}</strong> (@{sender.username || 'user'}) wants to sync with you
                </div>
                <div className="synq-notification-sub">
                  Accept to unlock chat and calls, or decline to keep them locked.
                </div>
              </div>
            </div>

            <div className="synq-notification-actions">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRespondRequest?.(reqId, 'accept')}
                className="synq-btn-accept"
              >
                <Check size={14} /> Accept
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRespondRequest?.(reqId, 'decline')}
                className="synq-btn-decline"
              >
                <X size={14} /> Decline
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default NotificationPanel;
