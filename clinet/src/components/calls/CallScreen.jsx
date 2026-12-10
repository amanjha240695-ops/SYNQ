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
  onStopRingtone,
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
  // Start with any ICE candidates that arrived before this call screen was mounted
  const pendingCandidatesRef = useRef(
    Array.isArray(callState?.earlyCandidates) ? [...callState.earlyCandidates] : []
  );
  const hasLoggedRef = useRef(false);
  const callSecondsRef = useRef(0);
  const isConnectedRef = useRef(false);

  // True once the other side answered (caller) or once we accepted (callee); stops the ring timeout
  const answeredRef = useRef(!callState?.isIncoming ? false : false);

  // Keep the latest call state in a ref so the WebRTC effect does not restart when the parent re-renders
  const callStateRef = useRef(callState);
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Primitive values used as stable effect dependencies
  const targetUserId = callState?.targetUser?._id;
  const callType = callState?.callType;

  useEffect(() => {
    callSecondsRef.current = callSeconds;
  }, [callSeconds]);

  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

  const haltAllRingtone = useCallback(() => {
    stopIncomingRingtone();
    onStopRingtone?.();
  }, [onStopRingtone]);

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
    haltAllRingtone();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    if (peerRef.current) {
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.oniceconnectionstatechange = null;
      peerRef.current.ontrack = null;
      peerRef.current.onicecandidate = null;
      peerRef.current.close();
    }
    peerRef.current = null;
  }, [haltAllRingtone]);

  const handleRingTimeout = useEffectEvent(() => {
    // Ignore the timeout if the call was already answered or connected
    if (isConnectedRef.current || answeredRef.current) return;

    haltAllRingtone();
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
      haltAllRingtone();
    }

    return () => {
      haltAllRingtone();
    };
  }, [callState, hasAccepted, isCallLocked, haltAllRingtone]);

  const onDeclinedEvent = useEffectEvent(() => {
    haltAllRingtone();
    setStatusText('Call Declined');
    recordCallHistory('declined');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 1000);
  });

  const onBlockedEvent = useEffectEvent(({ message } = {}) => {
    haltAllRingtone();
    setStatusText(message || 'Call Unavailable');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 1300);
  });

  const onEndedEvent = useEffectEvent(() => {
    haltAllRingtone();
    setStatusText('Call Ended');
    recordCallHistory(isConnectedRef.current ? 'completed' : 'missed');
    cleanupMedia();
    setTimeout(() => onCloseCall(), 800);
  });

  // Listen for signaling events as soon as the call screen mounts (even while ringing)
  useEffect(() => {
    if (!socket || !targetUserId || isCallLocked) return;

    const handleDeclined = () => onDeclinedEvent();
    const handleBlocked = (payload) => onBlockedEvent(payload);
    const handleEnded = () => onEndedEvent();

    // Queue ICE candidates until the remote description exists, then add them directly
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
  }, [socket, targetUserId, isCallLocked]);

  // Build the peer connection once the call is accepted (callee) or started (caller)
  useEffect(() => {
    if (!socket || !targetUserId || !hasAccepted || isCallLocked) return;

    let isCancelled = false;
    const activeCall = callStateRef.current;

    // Attach the remote stream to both the video and audio elements and force playback for mobile browsers
    const attachRemoteStream = (remoteStream) => {
      if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play?.().catch(() => {});
      }
      if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.play?.().catch(() => {});
      }
    };

    // Mark the call as connected only when the transport is really up
    const markConnected = () => {
      setIsConnected(true);
      setStatusText('Connected');
    };

    const setupWebRTC = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: callType === 'video',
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
          const remoteStream = event.streams[0] || new MediaStream([event.track]);
          attachRemoteStream(remoteStream);
        };

        // Caller side: hold local candidates until the offer has been emitted, so the callee never gets candidates first
        let offerSent = Boolean(activeCall?.isIncoming);
        const queuedLocalCandidates = [];
        const flushLocalCandidates = () => {
          offerSent = true;
          queuedLocalCandidates.splice(0).forEach((candidate) => {
            socket.emit('call:ice-candidate', { to: targetUserId, candidate });
          });
        };

        peer.onicecandidate = (event) => {
          console.log('[call] ice candidate:', event.candidate);
          if (!event.candidate) return;
          if (!offerSent) {
            queuedLocalCandidates.push(event.candidate);
            return;
          }
          socket.emit('call:ice-candidate', {
            to: targetUserId,
            candidate: event.candidate,
          });
        };

        peer.onconnectionstatechange = () => {
          console.info('[call] connection state:', peer.connectionState);
          if (peer.connectionState === 'connected') {
            markConnected();
          } else if (peer.connectionState === 'failed') {
            setStatusText('Connection failed');
          }
        };

        peer.oniceconnectionstatechange = () => {
          console.info('[call] ice state:', peer.iceConnectionState);
          if (['connected', 'completed'].includes(peer.iceConnectionState)) {
            markConnected();
          } else if (peer.iceConnectionState === 'failed') {
            setStatusText('Connection failed');
          }
        };

        if (activeCall?.isIncoming && activeCall.offer) {
          // Callee: apply the caller's offer, flush queued candidates, then answer
          await peer.setRemoteDescription(new RTCSessionDescription(activeCall.offer));

          for (const cand of pendingCandidatesRef.current) {
            await peer.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingCandidatesRef.current = [];

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);

          socket.emit('call:answer', { to: targetUserId, answer });
          setStatusText('Connecting...');
        } else {
          // Caller: create and send the offer
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);

          socket.emit('call:offer', {
            to: targetUserId,
            offer,
            callType,
          });

          // Offer is out, so it is now safe to send the queued candidates
          flushLocalCandidates();
        }
      } catch (error) {
        console.error('WebRTC setup error:', error);
        setStatusText('Microphone/Camera permission denied');

        // Let the other side know the call cannot continue
        socket.emit('call:end', { to: targetUserId });
        setTimeout(() => onCloseCall(), 1500);
      }
    };

    setupWebRTC();

    // Caller: the callee answered, so apply the answer and flush queued candidates
    const handleAccepted = async ({ answer }) => {
      if (peerRef.current && answer) {
        answeredRef.current = true;
        setStatusText('Connecting...');

        await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));

        for (const cand of pendingCandidatesRef.current) {
          await peerRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingCandidatesRef.current = [];
      }
    };

    socket.on('call:accepted', handleAccepted);

    return () => {
      isCancelled = true;
      socket.off('call:accepted', handleAccepted);
      cleanupMedia();
    };
  }, [socket, targetUserId, callType, hasAccepted, cleanupMedia, isCallLocked]);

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
    haltAllRingtone();
    answeredRef.current = true;
    setStatusText('Connecting...');
    setHasAccepted(true);
  };

  const handleDeclineCall = () => {
    haltAllRingtone();
    if (socket && callState?.targetUser?._id) {
      socket.emit('call:decline', { to: callState.targetUser._id });
    }
    cleanupMedia();
    onCloseCall();
  };

  const handleHangup = () => {
    haltAllRingtone();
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

        <ProfilePicture
          src={callState.targetUser?.avatar}
          name={callState.targetUser?.name}
          size={82}
        />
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
  onStopRingtone,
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
      onStopRingtone={onStopRingtone}
      isSyncAccepted={isSyncAccepted}
      syncStatus={syncStatus}
    />
  );
};

export default CallScreen;
