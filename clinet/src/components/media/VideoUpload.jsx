import { useRef } from 'react';
import { Video } from 'lucide-react';
import '../../styles/media.css';

const VideoUpload = ({ onFileSelect, disabled = false }) => {
  const inputRef = useRef(null);

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    if (file && onFileSelect) {
      onFileSelect(file);
    }
    e.target.value = '';
  };

  return (
    <>
      <button
        type="button"
        className="synq-icon-btn"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        title="Upload Video"
      >
        <Video size={20} />
      </button>
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={handleChange} />
    </>
  );
};

export default VideoUpload;