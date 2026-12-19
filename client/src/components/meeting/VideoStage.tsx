import { useEffect, useRef, useState } from 'react';
import { Hand, Maximize2, Mic, MicOff, Minimize2, MonitorUp, Presentation, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { UserAvatar } from '../UserAvatar';
import type { AnnotationItem, AnnotationPoint, AnnotationTool, RoomParticipant, WhiteboardViewport } from '../../types';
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
  whiteboardView: WhiteboardViewport;
  onWhiteboardViewChange: (view: WhiteboardViewport) => void;
  onInsertImage: (file: File, worldPos?: AnnotationPoint) => void;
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
    whiteboardView,
    onWhiteboardViewChange,
    onInsertImage,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const [overlayRect, setOverlayRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>({ left: 0, top: 0, width: 0, height: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleStageFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  };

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

  const zoomBy = (factor: number) => {
    const nextZoom = Math.max(0.25, Math.min(3, Number((whiteboardView.zoom * factor).toFixed(2))));
    const cw = containerRef.current?.clientWidth || 1;
    const ch = containerRef.current?.clientHeight || 1;
    const mx = cw / 2;
    const my = ch / 2;
    const wx = mx / (whiteboardView.zoom * cw) + whiteboardView.panX;
    const wy = my / (whiteboardView.zoom * ch) + whiteboardView.panY;
    onWhiteboardViewChange({
      zoom: nextZoom,
      panX: Math.max(-10, Math.min(10, wx - mx / (nextZoom * cw))),
      panY: Math.max(-10, Math.min(10, wy - my / (nextZoom * ch))),
    });
  };

  const dotStep = Math.max(10, 24 * whiteboardView.zoom);
  const dotOffsetX = -whiteboardView.panX * whiteboardView.zoom * (overlayRect.width || 1);
  const dotOffsetY = -whiteboardView.panY * whiteboardView.zoom * (overlayRect.height || 1);

  return (
    <div className="relative flex h-full w-full flex-col gap-2 overflow-hidden">
      {/* Main Presentation Stage OR Participant Grid */}
      <div
        ref={containerRef}
        className={`relative flex-1 overflow-hidden rounded-2xl border border-slate-200 shadow-xs ${
          whiteboardActive ? 'cm-whiteboard-bg' : hasPresentation ? 'bg-[#F1F5F9]' : 'bg-white'
        }`}
        style={
          whiteboardActive
            ? {
                backgroundSize: `${dotStep}px ${dotStep}px`,
                backgroundPosition: `${dotOffsetX}px ${dotOffsetY}px`,
              }
            : undefined
        }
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
                  Infinite Teaching Whiteboard
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Draw anywhere, scroll to zoom, Space+drag to pan, or paste images with <strong className="font-semibold text-slate-500">Ctrl+V</strong>.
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
                whiteboardActive={whiteboardActive}
                viewport={whiteboardView}
                onViewportChange={onWhiteboardViewChange}
                onDropImage={(file, pt) => onInsertImage(file, pt)}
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
            <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/92 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#34A853]" />
              {whiteboardActive
                ? 'Live Whiteboard'
                : isLocalScreenShare
                  ? 'You are presenting your screen'
                  : `${screenSharerName || 'Teacher'} is presenting`}
            </div>

            {/* Top-right Zoom HUD (whiteboard) + Fullscreen button */}
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              {whiteboardActive && (
                <div className="hidden items-center gap-0.5 rounded-full border border-slate-200 bg-white/92 px-1.5 py-1 text-xs font-semibold text-slate-700 shadow-xs backdrop-blur-md sm:flex">
                  <button
                    type="button"
                    onClick={() => zoomBy(1 / 1.2)}
                    aria-label="Zoom out"
                    title="Zoom out"
                    className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-slate-100 hover:text-[#1A73E8]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onWhiteboardViewChange({ panX: 0, panY: 0, zoom: 1 })}
                    title="Reset zoom & position"
                    className="min-w-[46px] rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold hover:bg-slate-100"
                  >
                    {Math.round(whiteboardView.zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => zoomBy(1.2)}
                    aria-label="Zoom in"
                    title="Zoom in"
                    className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-slate-100 hover:text-[#1A73E8]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  {(whiteboardView.panX !== 0 || whiteboardView.panY !== 0 || whiteboardView.zoom !== 1) && (
                    <button
                      type="button"
                      onClick={() => onWhiteboardViewChange({ panX: 0, panY: 0, zoom: 1 })}
                      aria-label="Reset whiteboard view"
                      title="Reset view"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#1A73E8]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={toggleStageFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'View fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/92 text-slate-700 shadow-xs backdrop-blur-md transition-colors hover:bg-white hover:text-[#1A73E8]"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </>
        ) : (
          /* No screen share active — Clean Google Meet style Tile Grid (fits viewport cleanly, zero clipping) */
          <div className="cm-scroll-light flex h-full w-full min-h-0 flex-col items-center justify-center overflow-y-auto p-3 sm:p-4">
            {participants.length === 1 && isAdmin ? (
              <div className="my-auto max-w-md rounded-3xl border border-slate-200 bg-[#F8FAFC] p-8 text-center shadow-xs">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
                  <MonitorUp className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  Ready to teach your Python lecture?
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Share your screen (VS Code, slides, or browser), or open the live whiteboard
                  to draw and explain concepts right away.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={props.onStartScreenShare}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#1A73E8] px-5 text-sm font-semibold text-white shadow-xs hover:bg-[#1557B0]"
                  >
                    <MonitorUp className="h-4 w-4" />
                    Share Screen
                  </button>
                  <button
                    type="button"
                    onClick={props.onToggleWhiteboard}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#C2D7FB] bg-[#E8F0FE] px-5 text-sm font-semibold text-[#1557B0] hover:bg-[#D2E3FC]"
                  >
                    <Presentation className="h-4 w-4" />
                    Open Whiteboard
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`grid h-full w-full max-w-6xl min-h-0 gap-3 ${
                  participants.length <= 1
                    ? 'max-h-[480px] max-w-2xl grid-cols-1 grid-rows-1'
                    : participants.length === 2
                      ? 'max-h-[460px] grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-1'
                      : participants.length <= 4
                        ? 'grid-cols-1 auto-rows-fr sm:grid-cols-2 sm:grid-rows-2'
                        : 'grid-cols-2 auto-rows-fr lg:grid-cols-3'
                }`}
              >
                {participants.slice(0, 9).map((p, idx) => (
                  <div
                    key={p.socketId}
                    className={`min-h-[120px] min-w-0 ${
                      participants.length === 3 && idx === 2
                        ? 'sm:col-span-2 sm:mx-auto sm:w-[calc(50%-0.375rem)]'
                        : ''
                    }`}
                  >
                    <ParticipantTile
                      participant={p}
                      isSelf={p.socketId === selfSocketId}
                      fill
                      stream={
                        p.socketId === selfSocketId
                          ? localCameraStream
                          : remoteCameraStreams.get(p.socketId) ||
                            remoteCameraStreams.get(p.userId) ||
                            null
                      }
                    />
                  </div>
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
              whiteboardActive={whiteboardActive}
              onInsertImage={(file) => onInsertImage(file)}
            />
          </div>
        )}
      </div>

      {/* Compact Filmstrip when presenting */}
      {hasPresentation && participants.length > 0 && (
        <div className="cm-no-scrollbar flex h-[76px] shrink-0 snap-x snap-mandatory gap-2 overflow-x-auto pb-0.5 sm:h-[92px]">
          {participants.slice(0, 12).map((p) => (
            <div key={p.socketId} className="w-[126px] shrink-0 snap-start sm:w-[156px]">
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
  fill = false,
}: {
  participant: RoomParticipant;
  isSelf: boolean;
  stream: MediaStream | null;
  compact?: boolean;
  fill?: boolean;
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

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden rounded-2xl border bg-white shadow-2xs ${
        participant.handRaised
          ? 'border-[#F9AB00] ring-2 ring-[#FEF7E0]'
          : 'border-slate-200'
      } ${compact ? 'h-full' : fill ? 'h-full w-full' : 'aspect-video min-h-[168px]'}`}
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
        <UserAvatar
          userId={participant.userId}
          fullName={participant.fullName}
          role={participant.role}
          size={compact ? 48 : 80}
          className={compact ? '-translate-y-1.5' : '-translate-y-2'}
        />
      )}

      {/* Hand raised indicator */}
      {participant.handRaised && (
        <div className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#FEF7E0] text-[#B06000] ring-1 ring-[#FDE293] shadow-xs">
          <Hand className="h-3.5 w-3.5" />
        </div>
      )}

      {/* Name badge */}
      <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1">
        <span className="truncate rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-2xs backdrop-blur-xs">
          {isSelf ? `${participant.fullName} (You)` : participant.fullName}
          {participant.role === 'admin' && !compact && (
            <span className="ml-1.5 text-[#1A73E8]">• Teacher</span>
          )}
        </span>
        <span
          className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border shadow-2xs ${
            participant.micOn
              ? 'border-emerald-200 bg-[#E6F4EA] text-[#1E8E3E]'
              : 'border-red-200 bg-[#FCE8E6] text-[#D93025]'
          }`}
          aria-label={participant.micOn ? 'Microphone on' : 'Microphone off'}
        >
          {participant.micOn ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
        </span>
      </div>
    </div>
  );
}
