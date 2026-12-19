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

  // Discover media mode & connect to LiveKit if enabled
  useEffect(() => {
    let active = true;
    let lkRoom: Room | null = null;

    // Hidden container to play subscribed remote audio tracks reliably
    const audioBox = document.createElement('div');
    audioBox.style.display = 'none';
    document.body.appendChild(audioBox);
    audioContainerRef.current = audioBox;

    api
      .getRtcToken(meetingId)
      .then(async (res) => {
        if (!active) return;
        if (res.mode === 'p2p') {
          setMode('p2p');
          return;
        }

        setMode('livekit');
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

        await room.connect(res.url, res.token);
      })
      .catch((err) => {
        if (!active) return;
        onMediaError(
          err instanceof Error
            ? `Media server unavailable, falling back to P2P (${err.message})`
            : 'Media server unavailable, falling back to P2P.'
        );
        setMode('p2p');
      });

    return () => {
      active = false;
      if (lkRoom) {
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
      setLkMicOn(false);
      if (includeCamera) {
        void room.localParticipant.setCameraEnabled(false);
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
