
/**
 * Synq Audio Engine
 * Handles message sounds and incoming call ringtone independently.
 * Each audio element is unlocked separately to avoid autoplay issues.
 */

let ringtoneAudio = null;
let messageAudio = null;

let ringtoneAudioUnlocked = false;
let messageAudioUnlocked = false;
let ringtoneRequested = false;
let unlockInProgress = false;

const MESSAGE_SOUND_PATH = '/sounds/message.mp3';
const RINGTONE_SOUND_PATH = '/sounds/ringtone.mp3';

const MESSAGE_VOLUME = 0.8;
const RINGTONE_VOLUME = 0.9;

const getMessageAudio = () => {
  if (typeof Audio === 'undefined') return null;

  if (!messageAudio) {
    messageAudio = new Audio(MESSAGE_SOUND_PATH);
    messageAudio.preload = 'auto';
    messageAudio.volume = MESSAGE_VOLUME;
  }

  return messageAudio;
};

const getRingtoneAudio = () => {
  if (typeof Audio === 'undefined') return null;

  if (!ringtoneAudio) {
    ringtoneAudio = new Audio(RINGTONE_SOUND_PATH);
    ringtoneAudio.preload = 'auto';
    ringtoneAudio.loop = true;
    ringtoneAudio.volume = RINGTONE_VOLUME;
  }

  return ringtoneAudio;
};

/**
 * Unlock one audio element using a real user interaction.
 * Message and ringtone audio maintain separate unlock states.
 */
const unlockAudioElement = async (audio, type) => {
  if (!audio) return false;

  const isAlreadyUnlocked =
    type === 'message'
      ? messageAudioUnlocked
      : ringtoneAudioUnlocked;

  if (isAlreadyUnlocked) return true;

  try {
    audio.muted = true;
    audio.volume = 0;

    const playPromise = audio.play();
    await playPromise;

    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;

    if (type === 'message') {
      audio.volume = MESSAGE_VOLUME;
      messageAudioUnlocked = true;
    } else {
      audio.volume = RINGTONE_VOLUME;
      ringtoneAudioUnlocked = true;

      // Resume a ringtone that was requested before audio was unlocked.
      if (ringtoneRequested) {
        startIncomingRingtone();
      }
    }

    return true;
  } catch (error) {
    audio.muted = false;

    audio.volume =
      type === 'message'
        ? MESSAGE_VOLUME
        : RINGTONE_VOLUME;

    return false;
  }
};

/**
 * Retry unlocking audio on subsequent user interactions
 * until both audio elements are unlocked.
 */
const unlockAllAudio = async () => {
  if (unlockInProgress) return;

  if (messageAudioUnlocked && ringtoneAudioUnlocked) {
    removeUnlockListeners();
    return;
  }

  unlockInProgress = true;

  try {
    const message = getMessageAudio();
    const ringtone = getRingtoneAudio();

    const results = await Promise.allSettled([
      messageAudioUnlocked
        ? Promise.resolve(true)
        : unlockAudioElement(message, 'message'),

      ringtoneAudioUnlocked
        ? Promise.resolve(true)
        : unlockAudioElement(ringtone, 'ringtone'),
    ]);

    const messageResult = results[0];
    const ringtoneResult = results[1];

    if (messageResult.status === 'rejected') {
      console.warn('Message audio unlock failed:', messageResult.reason);
    }

    if (ringtoneResult.status === 'rejected') {
      console.warn('Ringtone audio unlock failed:', ringtoneResult.reason);
    }

    // Remove listeners only when both audio elements are unlocked.
    if (messageAudioUnlocked && ringtoneAudioUnlocked) {
      removeUnlockListeners();
    }
  } finally {
    unlockInProgress = false;
  }
};

const removeUnlockListeners = () => {
  if (typeof window === 'undefined') return;

  window.removeEventListener('pointerdown', unlockAllAudio);
  window.removeEventListener('touchstart', unlockAllAudio);
  window.removeEventListener('click', unlockAllAudio);
  window.removeEventListener('keydown', unlockAllAudio);
};

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlockAllAudio);
  window.addEventListener('touchstart', unlockAllAudio);
  window.addEventListener('click', unlockAllAudio);
  window.addEventListener('keydown', unlockAllAudio);
}

/**
 * Play the message send/receive alert sound.
 */
export const playMessageSendSound = () => {
  try {
    const audio = getMessageAudio();

    if (!audio) return;

    audio.volume = MESSAGE_VOLUME;
    audio.muted = false;
    audio.currentTime = 0;

    audio.play()
      .then(() => {
        messageAudioUnlocked = true;

        if (ringtoneAudioUnlocked) {
          removeUnlockListeners();
        }
      })
      .catch((error) => {
        console.warn('Message sound blocked:', error.message);
      });
  } catch (error) {
    console.error('Message audio error:', error);
  }
};

/**
 * Play the incoming message alert sound.
 */
export const playMessageReceiveSound = () => {
  playMessageSendSound();
};

/**
 * Start looping the incoming call ringtone.
 */
export const startIncomingRingtone = () => {
  try {
    ringtoneRequested = true;

    const audio = getRingtoneAudio();

    if (!audio) return;

    audio.loop = true;
    audio.muted = false;
    audio.volume = RINGTONE_VOLUME;

    // Avoid restarting an already-playing ringtone.
    if (!audio.paused && !audio.ended) return;

    audio.currentTime = 0;

    audio.play()
      .then(() => {
        ringtoneAudioUnlocked = true;

        // A stop request may have arrived while play() was pending.
        if (!ringtoneRequested) {
          audio.pause();
          audio.currentTime = 0;
          return;
        }

        if (messageAudioUnlocked) {
          removeUnlockListeners();
        }
      })
      .catch((error) => {
        console.warn(
          'Ringtone blocked until the next user interaction:',
          error.message
        );
      });
  } catch (error) {
    console.error('Ringtone playback failed:', error);
  }
};

/**
 * Immediately stop and reset the incoming call ringtone.
 */
export const stopIncomingRingtone = () => {
  ringtoneRequested = false;

  if (!ringtoneAudio) return;

  ringtoneAudio.pause();

  try {
    ringtoneAudio.currentTime = 0;
  } catch {
    // Ignore reset errors if the audio metadata is not ready.
  }
};
