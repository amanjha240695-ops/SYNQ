import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { uploadService } from '../../services/uploadService';
import CustomSticker from './CustomSticker';
import '../../styles/stickers.css';

const DEFAULT_STICKERS = [
  {
    _id: 'def_1',
    name: 'Thumbs Up',
    imageUrl: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f44d.svg',
  },
  {
    _id: 'def_2',
    name: 'Sparkling Heart',
    imageUrl: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f496.svg',
  },
  {
    _id: 'def_3',
    name: 'Party Popper',
    imageUrl: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f389.svg',
  },
  {
    _id: 'def_4',
    name: 'Fire',
    imageUrl: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f525.svg',
  },
];

const StickerPicker = ({ onSelectSticker, onClose }) => {
  const [customStickers, setCustomStickers] = useState([]);
  const [showBuilder, setShowBuilder] = useState(false);

  useEffect(() => {
    uploadService
      .getUserStickers()
      .then((res) => {
        if (res.success) setCustomStickers(res.data.stickers || []);
      })
      .catch(() => {});
  }, []);

  const allStickers = [...customStickers, ...DEFAULT_STICKERS];

  return (
    <div className="synq-sticker-picker-panel">
      <div className="synq-sticker-picker-header">
        <strong className="synq-sticker-picker-title">
          {showBuilder ? 'Create Custom Sticker' : 'Stickers'}
        </strong>
        <div className="synq-sticker-picker-actions">
          <button
            type="button"
            className="synq-btn synq-btn-secondary synq-sticker-toggle-btn"
            onClick={() => setShowBuilder((prev) => !prev)}
          >
            <Plus size={14} /> {showBuilder ? 'Back to Stickers' : 'New Custom Sticker'}
          </button>
          <button type="button" className="synq-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      </div>

      {showBuilder ? (
        <CustomSticker
          onStickerCreated={(newSticker) => {
            setCustomStickers((prev) => [newSticker, ...prev]);
            setShowBuilder(false);
          }}
        />
      ) : (
        <div className="synq-sticker-grid">
          {allStickers.map((stk) => (
            <button
              key={stk._id}
              type="button"
              onClick={() => onSelectSticker(stk.imageUrl)}
              className="synq-sticker-item-btn"
              title={stk.name}
            >
              <img
                src={stk.imageUrl}
                alt={stk.name}
                className="synq-sticker-item-img"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default StickerPicker;