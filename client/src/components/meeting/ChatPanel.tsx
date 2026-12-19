import React, { useEffect, useRef, useState } from 'react';
import { Megaphone, Send, X } from 'lucide-react';
import type { ChatMessageDTO } from '../../types';

interface ChatPanelProps {
  messages: ChatMessageDTO[];
  currentUserId: string;
  isAdmin: boolean;
  onSend: (content: string, isAnnouncement: boolean) => void;
  onClose: () => void;
}

export function ChatPanel({
  messages,
  currentUserId,
  isAdmin,
  onSend,
  onClose,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed, isAdmin && asAnnouncement);
    setText('');
    setAsAnnouncement(false);
  };

  return (
    <aside
      aria-label="In-call chat"
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900">In-call messages</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat panel"
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <div className="cm-scroll-light flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
            Messages sent during the lecture appear here. Be respectful and ask questions freely!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.userId === currentUserId;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-sm ${
                  m.isAnnouncement
                    ? 'border border-[#C2D7FB] bg-[#E8F0FE]'
                    : isMine
                      ? 'bg-slate-100'
                      : 'bg-white border border-slate-100'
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
