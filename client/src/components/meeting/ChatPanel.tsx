import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart2, Check, Lock, Megaphone, Plus, Send, Trash2, X } from 'lucide-react';
import type { ChatMessageDTO, PollDTO } from '../../types';

interface ChatPanelProps {
  messages: ChatMessageDTO[];
  polls: PollDTO[];
  currentUserId: string;
  isAdmin: boolean;
  onSend: (content: string, isAnnouncement: boolean) => void;
  onCreatePoll: (question: string, options: string[]) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onClosePoll: (pollId: string) => void;
  onClose: () => void;
}

type TimelineItem =
  | { kind: 'message'; at: number; data: ChatMessageDTO }
  | { kind: 'poll'; at: number; data: PollDTO };

export function ChatPanel({
  messages,
  polls,
  currentUserId,
  isAdmin,
  onSend,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onClose,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);

  // Poll composer state (teacher only)
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const bottomRef = useRef<HTMLDivElement>(null);

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [
      ...messages.map((m) => ({
        kind: 'message' as const,
        at: Date.parse(m.createdAt) || 0,
        data: m,
      })),
      ...polls.map((p) => ({
        kind: 'poll' as const,
        at: Date.parse(p.createdAt) || 0,
        data: p,
      })),
    ];
    items.sort((a, b) => a.at - b.at);
    return items;
  }, [messages, polls]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, polls.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed, isAdmin && asAnnouncement);
    setText('');
    setAsAnnouncement(false);
  };

  const validPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
  const canSubmitPoll = pollQuestion.trim().length > 0 && validPollOptions.length >= 2;

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPoll) return;
    onCreatePoll(pollQuestion.trim(), validPollOptions);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollOpen(false);
  };

  const updateOption = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((o, i) => (i === index ? value : o)));
  };

  const addOption = () => {
    if (pollOptions.length >= 5) return;
    setPollOptions((prev) => [...prev, '']);
  };

  const removeOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <aside
      aria-label="In-call chat"
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900">In-call messages</h2>
        <div className="flex items-center gap-1">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setPollOpen((v) => !v)}
              aria-pressed={pollOpen}
              title="Create a live poll"
              className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors ${
                pollOpen
                  ? 'bg-[#E8F0FE] text-[#1557B0]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#1A73E8]'
              }`}
            >
              <BarChart2 className="h-3.5 w-3.5" />
              <span>Poll</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat panel"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Inline Teacher Poll Composer */}
      {isAdmin && pollOpen && (
        <form
          onSubmit={handleCreatePoll}
          className="space-y-2.5 border-b border-[#C2D7FB] bg-[#F5F9FF] p-3"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#1557B0]">
              <BarChart2 className="h-3.5 w-3.5" />
              New Live Poll
            </span>
            <button
              type="button"
              onClick={() => setPollOpen(false)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          <input
            type="text"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Ask a question…"
            maxLength={240}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#1A73E8] focus:outline-none"
          />

          <div className="space-y-1.5">
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  placeholder={`Option ${idx + 1}`}
                  maxLength={120}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(idx)}
                    aria-label={`Remove option ${idx + 1}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-[#D93025]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={addOption}
              disabled={pollOptions.length >= 5}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add option
            </button>
            <button
              type="submit"
              disabled={!canSubmitPoll}
              className="rounded-full bg-[#1A73E8] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#1557B0] disabled:bg-slate-300"
            >
              Post Poll
            </button>
          </div>
        </form>
      )}

      <div className="cm-scroll-light flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {timeline.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
            Messages and polls sent during the lecture appear here. Be respectful and ask questions freely!
          </div>
        ) : (
          timeline.map((item) => {
            if (item.kind === 'poll') {
              const p = item.data;
              const totalVotes = p.options.reduce((sum, o) => sum + o.votes.length, 0);
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#C2D7FB] bg-[#F8FAFF] p-3 text-sm shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1557B0]">
                      <BarChart2 className="h-3.5 w-3.5 text-[#1A73E8]" />
                      Poll
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          p.closed
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-[#E6F4EA] text-[#1E8E3E]'
                        }`}
                      >
                        {p.closed ? 'Closed' : 'Live'}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(p.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[13.5px] font-bold leading-snug text-slate-900">
                    {p.question}
                  </p>

                  <div className="mt-2.5 space-y-1.5">
                    {p.options.map((opt) => {
                      const count = opt.votes.length;
                      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      const voted = opt.votes.includes(currentUserId);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={p.closed}
                          onClick={() => onVotePoll(p.id, opt.id)}
                          aria-pressed={voted}
                          className={`relative w-full overflow-hidden rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                            voted
                              ? 'border-[#1A73E8] bg-white font-semibold text-[#1557B0]'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-[#C2D7FB]'
                          } ${p.closed ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                              voted ? 'bg-[#D2E3FC]/75' : 'bg-slate-100'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              {voted && <Check className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" />}
                              <span className="truncate">{opt.text}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-medium">
                      {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                    </span>
                    {isAdmin && !p.closed && (
                      <button
                        type="button"
                        onClick={() => onClosePoll(p.id)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-[#D93025] hover:bg-red-50"
                      >
                        <Lock className="h-3 w-3" />
                        Close poll
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const m = item.data;
            const isMine = m.userId === currentUserId;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-sm ${
                  m.isAnnouncement
                    ? 'border border-[#C2D7FB] bg-[#E8F0FE]'
                    : isMine
                      ? 'bg-slate-100'
                      : 'border border-slate-100 bg-white'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    {m.isAnnouncement && (
                      <Megaphone className="h-3.5 w-3.5 text-[#1A73E8]" />
                    )}
                    {isMine ? 'You' : m.senderName}
                    {m.senderRole === 'admin' && (
                      <span className="rounded bg-[#1A73E8] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Teacher
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">
                  {m.content}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-slate-200 p-3">
        {isAdmin && (
          <label className="mb-2 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={asAnnouncement}
              onChange={(e) => setAsAnnouncement(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1A73E8]"
            />
            <Megaphone className="h-3.5 w-3.5 text-[#1A73E8]" />
            Pin as Teacher Announcement
          </label>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
            }}
            placeholder={
              asAnnouncement ? 'Write an announcement…' : 'Send a message to everyone…'
            }
            aria-label="Message input"
            className="min-h-[42px] flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 text-sm text-slate-900 focus:border-[#1A73E8] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Send message"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white transition-colors hover:bg-[#1557B0] disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
