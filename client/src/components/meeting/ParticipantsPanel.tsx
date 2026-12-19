import {
  Hand,
  Mic,
  MicOff,
  PenTool,
  UserMinus,
  Video,
  VideoOff,
  VolumeX,
  X,
} from 'lucide-react';
import type { RoomParticipant } from '../../types';

interface ParticipantsPanelProps {
  participants: RoomParticipant[];
  selfSocketId: string;
  isAdmin: boolean;
  allowStudentAV: boolean;
  allowStudentAnnotations: boolean;
  onToggleStudentAV: (allow: boolean) => void;
  onToggleStudentAnnotations: (allow: boolean) => void;
  onMuteAll: () => void;
  onLowerHand: (socketId: string) => void;
  onKick: (socketId: string) => void;
  onClose: () => void;
}

export function ParticipantsPanel({
  participants,
  selfSocketId,
  isAdmin,
  allowStudentAV,
  allowStudentAnnotations,
  onToggleStudentAV,
  onToggleStudentAnnotations,
  onMuteAll,
  onLowerHand,
  onKick,
  onClose,
}: ParticipantsPanelProps) {
  const raisedHands = participants.filter((p) => p.handRaised);
  const sorted = [...participants].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
    return a.fullName.localeCompare(b.fullName);
  });

  return (
    <aside
      aria-label="Participants"
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900">
          People ({participants.length})
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close participants panel"
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Teacher Controls */}
      {isAdmin && (
        <div className="space-y-2 border-b border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
            <span className="flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5 text-[#1A73E8]" />
              Student Mic &amp; Camera
            </span>
            <button
              type="button"
              onClick={() => onToggleStudentAV(!allowStudentAV)}
              aria-pressed={allowStudentAV}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                allowStudentAV
                  ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {allowStudentAV ? 'Allowed' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
            <span className="flex items-center gap-1.5">
              <PenTool className="h-3.5 w-3.5 text-[#1A73E8]" />
              Student Annotations
            </span>
            <button
              type="button"
              onClick={() => onToggleStudentAnnotations(!allowStudentAnnotations)}
              aria-pressed={allowStudentAnnotations}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                allowStudentAnnotations
                  ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {allowStudentAnnotations ? 'Allowed' : 'Off'}
            </button>
          </div>

          <button
            type="button"
            onClick={onMuteAll}
            className="mt-1 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <VolumeX className="h-3.5 w-3.5" />
            Mute All Students
          </button>
        </div>
      )}

      <div className="cm-scroll-light flex-1 overflow-y-auto p-3">
        {/* Raised Hands Queue */}
        {raisedHands.length > 0 && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-800 uppercase">
              <Hand className="h-3.5 w-3.5" />
              Raised Hands ({raisedHands.length})
            </p>
            <div className="space-y-1.5">
              {raisedHands.map((p) => (
                <div
                  key={`hand-${p.socketId}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-semibold text-slate-800">{p.fullName}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onLowerHand(p.socketId)}
                      className="text-[11px] font-semibold text-[#1A73E8] hover:underline"
                    >
                      Lower
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Participant List */}
        <ul className="space-y-1.5">
          {sorted.map((p) => {
            const isSelf = p.socketId === selfSocketId;
            return (
              <li
                key={p.socketId}
                className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                      p.role === 'admin' ? 'bg-[#1A73E8]' : 'bg-slate-600'
                    }`}
                  >
                    {p.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {p.fullName}{' '}
                      {isSelf && <span className="text-xs font-normal text-slate-500">(You)</span>}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {p.role === 'admin'
                        ? 'Meeting Host • Teacher'
                        : [p.rollNumber, p.classYear, p.department].filter(Boolean).join(' • ') ||
                          'Student'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {p.handRaised && (
                    <span title="Hand raised" className="text-amber-500">
                      <Hand className="h-4 w-4" />
                    </span>
                  )}
                  <span
                    className={p.micOn ? 'text-emerald-600' : 'text-slate-400'}
                    title={p.micOn ? 'Mic on' : 'Mic off'}
                  >
                    {p.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                  </span>
                  <span
                    className={p.camOn ? 'text-emerald-600' : 'text-slate-300'}
                    title={p.camOn ? 'Camera on' : 'Camera off'}
                  >
                    {p.camOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                  </span>
                  {isAdmin && p.role !== 'admin' && !isSelf && (
                    <button
                      type="button"
                      onClick={() => onKick(p.socketId)}
                      aria-label={`Remove ${p.fullName}`}
                      title="Remove from class"
                      className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-[#D93025]"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
