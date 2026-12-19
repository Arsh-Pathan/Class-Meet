import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { api } from '../lib/api';

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  streamMeta: Record<string, string>; // streamId -> 'camera' | 'screen'
}

export function useWebRTC({
  socket,
  selfSocketId,
  isAdmin,
  onMediaError,
}: {
  socket: Socket | null;
  selfSocketId: string;
  isAdmin: boolean;
  onMediaError: (message: string) => void;
}) {
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Map<string, MediaStream>>(
    () => new Map()
  );
  const [remoteScreenStream, setRemoteScreenStream] = useState<{
    socketId: string;
    stream: MediaStream;
  } | null>(null);

  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const localCamRef = useRef<MediaStream | null>(null);
  const localScreenRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<Socket | null>(socket);
  socketRef.current = socket;

  const selfSocketIdRef = useRef(selfSocketId);
  selfSocketIdRef.current = selfSocketId;

  useEffect(() => {
    api
      .getRtcConfig()
      .then((res) => {
        if (Array.isArray(res.iceServers) && res.iceServers.length > 0) {
          iceServersRef.current = res.iceServers;
        }
      })
      .catch(() => {});
  }, []);

  const buildLocalStreamMeta = useCallback((): Record<string, string> => {
    const meta: Record<string, string> = {};
    if (localCamRef.current) meta[localCamRef.current.id] = 'camera';
    if (localScreenRef.current) meta[localScreenRef.current.id] = 'screen';
    return meta;
  }, []);

  const emitMediaState = useCallback(
    (next: { micOn?: boolean; camOn?: boolean; screenSharing?: boolean }) => {
      socketRef.current?.emit('rtc:media-state', next);
    },
    []
  );

  const getOrCreatePeer = useCallback(
    (peerSocketId: string): PeerEntry => {
      const existing = peersRef.current.get(peerSocketId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        streamMeta: {},
      };
      peersRef.current.set(peerSocketId, entry);

      // Attach any existing local tracks
      if (localCamRef.current) {
        for (const track of localCamRef.current.getTracks()) {
          pc.addTrack(track, localCamRef.current);
        }
      }
      if (localScreenRef.current) {
        for (const track of localScreenRef.current.getTracks()) {
          pc.addTrack(track, localScreenRef.current);
        }
      }

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) {
          socketRef.current?.emit('rtc:ice-candidate', { to: peerSocketId, candidate });
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
          pc.restartIce();
        } else if (pc.iceConnectionState === 'disconnected') {
          window.setTimeout(() => {
            if (pc.iceConnectionState === 'disconnected') {
              pc.restartIce();
            }
          }, 2500);
        }
      };

      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          socketRef.current?.emit('rtc:offer', {
            to: peerSocketId,
            sdp: pc.localDescription,
            streamMeta: buildLocalStreamMeta(),
          });
        } catch (err) {
          console.warn('[webrtc] negotiation error', err);
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0];
        if (!stream) return;
        const kind = entry.streamMeta[stream.id];
        if (kind === 'screen') {
          setRemoteScreenStream({ socketId: peerSocketId, stream });
          stream.onremovetrack = () => {
            if (stream.getTracks().length === 0) {
              setRemoteScreenStream((prev) =>
                prev?.stream.id === stream.id ? null : prev
              );
            }
          };
        } else {
          setRemoteCameraStreams((prev) => {
            const next = new Map(prev);
            next.set(peerSocketId, stream);
            return next;
          });
        }
      };

      return entry;
    },
    [buildLocalStreamMeta]
  );

  const removePeer = useCallback((peerSocketId: string) => {
    const entry = peersRef.current.get(peerSocketId);
    if (entry) {
      entry.pc.close();
      peersRef.current.delete(peerSocketId);
    }
    setRemoteCameraStreams((prev) => {
      if (!prev.has(peerSocketId)) return prev;
      const next = new Map(prev);
      next.delete(peerSocketId);
      return next;
    });
    setRemoteScreenStream((prev) => (prev?.socketId === peerSocketId ? null : prev));
  }, []);

  const connectToPeer = useCallback(
    (peerSocketId: string) => {
      if (!peerSocketId || peerSocketId === selfSocketIdRef.current) return;
      getOrCreatePeer(peerSocketId);
    },
    [getOrCreatePeer]
  );

  // Sync a newly added local stream to all active peers
  const attachStreamToPeers = useCallback((stream: MediaStream) => {
    for (const entry of peersRef.current.values()) {
      const existingIds = new Set(entry.pc.getSenders().map((s) => s.track?.id).filter(Boolean));
      for (const track of stream.getTracks()) {
        if (!existingIds.has(track.id)) {
          entry.pc.addTrack(track, stream);
        }
      }
    }
  }, []);

  const detachStreamFromPeers = useCallback((stream: MediaStream) => {
    const trackIds = new Set(stream.getTracks().map((t) => t.id));
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.pc.getSenders()) {
        if (sender.track && trackIds.has(sender.track.id)) {
          try {
            entry.pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
      }
    }
  }, []);

  // Signaling handlers
  useEffect(() => {
    if (!socket) return;

    const onOffer = async (payload: {
      from: string;
      sdp: RTCSessionDescriptionInit;
      streamMeta?: Record<string, string>;
    }) => {
      const entry = getOrCreatePeer(payload.from);
      if (payload.streamMeta) {
        entry.streamMeta = { ...entry.streamMeta, ...payload.streamMeta };
      }
      const polite = selfSocketIdRef.current < payload.from;
      const readyForOffer =
        !entry.makingOffer &&
        (entry.pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
      const offerCollision = payload.sdp.type === 'offer' && !readyForOffer;
      entry.ignoreOffer = !polite && offerCollision;
      if (entry.ignoreOffer) return;

      try {
        await entry.pc.setRemoteDescription(payload.sdp);
        await entry.pc.setLocalDescription();
        socket.emit('rtc:answer', {
          to: payload.from,
          sdp: entry.pc.localDescription,
          streamMeta: buildLocalStreamMeta(),
        });
      } catch (err) {
        console.warn('[webrtc] handle offer error', err);
      }
    };

    const onAnswer = async (payload: {
      from: string;
      sdp: RTCSessionDescriptionInit;
      streamMeta?: Record<string, string>;
    }) => {
      const entry = peersRef.current.get(payload.from);
      if (!entry) return;
      if (payload.streamMeta) {
        entry.streamMeta = { ...entry.streamMeta, ...payload.streamMeta };
      }
      try {
        entry.isSettingRemoteAnswerPending = true;
        await entry.pc.setRemoteDescription(payload.sdp);
      } catch (err) {
        console.warn('[webrtc] handle answer error', err);
      } finally {
        entry.isSettingRemoteAnswerPending = false;
      }
    };

    const onIce = async (payload: { from: string; candidate: RTCIceCandidateInit }) => {
      const entry = peersRef.current.get(payload.from);
      if (!entry) return;
      try {
        await entry.pc.addIceCandidate(payload.candidate);
      } catch (err) {
        if (!entry.ignoreOffer) {
          console.warn('[webrtc] ice error', err);
        }
      }
    };

    const onRemoteMediaState = (payload: {
      socketId: string;
      screenSharing: boolean;
    }) => {
      if (!payload.screenSharing) {
        setRemoteScreenStream((prev) =>
          prev?.socketId === payload.socketId ? null : prev
        );
      }
    };

    socket.on('rtc:offer', onOffer);
    socket.on('rtc:answer', onAnswer);
    socket.on('rtc:ice-candidate', onIce);
    socket.on('rtc:media-state', onRemoteMediaState);

    return () => {
      socket.off('rtc:offer', onOffer);
      socket.off('rtc:answer', onAnswer);
      socket.off('rtc:ice-candidate', onIce);
      socket.off('rtc:media-state', onRemoteMediaState);
    };
  }, [socket, getOrCreatePeer, buildLocalStreamMeta]);

  const toggleMic = useCallback(async () => {
    try {
      if (micOn) {
        localCamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        setMicOn(false);
        emitMediaState({ micOn: false });
        return;
      }

      if (!localCamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localCamRef.current = stream;
        setLocalCameraStream(stream);
        attachStreamToPeers(stream);
      } else if (localCamRef.current.getAudioTracks().length === 0) {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const t of audioStream.getAudioTracks()) {
          localCamRef.current.addTrack(t);
        }
        attachStreamToPeers(localCamRef.current);
      } else {
        localCamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      setMicOn(true);
      emitMediaState({ micOn: true });
    } catch (err) {
      onMediaError(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : 'Could not access microphone. Please allow browser permission.'
      );
    }
  }, [micOn, emitMediaState, attachStreamToPeers, onMediaError]);

  const toggleCam = useCallback(async () => {
    try {
      if (camOn) {
        localCamRef.current?.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
        setCamOn(false);
        emitMediaState({ camOn: false });
        return;
      }

      if (!localCamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        });
        localCamRef.current = stream;
        setLocalCameraStream(stream);
        attachStreamToPeers(stream);
      } else if (localCamRef.current.getVideoTracks().length === 0) {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
        });
        for (const t of videoStream.getVideoTracks()) {
          localCamRef.current.addTrack(t);
        }
        attachStreamToPeers(localCamRef.current);
      } else {
        localCamRef.current.getVideoTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      setCamOn(true);
      emitMediaState({ camOn: true });
    } catch (err) {
      onMediaError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}`
          : 'Could not access camera. Please allow browser permission.'
      );
    }
  }, [camOn, emitMediaState, attachStreamToPeers, onMediaError]);

  const stopScreenShare = useCallback(() => {
    const stream = localScreenRef.current;
    if (stream) {
      detachStreamFromPeers(stream);
      stream.getTracks().forEach((t) => t.stop());
      localScreenRef.current = null;
    }
    setLocalScreenStream(null);
    setScreenSharing(false);
    emitMediaState({ screenSharing: false });
  }, [detachStreamFromPeers, emitMediaState]);

  const startScreenShare = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 24, max: 30 },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: true,
      });

      if (localScreenRef.current) {
        detachStreamFromPeers(localScreenRef.current);
        localScreenRef.current.getTracks().forEach((t) => t.stop());
      }

      localScreenRef.current = stream;
      setLocalScreenStream(stream);
      setScreenSharing(true);
      attachStreamToPeers(stream);
      emitMediaState({ screenSharing: true });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        if ('contentHint' in videoTrack) {
          videoTrack.contentHint = 'detail';
        }
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }
    } catch (err) {
      // Ignore user cancelling screen picker dialog
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return;
      }
      onMediaError(
        err instanceof Error ? `Screen share error: ${err.message}` : 'Unable to share screen.'
      );
    }
  }, [isAdmin, attachStreamToPeers, detachStreamFromPeers, emitMediaState, stopScreenShare, onMediaError]);

  const forceMuteLocal = useCallback(
    (includeCamera: boolean) => {
      if (localCamRef.current) {
        localCamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        if (includeCamera) {
          localCamRef.current.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
        }
      }
      setMicOn(false);
      if (includeCamera) setCamOn(false);
      emitMediaState({ micOn: false, ...(includeCamera ? { camOn: false } : {}) });
    },
    [emitMediaState]
  );

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      localCamRef.current?.getTracks().forEach((t) => t.stop());
      localScreenRef.current?.getTracks().forEach((t) => t.stop());
      for (const entry of peersRef.current.values()) {
        entry.pc.close();
      }
      peersRef.current.clear();
    };
  }, []);

  return {
    micOn,
    camOn,
    screenSharing,
    localCameraStream,
    localScreenStream,
    remoteCameraStreams,
    remoteScreenStream,
    connectToPeer,
    removePeer,
    toggleMic,
    toggleCam,
    startScreenShare,
    stopScreenShare,
    forceMuteLocal,
  };
}
