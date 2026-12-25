import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import {
  Check,
  Code2,
  Hand,
  Link2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PenTool,
  PhoneOff,
  Presentation,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { ModalDialog } from '../components/ModalDialog';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import type { RemotePointer } from '../components/meeting/AnnotationCanvas';
import { ChatPanel } from '../components/meeting/ChatPanel';
import { ParticipantsPanel } from '../components/meeting/ParticipantsPanel';
import { PythonLab } from '../components/meeting/PythonLab';
import { VideoStage } from '../components/meeting/VideoStage';
import { useAuth } from '../context/AuthContext';
import { useClassroomMedia } from '../hooks/useClassroomMedia';
import { buildMeetingShareUrl, copyToClipboard } from '../lib/api';
import { compressImageFile } from '../lib/imagePaste';
import { isSoundEnabled, setSoundEnabled, sounds } from '../lib/sounds';
import type {
  AnnotationItem,
  AnnotationPoint,
  AnnotationTool,
  ChatMessageDTO,
  PollDTO,
  RoomParticipant,
  SharedCodeState,
  WhiteboardViewport,
} from '../types';

interface ToastItem {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warn';
}

interface MeetingRoomPageProps {
  meetingId: string;
  initialTitle: string;
  onExit: () => void;
}

export function MeetingRoomPage({ meetingId, initialTitle, onExit }: MeetingRoomPageProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  const [socket, setSocket] = useState<Socket | null>(null);
  const [selfSocketId, setSelfSocketId] = useState('');
  const [connected, setConnected] = useState(false);
  const [everConnected, setEverConnected] = useState(false);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [polls, setPolls] = useState<PollDTO[]>([]);
  const [unreadChat, setUnreadChat] = useState(0);
  const [bannerAnnouncement, setBannerAnnouncement] = useState<ChatMessageDTO | null>(null);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);
  const [waitingNotice, setWaitingNotice] = useState<string | null>(null);

  // Classroom permissions & stage state
  const [allowStudentAnnotations, setAllowStudentAnnotations] = useState(false);
  const [allowStudentAV, setAllowStudentAV] = useState(true);
  const [whiteboardActive, setWhiteboardActive] = useState(false);
  const [whiteboardView, setWhiteboardView] = useState<WhiteboardViewport>({
    panX: 0,
    panY: 0,
    zoom: 1,
  });
  const whiteboardViewRef = useRef<WhiteboardViewport>({ panX: 0, panY: 0, zoom: 1 });
  useEffect(() => {
    whiteboardViewRef.current = whiteboardView;
  }, [whiteboardView]);
  const lastViewEmitRef = useRef(0);

  // Panels
  const [sidePanel, setSidePanel] = useState<'none' | 'chat' | 'participants'>('none');
  const [pythonOpen, setPythonOpen] = useState(false);
  const [pythonExpanded, setPythonExpanded] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [sfxOn, setSfxOn] = useState(() => isSoundEnabled());
  const [meetingClock, setMeetingClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );

  useEffect(() => {
    const id = window.setInterval(
      () =>
        setMeetingClock(
          new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        ),
      30_000
    );
    return () => window.clearInterval(id);
  }, []);

  // Annotations
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState('#EF4444');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [previewAnnotations, setPreviewAnnotations] = useState<Map<string, AnnotationItem>>(
    () => new Map()
  );
  const [remotePointers, setRemotePointers] = useState<Map<string, RemotePointer>>(
    () => new Map()
  );

  // Shared Teacher Code
  const [sharedCode, setSharedCode] = useState<SharedCodeState>({
    code: '',
    title: "Teacher's Example",
    visible: false,
    liveSync: false,
    lastOutput: '',
    updatedAt: '',
  });
  const [hasNewTeacherCode, setHasNewTeacherCode] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback((text: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const rtc = useClassroomMedia({
    meetingId,
    socket,
    selfSocketId,
    isAdmin,
    onMediaError: useCallback((msg: string) => pushToast(msg, 'warn'), [pushToast]),
  });

  // Always read latest rtc methods inside Socket.IO handlers (fixes Mute All stale closure!)
  const rtcRef = useRef(rtc);
  rtcRef.current = rtc;

  const canAnnotate = isAdmin || allowStudentAnnotations;
  const selfParticipant = participants.find((p) => p.socketId === selfSocketId);
  const myHandRaised = Boolean(selfParticipant?.handRaised);
  const sidePanelRef = useRef(sidePanel);
  sidePanelRef.current = sidePanel;

  const canAnnotateRef = useRef(canAnnotate);
  canAnnotateRef.current = canAnnotate;
  const socketRef = useRef(socket);
  socketRef.current = socket;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  // Global keyboard shortcuts: Ctrl+Shift+X (Clear all), Ctrl+Z (Undo), Delete (remove selected)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('.cm-editor')));

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'x') {
        if (canAnnotateRef.current && socketRef.current) {
          e.preventDefault();
          socketRef.current.emit('annotation:clear');
          setSelectedId(null);
          pushToast('Annotations cleared', 'info');
        }
        return;
      }

      if (inEditable) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (canAnnotateRef.current && socketRef.current) {
          e.preventDefault();
          socketRef.current.emit('annotation:undo');
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdRef.current) {
        if (canAnnotateRef.current && socketRef.current) {
          e.preventDefault();
          socketRef.current.emit('annotation:delete', { id: selectedIdRef.current });
          setSelectedId(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pushToast]);

  // Connect Socket.IO with resilient infinite auto-reconnect (survives IP/WiFi switches)
  useEffect(() => {
    const s = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.3,
      timeout: 10000,
    });
    setSocket(s);

    let hadConnected = false;

    s.on('connect', () => {
      setConnected(true);
      setEverConnected(true);
      if (hadConnected) {
        pushToast('Reconnected to the classroom', 'success');
      }
      hadConnected = true;
      s.emit('room:join', { meetingId });
    });

    s.on('disconnect', () => {
      setConnected(false);
    });

    const onOnline = () => {
      if (!s.connected) {
        s.connect();
      }
    };
    window.addEventListener('online', onOnline);

    s.on(
      'room:state',
      (state: {
        meetingId: string;
        selfSocketId: string;
        participants: RoomParticipant[];
        annotations: AnnotationItem[];
        polls?: PollDTO[];
        messages: ChatMessageDTO[];
        allowStudentAnnotations: boolean;
        allowStudentAV: boolean;
        whiteboardActive: boolean;
        whiteboardView?: WhiteboardViewport;
        sharedCode: SharedCodeState;
      }) => {
        setSelfSocketId(state.selfSocketId);
        setParticipants(state.participants);
        setAnnotations(state.annotations);
        setPolls(state.polls || []);
        setMessages(state.messages);
        setAllowStudentAnnotations(state.allowStudentAnnotations);
        setAllowStudentAV(state.allowStudentAV);
        setWhiteboardActive(state.whiteboardActive);
        if (state.whiteboardView) {
          setWhiteboardView(state.whiteboardView);
        }
        setSharedCode(state.sharedCode);
        setWaitingNotice(null);
        sounds.join();

        // Initiate WebRTC connections to existing peers
        for (const p of state.participants) {
          if (p.socketId !== state.selfSocketId) {
            rtcRef.current.connectToPeer(p.socketId);
          }
        }
      }
    );

    s.on(
      'room:user-joined',
      (payload: { participant: RoomParticipant; participantCount: number }) => {
        setParticipants((prev) => {
          if (prev.some((p) => p.socketId === payload.participant.socketId)) return prev;
          return [...prev, payload.participant];
        });
        pushToast(`${payload.participant.fullName} joined`, 'success');
        sounds.join();
        rtcRef.current.connectToPeer(payload.participant.socketId);
      }
    );

    s.on(
      'room:user-left',
      (payload: { socketId: string; fullName: string }) => {
        setParticipants((prev) => prev.filter((p) => p.socketId !== payload.socketId));
        rtcRef.current.removePeer(payload.socketId);
        pushToast(`${payload.fullName} left`, 'info');
        sounds.leave();
      }
    );

    s.on('room:settings', (payload: { allowStudentAnnotations: boolean; allowStudentAV: boolean }) => {
      setAllowStudentAnnotations(payload.allowStudentAnnotations);
      setAllowStudentAV(payload.allowStudentAV);
      if (!payload.allowStudentAnnotations && !isAdmin) {
        setAnnotationOpen(false);
      }
    });

    s.on('room:force-mute', (payload: { includeCamera: boolean }) => {
      if (!isAdmin) {
        rtcRef.current.forceMuteLocal(payload.includeCamera);
        pushToast(
          payload.includeCamera
            ? 'The teacher turned off student microphones & cameras.'
            : 'The teacher muted all microphones.',
          'warn'
        );
      }
    });

    s.on('room:mute-all-done', (payload: { mutedCount: number }) => {
      if (isAdmin) {
        pushToast(
          payload.mutedCount > 0
            ? `Muted ${payload.mutedCount} student microphone(s).`
            : 'No students to mute yet.',
          'info'
        );
      }
    });

    s.on('room:waiting', (payload: { message: string }) => {
      setWaitingNotice(payload.message || 'Waiting for the teacher to start the class…');
    });

    s.on('room:started', () => {
      setWaitingNotice(null);
      s.emit('room:join', { meetingId });
    });

    s.on('room:ended', (payload: { message: string }) => {
      setEndedNotice(payload.message || 'This session has ended.');
    });

    s.on('room:kicked', (payload: { message: string }) => {
      setEndedNotice(payload.message || 'You were removed from this session.');
    });

    s.on('room:error', (payload: { message: string }) => {
      pushToast(payload.message, 'warn');
    });

    s.on(
      'rtc:media-state',
      (payload: {
        socketId: string;
        micOn: boolean;
        camOn: boolean;
        screenSharing: boolean;
      }) => {
        setParticipants((prev) =>
          prev.map((p) =>
            p.socketId === payload.socketId
              ? {
                  ...p,
                  micOn: payload.micOn,
                  camOn: payload.camOn,
                  screenSharing: payload.screenSharing,
                }
              : p
          )
        );
      }
    );

    s.on('stage:whiteboard', (payload: { active: boolean }) => {
      setWhiteboardActive(payload.active);
      if (payload.active && isAdmin) {
        setAnnotationOpen(true);
      }
    });

    s.on('whiteboard:viewport', (payload: { view: WhiteboardViewport }) => {
      if (!isAdmin && payload?.view) {
        setWhiteboardView(payload.view);
      }
    });

    // Annotations
    s.on('annotation:preview', (payload: { item: AnnotationItem }) => {
      setPreviewAnnotations((prev) => {
        const next = new Map(prev);
        next.set(payload.item.id, payload.item);
        return next;
      });
    });

    s.on('annotation:add', (payload: { item: AnnotationItem }) => {
      setPreviewAnnotations((prev) => {
        if (!prev.has(payload.item.id)) return prev;
        const next = new Map(prev);
        next.delete(payload.item.id);
        return next;
      });
      setAnnotations((prev) =>
        prev.some((a) => a.id === payload.item.id) ? prev : [...prev, payload.item]
      );
    });

    s.on('annotation:update', (payload: { item: AnnotationItem }) => {
      setAnnotations((prev) => prev.map((a) => (a.id === payload.item.id ? payload.item : a)));
    });

    s.on('annotation:delete', (payload: { id: string }) => {
      setAnnotations((prev) => prev.filter((a) => a.id !== payload.id));
      setSelectedId((prev) => (prev === payload.id ? null : prev));
    });

    s.on('annotation:clear', () => {
      setAnnotations([]);
      setPreviewAnnotations(new Map());
      setSelectedId(null);
    });

    s.on(
      'annotation:pointer',
      (payload: { authorId: string; authorName: string; x: number; y: number; active: boolean }) => {
        setRemotePointers((prev) => {
          const next = new Map(prev);
          if (payload.active) {
            next.set(payload.authorId, { ...payload, updatedAt: Date.now() });
          } else {
            next.delete(payload.authorId);
          }
          return next;
        });
      }
    );

    // Chat
    s.on('chat:message', (payload: { message: ChatMessageDTO }) => {
      setMessages((prev) => [...prev, payload.message]);
      if (payload.message.isAnnouncement) {
        setBannerAnnouncement(payload.message);
        sounds.announcement();
      } else if (payload.message.userId !== user?.id) {
        sounds.chat();
      }
      if (sidePanelRef.current !== 'chat') {
        setUnreadChat((c) => c + 1);
      }
    });

    // Live Polls
    s.on('poll:created', (payload: { poll: PollDTO }) => {
      setPolls((prev) =>
        prev.some((p) => p.id === payload.poll.id) ? prev : [...prev, payload.poll]
      );
      if (payload.poll.createdBy !== user?.id) {
        pushToast(`New poll: ${payload.poll.question}`, 'info');
        sounds.announcement();
      }
      if (sidePanelRef.current !== 'chat') {
        setUnreadChat((c) => c + 1);
      }
    });

    s.on('poll:updated', (payload: { poll: PollDTO }) => {
      setPolls((prev) => prev.map((p) => (p.id === payload.poll.id ? payload.poll : p)));
    });

    // Hands
    s.on(
      'hand:updated',
      (payload: { socketId: string; fullName: string; handRaised: boolean }) => {
        setParticipants((prev) =>
          prev.map((p) =>
            p.socketId === payload.socketId ? { ...p, handRaised: payload.handRaised } : p
          )
        );
        if (payload.handRaised) {
          pushToast(`${payload.fullName} raised their hand`, 'info');
          sounds.handRaise();
        }
      }
    );

    // Shared teacher Python code
    s.on(
      'code:shared',
      (payload: { sharedCode: SharedCodeState; notify?: boolean; sharedBy?: string; reset?: boolean }) => {
        setSharedCode(payload.sharedCode);
        if (payload.notify && !isAdmin) {
          setHasNewTeacherCode(true);
          pushToast(`${payload.sharedBy || 'Teacher'} shared Python code in Python Lab`, 'success');
          sounds.codeShared();
        }
        if (payload.reset) {
          setHasNewTeacherCode(false);
        }
      }
    );

    return () => {
      window.removeEventListener('online', onOnline);
      s.emit('room:leave');
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId]);

  const handleWhiteboardViewChange = useCallback(
    (next: WhiteboardViewport) => {
      setWhiteboardView(next);
      if (isAdmin && socketRef.current) {
        const now = Date.now();
        if (now - lastViewEmitRef.current > 45) {
          lastViewEmitRef.current = now;
          socketRef.current.emit('whiteboard:viewport', { view: next });
        }
      }
    },
    [isAdmin]
  );

  const handleInsertImage = useCallback(
    async (file: File, worldPos?: AnnotationPoint) => {
      if (!canAnnotateRef.current || !socketRef.current) return;
      try {
        const { dataUrl, aspect } = await compressImageFile(file);
        const view = whiteboardViewRef.current;
        const w = 0.36;
        const h = Math.max(0.08, Math.min(1.2, (w / Math.max(0.15, aspect)) * (16 / 9)));
        const pos: AnnotationPoint = worldPos ?? {
          x: view.panX + (0.5 / view.zoom) - w / 2,
          y: view.panY + (0.5 / view.zoom) - h / 2,
        };
        const item: AnnotationItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          tool: 'image',
          color: '#1A73E8',
          strokeWidth: 2,
          points: [pos],
          imageData: dataUrl,
          width: w,
          height: h,
          authorId: user?.id || '',
          authorName: user?.fullName || '',
          createdAt: Date.now(),
        };
        socketRef.current.emit('annotation:add', { item });
        setSelectedId(item.id);
        setTool('select');
        setAnnotationOpen(true);
        pushToast('Image pasted — drag or resize corner handle', 'success');
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Failed to insert image.', 'warn');
      }
    },
    [user?.id, user?.fullName, pushToast]
  );

  // Direct Ctrl+V clipboard image paste into the whiteboard / annotation overlay
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!canAnnotateRef.current) return;
      if (!whiteboardActive && !annotationOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of Array.from(items)) {
        if (it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            void handleInsertImage(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [whiteboardActive, annotationOpen, handleInsertImage]);

  const handleToggleScreenShare = async () => {
    if (!isAdmin) return;
    if (rtc.screenSharing) {
      rtc.stopScreenShare();
    } else {
      if (whiteboardActive) {
        socket?.emit('stage:whiteboard-toggle', { active: false });
      }
      await rtc.startScreenShare();
      setAnnotationOpen(true);
    }
  };

  const handleToggleWhiteboard = () => {
    if (!isAdmin || !socket) return;
    const next = !whiteboardActive;
    socket.emit('stage:whiteboard-toggle', { active: next });
    if (next) {
      setAnnotationOpen(true);
    }
  };

  const handleCopyInvite = async () => {
    const ok = await copyToClipboard(buildMeetingShareUrl(meetingId));
    if (ok) {
      setCopiedInvite(true);
      pushToast('Meeting link copied — ready to share!', 'success');
      window.setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const handleLeave = () => {
    socket?.emit('room:leave');
    onExit();
    if (isAdmin) navigate('/admin');
    else navigate('/');
  };

  const handleEndMeetingForAll = () => {
    socket?.emit('room:end');
    setLeaveDialogOpen(false);
    navigate('/admin');
  };

  const activeScreenStream = isAdmin
    ? rtc.localScreenStream
    : rtc.remoteScreenStream?.stream || null;

  const screenSharerParticipant = rtc.remoteScreenStream
    ? participants.find(
        (p) =>
          p.socketId === rtc.remoteScreenStream?.socketId ||
          p.userId === rtc.remoteScreenStream?.socketId
      )
    : null;

  if (waitingNotice) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center text-slate-900">
        <ClassMateLogo size={42} />
        <div className="mt-6 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#E8F0FE]">
            <span className="h-4 w-4 animate-ping rounded-full bg-[#1A73E8]" />
          </div>
          <h1 className="text-balance text-xl font-bold text-slate-900">{initialTitle}</h1>
          <p className="mt-2 text-sm text-slate-600">{waitingNotice}</p>
          <p className="mt-1.5 text-xs text-slate-400">
            You will join automatically as soon as your teacher starts the session.
          </p>
          <button
            type="button"
            onClick={handleLeave}
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-full border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Leave Waiting Room
          </button>
        </div>
        <div className="mt-6">
          <PoweredByCodeHost compact />
        </div>
      </div>
    );
  }

  if (endedNotice) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center text-slate-900">
        <ClassMateLogo size={42} />
        <div className="mt-6 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">{endedNotice}</h1>
          <p className="mt-2 text-sm text-slate-500">
            Thank you for joining <strong>{initialTitle}</strong>.
          </p>
          <button
            type="button"
            onClick={() => navigate(isAdmin ? '/admin' : '/')}
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1A73E8] px-6 text-sm font-semibold text-white hover:bg-[#1557B0]"
          >
            {isAdmin ? 'Back to Dashboard' : 'Return Home'}
          </button>
        </div>
        <div className="mt-6">
          <PoweredByCodeHost compact />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Slim, Clean Google-Meet Top Bar */}
      <header className="cm-safe-top flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3 py-1.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ClassMateLogo size={28} showWordmark={false} />
          <h1 className="truncate text-sm font-bold text-slate-900 sm:text-[15px]">
            {initialTitle}
          </h1>
          <span className="hidden items-center gap-1 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-bold text-[#1E8E3E] sm:inline-flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#1E8E3E]" />
            {connected ? 'LIVE' : 'CONNECTING'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !sfxOn;
              setSfxOn(next);
              setSoundEnabled(next);
              if (next) sounds.toggle(true);
            }}
            aria-pressed={sfxOn}
            aria-label={sfxOn ? 'Mute sound effects' : 'Enable sound effects'}
            title={sfxOn ? 'Sound effects on' : 'Sound effects muted'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              sfxOn
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                : 'border-red-200 bg-[#FCE8E6] text-[#D93025]'
            }`}
          >
            {sfxOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy shareable meeting link"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#C2D7FB] hover:bg-[#E8F0FE] hover:text-[#1557B0]"
          >
            {copiedInvite ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#1E8E3E]" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy Link</span>
              </>
            )}
          </button>

          <div className="hidden md:block">
            <PoweredByCodeHost compact />
          </div>
        </div>
      </header>

      {/* Auto-reconnect status banner (shown on network drop / IP switch) */}
      {((everConnected && !connected) || rtc.mediaReconnecting) && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-[#FDE293] bg-[#FEF7E0] px-4 py-1.5 text-xs font-semibold text-[#92400E]"
        >
          <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-[#E37400] border-t-transparent" />
          <span>
            {!connected
              ? 'Connection lost — reconnecting automatically…'
              : 'Network changed — restoring live audio & video…'}
          </span>
        </div>
      )}

      {/* Teacher Announcement Banner */}
      {bannerAnnouncement && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-[#C2D7FB] bg-[#E8F0FE] px-4 py-2 text-xs text-[#1557B0] sm:text-sm"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Megaphone className="h-4 w-4 shrink-0 text-[#1A73E8]" />
            <span className="truncate">
              <strong className="font-semibold text-[#0F172A]">Announcement:</strong>{' '}
              {bannerAnnouncement.content}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBannerAnnouncement(null)}
            aria-label="Dismiss announcement"
            className="shrink-0 rounded-full p-1 text-[#1557B0] hover:bg-[#D2E3FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="relative flex min-h-0 flex-1 gap-2.5 overflow-hidden p-2.5 sm:p-3">
        {/* Stage (hidden on mobile when Python Lab expanded, or on desktop when expanded) */}
        <div
          className={`min-h-0 min-w-0 flex-1 ${
            pythonOpen && pythonExpanded ? 'hidden' : 'block'
          } ${pythonOpen ? 'hidden lg:block lg:w-[54%] lg:flex-none' : ''}`}
        >
          <VideoStage
            participants={participants}
            selfSocketId={selfSocketId}
            isAdmin={isAdmin}
            screenStream={activeScreenStream}
            screenSharerName={
              screenSharerParticipant?.fullName || rtc.remoteScreenStream?.name || null
            }
            isLocalScreenShare={isAdmin && rtc.screenSharing}
            whiteboardActive={whiteboardActive}
            remoteCameraStreams={rtc.remoteCameraStreams}
            localCameraStream={rtc.localCameraStream}
            annotationOpen={annotationOpen}
            canAnnotate={canAnnotate}
            annotations={annotations}
            previewAnnotations={previewAnnotations}
            remotePointers={remotePointers}
            tool={tool}
            color={color}
            strokeWidth={strokeWidth}
            selectedId={selectedId}
            allowStudentAnnotations={allowStudentAnnotations}
            userId={user?.id || ''}
            userName={user?.fullName || ''}
            onToolChange={setTool}
            onColorChange={setColor}
            onStrokeWidthChange={setStrokeWidth}
            onUndo={() => socket?.emit('annotation:undo')}
            onClearAll={() => {
              socket?.emit('annotation:clear');
              setSelectedId(null);
            }}
            onDeleteSelected={() => {
              if (selectedId) {
                socket?.emit('annotation:delete', { id: selectedId });
                setSelectedId(null);
              }
            }}
            onSelectChange={setSelectedId}
            onPreviewAnnotation={(item) => socket?.emit('annotation:preview', { item })}
            onCommitAnnotation={(item) => socket?.emit('annotation:add', { item })}
            onUpdateAnnotation={(item) => socket?.emit('annotation:update', { item })}
            onPointerMove={(x, y, active) =>
              socket?.emit('annotation:pointer', { x, y, active })
            }
            onToggleStudentAnnotations={(allow) =>
              socket?.emit('room:toggle-student-annotations', { allow })
            }
            onStartScreenShare={handleToggleScreenShare}
            onToggleWhiteboard={handleToggleWhiteboard}
            whiteboardView={whiteboardView}
            onWhiteboardViewChange={handleWhiteboardViewChange}
            onInsertImage={(file, pt) => void handleInsertImage(file, pt)}
          />
        </div>

        {/* Integrated Python Lab Panel */}
        {pythonOpen && (
          <div className="min-w-0 flex-1">
            <PythonLab
              socket={socket}
              meetingId={meetingId}
              isAdmin={isAdmin}
              sharedCode={sharedCode}
              expanded={pythonExpanded}
              onToggleExpand={() => setPythonExpanded((v) => !v)}
              onClose={() => {
                setPythonOpen(false);
                setPythonExpanded(false);
              }}
              hasNewTeacherCode={hasNewTeacherCode}
              onSeenTeacherCode={() => setHasNewTeacherCode(false)}
            />
          </div>
        )}

        {/* Side Panel (Chat / Participants) — smooth mobile overlay with tap-outside backdrop */}
        {sidePanel !== 'none' && (
          <>
            <button
              type="button"
              aria-label="Close panel"
              onClick={() => setSidePanel('none')}
              className="fixed inset-0 z-30 bg-slate-900/25 backdrop-blur-[1px] sm:hidden"
            />
            <div className="fixed inset-x-2.5 top-14 bottom-[86px] z-40 sm:static sm:inset-auto sm:z-auto sm:h-full sm:w-[340px] sm:shrink-0">
              {sidePanel === 'chat' ? (
                <ChatPanel
                  messages={messages}
                  polls={polls}
                  currentUserId={user?.id || ''}
                  isAdmin={isAdmin}
                  onSend={(content, isAnnouncement) =>
                    socket?.emit('chat:send', { content, isAnnouncement })
                  }
                  onCreatePoll={(question, options) =>
                    socket?.emit('poll:create', { question, options })
                  }
                  onVotePoll={(pollId, optionId) =>
                    socket?.emit('poll:vote', { pollId, optionId })
                  }
                  onClosePoll={(pollId) => socket?.emit('poll:close', { pollId })}
                  onClose={() => setSidePanel('none')}
                />
              ) : (
                <ParticipantsPanel
                  participants={participants}
                  selfSocketId={selfSocketId}
                  isAdmin={isAdmin}
                  allowStudentAV={allowStudentAV}
                  allowStudentAnnotations={allowStudentAnnotations}
                  onToggleStudentAV={(allow) =>
                    socket?.emit('room:toggle-student-av', { allow })
                  }
                  onToggleStudentAnnotations={(allow) =>
                    socket?.emit('room:toggle-student-annotations', { allow })
                  }
                  onMuteAll={() => socket?.emit('room:mute-all')}
                  onLowerHand={(targetSocketId) =>
                    socket?.emit('hand:lower', { targetSocketId })
                  }
                  onKick={(targetSocketId) =>
                    socket?.emit('room:kick', { targetSocketId })
                  }
                  onClose={() => setSidePanel('none')}
                />
              )}
            </div>
          </>
        )}

        {/* Join / Leave / Action Toast Stack */}
        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 left-4 z-50 flex flex-col gap-1.5"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`cm-toast-enter rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-md backdrop-blur-md ${
                  t.tone === 'success'
                    ? 'border-emerald-200 bg-[#E6F4EA] text-[#1E8E3E]'
                    : t.tone === 'warn'
                      ? 'border-amber-200 bg-[#FEF7E0] text-[#B06000]'
                      : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Authentic 3-Zone Google Meet Bottom Control Bar */}
      <footer className="cm-safe-bottom flex min-h-[72px] shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-2 pt-2 sm:min-h-[76px] sm:px-5 sm:pt-0">
        {/* Left Zone: Clock & Meeting Code */}
        <div className="hidden min-w-[180px] items-center gap-2.5 text-sm font-medium text-slate-700 md:flex">
          <span className="tabular-nums">{meetingClock}</span>
          <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
          <button
            type="button"
            onClick={handleCopyInvite}
            title="Click to copy meeting link"
            className="truncate font-mono text-xs font-semibold text-slate-600 transition-colors hover:text-[#1A73E8]"
          >
            {meetingId}
          </button>
        </div>

        {/* Center Zone: Core Controls */}
        <div
          role="toolbar"
          aria-label="Meeting controls"
          className="cm-no-scrollbar mx-auto flex max-w-full items-center gap-1.5 overflow-x-auto px-1 py-1 sm:gap-2.5"
        >
          {/* Mic */}
          <ControlButton
            active={rtc.micOn}
            danger={!rtc.micOn}
            disabled={!isAdmin && !allowStudentAV}
            label={rtc.micOn ? 'Mute microphone' : 'Unmute microphone'}
            onClick={() => {
              sounds.toggle(!rtc.micOn);
              void rtc.toggleMic();
            }}
          >
            {rtc.micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </ControlButton>

          {/* Camera */}
          <ControlButton
            active={rtc.camOn}
            danger={!rtc.camOn}
            disabled={!isAdmin && !allowStudentAV}
            label={rtc.camOn ? 'Turn off camera' : 'Turn on camera'}
            onClick={() => {
              sounds.toggle(!rtc.camOn);
              void rtc.toggleCam();
            }}
          >
            {rtc.camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </ControlButton>

          {/* Teacher Screen Share */}
          {isAdmin && (
            <ControlButton
              active={rtc.screenSharing}
              highlight={rtc.screenSharing}
              label={rtc.screenSharing ? 'Stop sharing screen' : 'Share screen'}
              onClick={() => void handleToggleScreenShare()}
            >
              {rtc.screenSharing ? (
                <MonitorOff className="h-5 w-5" />
              ) : (
                <MonitorUp className="h-5 w-5" />
              )}
            </ControlButton>
          )}

          {/* Teacher Whiteboard */}
          {isAdmin && (
            <ControlButton
              active={whiteboardActive}
              highlight={whiteboardActive}
              label={whiteboardActive ? 'Close whiteboard' : 'Open live whiteboard'}
              onClick={handleToggleWhiteboard}
            >
              <Presentation className="h-5 w-5" />
            </ControlButton>
          )}

          {/* Annotate Toggle */}
          {canAnnotate && (
            <ControlButton
              active={annotationOpen}
              highlight={annotationOpen}
              label={annotationOpen ? 'Hide annotation tools' : 'Annotate screen'}
              onClick={() => {
                if (!annotationOpen && !activeScreenStream && !whiteboardActive && isAdmin) {
                  socket?.emit('stage:whiteboard-toggle', { active: true });
                }
                setAnnotationOpen((v) => !v);
              }}
            >
              <PenTool className="h-5 w-5" />
            </ControlButton>
          )}

          {/* Python Lab Toggle */}
          <button
            type="button"
            onClick={() => {
              setPythonOpen((v) => {
                const next = !v;
                if (next) setHasNewTeacherCode(false);
                if (!next) setPythonExpanded(false);
                return next;
              });
            }}
            aria-pressed={pythonOpen}
            aria-label="Toggle Python Lab"
            title="Python Lab"
            className={`relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-xs font-bold transition-colors sm:px-4 ${
              pythonOpen
                ? 'bg-[#1A73E8] text-white shadow-xs'
                : 'bg-[#F1F5F9] text-slate-800 hover:bg-slate-200'
            }`}
          >
            <Code2 className="h-4.5 w-4.5" />
            <span className="hidden sm:inline">Python Lab</span>
            {hasNewTeacherCode && !pythonOpen && (
              <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#34A853] ring-2 ring-white" />
            )}
          </button>

          {/* Raise Hand (students) */}
          {!isAdmin && (
            <ControlButton
              active={myHandRaised}
              amber={myHandRaised}
              label={myHandRaised ? 'Lower hand' : 'Raise hand'}
              onClick={() => socket?.emit('hand:toggle')}
            >
              <Hand className="h-5 w-5" />
            </ControlButton>
          )}

          {/* Mobile utility buttons inline */}
          <div className="flex items-center gap-1.5 md:hidden">
            <ControlButton
              active={sidePanel === 'chat'}
              highlight={sidePanel === 'chat'}
              label="Toggle chat"
              onClick={() => {
                setSidePanel((p) => {
                  const next = p === 'chat' ? 'none' : 'chat';
                  if (next === 'chat') setUnreadChat(0);
                  return next;
                });
              }}
            >
              <MessageSquare className="h-5 w-5" />
            </ControlButton>
            <ControlButton
              active={sidePanel === 'participants'}
              highlight={sidePanel === 'participants'}
              label="Toggle participants"
              onClick={() =>
                setSidePanel((p) => (p === 'participants' ? 'none' : 'participants'))
              }
            >
              <Users className="h-5 w-5" />
            </ControlButton>
          </div>

          {/* Leave / End Call */}
          <button
            type="button"
            onClick={() => (isAdmin ? setLeaveDialogOpen(true) : handleLeave())}
            aria-label={isAdmin ? 'Leave or end meeting' : 'Leave meeting'}
            title={isAdmin ? 'Leave or end meeting' : 'Leave meeting'}
            className="ml-1 inline-flex h-11 min-w-[60px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#D93025] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#B3261E]"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>

        {/* Right Zone: People & Chat Utility Icons (Google Meet placement) */}
        <div className="hidden min-w-[180px] items-center justify-end gap-2 md:flex">
          <div className="relative">
            <ControlButton
              active={sidePanel === 'participants'}
              highlight={sidePanel === 'participants'}
              label={`Show participants (${participants.length} online)`}
              onClick={() =>
                setSidePanel((p) => (p === 'participants' ? 'none' : 'participants'))
              }
            >
              <Users className="h-5 w-5" />
            </ControlButton>
            <span className="pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-700 px-1 text-[10px] font-bold text-white">
              {participants.length}
            </span>
          </div>

          <div className="relative">
            <ControlButton
              active={sidePanel === 'chat'}
              highlight={sidePanel === 'chat'}
              label="Toggle chat"
              onClick={() => {
                setSidePanel((p) => {
                  const next = p === 'chat' ? 'none' : 'chat';
                  if (next === 'chat') setUnreadChat(0);
                  return next;
                });
              }}
            >
              <MessageSquare className="h-5 w-5" />
            </ControlButton>
            {unreadChat > 0 && sidePanel !== 'chat' && (
              <span className="pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A73E8] px-1 text-[10px] font-bold text-white">
                {unreadChat > 9 ? '9+' : unreadChat}
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Teacher Leave vs End Confirmation Dialog */}
      <ModalDialog
        open={leaveDialogOpen}
        onClose={() => setLeaveDialogOpen(false)}
        title="Leave or end this session?"
        titleId="leave-session-title"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            You can leave temporarily while keeping the session open, or end the meeting
            for all connected students.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setLeaveDialogOpen(false)}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Stay
            </button>
            <button
              type="button"
              onClick={handleLeave}
              className="min-h-[44px] rounded-xl border border-[#C2D7FB] bg-[#E8F0FE] px-4 text-sm font-semibold text-[#1557B0] hover:bg-[#D2E3FC]"
            >
              Just Leave
            </button>
            <button
              type="button"
              onClick={handleEndMeetingForAll}
              className="min-h-[44px] rounded-xl bg-[#D93025] px-4 text-sm font-semibold text-white hover:bg-[#B3261E]"
            >
              End for Everyone
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}

function ControlButton({
  active,
  danger,
  highlight,
  amber,
  disabled,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  danger?: boolean;
  highlight?: boolean;
  amber?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  let styles = 'bg-[#F1F5F9] text-slate-700 hover:bg-slate-200';
  if (highlight) styles = 'bg-[#1A73E8] text-white shadow-xs hover:bg-[#1557B0]';
  else if (amber) styles = 'bg-[#FEF7E0] text-[#B06000] ring-1 ring-[#FDE293] hover:bg-[#FEEFC3]';
  else if (danger) styles = 'bg-[#FCE8E6] text-[#D93025] hover:bg-[#FAD2CF]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  );
}
