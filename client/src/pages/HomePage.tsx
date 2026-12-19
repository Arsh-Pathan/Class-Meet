import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Keyboard,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import {
  SlideAnnotateIllustration,
  SlideJoinIllustration,
  SlidePythonLabIllustration,
} from '../components/HomeIllustrations';
import { InstitutionLogos } from '../components/InstitutionLogos';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { extractMeetingId } from '../lib/api';

const SLIDES = [
  {
    id: 'join',
    title: 'Get a link you can share',
    description:
      'Create a live Python session and share one link on WhatsApp or email so students join in seconds.',
    render: () => <SlideJoinIllustration />,
  },
  {
    id: 'annotate',
    title: 'Draw right over your screen',
    description:
      'Point out code lines with arrows, circles, freehand ink, and notes while everyone watches live.',
    render: () => <SlideAnnotateIllustration />,
  },
  {
    id: 'python',
    title: 'Code Python in the browser',
    description:
      'Students run real Python programs—including input() and loops—without installing anything.',
    render: () => <SlidePythonLabIllustration />,
  },
];

function formatMeetClock(now: Date): string {
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const date = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${time} • ${date}`;
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [meetingInput, setMeetingInput] = useState('');
  const [error, setError] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [clock, setClock] = useState(() => formatMeetClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatMeetClock(new Date())), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (paused) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractMeetingId(meetingInput);
    if (!id || id.length < 4) {
      setError('Enter a valid meeting code or link.');
      return;
    }
    setError('');
    navigate(`/m/${id}`);
  };

  const slide = SLIDES[activeSlide];
  const prevSlide = () => setActiveSlide((i) => (i - 1 + SLIDES.length) % SLIDES.length);
  const nextSlide = () => setActiveSlide((i) => (i + 1) % SLIDES.length);

  return (
    <div className="flex min-h-dvh flex-col bg-white text-slate-900">
      {/* Clean Single-Row Google Meet Header */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="rounded-lg focus-visible:outline-offset-4">
            <ClassMateLogo size={40} subtitle="Live Coding Classroom" />
          </Link>

          <div className="flex items-center gap-4">
            <span className="hidden text-[15px] font-medium text-slate-500 md:inline">
              {clock}
            </span>

            {user?.role === 'admin' ? (
              <Link
                to="/admin"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-slate-200 bg-white pr-4 pl-1.5 text-sm font-semibold text-slate-800 transition-colors hover:border-[#C2D7FB] hover:bg-[#E8F0FE] hover:text-[#1557B0]"
              >
                <UserAvatar userId={user.id} fullName={user.fullName} role="admin" size={30} />
                <span>Dashboard</span>
              </Link>
            ) : (
              <Link
                to="/admin/login"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-[#1A73E8]/40 hover:bg-[#E8F0FE] hover:text-[#1A73E8]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">Teacher Sign In</span>
                <span className="sm:hidden">Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Pure Single-Screen Google Meet Hero */}
      <main className="flex flex-1 items-center bg-[radial-gradient(ellipse_at_top_right,#F2F7FF_0%,#FFFFFF_55%)]">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:py-10">
          {/* Left Column — Spacious Meet Controls */}
          <div className="lg:col-span-6">
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              Live Python lectures and coding for{' '}
              <span className="text-[#1A73E8]">everyone</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Join your classroom with one shared link. Watch the teacher’s screen
              with live annotations and run Python programs directly in your browser.
            </p>

            {/* Bigger Google-Meet Action Bar */}
            <form onSubmit={handleJoin} className="mt-9" noValidate>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to={user?.role === 'admin' ? '/admin' : '/admin/login'}
                  className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2.5 rounded-full bg-[#1A73E8] px-7 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1557B0]"
                >
                  <Video className="h-5 w-5" />
                  {user?.role === 'admin' ? 'New session' : 'Start a class'}
                </Link>

                <div className="flex flex-1 items-center gap-2">
                  <div className="relative flex-1">
                    <Keyboard
                      className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <label htmlFor="meeting-code-input" className="sr-only">
                      Meeting code or link
                    </label>
                    <input
                      id="meeting-code-input"
                      name="meetingCode"
                      type="text"
                      value={meetingInput}
                      onChange={(e) => {
                        setMeetingInput(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Enter a code or link"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={error ? 'true' : undefined}
                      aria-describedby={error ? 'join-error' : undefined}
                      className="min-h-[54px] w-full rounded-full border border-slate-300 bg-white pr-4 pl-12 text-[15px] text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-400 focus:border-[#1A73E8] focus:ring-3 focus:ring-[#1A73E8]/15 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className={`min-h-[54px] shrink-0 rounded-full px-5 text-[15px] font-semibold transition-colors ${
                      meetingInput.trim().length > 0
                        ? 'bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC]'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                    }`}
                  >
                    Join
                  </button>
                </div>
              </div>

              {error && (
                <p id="join-error" role="alert" className="mt-2.5 text-sm font-medium text-[#D93025]">
                  {error}
                </p>
              )}
            </form>

            {/* Clean Divider & Bigger Institutional Lockup */}
            <div className="mt-10 border-t border-slate-200 pt-7">
              <p className="mb-3.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Presented by
              </p>
              <InstitutionLogos variant="lockup" />
            </div>
          </div>

          {/* Right Column — Large Google-Meet Illustration Carousel */}
          <div
            className="flex flex-col items-center lg:col-span-6"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <div className="flex w-full max-w-[540px] items-center justify-between gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous feature illustration"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>

              <div className="aspect-[21/19] w-full max-w-[440px] transition-opacity duration-300">
                {slide.render()}
              </div>

              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next feature illustration"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>

            <div className="mt-2 max-w-md text-center" aria-live="polite">
              <h2 className="text-2xl font-semibold text-slate-900">{slide.title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                {slide.description}
              </p>
            </div>

            {/* Minimal Dots */}
            <div className="mt-5 flex items-center gap-2" role="tablist" aria-label="Feature slides">
              {SLIDES.map((s, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Slide ${idx + 1}: ${s.title}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-2 rounded-full transition-all ${
                      active ? 'w-7 bg-[#1A73E8]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Slim Footer */}
      <footer className="border-t border-slate-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-3.5 text-xs text-slate-500 sm:flex-row sm:px-8">
          <span>ClassMate • Dhole Patil Education Society • AIML Club</span>
          <PoweredByCodeHost compact />
        </div>
      </footer>
    </div>
  );
}
