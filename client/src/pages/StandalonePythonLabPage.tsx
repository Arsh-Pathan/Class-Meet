import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, TerminalSquare } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { PythonLab } from '../components/meeting/PythonLab';
import { useAuth } from '../context/AuthContext';
import type { SharedCodeState } from '../types';

const EMPTY_SHARED_CODE: SharedCodeState = {
  code: '',
  title: "Teacher's Example",
  visible: false,
  updatedAt: '',
  lastOutput: '',
  liveSync: false,
};

export function StandalonePythonLabPage() {
  const { meetingId } = useParams();
  const labId = (meetingId || 'standalone').toLowerCase();
  const { user, loading } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) return;

    const s = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    setSocket(s);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [user]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC]">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#1A73E8] border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-slate-900 no-underline">
            <ClassMateLogo size={32} />
            <span className="text-base font-bold tracking-tight">ClassMate</span>
          </Link>
          <PoweredByCodeHost />
        </header>
        <main className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#1A73E8]">
              <TerminalSquare className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Sign in to run Python</h1>
            <p className="mt-2 text-sm text-slate-600">
              Please join a classroom session or sign in as a teacher to use the full-page Python Lab.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {meetingId ? (
                <Link
                  to={`/m/${meetingId}`}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-sm font-semibold text-white hover:bg-[#1557B0]"
                >
                  Open Meeting
                </Link>
              ) : (
                <Link
                  to="/"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-sm font-semibold text-white hover:bg-[#1557B0]"
                >
                  Go Home
                </Link>
              )}
              <Link
                to="/admin/login"
                className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Teacher Login
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F1F5F9]">
      <header className="cm-safe-top flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link to="/" className="flex items-center gap-2 text-slate-900 no-underline">
            <ClassMateLogo size={28} />
            <span className="hidden text-sm font-bold tracking-tight sm:inline">ClassMate</span>
          </Link>
          <span className="hidden h-5 w-px bg-slate-200 sm:block" />
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-bold text-slate-900">Python Lab</span>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                connected ? 'bg-[#E6F4EA] text-[#1E8E3E]' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-[#1E8E3E]' : 'bg-slate-400'}`} />
              {connected ? 'Connected' : 'Connecting…'}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden md:block">
            <PoweredByCodeHost />
          </div>
          <Link
            to={meetingId ? `/m/${meetingId}` : '/'}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{meetingId ? 'Back to Meeting' : 'Home'}</span>
          </Link>
        </div>
      </header>

      <main className="cm-safe-bottom flex min-h-0 flex-1 p-2 sm:p-3">
        <PythonLab
          socket={socket}
          meetingId={labId}
          isAdmin={user.role === 'admin'}
          sharedCode={EMPTY_SHARED_CODE}
          expanded={true}
          onToggleExpand={() => {}}
          onClose={() => {}}
          hasNewTeacherCode={false}
          onSeenTeacherCode={() => {}}
          standalone={true}
        />
      </main>
    </div>
  );
}
