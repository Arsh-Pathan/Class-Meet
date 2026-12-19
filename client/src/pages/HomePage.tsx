import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  MonitorUp,
  PenTool,
  ShieldCheck,
  TerminalSquare,
  Users,
} from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { InstitutionLogos } from '../components/InstitutionLogos';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { useAuth } from '../context/AuthContext';
import { extractMeetingId } from '../lib/api';

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [meetingInput, setMeetingInput] = useState('');
  const [error, setError] = useState('');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractMeetingId(meetingInput);
    if (!id || id.length < 4) {
      setError('Please enter a valid meeting code or link (for example: abc-defg-hij).');
      return;
    }
    setError('');
    navigate(`/m/${id}`);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      {/* Top Navigation */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="rounded-lg focus-visible:outline-offset-4">
            <ClassMateLogo size={36} subtitle="Live Coding Classroom" />
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden md:block">
              <InstitutionLogos compact />
            </div>

            {user?.role === 'admin' ? (
              <Link
                to="/admin"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#1A73E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0]"
              >
                Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                to="/admin/login"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-[#1A73E8] hover:bg-[#E8F0FE] hover:text-[#1A73E8]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Teacher Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 lg:py-16">
        <div className="mb-6 flex justify-center md:hidden">
          <InstitutionLogos compact />
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column — Action First */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C2D7FB] bg-[#E8F0FE] px-3 py-1 text-xs font-semibold text-[#1557B0]">
              <span className="h-2 w-2 rounded-full bg-[#1E8E3E]" />
              DPES • AIML Club Live Python Lectures
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
              Live coding classes made as simple as{' '}
              <span className="text-[#1A73E8]">Google Meet</span>.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              Join your Python lecture with a single shared link. Watch the teacher’s
              screen with live arrows and annotations, ask questions, and run Python
              programs right inside your browser—no installation needed.
            </p>

            {/* Student Join Form */}
            <form
              onSubmit={handleJoin}
              className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
              noValidate
            >
              <label
                htmlFor="meeting-code-input"
                className="block text-sm font-semibold text-slate-800"
              >
                Join a live session
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Paste the meeting link shared on WhatsApp or enter the meeting code.
              </p>

              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="meeting-code-input"
                  name="meetingCode"
                  type="text"
                  value={meetingInput}
                  onChange={(e) => {
                    setMeetingInput(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter code or link (e.g. k4m-9px2-r7w)"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? 'join-error' : undefined}
                  className="cm-input flex-1"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1A73E8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0]"
                >
                  Join Class
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {error && (
                <p id="join-error" role="alert" className="mt-2 text-xs font-medium text-[#D93025]">
                  {error}
                </p>
              )}
            </form>

            {/* Logged-in quick indicator */}
            {user && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#1E8E3E]" />
                Signed in as <strong className="text-slate-900">{user.fullName}</strong>
                {user.role === 'student' && user.rollNumber && (
                  <span className="text-slate-500">
                    ({user.rollNumber} • {user.classYear})
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Column — Clean Visual Preview Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_50px_-24px_rgba(26,115,232,0.28)]">
              {/* Mock Classroom Window Bar */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E8E3E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1E8E3E]" />
                  Live Python Lecture
                </span>
              </div>

              {/* Split Stage + Code Preview */}
              <div className="grid gap-3 bg-[#181B22] p-4 sm:grid-cols-12">
                <div className="relative flex flex-col justify-between rounded-2xl border border-white/10 bg-[#232731] p-4 sm:col-span-7">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MonitorUp className="h-3.5 w-3.5 text-blue-400" />
                      Teacher Screen
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-red-300">
                      <PenTool className="h-3 w-3" />
                      Annotating
                    </span>
                  </div>

                  <div className="my-5 rounded-xl border border-white/10 bg-[#0F172A] p-3 font-mono text-xs leading-6 text-slate-200">
                    <div>
                      <span className="text-sky-400">name</span> ={' '}
                      <span className="text-amber-300">input</span>(
                      <span className="text-emerald-300">&quot;Enter name: &quot;</span>)
                    </div>
                    <div className="relative mt-0.5 inline-block rounded border border-red-400/90 bg-red-500/10 px-1.5">
                      <span className="text-amber-300">print</span>(
                      <span className="text-emerald-300">&quot;Welcome&quot;</span>, name)
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-sans font-medium text-red-300">
                      <span>↗</span>
                      <span>Prints the greeting right here!</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      42 students connected
                    </span>
                    <span>Ctrl+Shift+X clears</span>
                  </div>
                </div>

                <div className="flex flex-col rounded-2xl border border-white/10 bg-[#0F172A] p-3.5 sm:col-span-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Code2 className="h-3.5 w-3.5 text-blue-400" />
                      Python Lab
                    </span>
                    <span className="rounded bg-[#1E8E3E] px-2 py-0.5 text-[10px] font-bold text-white">
                      Run
                    </span>
                  </div>
                  <div className="mt-2.5 flex-1 font-mono text-[11px] leading-5 text-slate-300">
                    <div className="text-slate-500"># My Workspace</div>
                    <div>
                      <span className="text-purple-300">for</span> i{' '}
                      <span className="text-purple-300">in</span>{' '}
                      <span className="text-amber-300">range</span>(1, 4):
                    </div>
                    <div className="pl-3">
                      <span className="text-amber-300">print</span>(
                      <span className="text-emerald-300">&quot;Step&quot;</span>, i)
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg border border-white/10 bg-black/40 p-2 font-mono text-[11px] text-emerald-300">
                    <div>Step 1</div>
                    <div>Step 2</div>
                    <div>Step 3</div>
                  </div>
                </div>
              </div>

              {/* Three clear feature pillars */}
              <div className="grid divide-y divide-slate-100 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="flex items-start gap-2.5 p-4">
                  <MonitorUp className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                  <div>
                    <h2 className="text-xs font-bold text-slate-900">Screen & Audio</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">Real-time WebRTC sharing</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-4">
                  <PenTool className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                  <div>
                    <h2 className="text-xs font-bold text-slate-900">Live Annotations</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">Arrows, shapes, text & pen</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-4">
                  <TerminalSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                  <div>
                    <h2 className="text-xs font-bold text-slate-900">Built-in Python</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">Interactive input() console</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>
            ClassMate • Dhole Patil Education Society • AIML Club
          </span>
          <PoweredByCodeHost compact />
        </div>
      </footer>
    </div>
  );
}
