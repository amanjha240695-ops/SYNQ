import React from 'react';
import synqLogo from '../../assets/Synq Chat Sync Logo.png';
import './Loader.css';
// Full-screen or inline loading screen using the Synq brand logo animation
const Loader = ({ fullScreen = true, label = 'Syncing your chats...' }) => {
  return (
    <div
      className={`synq-loader-wrapper ${fullScreen ? 'synq-loader-fullscreen' : 'synq-loader-inline'}`}
      role="status"
      aria-live="polite"
    >
      <div className="synq-loader-stage">
        <span className="synq-loader-ring" aria-hidden="true" />
        <img
          src={synqLogo}
          alt="Synq logo"
          className="synq-loader-logo"
        />
      </div>

      {label ? <p className="synq-loader-text">{label}</p> : null}
    </div>
  );
};

export default Loader;