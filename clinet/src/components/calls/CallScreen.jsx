import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Lock, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import { chatService } from '../../services/chatService';
import { ICE_SERVERS, MESSAGE_TYPES } from '../../utils/constants';
import { startIncomingRingtone, stopIncomingRingtone } from '../../utils/soundEngine';
import ProfilePicture from '../profile/ProfilePicture';
import '../../styles/calls.css';

const RING_TIMEOUT_MS = 45 * 1000; // 45 seconds ringing limit

const formatDuration = (totalSeconds) => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const CallSession = ({
  callState,
  onCloseCall,
  onCallLogged,
  isSyncAccepted = true,
  syncStatus = 'accepted',
}) => {
  const { socket } = useSocket();
  const isCallLocked = !callState?.isGroup && !isSyncAccepted;

  const [hasAccepted, setHasAccepted] = useState(!callState?.isIncoming);
  const [isConnected, setIsConnected] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [statusText, setStatusText] = useState(
    callState?.isIncoming
      ? `Incoming ${callState.callType === 'video' ? 'Video' : 'Audio'} Call...`
      : 'Ringing...'
  );

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const hasLoggedRef = useRef(false);
  const callSecondsRef = useRef(0);
  const isConnectedRef = useRef(false);

  useEffect(() => {
    callSecondsRef.current = callSeconds;
  }, [callSeconds]);

  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

  // Live call duration counter once connected
  useEffect(() => {
    if (!isConnected || isCallLocked) return;
    const interval = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isConnected, isCallLocked]);

  // Persist a permanent call history card inside the conversation
  const recordCallHistory = useCallback(
    async (finalStatus) => {
      if (!callState || callState.isIncoming || hasLoggedRef.current || isCallLocked) return;
      hasLoggedRef.current = true;

      try {
        let convId = callState.conversationId;
        if (!convId && callState.targetUser?._id) {
          const convRes = await chatService.accessOrCreateConversation(callState.targetUser._id);
          convId = convRes.data?.conversation?._id;
        }
        if (!convId || !callState.targetUser?._id) return;

        const labelMap = {
          completed: `${callState.callType === 'video' ? 'Video' : 'Audio'} call • ${formatDuration(callSecondsRef.current)}`,
          declined: `${callState.callType === 'video' ? 'Video' : 'Audio'} call declined`,
          no_answer: `Missed ${callState.callType === 'video' ? 'video' : 'audio'} call`,
          missed: `Missed ${callState.callType === 'video' ? 'video' : 'audio'} call`,
        };

        const res = await chatService.sendMessageApi({
          conversationId: convId,
          receiverId: callState.targetUser._id,
          type: MESSAGE_TYPES.CALL,
          content: labelMap[finalStatus] || 'Call ended',
          callInfo: {
            callType: callState.callType || 'audio',
            status: finalStatus,
            durationSec: callSecondsRef.current,
          },
        });

        if (res.success && res.data?.message) {
          onCallLogged?.(convId, res.data.message);
        }
      } catch (err) {
        console.error('Failed to record call log in chat:', err);
      }
    },
    [callState, onCallLogged, isCallLocked]
  );

  const cleanupMedia = useCallback(() => {
    stopIncomingRingtone();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
  }, []);

  const handleRingTimeout = useEffectEvent(() => {
    setStatusText('No Answer — Call Ended');
    if (socket && callState?.targetUser?._id) {
      socket.emit('call:end', { to: callState.targetUser._id });
    }
    recordCallHistory('no_answer');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 1300);
  });

  // Enforce 45-second ringing timeout if the call is not answered
  useEffect(() => {
    if (!callState || isConnected || isCallLocked) return;

    const ringTimer = setTimeout(() => {
      handleRingTimeout();
    }, RING_TIMEOUT_MS);

    return () => clearTimeout(ringTimer);
  }, [callState, isConnected, isCallLocked]);

  // Play custom ringtone while incoming call is ringing
  useEffect(() => {
    if (isCallLocked) return;
    if (callState?.isIncoming && !hasAccepted) {
      startIncomingRingtone();
    } else {
      stopIncomingRingtone();
    }

    return () => {
      stopIncomingRingtone();
    };
  }, [callState, hasAccepted, isCallLocked]);

  const onDeclinedEvent = useEffectEvent(() => {
    setStatusText('Call Declined');
    recordCallHistory('declined');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 1000);
  });

  const onBlockedEvent = useEffectEvent(({ message } = {}) => {
    setStatusText(message || 'Call Unavailable');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 1300);
  });

  const onEndedEvent = useEffectEvent(() => {
    setStatusText('Call Ended');
    recordCallHistory(isConnectedRef.current ? 'completed' : 'missed');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 800);
  });

  useEffect(() => {
    if (!callState || !socket || isCallLocked) return;

    const handleDeclined = () => onDeclinedEvent();
    const handleBlocked = (payload) => onBlockedEvent(payload);
    const handleEnded = () => onEndedEvent();

    const handleCandidate = async ({ candidate }) => {
      if (!candidate) return;
      if (peerRef.current && peerRef.current.remoteDescription) {
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    socket.on('call:declined', handleDeclined);
    socket.on('call:blocked', handleBlocked);
    socket.on('call:ended', handleEnded);
    socket.on('call:ice-candidate', handleCandidate);

    return () => {
      socket.off('call:declined', handleDeclined);
      socket.off('call:blocked', handleBlocked);
      socket.off('call:ended', handleEnded);
      socket.off('call:ice-candidate', handleCandidate);
    };
  }, [callState, socket, isCallLocked]);

  useEffect(() => {
    if (!callState || !socket || !hasAccepted || isCallLocked) return;

    let isCancelled = false;

    const setupWebRTC = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: callState.callType === 'video',
        });

        if (isCancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.muted = true;
        }

        const peer = new RTCPeerConnection(ICE_SERVERS);
        peerRef.current = peer;

        stream.getTracks().forEach((track) => peer.addTrack(track, stream));

        peer.ontrack = (event) => {
          const remoteStream = event.streams[0];
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
          }
          setIsConnected(true);
          setStatusText('Connected');
        };

        peer.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit('call:ice-candidate', {
              to: callState.targetUser._id,
              candidate: event.candidate,
            });
          }
        };

        if (callState.isIncoming && callState.offer) {
          await peer.setRemoteDescription(new RTCSessionDescription(callState.offer));

          for (const cand of pendingCandidatesRef.current) {
            await peer.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingCandidatesRef.current = [];

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          socket.emit('call:answer', { to: callState.targetUser._id, answer });
          setIsConnected(true);
          setStatusText('Connected');
        } else {
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          socket.emit('call:offer', {
            to: callState.targetUser._id,
            offer,
            callType: callState.callType,
          });
        }
      } catch (error) {
        console.error('WebRTC setup error:', error);
        setStatusText('Microphone/Camera permission denied');
      }
    };

    setupWebRTC();

    const handleAccepted = async ({ answer }) => {
      if (peerRef.current && answer) {
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        for (const cand of pendingCandidatesRef.current) {
          await peerRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingCandidatesRef.current = [];
        setIsConnected(true);
        setStatusText('Connected');
      }
    };

    socket.on('call:accepted', handleAccepted);

    return () => {
      isCancelled = true;
      socket.off('call:accepted', handleAccepted);
      cleanupMedia();
    };
  }, [callState, socket, hasAccepted, cleanupMedia, isCallLocked]);

  if (isCallLocked) {
    return (
      <div className="synq-modal-backdrop synq-call-backdrop">
        <div className="synq-modal-card synq-call-card">
          <Lock size={32} />
          <h3 className="synq-call-name">Calls Locked</h3>
          <p className="synq-call-status">
            {syncStatus === 'declined'
              ? 'Sync request was declined. Calling remains locked.'
              : 'Send a "Sync with me" request and get it accepted to place calls.'}
          </p>
          <button
            type="button"
            className="synq-send-btn synq-call-btn-md synq-call-btn-danger"
            onClick={onCloseCall}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const handleReceiveCall = () => {
    stopIncomingRingtone();
    setStatusText('Connecting...');
    setHasAccepted(true);
  };

  const handleDeclineCall = () => {
    if (socket && callState?.targetUser?._id) {
      socket.emit('call:decline', { to: callState.targetUser._id });
    }
    cleanupMedia();
    onCloseCall();
  };

  const handleHangup = () => {
    if (socket && callState?.targetUser?._id) {
      socket.emit('call:end', { to: callState.targetUser._id });
    }
    recordCallHistory(isConnectedRef.current ? 'completed' : 'missed');
    cleanupMedia();
    onCloseCall();
  };

  const toggleMic = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setMicMuted(!audioTrack.enabled);
    }
  };

  const toggleCam = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setCamOff(!videoTrack.enabled);
    }
  };

  const isRingingIncoming = callState.isIncoming && !hasAccepted;

  return (
    <div className="synq-modal-backdrop synq-call-backdrop">
      <div className="synq-modal-card synq-call-card">
        <audio ref={remoteAudioRef} autoPlay playsInline />

        <ProfilePicture src={callState.targetUser?.avatar} name={callState.targetUser?.name} size={82} />
        <h3 className="synq-call-name">
          {callState.targetUser?.name}
        </h3>
        <p className="synq-call-status">
          {isConnected ? `Connected • ${formatDuration(callSeconds)}` : statusText}
        </p>

        {!isRingingIncoming && callState.callType === 'video' && (
          <div className="synq-call-video-stage">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="synq-call-remote-video"
            />
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="synq-call-local-video"
            />
          </div>
        )}

        {isRingingIncoming ? (
          <div className="synq-call-incoming-actions">
            <div className="synq-call-incoming-item">
              <button
                type="button"
                className="synq-send-btn synq-call-btn-lg synq-call-btn-danger"
                onClick={handleDeclineCall}
                title="Decline Call"
              >
                <PhoneOff size={22} />
              </button>
              <span className="synq-call-incoming-label">Decline</span>
            </div>

            <div className="synq-call-incoming-item">
              <button
                type="button"
                className="synq-send-btn synq-call-btn-lg synq-call-btn-accept"
                onClick={handleReceiveCall}
                title="Receive Call"
              >
                {callState.callType === 'video' ? <Video size={22} /> : <Phone size={22} />}
              </button>
              <span className="synq-call-incoming-label">Receive</span>
            </div>
          </div>
        ) : (
          <div className="synq-call-active-actions">
            <button
              type="button"
              className="synq-send-btn synq-call-btn-md synq-call-btn-neutral"
              onClick={toggleMic}
              title={micMuted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {micMuted ? <MicOff size={19} /> : <Mic size={19} />}
            </button>

            {callState.callType === 'video' && (
              <button
                type="button"
                className="synq-send-btn synq-call-btn-md synq-call-btn-neutral"
                onClick={toggleCam}
                title={camOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {camOff ? <VideoOff size={19} /> : <Video size={19} />}
              </button>
            )}

            <button
              type="button"
              className="synq-send-btn synq-call-btn-md synq-call-btn-danger"
              onClick={handleHangup}
              title="End Call"
            >
              <PhoneOff size={19} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const CallScreen = ({
  callState,
  onCloseCall,
  onCallLogged,
  isSyncAccepted = true,
  syncStatus = 'accepted',
}) => {
  if (!callState) return null;

  const sessionKey = `${callState.targetUser?._id || 'unknown'}-${callState.callType || 'audio'}-${callState.isIncoming ? 'in' : 'out'}`;

  return (
    <CallSession
      key={sessionKey}
      callState={callState}
      onCloseCall={onCloseCall}
      onCallLogged={onCallLogged}
      isSyncAccepted={isSyncAccepted}
      syncStatus={syncStatus}
    />
  );
};

export default CallScreen;
