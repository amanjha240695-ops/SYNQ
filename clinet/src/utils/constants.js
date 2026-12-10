export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';
export const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '';

export const MESSAGE_TYPES = {
  TEXT: 'text',
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  FILE: 'file',
  STICKER: 'sticker',
  TIME_CAPSULE: 'time_capsule',
  CALL: 'call',
};

export const STICKER_TEMPLATES = [
  { id: 'heart_frame', label: 'Synq Love ❤' },
  { id: 'cool_vibes', label: 'Cool Vibes 😎' },
  { id: 'party_time', label: 'Celebrate 🎉' },
  { id: 'synq_badge', label: 'Synq Original ✨' },
];

export const MOOD_THEMES = {
  neutral: {
    label: 'Default',
    background: 'transparent',
    accent: '#14B8A6',
  },
  love: {
    label: 'Warm Love',
    background: 'rgba(244, 63, 94, 0.08)',
    accent: '#E11D48',
  },
  anger: {
    label: 'Intense',
    background: 'rgba(220, 38, 38, 0.09)',
    accent: '#DC2626',
  },
  happy: {
    label: 'Cheerful',
    background: 'rgba(20, 184, 166, 0.1)',
    accent: '#0D9488',
  },
  sad: {
    label: 'Calm Support',
    background: 'rgba(59, 130, 246, 0.08)',
    accent: '#2563EB',
  },
};

// TURN credentials come from environment variables so they stay out of the source code
const TURN_USERNAME = import.meta.env.VITE_TURN_USERNAME || '';
const TURN_CREDENTIAL = import.meta.env.VITE_TURN_CREDENTIAL || '';
// Host name shown in your Metered dashboard; change it via env if yours is different
const TURN_HOST = import.meta.env.VITE_TURN_HOST || 'standard.relay.metered.ca';

// STUN servers help find public addresses; the TURN relay is what makes calls work across
// different networks (mobile data <-> Wi-Fi, strict routers, carrier NAT)
const buildIceServers = () => {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  // Only add the TURN relay when credentials exist, so the app still works without them
  if (TURN_USERNAME && TURN_CREDENTIAL) {
    servers.push({
      urls: [
        `turn:${TURN_HOST}:80`,
        `turn:${TURN_HOST}:80?transport=tcp`,
        `turn:${TURN_HOST}:443`,
        `turns:${TURN_HOST}:443?transport=tcp`,
      ],
      username: TURN_USERNAME,
      credential: TURN_CREDENTIAL,
    });
  }

  return servers;
};

export const ICE_SERVERS = {
  iceServers: buildIceServers(),
};
