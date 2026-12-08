import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'synq_last_review_prompt_at';
const COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours between automatic popups

const readLastShownTimestamp = () => {
  try {
    return Number(localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
};

// Control random and event-driven review prompts for app enhancement feedback
export const useReviewPrompt = ({ enabled = true, randomDelayMs = 45000 } = {}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [source, setSource] = useState('random_popup');

  const openReviewPrompt = useCallback((triggerSource = 'in_app') => {
    setSource(triggerSource);
    setIsOpen(true);
  }, []);

  const closeReviewPrompt = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const lastShown = readLastShownTimestamp();
    if (Date.now() - lastShown < COOLDOWN_MS) return;

    // Small random probability so the popup feels natural rather than intrusive
    const shouldScheduleRandom = Math.random() < 0.35;
    if (!shouldScheduleRandom) return;

    const timer = setTimeout(() => {
      setSource('random_popup');
      setIsOpen(true);
    }, randomDelayMs);

    return () => clearTimeout(timer);
  }, [enabled, randomDelayMs]);

  return {
    isReviewOpen: isOpen,
    reviewSource: source,
    openReviewPrompt,
    closeReviewPrompt,
  };
};