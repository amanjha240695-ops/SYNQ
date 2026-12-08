/**
 * Self-contained Occasion Themes for Synq Time Capsules.
 * Add any new occasion theme here without modifying UI components.
 */
export const OCCASION_THEMES = {
  birthday: {
    id: 'birthday',
    label: 'Birthday',
    emoji: '🎂',
    boxEmoji: '🎁',
    openEmoji: '🎉',
    gradient: 'linear-gradient(135deg, #FFF1F2 0%, #FFE4E6 55%, #FEF3C7 100%)',
    border: '#FB7185',
    textColor: '#881337',
    particles: ['🎈', '🎂', '🕯️', '🎊', '🎈'],
    toneFreqs: [523.25, 659.25, 783.99, 1046.5],
  },
  anniversary: {
    id: 'anniversary',
    label: 'Anniversary',
    emoji: '💍',
    boxEmoji: '💝',
    openEmoji: '🥂',
    gradient: 'linear-gradient(135deg, #FDF2F8 0%, #FCE7F3 55%, #FEF3C7 100%)',
    border: '#F472B6',
    textColor: '#831843',
    particles: ['🌸', '🌹', '✨', '🌺', '💐'],
    toneFreqs: [440, 554.37, 659.25, 880],
  },
  valentines: {
    id: 'valentines',
    label: "Valentine's Day",
    emoji: '❤️',
    boxEmoji: '💌',
    openEmoji: '💘',
    gradient: 'linear-gradient(135deg, #FFE4E6 0%, #FECDD3 55%, #FCE7F3 100%)',
    border: '#F43F5E',
    textColor: '#881337',
    particles: ['❤️', '🌹', '💕', '💖', '🌹'],
    toneFreqs: [587.33, 739.99, 880, 1174.66],
  },
  holi: {
    id: 'holi',
    label: 'Holi',
    emoji: '🎨',
    boxEmoji: '🎁',
    openEmoji: '🌈',
    gradient: 'linear-gradient(135deg, #FEF9C3 0%, #FCE7F3 35%, #DBEAFE 70%, #DCFCE7 100%)',
    border: '#EC4899',
    textColor: '#4C1D95',
    particles: ['🟣', '🟡', '🟢', '🔴', '🔵'],
    toneFreqs: [523.25, 587.33, 659.25, 783.99],
  },
  diwali: {
    id: 'diwali',
    label: 'Diwali',
    emoji: '🪔',
    boxEmoji: '🎁',
    openEmoji: '🎆',
    gradient: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 50%, #FFEDD5 100%)',
    border: '#F59E0B',
    textColor: '#78350F',
    particles: ['🪔', '✨', '🎆', '🎇', '🪔'],
    toneFreqs: [493.88, 659.25, 739.99, 987.77],
  },
  chhath: {
    id: 'chhath',
    label: 'Chhath',
    emoji: '🌅',
    boxEmoji: '🧺',
    openEmoji: '☀️',
    gradient: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 50%, #FEF3C7 100%)',
    border: '#EA580C',
    textColor: '#7C2D12',
    particles: ['🌅', '☀️', '🌊', '🪔', '✨'],
    toneFreqs: [392.0, 493.88, 587.33, 783.99],
  },
  eid: {
    id: 'eid',
    label: 'Eid',
    emoji: '🌙',
    boxEmoji: '🎁',
    openEmoji: '✨',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #065F46 60%, #047857 100%)',
    border: '#FBBF24',
    textColor: '#FEF3C7',
    particles: ['🌙', '⭐', '✨', '🕌', '⭐'],
    toneFreqs: [440, 523.25, 659.25, 880],
  },
  bakrid: {
    id: 'bakrid',
    label: 'Bakrid',
    emoji: '🌙',
    boxEmoji: '🎁',
    openEmoji: '🌟',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #047857 60%, #0F766E 100%)',
    border: '#F59E0B',
    textColor: '#FEF9C3',
    particles: ['🌙', '🌟', '✨', '⭐', '🌙'],
    toneFreqs: [440, 523.25, 659.25, 880],
  },
  christmas: {
    id: 'christmas',
    label: 'Christmas',
    emoji: '🎄',
    boxEmoji: '🎁',
    openEmoji: '🎅',
    gradient: 'linear-gradient(135deg, #FEF2F2 0%, #DCFCE7 55%, #FEE2E2 100%)',
    border: '#16A34A',
    textColor: '#14532D',
    particles: ['❄️', '🎄', '⭐', '❄️', '🔔'],
    toneFreqs: [659.25, 659.25, 659.25, 523.25, 659.25, 783.99],
  },
  newyear: {
    id: 'newyear',
    label: 'New Year',
    emoji: '🎆',
    boxEmoji: '🎁',
    openEmoji: '🥂',
    gradient: 'linear-gradient(135deg, #1E3A8A 0%, #172554 60%, #1E1B4B 100%)',
    border: '#FBBF24',
    textColor: '#FEF3C7',
    particles: ['🎆', '✨', '🥂', '🎊', '⭐'],
    toneFreqs: [523.25, 659.25, 783.99, 1046.5],
  },
  other: {
    id: 'other',
    label: 'Other',
    emoji: '✨',
    boxEmoji: '🎁',
    openEmoji: '💌',
    gradient: 'linear-gradient(135deg, #F0FDFA 0%, #CCFBF1 55%, #E0F2FE 100%)',
    border: '#14B8A6',
    textColor: '#134E4A',
    particles: ['💜', '🩵', '💛', '✨', '🤍'],
    toneFreqs: [523.25, 659.25, 783.99],
  },
};

export const OCCASION_LIST = Object.values(OCCASION_THEMES);

/**
 * Play a gentle theme melody only if the user explicitly unmutes capsule audio.
 * Sound is OFF by default.
 */
export const playOccasionMelody = (occasionKey = 'other') => {
  try {
    const theme = OCCASION_THEMES[occasionKey] || OCCASION_THEMES.other;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    theme.toneFreqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.linearRampToValueAtTime(0.08, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.48);
    });
  } catch {
    // Ignore audio restriction errors
  }
};