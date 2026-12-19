import {
  Circle,
  Eraser,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Pointer,
  Square,
  Trash2,
  Type,
  Undo2,
  Users,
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

const TOOLS: Array<{ id: AnnotationTool; label: string; icon: typeof Pencil }> = [
  { id: 'select', label: 'Select / Move', icon: MousePointer2 },
  { id: 'pointer', label: 'Laser Pointer', icon: Pointer },
  { id: 'freehand', label: 'Freehand Pen', icon: Pencil },
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'text', label: 'Text Note', icon: Type },
];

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
}: AnnotationToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Screen annotation tools"
      className="cm-no-scrollbar pointer-events-auto flex max-w-[calc(100%-1rem)] flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-slate-200 bg-white/98 px-2 py-1.5 text-slate-700 shadow-lg backdrop-blur-md"
    >
      {/* Drawing tools */}
      <div role="group" aria-label="Annotation tools" className="flex items-center gap-0.5">
        {TOOLS.map(({ id, label, icon: Icon }) => {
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

      <span role="separator" aria-orientation="vertical" className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />

      {/* Stroke width */}
      <div role="group" aria-label="Line thickness" className="hidden items-center gap-0.5 sm:flex">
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

      <span role="separator" aria-orientation="vertical" className="mx-1 h-6 w-px bg-slate-200" />

      {/* Actions */}
      <div role="group" aria-label="Annotation actions" className="flex items-center gap-0.5">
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
          className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#D93025] transition-colors hover:bg-red-50"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden md:inline">Clear</span>
        </button>
      </div>

      {/* Teacher quick permission toggle */}
      {isAdmin && (
        <>
          <span role="separator" aria-orientation="vertical" className="mx-1 h-6 w-px bg-slate-200" />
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
    </div>
  );
}
