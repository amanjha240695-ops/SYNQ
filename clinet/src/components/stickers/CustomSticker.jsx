import { useState } from 'react';
import { STICKER_TEMPLATES } from '../../utils/constants';
import { uploadService } from '../../services/uploadService';
import Button from '../common/Button';
import '../../styles/stickers.css';

const CustomSticker = ({ onStickerCreated }) => {
  const [photoFile, setPhotoFile] = useState(null);
  const [template, setTemplate] = useState(STICKER_TEMPLATES[0].id);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!photoFile) {
      setError('Please select a photo first.');
      return;
    }

    try {
      setCreating(true);
      setError('');
      const res = await uploadService.createCustomSticker(photoFile, template);
      if (res.success && res.data?.sticker) {
        setPhotoFile(null);
        onStickerCreated(res.data.sticker);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate custom sticker.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <form onSubmit={handleCreate} className="synq-custom-sticker-form">
      <p className="synq-custom-sticker-hint">
        Upload your photo and choose a Synq frame. Sharp fuses them into a 512x512 sticker.
      </p>

      {error && <div className="auth-error">{error}</div>}

      <input
        type="file"
        accept="image/*"
        onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
        className="auth-input"
      />

      <select
        className="auth-input"
        value={template}
        onChange={(e) => setTemplate(e.target.value)}
      >
        {STICKER_TEMPLATES.map((tpl) => (
          <option key={tpl.id} value={tpl.id}>
            {tpl.label}
          </option>
        ))}
      </select>

      <Button type="submit" variant="accent" disabled={creating}>
        {creating ? 'Generating Sticker...' : 'Create Sticker'}
      </Button>
    </form>
  );
};

export default CustomSticker;