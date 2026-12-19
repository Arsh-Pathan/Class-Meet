import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { InstitutionLogos } from '../components/InstitutionLogos';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export function AdminLoginPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (user?.role === 'admin') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ClassMateLogo size={42} />
          <h1 className="mt-5 text-xl font-bold text-slate-900">Already signed in</h1>
          <p className="mt-2 text-sm text-slate-600">
            You are signed in as <strong>{user.fullName}</strong>.
          </p>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="mt-6 w-full rounded-xl bg-[#1A73E8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1557B0]"
          >
            Open Teacher Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid administrator email address.');
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setError('Please enter your administrator password.');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const { user: loggedIn } = await api.adminLogin(email.trim(), password, rememberMe);
      setUser(loggedIn);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" />
            <ClassMateLogo size={32} />
          </Link>
          <InstitutionLogos compact />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#1A73E8]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Teacher / Admin Sign In
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              Create live Python classes, manage students, and control classroom sessions.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-slate-800">
                Email address <span className="text-[#D93025]" aria-hidden="true">*</span>
              </label>
              <input
                ref={emailRef}
                id="admin-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="admin@meet.arsh-io.info"
                className="cm-input"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-slate-800">
                Password <span className="text-[#D93025]" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <input
                  ref={passwordRef}
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your password"
                  className="cm-input pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded accent-[#1A73E8]"
              />
              Keep me signed in on this device (30 days)
            </label>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#B3261E]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1A73E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {submitting ? 'Signing in…' : 'Sign In to Dashboard'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            Are you a student?{' '}
            <Link to="/" className="font-semibold text-[#1A73E8] hover:underline">
              Join with a meeting link
            </Link>
          </p>
        </div>
      </main>

      <footer className="flex justify-center py-5">
        <PoweredByCodeHost compact />
      </footer>
    </div>
  );
}
