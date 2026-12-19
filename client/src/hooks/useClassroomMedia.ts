import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteParticipant, type RemoteTrackPublication } from 'livekit-client';
import type { Socket } from 'socket.io-client';
import { api } from '../lib/api';
import { useWebRTC } from './useWebRTC';

/**
 * Dual-mode classroom media hook:
 * - In production (LiveKit SFU configured): teacher publishes ONE stream to LiveKit SFU,
 *   which fans out smoothly to 30–100+ students with adaptiveStream & dynacast.
 * - In local dev (no LiveKit): falls back seamlessly to built-in P2P WebRTC.
 */
export function useClassroomMedia({
  meetingId,
  socket,
  selfSocketId,
  isAdmin,
  onMediaError,
}: {
  meetingId: string;
  socket: Socket | null;
  selfSocketId: string;
  isAdmin: boolean;
  onMediaError: (message: string) => void;
}) {
  const [mode, setMode] = useState<'loading' | 'livekit' | 'p2p'>('loading');

  // LiveKit state
  const roomRef = useRef<Room | null>(null);
  const wantMicRef = useRef(false);
  const wantCamRef = useRef(false);
  const socketRef = useRef<Socket | null>(socket);
  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);
  const [mediaReconnecting, setMediaReconnecting] = useState(false);
  const [lkMicOn, setLkMicOn] = useState(false);
  const [lkCamOn, setLkCamOn] = useState(false);
  const [lkScreenSharing, setLkScreenSharing] = useState(false);
  const [lkLocalCam, setLkLocalCam] = useState<MediaStream | null>(null);
  const [lkLocalScreen, setLkLocalScreen] = useState<MediaStream | null>(null);
  const [lkRemoteCams, setLkRemoteCams] = useState<Map<string, MediaStream>>(() => new Map());
  const [lkRemoteScreen, setLkRemoteScreen] = useState<{
    identity: string;
    name: string;
    stream: MediaStream;
  } | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);

  // Fallback P2P hook (stays idle when mode === 'livekit')
  const p2p = useWebRTC({
    socket: mode === 'p2p' ? socket : null,
    selfSocketId,
    isAdmin,
    onMediaError,
  });

  const emitMediaState = useCallback(
    (next: { micOn?: boolean; camOn?: boolean; screenSharing?: boolean }) => {
      socket?.emit('rtc:media-state', next);
    },
    [socket]
  );

  // Discover media mode & connect to LiveKit if enabled (with resilient auto-reconnect)
  useEffect(() => {
    let active = true;
    let lkRoom: Room | null = null;
    let retryTimer: number | null = null;
    let retryAttempt = 0;
    let connecting = false;

    // Hidden container to play subscribed remote audio tracks reliably
    const audioBox = document.createElement('div');
    audioBox.style.display = 'none';
    document.body.appendChild(audioBox);
    audioContainerRef.current = audioBox;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const connectLiveKit = async (isReconnect = false) => {
      if (!active || connecting) return;
      connecting = true;
      try {
        const res = await api.getRtcToken(meetingId);
        if (!active) return;
        if (res.mode === 'p2p') {
          setMode('p2p');
          setMediaReconnecting(false);
          return;
        }

        setMode('livekit');
        if (lkRoom) {
          try {
            lkRoom.removeAllListeners();
            await lkRoom.disconnect();
          } catch {
            // ignore stale disconnect errors
          }
          lkRoom = null;
          roomRef.current = null;
        }
        // Reset stale remote DOM audio elements before attaching fresh tracks
        audioBox.innerHTML = '';

        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
          videoCaptureDefaults: {
            resolution: { width: 1280, height: 720, frameRate: 24 },
          },
          audioCaptureDefaults: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          publishDefaults: {
            simulcast: true,
            degradationPreference: 'maintain-resolution',
            screenShareEncoding: {
              maxBitrate: 3_000_000,
              maxFramerate: 24,
            },
            videoEncoding: {
              maxBitrate: 1_200_000,
              maxFramerate: 24,
            },
          },
        });
        lkRoom = room;
        roomRef.current = room;

        const updateRemoteCameraStream = (identity: string, track: Track | null) => {
          setLkRemoteCams((prev) => {
            const next = new Map(prev);
            if (!track) {
              next.delete(identity);
            } else {
              next.set(identity, new MediaStream([track.mediaStreamTrack]));
            }
            return next;
          });
        };

        room.on(
          RoomEvent.TrackSubscribed,
          (track: Track, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
            if (track.kind === Track.Kind.Audio) {
              const el = track.attach();
              el.dataset.identity = participant.identity;
              el.dataset.trackSid = publication.trackSid;
              audioBox.appendChild(el);
              return;
            }
            if (publication.source === Track.Source.ScreenShare) {
              setLkRemoteScreen({
                identity: participant.identity,
                name: participant.name || 'Teacher',
                stream: new MediaStream([track.mediaStreamTrack]),
              });
            } else {
              updateRemoteCameraStream(participant.identity, track);
            }
          }
        );

        room.on(
          RoomEvent.TrackUnsubscribed,
          (track: Track, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
            if (track.kind === Track.Kind.Audio) {
              track.detach().forEach((el) => el.remove());
              return;
            }
            if (publication.source === Track.Source.ScreenShare) {
              setLkRemoteScreen((prev) =>
                prev?.identity === participant.identity ? null : prev
              );
            } else {
              updateRemoteCameraStream(participant.identity, null);
            }
          }
        );

        room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
          setLkRemoteCams((prev) => {
            if (!prev.has(participant.identity)) return prev;
            const next = new Map(prev);
            next.delete(participant.identity);
            return next;
          });
          setLkRemoteScreen((prev) =>
            prev?.identity === participant.identity ? null : prev
          );
          audioBox
            .querySelectorAll(`[data-identity="${participant.identity}"]`)
            .forEach((el) => el.remove());
        });

        room.on(RoomEvent.Reconnecting, () => {
          if (active) setMediaReconnecting(true);
        });

        room.on(RoomEvent.Reconnected, () => {
          if (!active) return;
          retryAttempt = 0;
          setMediaReconnecting(false);
          socketRef.current?.emit('rtc:media-state', {
            micOn: wantMicRef.current,
            camOn: wantCamRef.current,
          });
        });

        room.on(RoomEvent.Disconnected, () => {
          if (!active) return;
          setMediaReconnecting(true);
          setLkRemoteCams(new Map());
          setLkRemoteScreen(null);
          setLkScreenSharing(false);
          setLkLocalScreen(null);
          scheduleRetry();
        });

        await room.connect(res.url, res.token);
        if (!active) {
          void room.disconnect();
          return;
        }
        retryAttempt = 0;
        setMediaReconnecting(false);

        if (isReconnect) {
          if (wantMicRef.current) {
            try {
              await room.localParticipant.setMicrophoneEnabled(true);
              setLkMicOn(true);
            } catch {
              wantMicRef.current = false;
              setLkMicOn(false);
            }
          }
          if (wantCamRef.current) {
            try {
              await room.localParticipant.setCameraEnabled(true);
              const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
              const mediaTrack = pub?.track?.mediaStreamTrack;
              setLkLocalCam(mediaTrack ? new MediaStream([mediaTrack]) : null);
              setLkCamOn(true);
            } catch {
              wantCamRef.current = false;
              setLkCamOn(false);
              setLkLocalCam(null);
            }
          }
          socketRef.current?.emit('rtc:media-state', {
            micOn: wantMicRef.current,
            camOn: wantCamRef.current,
            screenSharing: false,
          });
        }
      } catch (err) {
        if (!active) return;
        if (!isReconnect) {
          onMediaError(
            err instanceof Error
              ? `Media server unavailable, falling back to P2P (${err.message})`
              : 'Media server unavailable, falling back to P2P.'
          );
          setMode('p2p');
          setMediaReconnecting(false);
        } else {
          setMediaReconnecting(true);
          scheduleRetry();
        }
      } finally {
        connecting = false;
      }
    };

    const scheduleRetry = () => {
      if (!active) return;
      clearRetry();
      const delayMs = Math.min(8000, 1200 * Math.pow(1.6, retryAttempt));
      retryAttempt = Math.min(retryAttempt + 1, 6);
      retryTimer = window.setTimeout(() => {
        void connectLiveKit(true);
      }, delayMs);
    };

    const onOnline = () => {
      if (!active) return;
      const room = roomRef.current;
      if (!room || room.state === 'disconnected') {
        retryAttempt = 0;
        clearRetry();
        void connectLiveKit(true);
      }
    };

    window.addEventListener('online', onOnline);
    void connectLiveKit(false);

    return () => {
      active = false;
      clearRetry();
      window.removeEventListener('online', onOnline);
      if (lkRoom) {
        lkRoom.removeAllListeners();
        void lkRoom.disconnect();
        roomRef.current = null;
      }
      audioBox.remove();
      audioContainerRef.current = null;
    };
  }, [meetingId, onMediaError]);

  const toggleMic = useCallback(async () => {
    if (mode !== 'livekit') {
      await p2p.toggleMic();
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !lkMicOn;
      await room.localParticipant.setMicrophoneEnabled(next);
      wantMicRef.current = next;
      setLkMicOn(next);
      emitMediaState({ micOn: next });
    } catch (err) {
      onMediaError(
        err instanceof Error ? `Microphone error: ${err.message}` : 'Unable to toggle microphone.'
      );
    }
  }, [mode, p2p, lkMicOn, emitMediaState, onMediaError]);

  const toggleCam = useCallback(async () => {
    if (mode !== 'livekit') {
      await p2p.toggleCam();
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !lkCamOn;
      await room.localParticipant.setCameraEnabled(next);
      wantCamRef.current = next;
      setLkCamOn(next);
      if (next) {
        const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
        const mediaTrack = pub?.track?.mediaStreamTrack;
        setLkLocalCam(mediaTrack ? new MediaStream([mediaTrack]) : null);
      } else {
        setLkLocalCam(null);
      }
      emitMediaState({ camOn: next });
    } catch (err) {
      onMediaError(
        err instanceof Error ? `Camera error: ${err.message}` : 'Unable to toggle camera.'
      );
    }
  }, [mode, p2p, lkCamOn, emitMediaState, onMediaError]);

  const stopScreenShare = useCallback(() => {
    if (mode !== 'livekit') {
      p2p.stopScreenShare();
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    void room.localParticipant.setScreenShareEnabled(false);
    setLkLocalScreen(null);
    setLkScreenSharing(false);
    emitMediaState({ screenSharing: false });
  }, [mode, p2p, emitMediaState]);

  const startScreenShare = useCallback(async () => {
    if (!isAdmin) return;
    if (mode !== 'livekit') {
      await p2p.startScreenShare();
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setScreenShareEnabled(
        true,
        {
          audio: true,
          resolution: { width: 1920, height: 1080, frameRate: 24 },
          contentHint: 'detail',
        },
        {
          simulcast: true,
          screenShareEncoding: {
            maxBitrate: 3_000_000,
            maxFramerate: 24,
          },
          degradationPreference: 'maintain-resolution',
        }
      );
      const pub = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
      const mediaTrack = pub?.track?.mediaStreamTrack;
      if (mediaTrack) {
        if ('contentHint' in mediaTrack) {
          mediaTrack.contentHint = 'detail';
        }
        setLkLocalScreen(new MediaStream([mediaTrack]));
        setLkScreenSharing(true);
        emitMediaState({ screenSharing: true });
        mediaTrack.onended = () => {
          stopScreenShare();
        };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') return;
      onMediaError(
        err instanceof Error ? `Screen share error: ${err.message}` : 'Unable to share screen.'
      );
    }
  }, [mode, isAdmin, p2p, emitMediaState, stopScreenShare, onMediaError]);

  const forceMuteLocal = useCallback(
    (includeCamera: boolean) => {
      if (mode !== 'livekit') {
        p2p.forceMuteLocal(includeCamera);
        return;
      }
      const room = roomRef.current;
      if (!room) return;
      void room.localParticipant.setMicrophoneEnabled(false);
      wantMicRef.current = false;
      setLkMicOn(false);
      if (includeCamera) {
        void room.localParticipant.setCameraEnabled(false);
        wantCamRef.current = false;
        setLkCamOn(false);
        setLkLocalCam(null);
      }
      emitMediaState({ micOn: false, ...(includeCamera ? { camOn: false } : {}) });
    },
    [mode, p2p, emitMediaState]
  );

  const connectToPeer = useCallback(
    (peerSocketId: string) => {
      if (mode === 'p2p') p2p.connectToPeer(peerSocketId);
    },
    [mode, p2p]
  );

  const removePeer = useCallback(
    (peerSocketId: string) => {
      if (mode === 'p2p') p2p.removePeer(peerSocketId);
    },
    [mode, p2p]
  );

  if (mode === 'livekit') {
    return {
      mode,
      mediaReconnecting,
      micOn: lkMicOn,
      camOn: lkCamOn,
      screenSharing: lkScreenSharing,
      localCameraStream: lkLocalCam,
      localScreenStream: lkLocalScreen,
      remoteCameraStreams: lkRemoteCams,
      remoteScreenStream: lkRemoteScreen
        ? { socketId: lkRemoteScreen.identity, name: lkRemoteScreen.name, stream: lkRemoteScreen.stream }
        : null,
      connectToPeer,
      removePeer,
      toggleMic,
      toggleCam,
      startScreenShare,
      stopScreenShare,
      forceMuteLocal,
    };
  }

  return {
    mode,
    mediaReconnecting: false,
    micOn: p2p.micOn,
    camOn: p2p.camOn,
    screenSharing: p2p.screenSharing,
    localCameraStream: p2p.localCameraStream,
    localScreenStream: p2p.localScreenStream,
    remoteCameraStreams: p2p.remoteCameraStreams,
    remoteScreenStream: p2p.remoteScreenStream
      ? { socketId: p2p.remoteScreenStream.socketId, name: undefined as string | undefined, stream: p2p.remoteScreenStream.stream }
      : null,
    connectToPeer,
    removePeer,
    toggleMic,
    toggleCam,
    startScreenShare,
    stopScreenShare,
    forceMuteLocal,
  };
}
