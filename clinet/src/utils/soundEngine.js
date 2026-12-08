/**
 * Synq Audio Engine
 * Unlocks both message and ringtone audio elements on the user's first interaction
 * so incoming calls and messages play reliably without browser autoplay blocks.
 */

let ringtoneAudio = null;
let messageAudio = null;
let audioUnlocked = false;

if (typeof window !== 'undefined') {
  const unlockAllAudio = () => {
    if (audioUnlocked) return;
    audioUnlocked = true;

    try {
      messageAudio = new Audio('/sounds/message.mp3');
      messageAudio.volume = 0;
      messageAudio
        .play()
        .then(() => {
          messageAudio.pause();
          messageAudio.currentTime = 0;
          messageAudio.volume = 0.8;
        })
        .catch(() => {});

      ringtoneAudio = new Audio('/sounds/ringtone.mp3');
      ringtoneAudio.loop = true;
      ringtoneAudio.volume = 0;
      ringtoneAudio
        .play()
        .then(() => {
          ringtoneAudio.pause();
          ringtoneAudio.currentTime = 0;
          ringtoneAudio.volume = 0.9;
        })
        .catch(() => {});
    } catch {
      // Ignore unlock errors
    }

    window.removeEventListener('click', unlockAllAudio);
    window.removeEventListener('keydown', unlockAllAudio);
  };

  window.addEventListener('click', unlockAllAudio);
  window.addEventListener('keydown', unlockAllAudio);
}

/**
 * Play the message send/receive alert sound (/sounds/message.mp3).
 */
export const playMessageSendSound = () => {
  try {
    if (!messageAudio) {
      messageAudio = new Audio('/sounds/message.mp3');
    }
    messageAudio.volume = 0.8;
    messageAudio.currentTime = 0;
    messageAudio.play().catch((err) => {
      console.warn('Message sound blocked:', err.message);
    });
  } catch (err) {
    console.error('Message audio error:', err);
  }
};

export const playMessageReceiveSound = () => {
  playMessageSendSound();
};

/**
 * Start looping the incoming call ringtone (/sounds/ringtone.mp3).
 */
export const startIncomingRingtone = () => {
  try {
    if (!ringtoneAudio) {
      ringtoneAudio = new Audio('/sounds/ringtone.mp3');
      ringtoneAudio.loop = true;
    }
    ringtoneAudio.volume = 0.9;
    ringtoneAudio.currentTime = 0;
    ringtoneAudio.play().catch((err) => {
      console.warn('Ringtone blocked until user clicks inside the window:', err.message);
    });
  } catch (err) {
    console.error('Ringtone playback failed:', err);
  }
};

/**
 * Immediately stop and reset the incoming call ringtone.
 */
export const stopIncomingRingtone = () => {
  if (ringtoneAudio) {
    ringtoneAudio.pause();
    ringtoneAudio.currentTime = 0;
  }
};