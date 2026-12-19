import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { AnnotationItem, AnnotationPoint, AnnotationTool, DrawableAnnotationTool } from '../../types';

export interface RemotePointer {
  authorId: string;
  authorName: string;
  x: number;
  y: number;
  active: boolean;
  updatedAt: number;
}

interface AnnotationCanvasProps {
  annotations: AnnotationItem[];
  previewAnnotations: Map<string, AnnotationItem>;
  remotePointers: Map<string, RemotePointer>;
  active: boolean; // whether current user can draw right now
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  selectedId: string | null;
  onSelectChange: (id: string | null) => void;
  onPreview: (item: AnnotationItem) => void;
  onCommit: (item: AnnotationItem) => void;
  onUpdate: (item: AnnotationItem) => void;
  onPointerMove: (x: number, y: number, active: boolean) => void;
  canEditItem: (item: AnnotationItem) => boolean;
  userId: string;
  userName: string;
}

function drawAnnotationItem(
  ctx: CanvasRenderingContext2D,
  item: AnnotationItem,
  w: number,
  h: number,
  isSelected: boolean
) {
  if (!item.points || item.points.length === 0) return;

  const px = (p: AnnotationPoint) => ({ x: p.x * w, y: p.y * h });
  const scaleWidth = Math.max(1.5, item.strokeWidth * Math.max(0.75, Math.min(1.8, w / 960)));

  ctx.save();
  ctx.strokeStyle = item.color;
  ctx.fillStyle = item.color;
  ctx.lineWidth = scaleWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.tool === 'freehand') {
    const pts = item.points.map(px);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      ctx.arc(pts[0].x, pts[0].y, scaleWidth * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  } else if (item.tool === 'arrow' && item.points.length >= 2) {
    const start = px(item.points[0]);
    const end = px(item.points[item.points.length - 1]);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = Math.max(12, scaleWidth * 4.2);

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6.5),
      end.y - headLen * Math.sin(angle - Math.PI / 6.5)
    );
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6.5),
      end.y - headLen * Math.sin(angle + Math.PI / 6.5)
    );
    ctx.closePath();
    ctx.fill();
  } else if (item.tool === 'rect' && item.points.length >= 2) {
    const a = px(item.points[0]);
    const b = px(item.points[item.points.length - 1]);
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const rw = Math.abs(b.x - a.x);
    const rh = Math.abs(b.y - a.y);
    ctx.strokeRect(x, y, rw, rh);
  } else if (item.tool === 'circle' && item.points.length >= 2) {
    const a = px(item.points[0]);
    const b = px(item.points[item.points.length - 1]);
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const rx = Math.abs(b.x - a.x) / 2;
    const ry = Math.abs(b.y - a.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (item.tool === 'text' && item.text) {
    const pos = px(item.points[0]);
    const fontSize = Math.max(15, Math.round((item.strokeWidth * 2.5 + 11) * Math.max(0.85, Math.min(1.4, w / 960))));
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'top';
    const metrics = ctx.measureText(item.text);
    const padX = 8;
    const padY = 5;
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;

    // Subtle high-contrast backdrop pill so text is readable over any screen content
    const isLight = ['#ffffff', '#f9ab00'].includes(item.color.toLowerCase());
    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(pos.x - padX, pos.y - padY, boxW, boxH, 7);
    ctx.fill();
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = item.color;
    ctx.fillText(item.text, pos.x, pos.y);
  }

  // Selection bounding box highlight
  if (isSelected) {
    const box = getNormalizedBounds(item);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#1A73E8';
    ctx.lineWidth = 2;
    const pad = 8;
    ctx.strokeRect(
      box.minX * w - pad,
      box.minY * h - pad,
      (box.maxX - box.minX) * w + pad * 2,
      (box.maxY - box.minY) * h + pad * 2
    );
  }

  ctx.restore();
}

function getNormalizedBounds(item: AnnotationItem) {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const p of item.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (item.tool === 'text') {
    const approxW = Math.max(0.06, ((item.text?.length || 1) * 0.0095));
    maxX = Math.min(1, minX + approxW);
    maxY = Math.min(1, minY + 0.055);
  }
  return { minX, minY, maxX, maxY };
}

function hitTest(item: AnnotationItem, pt: AnnotationPoint): boolean {
  const b = getNormalizedBounds(item);
  const tol = 0.025;
  return (
    pt.x >= b.minX - tol &&
    pt.x <= b.maxX + tol &&
    pt.y >= b.minY - tol &&
    pt.y <= b.maxY + tol
  );
}

export function AnnotationCanvas({
  annotations,
  previewAnnotations,
  remotePointers,
  active,
  tool,
  color,
  strokeWidth,
  selectedId,
  onSelectChange,
  onPreview,
  onCommit,
  onUpdate,
  onPointerMove,
  canEditItem,
  userId,
  userName,
}: AnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<AnnotationItem | null>(null);
  const dragMoveRef = useRef<{
    item: AnnotationItem;
    origin: AnnotationPoint;
    originalPoints: AnnotationPoint[];
  } | null>(null);
  const localPointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const lastPreviewEmitRef = useRef(0);
  const lastPointerEmitRef = useRef(0);

  const [textInput, setTextInput] = useState<{ x: number; y: number; value: string } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const textRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textInput) {
      window.setTimeout(() => textRef.current?.focus(), 0);
    }
  }, [textInput]);

  // Track exact container size with ResizeObserver for crisp DPR rendering
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w <= 0 || size.h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(size.w * dpr);
    const targetH = Math.round(size.h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    for (const item of annotations) {
      drawAnnotationItem(ctx, item, size.w, size.h, item.id === selectedId);
    }

    for (const preview of previewAnnotations.values()) {
      drawAnnotationItem(ctx, preview, size.w, size.h, false);
    }

    if (draftRef.current) {
      drawAnnotationItem(ctx, draftRef.current, size.w, size.h, false);
    }

    // Draw remote laser pointers
    const now = Date.now();
    for (const ptr of remotePointers.values()) {
      if (!ptr.active || now - ptr.updatedAt > 2500) continue;
      drawLaserDot(ctx, ptr.x * size.w, ptr.y * size.h, ptr.authorName);
    }

    // Draw local laser pointer
    if (active && tool === 'pointer' && localPointerRef.current.active) {
      drawLaserDot(
        ctx,
        localPointerRef.current.x * size.w,
        localPointerRef.current.y * size.h
      );
    }
  }, [annotations, previewAnnotations, remotePointers, selectedId, active, tool, size]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const toNormalized = (e: React.PointerEvent): AnnotationPoint => {
    const rect = containerRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const commitText = () => {
    if (!textInput) return;
    const val = textInput.value.trim();
    if (val) {
      onCommit({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tool: 'text',
        color,
        strokeWidth,
        points: [{ x: textInput.x, y: textInput.y }],
        text: val,
        authorId: userId,
        authorName: userName,
        createdAt: Date.now(),
      });
    }
    setTextInput(null);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!active || e.button !== 0) return;
    const pt = toNormalized(e);

    if (tool === 'text') {
      if (textInput) commitText();
      setTextInput({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    if (tool === 'pointer') {
      localPointerRef.current = { x: pt.x, y: pt.y, active: true };
      onPointerMove(pt.x, pt.y, true);
      renderCanvas();
      return;
    }

    if (tool === 'select') {
      // Find topmost annotation matching pointer
      for (let i = annotations.length - 1; i >= 0; i--) {
        const candidate = annotations[i];
        if (hitTest(candidate, pt) && canEditItem(candidate)) {
          onSelectChange(candidate.id);
          dragMoveRef.current = {
            item: candidate,
            origin: pt,
            originalPoints: candidate.points.map((p) => ({ ...p })),
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
      onSelectChange(null);
      return;
    }

    // Drawing tools: freehand, arrow, rect, circle
    onSelectChange(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    const drawableTool = tool as DrawableAnnotationTool;
    draftRef.current = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tool: drawableTool,
      color,
      strokeWidth,
      points: drawableTool === 'freehand' ? [pt] : [pt, pt],
      authorId: userId,
      authorName: userName,
      createdAt: Date.now(),
    };
    renderCanvas();
  };

  const handlePointerMoveEvent = (e: React.PointerEvent) => {
    if (!active) return;
    const pt = toNormalized(e);
    const now = Date.now();

    if (tool === 'pointer') {
      localPointerRef.current = { x: pt.x, y: pt.y, active: true };
      if (now - lastPointerEmitRef.current > 32) {
        lastPointerEmitRef.current = now;
        onPointerMove(pt.x, pt.y, true);
      }
      renderCanvas();
      return;
    }

    if (dragMoveRef.current) {
      const { item, origin, originalPoints } = dragMoveRef.current;
      const dx = pt.x - origin.x;
      const dy = pt.y - origin.y;
      const moved: AnnotationItem = {
        ...item,
        points: originalPoints.map((p) => ({
          x: Math.max(0, Math.min(1, p.x + dx)),
          y: Math.max(0, Math.min(1, p.y + dy)),
        })),
      };
      dragMoveRef.current.item = moved;
      if (now - lastPreviewEmitRef.current > 40) {
        lastPreviewEmitRef.current = now;
        onUpdate(moved);
      }
      return;
    }

    if (!draftRef.current) return;
    if (draftRef.current.tool === 'freehand') {
      draftRef.current.points.push(pt);
    } else {
      draftRef.current.points = [draftRef.current.points[0], pt];
    }

    if (now - lastPreviewEmitRef.current > 40) {
      lastPreviewEmitRef.current = now;
      onPreview({ ...draftRef.current, points: [...draftRef.current.points] });
    }
    renderCanvas();
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!active) return;

    if (tool === 'pointer') {
      localPointerRef.current.active = false;
      onPointerMove(0, 0, false);
      renderCanvas();
      return;
    }

    if (dragMoveRef.current) {
      onUpdate(dragMoveRef.current.item);
      dragMoveRef.current = null;
      return;
    }

    if (!draftRef.current) return;
    const finalItem = { ...draftRef.current, points: [...draftRef.current.points] };
    draftRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    onCommit(finalItem);
    renderCanvas();
  };

  const cursorClass = !active
    ? 'pointer-events-none'
    : tool === 'select'
      ? 'cursor-default'
      : tool === 'text'
        ? 'cursor-text'
        : tool === 'pointer'
          ? 'cursor-none'
          : 'cursor-crosshair';

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 z-10 ${cursorClass}`}
      style={{ touchAction: active ? 'none' : 'auto' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMoveEvent}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (tool === 'pointer' && localPointerRef.current.active) {
          localPointerRef.current.active = false;
          onPointerMove(0, 0, false);
          renderCanvas();
        }
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full block" />

      {/* Inline floating text annotation input */}
      {textInput && (
        <input
          ref={textRef}
          type="text"
          value={textInput.value}
          onChange={(e) => setTextInput({ ...textInput, value: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitText();
            } else if (e.key === 'Escape') {
              setTextInput(null);
            }
          }}
          onBlur={commitText}
          placeholder="Type note & press Enter…"
          aria-label="Text annotation input"
          className="absolute z-20 min-w-[160px] rounded-lg border-2 border-[#1A73E8] bg-white/95 px-2.5 py-1 text-sm font-bold text-slate-900 shadow-lg focus:outline-none"
          style={{
            left: `min(${(textInput.x * 100).toFixed(2)}%, calc(100% - 180px))`,
            top: `min(${(textInput.y * 100).toFixed(2)}%, calc(100% - 40px))`,
            color: color.toLowerCase() === '#ffffff' ? '#111827' : color,
          }}
        />
      )}
    </div>
  );
}

function drawLaserDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label?: string
) {
  ctx.save();
  const grad = ctx.createRadialGradient(x, y, 2, x, y, 20);
  grad.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
  grad.addColorStop(0.4, 'rgba(239, 68, 68, 0.45)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (label) {
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x + 12, y - 10, w, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, x + 17, y + 4);
  }
  ctx.restore();
}
