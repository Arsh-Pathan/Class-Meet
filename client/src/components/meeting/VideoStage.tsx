import { useEffect, useRef, useState } from 'react';
import { Hand, Mic, MicOff, MonitorUp, Presentation } from 'lucide-react';
import type { AnnotationItem, AnnotationTool, RoomParticipant } from '../../types';
import { AnnotationCanvas, type RemotePointer } from './AnnotationCanvas';
import { AnnotationToolbar } from './AnnotationToolbar';

interface VideoStageProps {
  participants: RoomParticipant[];
  selfSocketId: string;
  isAdmin: boolean;
  screenStream: MediaStream | null;
  screenSharerName: string | null;
  isLocalScreenShare: boolean;
  whiteboardActive: boolean;
  remoteCameraStreams: Map<string, MediaStream>;
  localCameraStream: MediaStream | null;
  // Annotation props
  annotationOpen: boolean;
  canAnnotate: boolean;
  annotations: AnnotationItem[];
  previewAnnotations: Map<string, AnnotationItem>;
  remotePointers: Map<string, RemotePointer>;
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  selectedId: string | null;
  allowStudentAnnotations: boolean;
  userId: string;
  userName: string;
  onToolChange: (tool: AnnotationTool) => void;
  onColorChange: (color: string) => void;
  onStrokeWidthChange: (width: number) => void;
  onUndo: () => void;
  onClearAll: () => void;
  onDeleteSelected: () => void;
  onSelectChange: (id: string | null) => void;
  onPreviewAnnotation: (item: AnnotationItem) => void;
  onCommitAnnotation: (item: AnnotationItem) => void;
  onUpdateAnnotation: (item: AnnotationItem) => void;
  onPointerMove: (x: number, y: number, active: boolean) => void;
  onToggleStudentAnnotations: (allow: boolean) => void;
  onStartScreenShare: () => void;
  onToggleWhiteboard: () => void;
}

export function VideoStage(props: VideoStageProps) {
  const {
    participants,
    selfSocketId,
    isAdmin,
    screenStream,
    screenSharerName,
    isLocalScreenShare,
    whiteboardActive,
    remoteCameraStreams,
    localCameraStream,
    annotationOpen,
    canAnnotate,
    annotations,
    previewAnnotations,
    remotePointers,
    tool,
    color,
    strokeWidth,
    selectedId,
    allowStudentAnnotations,
    userId,
    userName,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const [overlayRect, setOverlayRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>({ left: 0, top: 0, width: 0, height: 0 });

  const hasPresentation = Boolean(screenStream) || whiteboardActive;

  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (screenStream) {
      if (vid.srcObject !== screenStream) {
        vid.srcObject = screenStream;
      }
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [screenStream]);

  // Compute exact rendered content box inside container so annotations sit directly on shared screen
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const recalc = () => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) return;

      if (whiteboardActive || !screenStream) {
        setOverlayRect({ left: 0, top: 0, width: cw, height: ch });
        return;
      }

      const vid = screenVideoRef.current;
      const vw = vid?.videoWidth || 0;
      const vh = vid?.videoHeight || 0;
      if (!vw || !vh) {
        setOverlayRect({ left: 0, top: 0, width: cw, height: ch });
        return;
      }

      const containerRatio = cw / ch;
      const videoRatio = vw / vh;
      let width = cw;
      let height = ch;
      let left = 0;
      let top = 0;
      if (videoRatio > containerRatio) {
        height = cw / videoRatio;
        top = (ch - height) / 2;
      } else {
        width = ch * videoRatio;
        left = (cw - width) / 2;
      }
      setOverlayRect({ left, top, width, height });
    };

    recalc();
    const obs = new ResizeObserver(recalc);
    obs.observe(container);
    const vid = screenVideoRef.current;
    vid?.addEventListener('loadedmetadata', recalc);
    vid?.addEventListener('resize', recalc);
    return () => {
      obs.disconnect();
      vid?.removeEventListener('loadedmetadata', recalc);
      vid?.removeEventListener('resize', recalc);
    };
  }, [screenStream, whiteboardActive]);

  const canEditItem = (item: AnnotationItem) => isAdmin || item.authorId === userId;

  return (
    <div className="relative flex h-full w-full flex-col gap-2 overflow-hidden">
      {/* Main Presentation Stage OR Participant Grid */}
      <div
        ref={containerRef}
        className={`relative flex-1 overflow-hidden rounded-2xl border border-white/10 ${
          whiteboardActive ? 'cm-whiteboard-bg' : 'bg-[#12151C]'
        }`}
      >
        {hasPresentation ? (
          <>
            {/* Screen video */}
            {screenStream && !whiteboardActive && (
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                muted={isLocalScreenShare}
                className="h-full w-full object-contain"
              />
            )}

            {/* Shared Whiteboard hint when blank */}
            {whiteboardActive && annotations.length === 0 && previewAnnotations.size === 0 && (
              <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center p-6 text-center text-slate-400">
                <Presentation className="h-10 w-10 text-[#1A73E8]/50" />
                <p className="mt-2 text-sm font-semibold text-slate-600">
                  Interactive Teaching Whiteboard
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Draw diagrams, arrows, or Python explanations — every student sees this live.
                </p>
              </div>
            )}

            {/* Pixel-aligned Annotation Overlay */}
            <div
              className="absolute"
              style={{
                left: overlayRect.left,
                top: overlayRect.top,
                width: overlayRect.width || '100%',
                height: overlayRect.height || '100%',
              }}
            >
              <AnnotationCanvas
                annotations={annotations}
                previewAnnotations={previewAnnotations}
                remotePointers={remotePointers}
                active={annotationOpen && canAnnotate}
                tool={tool}
                color={color}
                strokeWidth={strokeWidth}
                selectedId={selectedId}
                onSelectChange={props.onSelectChange}
                onPreview={props.onPreviewAnnotation}
                onCommit={props.onCommitAnnotation}
                onUpdate={props.onUpdateAnnotation}
                onPointerMove={props.onPointerMove}
                canEditItem={canEditItem}
                userId={userId}
                userName={userName}
              />
            </div>

            {/* Subtle top-left presenter badge */}
            <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-2 rounded-full bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#34A853]" />
              {whiteboardActive
                ? 'Live Whiteboard'
                : isLocalScreenShare
                  ? 'You are presenting your screen'
                  : `${screenSharerName || 'Teacher'} is presenting`}
            </div>
          </>
        ) : (
          /* No screen share active — Clean Google Meet style Tile Grid */
          <div className="flex h-full w-full flex-col items-center justify-center p-4">
            {participants.length === 1 && isAdmin ? (
              <div className="max-w-md rounded-3xl border border-white/10 bg-[#20242E] p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1A73E8]/20 text-blue-400">
                  <MonitorUp className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-white">
                  Ready to teach your Python lecture?
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Share your screen (VS Code, slides, or browser), or open the live whiteboard
                  to draw and explain concepts right away.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={props.onStartScreenShare}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#1A73E8] px-5 text-sm font-semibold text-white hover:bg-[#1557B0]"
                  >
                    <MonitorUp className="h-4 w-4" />
                    Share Screen
                  </button>
                  <button
                    type="button"
                    onClick={props.onToggleWhiteboard}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <Presentation className="h-4 w-4" />
                    Open Whiteboard
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`grid w-full max-w-5xl gap-3 ${
                  participants.length <= 1
                    ? 'max-w-xl grid-cols-1'
                    : participants.length <= 4
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {participants.slice(0, 9).map((p) => (
                  <ParticipantTile
                    key={p.socketId}
                    participant={p}
                    isSelf={p.socketId === selfSocketId}
                    stream={
                      p.socketId === selfSocketId
                        ? localCameraStream
                        : remoteCameraStreams.get(p.socketId) ||
                          remoteCameraStreams.get(p.userId) ||
                          null
                    }
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Floating Annotation Toolbar */}
        {annotationOpen && canAnnotate && hasPresentation && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
            <AnnotationToolbar
              tool={tool}
              onToolChange={props.onToolChange}
              color={color}
              onColorChange={props.onColorChange}
              strokeWidth={strokeWidth}
              onStrokeWidthChange={props.onStrokeWidthChange}
              onUndo={props.onUndo}
              onClearAll={props.onClearAll}
              onDeleteSelected={props.onDeleteSelected}
              hasSelection={Boolean(selectedId)}
              isAdmin={isAdmin}
              allowStudentAnnotations={allowStudentAnnotations}
              onToggleStudentAnnotations={props.onToggleStudentAnnotations}
            />
          </div>
        )}
      </div>

      {/* Compact Filmstrip when presenting */}
      {hasPresentation && participants.length > 0 && (
        <div className="cm-scroll-dark flex h-[86px] shrink-0 gap-2 overflow-x-auto pb-0.5">
          {participants.slice(0, 12).map((p) => (
            <div key={p.socketId} className="w-[148px] shrink-0">
              <ParticipantTile
                compact
                participant={p}
                isSelf={p.socketId === selfSocketId}
                stream={
                  p.socketId === selfSocketId
                    ? localCameraStream
                    : remoteCameraStreams.get(p.socketId) || null
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ParticipantTile({
  participant,
  isSelf,
  stream,
  compact = false,
}: {
  participant: RoomParticipant;
  isSelf: boolean;
  stream: MediaStream | null;
  compact?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const showVideo = Boolean(stream && participant.camOn && stream.getVideoTracks().length > 0);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (stream && (participant.camOn || participant.micOn)) {
      if (vid.srcObject !== stream) {
        vid.srcObject = stream;
      }
      vid.play().catch(() => {});
    }
  }, [stream, participant.camOn, participant.micOn]);

  const initials = participant.fullName
    .split(/\s+/)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const avatarColor =
    participant.role === 'admin' ? 'bg-[#1A73E8]' : 'bg-slate-600';

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border bg-[#232731] ${
        participant.handRaised
          ? 'border-amber-400 ring-1 ring-amber-400/50'
          : 'border-white/10'
      } ${compact ? 'h-full' : 'aspect-video min-h-[160px]'}`}
    >
      {/* Keep hidden audio element attached when cam is off and mic is on */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        className={showVideo ? 'h-full w-full object-cover' : 'hidden'}
      />

      {!showVideo && (
        <div
          className={`flex items-center justify-center rounded-full font-bold text-white ${avatarColor} ${
            compact ? 'h-9 w-9 text-xs' : 'h-16 w-16 text-xl'
          }`}
        >
          {initials || '?'}
        </div>
      )}

      {/* Hand raised indicator */}
      {participant.handRaised && (
        <div className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#F9AB00] text-slate-900 shadow-sm">
          <Hand className="h-3.5 w-3.5" />
        </div>
      )}

      {/* Name badge */}
      <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1">
        <span className="truncate rounded-md bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
          {isSelf ? `${participant.fullName} (You)` : participant.fullName}
          {participant.role === 'admin' && !compact && (
            <span className="ml-1.5 text-blue-300">• Teacher</span>
          )}
        </span>
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            participant.micOn ? 'bg-black/60 text-emerald-400' : 'bg-black/60 text-red-400'
          }`}
          aria-label={participant.micOn ? 'Microphone on' : 'Microphone off'}
        >
          {participant.micOn ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
        </span>
      </div>
    </div>
  );
}
