import { X } from 'lucide-react';

const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return (
    <div className="synq-modal-backdrop" onClick={onClose}>
      <div className="synq-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="synq-modal-header">
          <h3 className="synq-modal-title">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="synq-btn synq-btn-ghost"
            style={{ padding: '6px' }}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
};

export default Modal;