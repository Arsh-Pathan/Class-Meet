import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnnotationItem,
  AnnotationPoint,
  AnnotationTool,
  DrawableAnnotationTool,
  WhiteboardViewport,
} from '../../types';

export interface RemotePointer {
  authorId: string;
  authorName: string;
  x: number;
  y: number;
  active: boolean;
  updatedAt: number;
}

const DEFAULT_VIEWPORT: WhiteboardViewport = { panX: 0, panY: 0, zoom: 1 };

interface AnnotationCanvasProps {
  annotations: AnnotationItem[];
  previewAnnotations: Map<string, AnnotationItem>;
  remotePointers: Map<string, RemotePointer>;
  active: boolean; // whether current user can draw right now
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  selectedId: string | null;
  whiteboardActive?: boolean;
  viewport?: WhiteboardViewport;
  onViewportChange?: (view: WhiteboardViewport) => void;
  onDropImage?: (file: File, worldPos: AnnotationPoint) => void;
  onSelectChange: (id: string | null) => void;
  onPreview: (item: AnnotationItem) => void;
  onCommit: (item: AnnotationItem) => void;
  onUpdate: (item: AnnotationItem) => void;
  onPointerMove: (x: number, y: number, active: boolean) => void;
  canEditItem: (item: AnnotationItem) => boolean;
  userId: string;
  userName: string;
}

function getBounds(item: AnnotationItem) {
  if (item.tool === 'image' && item.points.length > 0) {
    const p = item.points[0];
    const iw = item.width ?? 0.36;
    const ih = item.height ?? 0.27;
    return { minX: p.x, minY: p.y, maxX: p.x + iw, maxY: p.y + ih };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of item.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  if (item.tool === 'text') {
    const approxW = Math.max(0.06, (item.text?.length || 1) * 0.0095);
    maxX = minX + approxW;
    maxY = minY + 0.055;
  }
  return { minX, minY, maxX, maxY };
}

function drawAnnotationItem(
  ctx: CanvasRenderingContext2D,
  item: AnnotationItem,
  w: number,
  h: number,
  isSelected: boolean,
  zoom: number,
  imageCache: Map<string, HTMLImageElement>,
  onImageLoaded: () => void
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

  if (item.tool === 'image' && item.imageData) {
    const p = px(item.points[0]);
    const iw = (item.width ?? 0.36) * w;
    const ih = (item.height ?? 0.27) * h;

    let img = imageCache.get(item.id);
    if (!img || img.dataset.src !== item.imageData) {
      img = new Image();
      img.dataset.src = item.imageData;
      img.onload = onImageLoaded;
      img.src = item.imageData;
      imageCache.set(item.id, img);
    }

    // Subtle crisp frame behind image
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
    ctx.shadowBlur = 12 / zoom;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, iw, ih, 8 / zoom);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, iw, ih, 8 / zoom);
      ctx.clip();
      ctx.drawImage(img, p.x, p.y, iw, ih);
      ctx.restore();
    }

    ctx.strokeStyle = isSelected ? '#1A73E8' : 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = (isSelected ? 2 : 1) / zoom;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, iw, ih, 8 / zoom);
    ctx.stroke();

    if (isSelected) {
      const hs = 11 / zoom;
      ctx.fillStyle = '#1A73E8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.roundRect(p.x + iw - hs / 2, p.y + ih - hs / 2, hs, hs, 3 / zoom);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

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
    const fontSize = Math.max(
      15,
      Math.round((item.strokeWidth * 2.5 + 11) * Math.max(0.85, Math.min(1.4, w / 960)))
    );
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'top';
    const metrics = ctx.measureText(item.text);
    const padX = 8;
    const padY = 5;
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;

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
    const box = getBounds(item);
    ctx.setLineDash([5 / zoom, 4 / zoom]);
    ctx.strokeStyle = '#1A73E8';
    ctx.lineWidth = 2 / zoom;
    const pad = 8 / zoom;
    ctx.strokeRect(
      box.minX * w - pad,
      box.minY * h - pad,
      (box.maxX - box.minX) * w + pad * 2,
      (box.maxY - box.minY) * h + pad * 2
    );
  }

  ctx.restore();
}

function hitTest(item: AnnotationItem, pt: AnnotationPoint, zoom: number): boolean {
  const b = getBounds(item);
  const tol = 0.025 / zoom;
  return (
    pt.x >= b.minX - tol &&
    pt.x <= b.maxX + tol &&
    pt.y >= b.minY - tol &&
    pt.y <= b.maxY + tol
  );
}

function hitTestResizeHandle(
  item: AnnotationItem,
  pt: AnnotationPoint,
  w: number,
  h: number,
  zoom: number
): boolean {
  if (item.tool !== 'image' || item.points.length === 0) return false;
  const hx = (item.points[0].x + (item.width ?? 0.36)) * w;
  const hy = (item.points[0].y + (item.height ?? 0.27)) * h;
  const px = pt.x * w;
  const py = pt.y * h;
  const tol = 14 / zoom;
  return Math.abs(px - hx) <= tol && Math.abs(py - hy) <= tol;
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
  whiteboardActive = false,
  viewport,
  onViewportChange,
  onDropImage,
  onSelectChange,
  onPreview,
  onCommit,
  onUpdate,
  onPointerMove,
  canEditItem,
  userId,
  userName,
}: AnnotationCanvasProps) {
  const view = whiteboardActive ? viewport || DEFAULT_VIEWPORT : DEFAULT_VIEWPORT;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<AnnotationItem | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const dragMoveRef = useRef<{
    item: AnnotationItem;
    origin: AnnotationPoint;
    originalPoints: AnnotationPoint[];
  } | null>(null);
  const resizeImageRef = useRef<{
    item: AnnotationItem;
    aspect: number;
  } | null>(null);
  const localPointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const lastPreviewEmitRef = useRef(0);
  const lastPointerEmitRef = useRef(0);

  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [textInput, setTextInput] = useState<{ x: number; y: number; value: string } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const textRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textInput) {
      window.setTimeout(() => textRef.current?.focus(), 0);
    }
  }, [textInput]);

  // Hold Space to pan smoothly on the infinite whiteboard
  useEffect(() => {
    if (!whiteboardActive) {
      setSpaceHeld(false);
      return;
    }
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.code === 'Space' && !e.repeat) {
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
        setIsPanning(false);
        panDragRef.current = null;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [whiteboardActive]);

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

    // Apply infinite canvas pan & zoom transform when whiteboard is active
    ctx.save();
    ctx.translate(-view.panX * view.zoom * size.w, -view.panY * view.zoom * size.h);
    ctx.scale(view.zoom, view.zoom);

    const rerender = () => {
      requestAnimationFrame(() => renderCanvas());
    };

    // Draw images beneath strokes so teachers can draw arrows/circles RIGHT ON TOP of pasted screenshots!
    const images = annotations.filter((a) => a.tool === 'image');
    const strokes = annotations.filter((a) => a.tool !== 'image');

    for (const item of images) {
      drawAnnotationItem(ctx, item, size.w, size.h, item.id === selectedId, view.zoom, imageCacheRef.current, rerender);
    }
    for (const item of strokes) {
      drawAnnotationItem(ctx, item, size.w, size.h, item.id === selectedId, view.zoom, imageCacheRef.current, rerender);
    }
    for (const preview of previewAnnotations.values()) {
      drawAnnotationItem(ctx, preview, size.w, size.h, false, view.zoom, imageCacheRef.current, rerender);
    }
    if (draftRef.current) {
      drawAnnotationItem(ctx, draftRef.current, size.w, size.h, false, view.zoom, imageCacheRef.current, rerender);
    }

    // Draw remote laser pointers in world coordinates
    const now = Date.now();
    for (const ptr of remotePointers.values()) {
      if (!ptr.active || now - ptr.updatedAt > 2500) continue;
      drawLaserDot(ctx, ptr.x * size.w, ptr.y * size.h, view.zoom, ptr.authorName);
    }

    // Draw local laser pointer
    if (active && tool === 'pointer' && localPointerRef.current.active) {
      drawLaserDot(
        ctx,
        localPointerRef.current.x * size.w,
        localPointerRef.current.y * size.h,
        view.zoom
      );
    }

    ctx.restore();
  }, [annotations, previewAnnotations, remotePointers, selectedId, active, tool, size, view]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const toWorld = (clientX: number, clientY: number): AnnotationPoint => {
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    if (whiteboardActive) {
      return {
        x: Math.max(-20, Math.min(20, sx / (view.zoom * rect.width) + view.panX)),
        y: Math.max(-20, Math.min(20, sy / (view.zoom * rect.height) + view.panY)),
      };
    }
    return {
      x: Math.max(0, Math.min(1, sx / rect.width)),
      y: Math.max(0, Math.min(1, sy / rect.height)),
    };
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

  const handleWheel = (e: React.WheelEvent) => {
    if (!whiteboardActive || !onViewportChange) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    e.preventDefault();

    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.25, Math.min(3, Number((view.zoom * factor).toFixed(3))));
    const worldX = mx / (view.zoom * rect.width) + view.panX;
    const worldY = my / (view.zoom * rect.height) + view.panY;
    const nextPanX = Math.max(-10, Math.min(10, worldX - mx / (nextZoom * rect.width)));
    const nextPanY = Math.max(-10, Math.min(10, worldY - my / (nextZoom * rect.height)));
    onViewportChange({ panX: nextPanX, panY: nextPanY, zoom: nextZoom });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    // Allow anyone to pan the infinite whiteboard with middle mouse, Space+drag, or Pan tool
    const shouldPan =
      whiteboardActive &&
      Boolean(onViewportChange) &&
      (e.button === 1 || spaceHeld || (active && tool === 'pan'));

    if (shouldPan) {
      e.preventDefault();
      panDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: view.panX,
        startPanY: view.panY,
      };
      setIsPanning(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (!active || e.button !== 0) return;
    const pt = toWorld(e.clientX, e.clientY);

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
      // First check if resizing currently selected image
      if (selectedId) {
        const sel = annotations.find((a) => a.id === selectedId);
        if (sel && sel.tool === 'image' && canEditItem(sel) && hitTestResizeHandle(sel, pt, size.w, size.h, view.zoom)) {
          const aspect = (sel.width ?? 0.36) / Math.max(0.01, sel.height ?? 0.27);
          resizeImageRef.current = { item: sel, aspect };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }

      // Hit-test topmost strokes first, then images
      const ordered = [
        ...annotations.filter((a) => a.tool === 'image'),
        ...annotations.filter((a) => a.tool !== 'image'),
      ];
      for (let i = ordered.length - 1; i >= 0; i--) {
        const candidate = ordered[i];
        if (hitTest(candidate, pt, view.zoom) && canEditItem(candidate)) {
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
    if (panDragRef.current && onViewportChange && size.w > 0 && size.h > 0) {
      const dx = e.clientX - panDragRef.current.startClientX;
      const dy = e.clientY - panDragRef.current.startClientY;
      onViewportChange({
        panX: Math.max(-10, Math.min(10, panDragRef.current.startPanX - dx / (view.zoom * size.w))),
        panY: Math.max(-10, Math.min(10, panDragRef.current.startPanY - dy / (view.zoom * size.h))),
        zoom: view.zoom,
      });
      return;
    }

    if (!active) return;
    const pt = toWorld(e.clientX, e.clientY);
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

    if (resizeImageRef.current) {
      const { item, aspect } = resizeImageRef.current;
      const origin = item.points[0];
      const nextW = Math.max(0.06, Math.min(3.5, pt.x - origin.x));
      const nextH = Math.max(0.04, Math.min(3.5, nextW / Math.max(0.1, aspect)));
      const updated: AnnotationItem = { ...item, width: nextW, height: nextH };
      resizeImageRef.current.item = updated;
      if (now - lastPreviewEmitRef.current > 40) {
        lastPreviewEmitRef.current = now;
        onUpdate(updated);
      }
      return;
    }

    if (dragMoveRef.current) {
      const { item, origin, originalPoints } = dragMoveRef.current;
      const dx = pt.x - origin.x;
      const dy = pt.y - origin.y;
      const clamp = (v: number) => (whiteboardActive ? Math.max(-20, Math.min(20, v)) : Math.max(0, Math.min(1, v)));
      const moved: AnnotationItem = {
        ...item,
        points: originalPoints.map((p) => ({
          x: clamp(p.x + dx),
          y: clamp(p.y + dy),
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
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (!active) return;

    if (tool === 'pointer') {
      localPointerRef.current.active = false;
      onPointerMove(0, 0, false);
      renderCanvas();
      return;
    }

    if (resizeImageRef.current) {
      onUpdate(resizeImageRef.current.item);
      resizeImageRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (dragMoveRef.current) {
      onUpdate(dragMoveRef.current.item);
      dragMoveRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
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

  const handleDragOver = (e: React.DragEvent) => {
    if (!active || !onDropImage) return;
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      setDragOver(true);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    setDragOver(false);
    if (!active || !onDropImage) return;
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    const pt = toWorld(e.clientX, e.clientY);
    onDropImage(file, pt);
  };

  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : whiteboardActive && (spaceHeld || (active && tool === 'pan'))
      ? 'cursor-grab'
      : !active
        ? whiteboardActive
          ? 'cursor-grab'
          : 'pointer-events-none'
        : tool === 'select'
          ? 'cursor-default'
          : tool === 'text'
            ? 'cursor-text'
            : tool === 'pointer'
              ? 'cursor-none'
              : 'cursor-crosshair';

  const screenTextPos = textInput
    ? {
        left: (textInput.x - view.panX) * view.zoom * size.w,
        top: (textInput.y - view.panY) * view.zoom * size.h,
      }
    : null;

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 z-10 ${cursorClass} ${dragOver ? 'ring-3 ring-inset ring-[#1A73E8] bg-[#E8F0FE]/20' : ''}`}
      style={{ touchAction: active || whiteboardActive ? 'none' : 'auto' }}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMoveEvent}
      onPointerUp={handlePointerUp}
      onDragOver={handleDragOver}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onPointerLeave={() => {
        if (tool === 'pointer' && localPointerRef.current.active) {
          localPointerRef.current.active = false;
          onPointerMove(0, 0, false);
          renderCanvas();
        }
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Drop overlay hint */}
      {dragOver && (
        <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#1A73E8] bg-white/75 text-sm font-bold text-[#1557B0] backdrop-blur-xs">
          Drop image to place on whiteboard
        </div>
      )}

      {/* Inline floating text annotation input */}
      {textInput && screenTextPos && (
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
            left: Math.max(8, Math.min(size.w - 180, screenTextPos.left)),
            top: Math.max(8, Math.min(size.h - 40, screenTextPos.top)),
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
  zoom: number,
  label?: string
) {
  ctx.save();
  const inv = 1 / Math.max(0.25, zoom);
  const grad = ctx.createRadialGradient(x, y, 2 * inv, x, y, 20 * inv);
  grad.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
  grad.addColorStop(0.4, 'rgba(239, 68, 68, 0.45)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, 20 * inv, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, 4.5 * inv, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2 * inv;
  ctx.stroke();

  if (label) {
    ctx.font = `600 ${11 * inv}px "Plus Jakarta Sans", sans-serif`;
    const w = ctx.measureText(label).width + 10 * inv;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x + 12 * inv, y - 10 * inv, w, 20 * inv, 6 * inv);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, x + 17 * inv, y + 4 * inv);
  }
  ctx.restore();
}
