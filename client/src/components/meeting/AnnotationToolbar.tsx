import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Circle,
  Eraser,
  Hand,
  ImagePlus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  PictureInPicture2,
  Pointer,
  Square,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import type { AnnotationTool } from '../../types';

const COLORS = [
  { hex: '#EF4444', name: 'Red' },
  { hex: '#1A73E8', name: 'Blue' },
  { hex: '#F9AB00', name: 'Yellow' },
  { hex: '#1E8E3E', name: 'Green' },
  { hex: '#FFFFFF', name: 'White' },
  { hex: '#111827', name: 'Black' },
];

const TOOLS: Array<{ id: AnnotationTool; label: string; icon: typeof Pencil; wbOnly?: boolean }> = [
  { id: 'select', label: 'Select / Move / Resize', icon: MousePointer2 },
  { id: 'pan', label: 'Pan Infinite Canvas (or Space+Drag)', icon: Hand, wbOnly: true },
  { id: 'pointer', label: 'Laser Pointer', icon: Pointer },
  { id: 'freehand', label: 'Freehand Pen', icon: Pencil },
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'text', label: 'Text Note', icon: Type },
];

interface DocumentPiP {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

interface AnnotationToolbarProps {
  tool: AnnotationTool;
  onToolChange: (tool: AnnotationTool) => void;
  color: string;
  onColorChange: (color: string) => void;
  strokeWidth: number;
  onStrokeWidthChange: (width: number) => void;
  onUndo: () => void;
  onClearAll: () => void;
  onDeleteSelected?: () => void;
  hasSelection: boolean;
  isAdmin: boolean;
  allowStudentAnnotations: boolean;
  onToggleStudentAnnotations: (allow: boolean) => void;
  whiteboardActive?: boolean;
  onInsertImage?: (file: File) => void;
}

function copyStylesToWindow(targetDoc: Document) {
  for (const styleSheet of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    targetDoc.head.appendChild(styleSheet.cloneNode(true));
  }
}

export function AnnotationToolbar({
  tool,
  onToolChange,
  color,
  onColorChange,
  strokeWidth,
  onStrokeWidthChange,
  onUndo,
  onClearAll,
  onDeleteSelected,
  hasSelection,
  isAdmin,
  allowStudentAnnotations,
  onToggleStudentAnnotations,
  whiteboardActive = false,
  onInsertImage,
}: AnnotationToolbarProps) {
  const [popWin, setPopWin] = useState<Window | null>(null);

  // Clean up pop-out window on unmount
  useEffect(() => {
    return () => {
      if (popWin && !popWin.closed) {
        popWin.close();
      }
    };
  }, [popWin]);

  // Forward keyboard shortcuts from inside pop-out window
  useEffect(() => {
    if (!popWin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        onClearAll();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        onUndo();
      }
    };
    const onPageHide = () => setPopWin(null);
    popWin.addEventListener('keydown', onKeyDown);
    popWin.addEventListener('pagehide', onPageHide);
    popWin.addEventListener('beforeunload', onPageHide);
    return () => {
      popWin.removeEventListener('keydown', onKeyDown);
      popWin.removeEventListener('pagehide', onPageHide);
      popWin.removeEventListener('beforeunload', onPageHide);
    };
  }, [popWin, onClearAll, onUndo]);

  const handlePopOut = async () => {
    if (popWin && !popWin.closed) {
      popWin.close();
      setPopWin(null);
      return;
    }

    const docPiP = (window as unknown as { documentPictureInPicture?: DocumentPiP })
      .documentPictureInPicture;

    try {
      let win: Window | null = null;
      if (docPiP) {
        // True always-on-top OS-level floating window (Chrome / Edge)
        win = await docPiP.requestWindow({
          width: isAdmin ? 720 : 610,
          height: 74,
        });
      } else {
        // Clean compact popup fallback for browsers without Document PiP
        win = window.open(
          '',
          'classmate-annotation-toolbar',
          `popup=yes,width=${isAdmin ? 740 : 620},height=90,resizable=yes`
        );
      }
      if (!win) return;

      win.document.title = 'ClassMate — Annotation Controls';
      win.document.head.innerHTML = '';
      win.document.body.innerHTML = '';
      copyStylesToWindow(win.document);
      win.document.body.style.margin = '0';
      win.document.body.style.padding = '8px';
      win.document.body.style.background = '#F8FAFC';
      win.document.body.style.display = 'flex';
      win.document.body.style.alignItems = 'center';
      win.document.body.style.justifyContent = 'center';
      win.document.body.style.minHeight = '100vh';
      win.document.body.style.boxSizing = 'border-box';
      win.document.body.style.overflow = 'hidden';

      setPopWin(win);
    } catch {
      // ignore cancelled popout requests
    }
  };

  const toolbarContent = (
    <div
      role="toolbar"
      aria-label="Screen annotation tools"
      className={`cm-no-scrollbar pointer-events-auto flex flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-slate-200 bg-white/98 px-2 py-1.5 text-slate-700 shadow-lg backdrop-blur-md ${
        popWin ? 'max-w-full' : 'max-w-[calc(100%-1rem)]'
      }`}
    >
      {/* Drawing tools */}
      <div role="group" aria-label="Annotation tools" className="flex shrink-0 items-center gap-0.5">
        {TOOLS.filter((t) => !t.wbOnly || whiteboardActive).map(({ id, label, icon: Icon }) => {
          const active = tool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onToolChange(id)}
              aria-pressed={active}
              aria-label={label}
              title={label}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                active
                  ? 'bg-[#1A73E8] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
        {onInsertImage && (
          <label
            title="Insert image (or paste with Ctrl+V / drag & drop)"
            aria-label="Insert image"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-[#E8F0FE] hover:text-[#1A73E8]"
          >
            <ImagePlus className="h-4 w-4" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onInsertImage(file);
                e.target.value = '';
              }}
            />
          </label>
        )}
      </div>

      <span role="separator" aria-orientation="vertical" className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" />

      {/* Color swatches */}
      <div role="group" aria-label="Colors" className="flex shrink-0 items-center gap-0.5">
        {COLORS.map((c) => {
          const active = color.toLowerCase() === c.hex.toLowerCase();
          return (
            <button
              key={c.hex}
              type="button"
              onClick={() => onColorChange(c.hex)}
              aria-pressed={active}
              aria-label={`${c.name} color`}
              title={c.name}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                active
                  ? 'scale-110 border-[#1A73E8] ring-2 ring-[#1A73E8]/35'
                  : 'border-slate-300 hover:scale-105'
              }`}
            >
              <span
                className="h-4.5 w-4.5 rounded-full border border-black/15"
                style={{ backgroundColor: c.hex }}
              />
            </button>
          );
        })}
      </div>

      <span role="separator" aria-orientation="vertical" className="mx-1 hidden h-6 w-px shrink-0 bg-slate-200 sm:block" />

      {/* Stroke width */}
      <div role="group" aria-label="Line thickness" className="hidden shrink-0 items-center gap-0.5 sm:flex">
        {[2, 4, 7].map((w) => {
          const active = strokeWidth === w;
          return (
            <button
              key={w}
              type="button"
              onClick={() => onStrokeWidthChange(w)}
              aria-pressed={active}
              aria-label={`Stroke width ${w}`}
              title={`Thickness ${w}px`}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                active ? 'bg-[#E8F0FE] text-[#1A73E8]' : 'hover:bg-slate-100'
              }`}
            >
              <span
                className="rounded-full bg-current"
                style={{ width: w + 4, height: w + 4 }}
              />
            </button>
          );
        })}
      </div>

      <span role="separator" aria-orientation="vertical" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

      {/* Actions */}
      <div role="group" aria-label="Annotation actions" className="flex shrink-0 items-center gap-0.5">
        {hasSelection && onDeleteSelected && (
          <button
            type="button"
            onClick={onDeleteSelected}
            aria-label="Delete selected annotation"
            title="Delete selected (Del)"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#D93025] hover:bg-red-50"
          >
            <Eraser className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onUndo}
          aria-label="Undo last annotation"
          title="Undo (Ctrl+Z)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Undo2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onClearAll}
          aria-label="Clear all annotations"
          title="Clear all annotations (Ctrl+Shift+X)"
          className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold whitespace-nowrap text-[#D93025] transition-colors hover:bg-red-50"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden md:inline">Clear</span>
        </button>
      </div>

      {/* Teacher quick permission toggle */}
      {isAdmin && (
        <>
          <span role="separator" aria-orientation="vertical" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />
          <button
            type="button"
            onClick={() => onToggleStudentAnnotations(!allowStudentAnnotations)}
            aria-pressed={allowStudentAnnotations}
            title="Allow students to draw on the shared screen"
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              allowStudentAnnotations
                ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {allowStudentAnnotations ? 'Students: On' : 'Students: Off'}
            </span>
          </button>
        </>
      )}

      {/* Pop Out / Dock Floating Always-on-Top Window */}
      <span role="separator" aria-orientation="vertical" className="mx-1 hidden h-6 w-px shrink-0 bg-slate-200 sm:block" />
      <button
        type="button"
        onClick={() => void handlePopOut()}
        aria-label={popWin ? 'Dock annotation toolbar back into meeting' : 'Pop out floating annotation toolbar'}
        title={popWin ? 'Dock back into meeting' : 'Pop out floating always-on-top toolbar'}
        className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors sm:flex ${
          popWin
            ? 'bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC]'
            : 'text-slate-600 hover:bg-slate-100 hover:text-[#1A73E8]'
        }`}
      >
        {popWin ? <X className="h-4 w-4" /> : <PictureInPicture2 className="h-4 w-4" />}
      </button>
    </div>
  );

  if (popWin && !popWin.closed) {
    return (
      <>
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#C2D7FB] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1557B0] shadow-md backdrop-blur-md">
          <PictureInPicture2 className="h-3.5 w-3.5" />
          <span>Toolbar popped out</span>
          <button
            type="button"
            onClick={() => {
              popWin.close();
              setPopWin(null);
            }}
            className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-bold text-[#1A73E8] hover:bg-[#D2E3FC]"
          >
            Dock
          </button>
        </div>
        {createPortal(toolbarContent, popWin.document.body)}
      </>
    );
  }

  return toolbarContent;
}
