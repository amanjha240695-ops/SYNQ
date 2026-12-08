import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, PlusCircle, RotateCcw, Trash2, Users, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { chatService } from '../../services/chatService';
import { OCCASION_THEMES, playOccasionMelody } from '../../utils/occasionThemes';
import SharedCapsuleContributeModal from './SharedCapsuleContributeModal';
import '../../styles/timeCapsule.css';

const formatFullCountdown = (ms) => {
  if (ms <= 0) return '0d 00h 00m 00s';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
};

const CONFETTI_COLORS = ['#F43F5E', '#14B8A6', '#FBBF24', '#3B82F6', '#A855F7', '#10B981'];

const CapsuleMessage = ({
  capsule,
  onEditCapsule,
  onCancelCapsule,
  onRefreshCapsules,
  onCapsuleUpdated,
}) => {
  const { user } = useAuth();
  const senderId = typeof capsule.sender === 'object' ? capsule.sender?._id : capsule.sender;
  const isSender = senderId === user?._id;
  const isShared = Boolean(capsule.isShared);

  const theme = OCCASION_THEMES[capsule.occasion] || OCCASION_THEMES.other;

  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(new Date(capsule.unlockAt).getTime() - Date.now(), 0)
  );
  const [stage, setStage] = useState(() => {
    const unlockedNow = capsule.isUnlocked || new Date(capsule.unlockAt).getTime() <= Date.now();
    if (!unlockedNow) return 'locked';
    const alreadySeen = isShared
      ? (capsule.seenBy || []).some((id) => id.toString() === user?._id)
      : capsule.hasSeenReveal;
    if (!isSender && !alreadySeen) return 'shaking';
    return 'settled';
  });
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [showContributeModal, setShowContributeModal] = useState(false);
  const hasPlayedOnceRef = useRef(false);

  const confettiItems = useMemo(() => {
    return Array.from({ length: 26 }).map((_, idx) => {
      const angle = (idx / 26) * Math.PI * 2;
      const dist = 70 + (idx % 4) * 30;
      return {
        id: idx,
        dx: `${Math.round(Math.cos(angle) * dist)}px`,
        dy: `${Math.round(Math.sin(angle) * dist)}px`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      };
    });
  }, []);

  const triggerOpeningSequence = useCallback(
    (isReplay = false) => {
      setStage('shaking');
      if (soundEnabled) {
        playOccasionMelody(theme.id);
      }

      setTimeout(() => {
        setStage('floating_text');
      }, 650);

      setTimeout(() => {
        setStage('settled');
        if (!isReplay) {
          chatService.markCapsuleRevealSeen(capsule._id).catch(() => {});
        }
      }, 4200);
    },
    [soundEnabled, theme.id, capsule._id]
  );

  useEffect(() => {
    if (stage === 'shaking' && !hasPlayedOnceRef.current) {
      hasPlayedOnceRef.current = true;
      triggerOpeningSequence(false);
    }
  }, [stage, triggerOpeningSequence]);

  useEffect(() => {
    if (capsule.isUnlocked || remainingMs <= 0) return;

    const interval = setInterval(() => {
      const diff = Math.max(new Date(capsule.unlockAt).getTime() - Date.now(), 0);
      setRemainingMs(diff);

      if (diff === 0) {
        clearInterval(interval);
        if (!capsule.content) {
          onRefreshCapsules?.();
        }
        if (!hasPlayedOnceRef.current) {
          hasPlayedOnceRef.current = true;
          triggerOpeningSequence(false);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [capsule.unlockAt, capsule.isUnlocked, capsule.content, remainingMs, onRefreshCapsules, triggerOpeningSequence]);

  useEffect(() => {
    if (capsule.isUnlocked && capsule.content && stage === 'locked' && !hasPlayedOnceRef.current) {
      hasPlayedOnceRef.current = true;
      triggerOpeningSequence(false);
    }
  }, [capsule.isUnlocked, capsule.content, stage, triggerOpeningSequence]);

  const isLocked = stage === 'locked' && !capsule.isUnlocked && remainingMs > 0;
  const formattedLocalUnlock = new Date(capsule.unlockAt).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const contributions = capsule.contributions || [];
  const uniqueContributorsCount = new Set(
    contributions.map((c) => (typeof c.contributor === 'object' ? c.contributor?._id : c.contributor))
  ).size;

  const rowAlignmentClass = isShared ? 'shared' : isSender ? 'sent' : 'received';

  return (
    <div
      className={`synq-msg-row ${isSender ? 'sent' : 'received'} synq-capsule-msg-row ${rowAlignmentClass}`}
    >
      <div
        className="synq-capsule-bubble"
        style={{
          background: theme.gradient,
          border: `2px solid ${theme.border}`,
          color: theme.textColor,
          margin: isShared ? '12px auto' : isSender ? '12px 0 12px auto' : '12px auto 12px 0',
        }}
      >
        <div className="synq-capsule-bg-particles">
          {theme.particles.map((symbol, idx) => (
            <span
              key={idx}
              className="synq-capsule-ambient-item"
              style={{
                top: `${10 + ((idx * 19) % 72)}%`,
                left: `${8 + ((idx * 23) % 82)}%`,
                animationDelay: `${idx * 0.6}s`,
              }}
            >
              {symbol}
            </span>
          ))}
        </div>

        {(stage === 'shaking' || stage === 'floating_text') && (
          <div className="synq-confetti-burst">
            {confettiItems.map((c) => (
              <span
                key={c.id}
                className="synq-confetti-dot"
                style={{
                  backgroundColor: c.color,
                  '--dx': c.dx,
                  '--dy': c.dy,
                }}
              />
            ))}
          </div>
        )}

        <div className="synq-capsule-header-bar">
          <span className="synq-capsule-occasion-label">
            {theme.emoji} {isShared ? `Shared ${theme.label} Capsule` : `${theme.label} Time Capsule`}
          </span>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? 'Mute Capsule Sound' : 'Enable Capsule Sound'}
            className="synq-capsule-sound-btn"
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
        </div>

        <div
          className={`synq-gift-stage ${
            isLocked ? 'alive' : stage === 'shaking' ? 'shaking' : ''
          }`}
        >
          <div className={`synq-gift-lid ${!isLocked ? 'opened' : ''}`} />
          <div className="synq-gift-body">
            {isLocked ? theme.boxEmoji : theme.openEmoji}
          </div>
        </div>

        {/* LOCKED STATE */}
        {isLocked && (
          <div className="synq-capsule-locked-box">
            <div className="synq-capsule-unlock-date">
              Opens on {formattedLocalUnlock}
            </div>

            <div className="synq-capsule-timer">
              {formatFullCountdown(remainingMs)}
            </div>

            {isShared && (
              <div className="synq-capsule-shared-meta-wrap">
                <div className="synq-capsule-shared-meta">
                  <Users size={14} /> {uniqueContributorsCount} member(s) • {contributions.length} memory item(s) sealed
                </div>
                <div className="synq-capsule-add-memory-wrap">
                  <button
                    type="button"
                    onClick={() => setShowContributeModal(true)}
                    className="synq-capsule-add-memory-btn"
                  >
                    <PlusCircle size={14} /> Add Your Memory
                  </button>
                </div>
              </div>
            )}

            {isSender && !isShared && (
              <>
                <div className="synq-capsule-sealed-note">
                  <strong>Your sealed note:</strong> {capsule.content}
                </div>

                <div className="synq-capsule-sender-actions">
                  <button
                    type="button"
                    onClick={() => onEditCapsule?.(capsule)}
                    className="synq-capsule-edit-btn"
                  >
                    <Edit3 size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelCapsule?.(capsule._id)}
                    className="synq-capsule-cancel-btn"
                  >
                    <Trash2 size={13} /> Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* FLOATING LARGE LETTERING REVEAL STATE */}
        {!isLocked && stage === 'floating_text' && (
          <div className="synq-capsule-floating-hero">
            {capsule.content || 'Group Memories Unlocked!'}
          </div>
        )}

        {/* SETTLED FINAL MESSAGE BUBBLE + ALL SHARED CONTRIBUTIONS */}
        {!isLocked && stage === 'settled' && (
          <div className="synq-capsule-unlocked-box">
            {isShared && contributions.length > 0 ? (
              <div className="synq-capsule-contributions-list">
                {contributions.map((item, index) => (
                  <div
                    key={item._id || index}
                    className="synq-capsule-settled-text synq-capsule-contribution-card"
                  >
                    <div className="synq-capsule-contributor-name">
                      {item.contributor?.name || 'Member'}
                    </div>
                    {item.type === 'image' && item.mediaUrl && (
                      <img
                        src={item.mediaUrl}
                        alt="Memory"
                        className="synq-capsule-contrib-img"
                      />
                    )}
                    {item.type === 'audio' && item.mediaUrl && (
                      <audio src={item.mediaUrl} controls className="synq-capsule-contrib-audio" />
                    )}
                    {item.content && <div>{item.content}</div>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="synq-capsule-settled-text">
                {capsule.content || 'Surprise unlocked!'}
              </div>
            )}

            <div className="synq-capsule-footer-bar">
              <span className="synq-capsule-opened-label">
                Opened • {formattedLocalUnlock}
              </span>
              <button
                type="button"
                onClick={() => triggerOpeningSequence(true)}
                className="synq-capsule-replay-btn"
              >
                <RotateCcw size={12} /> Replay
              </button>
            </div>
          </div>
        )}
      </div>

      {showContributeModal && (
        <SharedCapsuleContributeModal
          capsuleId={capsule._id}
          onClose={() => setShowContributeModal(false)}
          onContributed={(updatedCap) => onCapsuleUpdated?.(updatedCap)}
        />
      )}
    </div>
  );
};

export default CapsuleMessage;