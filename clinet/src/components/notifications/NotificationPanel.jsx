import { Bell } from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import Modal from '../common/Modal';
import Button from '../common/Button';
import '../../styles/profile.css';

const NotificationPanel = ({ isOpen, onClose }) => {
  const { notifications, clearNotifications } = useSocket();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Notifications">
      {notifications.length === 0 ? (
        <div className="synq-notif-modal-empty">
          <Bell size={28} className="synq-empty-state-icon" />
          <p className="synq-notif-modal-empty-text">No new notifications right now.</p>
        </div>
      ) : (
        <div className="synq-notif-modal-list">
          {notifications.map((item) => (
            <div key={item.id} className="synq-notif-modal-card">
              <div className="synq-notif-modal-title">{item.title}</div>
              <div className="synq-notif-modal-body">{item.body}</div>
            </div>
          ))}
          <Button variant="secondary" onClick={clearNotifications}>
            Clear All
          </Button>
        </div>
      )}
    </Modal>
  );
};

export default NotificationPanel;