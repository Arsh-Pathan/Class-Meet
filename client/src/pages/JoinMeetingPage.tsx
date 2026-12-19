import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CalendarX, LogOut, Radio, UserCheck, Users } from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { InstitutionLogos } from '../components/InstitutionLogos';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { PublicMeetingSummary } from '../types';
import { MeetingRoomPage } from './MeetingRoomPage';

const DEPARTMENTS = [
  'Computer Engineering',
  'ENTC',
  'Information Technology',
  'Automobile Engineering',
];

const ROLL_NUMBER_REGEX = /^[A-Z]+[0-9]+$/;

const CLASS_YEARS = ['FE', 'SE', 'TE', 'BE'];

export function JoinMeetingPage() {
  const { meetingId = '' } = useParams();
  const normalizedId = meetingId.toLowerCase();
  const { user, loading: authLoading, setUser, logout } = useAuth();

  const [meeting, setMeeting] = useState<PublicMeetingSummary | null>(null);
  const [meetingLoading, setMeetingLoading] = useState(true);
  const [meetingError, setMeetingError] = useState('');
  const [joinedRoom, setJoinedRoom] = useState(false);

  // Student Registration form
  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [classYear, setClassYear] = useState('FE');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const rollRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (joinedRoom) return;
    let active = true;

    const fetchSummary = (initial = false) => {
      if (initial) {
        setMeetingLoading(true);
        setMeetingError('');
      }
      api
        .getPublicMeeting(normalizedId)
        .then((res) => {
          if (active) {
            setMeeting(res.meeting);
            setMeetingError('');
          }
        })
        .catch((err) => {
          if (active && initial) {
            setMeetingError(err instanceof Error ? err.message : 'Meeting not found.');
          }
        })
        .finally(() => {
          if (active && initial) setMeetingLoading(false);
        });
    };

    fetchSummary(true);

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        fetchSummary(false);
      }
    }, 2000);

    const onFocusOrVisible = () => {
      if (!document.hidden) {
        fetchSummary(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [normalizedId, joinedRoom]);

  const handleRegisterAndJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      nameRef.current?.focus();
      return;
    }
    const cleanedRoll = rollNumber.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanedRoll) {
      setFormError('Please enter your roll number (e.g., A1, B12).');
      rollRef.current?.focus();
      return;
    }
    if (!ROLL_NUMBER_REGEX.test(cleanedRoll)) {
      setFormError('Enter roll number as Division + Roll No (e.g., A1, B12).');
      rollRef.current?.focus();
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address or leave it blank.');
      emailRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const { user: student } = await api.studentRegister({
        fullName: fullName.trim(),
        rollNumber: cleanedRoll,
        department,
        classYear,
        email: email.trim() || undefined,
      });
      setUser(student);
      setJoinedRoom(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // Once authenticated & user clicked Join (or registered), render full live Meeting Room
  if (joinedRoom && user && meeting) {
    return (
      <MeetingRoomPage
        meetingId={meeting.id}
        initialTitle={meeting.title}
        onExit={() => setJoinedRoom(false)}
      />
    );
  }

  if (meetingLoading || authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Loading meeting…
      </div>
    );
  }

  if (meetingError || !meeting) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
        <ClassMateLogo size={42} />
        <div className="mt-6 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <CalendarX className="mx-auto h-11 w-11 text-slate-400" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Meeting not found</h1>
          <p className="mt-2 text-sm text-slate-500">
            {meetingError || 'Please check the meeting link shared by your teacher.'}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1A73E8] px-6 text-sm font-semibold text-white hover:bg-[#1557B0]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  // Ended notice for students
  if (meeting.status === 'ended' && user?.role !== 'admin') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
        <ClassMateLogo size={42} />
        <div className="mt-6 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">{meeting.title}</h1>
          <p className="mt-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 inline-block">
            Session Ended
          </p>
          <p className="mt-3 text-sm text-slate-500">
            This live class has already ended. Please wait for your teacher to share a new link.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1A73E8] px-6 text-sm font-semibold text-white hover:bg-[#1557B0]"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/">
            <ClassMateLogo size={34} subtitle="Live Coding Classroom" />
          </Link>
          <InstitutionLogos compact />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12">
          {/* Left: Meeting Info Summary */}
          <div className="lg:col-span-5">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                meeting.status === 'live'
                  ? 'border-emerald-200 bg-[#E6F4EA] text-[#1E8E3E]'
                  : meeting.status === 'ended'
                    ? 'border-slate-200 bg-slate-100 text-slate-600'
                    : 'border-[#C2D7FB] bg-[#E8F0FE] text-[#1557B0]'
              }`}
            >
              {meeting.status === 'live' || meeting.liveCount > 0 ? (
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E8E3E]" />
              ) : (
                <Radio className="h-3.5 w-3.5" />
              )}
              {meeting.status === 'live'
                ? 'Live Now'
                : meeting.status === 'upcoming'
                  ? meeting.liveCount > 0
                    ? 'Waiting for host'
                    : 'Ready to Start'
                  : 'Ended'}
            </div>

            <h1 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {meeting.title}
            </h1>
            {meeting.description && (
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{meeting.description}</p>
            )}

            <div className="mt-5 space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Host / Teacher</span>
                <strong className="font-semibold text-slate-900">{meeting.hostName}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Meeting Code</span>
                <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-800">
                  {meeting.id}
                </code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Participants inside</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#1A73E8]">
                  <Users className="h-4 w-4" />
                  {meeting.liveCount}
                </span>
              </div>
              {(meeting.waitingCount ?? 0) > 0 && (
                <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                  <span className="text-slate-500">Waiting in lobby</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#B06000]">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#F9AB00]" />
                    {meeting.waitingCount}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Ready Card (if signed in) OR Student Registration Form */}
          <div className="lg:col-span-7">
            {user ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    userId={user.id}
                    fullName={user.fullName}
                    role={user.role}
                    size={48}
                  />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Ready to join?</h2>
                    <p className="text-sm text-slate-600">
                      {user.fullName}{' '}
                      {user.role === 'admin' ? (
                        <span className="ml-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-xs font-semibold text-[#1557B0]">
                          Teacher / Admin
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          • {user.rollNumber} ({user.classYear})
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {user.role === 'student' && (
                  <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    <UserCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#1E8E3E]" />
                    Department: <strong>{user.department}</strong> • Class: <strong>{user.classYear}</strong>
                  </p>
                )}

                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setJoinedRoom(true)}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0]"
                  >
                    {user.role === 'admin' && meeting.status !== 'live'
                      ? 'Start & Join Class'
                      : meeting.status === 'upcoming'
                        ? 'Enter Waiting Room'
                        : 'Join Class Now'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                    }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-slate-200 px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Switch Account
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <h2 className="text-xl font-bold text-slate-900">Quick Student Registration</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your basic college details once to join the live session.
                </p>

                <form onSubmit={handleRegisterAndJoin} className="mt-5 space-y-4" noValidate>
                  <div>
                    <label htmlFor="st-name" className="mb-1.5 block text-sm font-medium text-slate-800">
                      Full Name <span className="text-[#D93025]">*</span>
                    </label>
                    <input
                      ref={nameRef}
                      id="st-name"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="e.g., Priya Sharma"
                      className="cm-input"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="st-roll" className="mb-1.5 block text-sm font-medium text-slate-800">
                        Roll Number <span className="text-[#D93025]">*</span>
                      </label>
                      <input
                        ref={rollRef}
                        id="st-roll"
                        name="rollNumber"
                        type="text"
                        required
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={rollNumber}
                        onChange={(e) => {
                          setRollNumber(e.target.value.toUpperCase().replace(/\s+/g, ''));
                          if (formError) setFormError('');
                        }}
                        placeholder="e.g., A1 or B12"
                        className="cm-input font-mono uppercase"
                      />
                      <p className="mt-1 text-xs text-slate-500">Division + Roll No (e.g., A1, B1)</p>
                    </div>

                    <div>
                      <label htmlFor="st-dept" className="mb-1.5 block text-sm font-medium text-slate-800">
                        Department <span className="text-[#D93025]">*</span>
                      </label>
                      <select
                        id="st-dept"
                        name="department"
                        required
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="cm-input"
                      >
                        {DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <fieldset>
                    <legend className="mb-2 block text-sm font-medium text-slate-800">
                      Class / Year <span className="text-[#D93025]">*</span>
                    </legend>
                    <div className="grid grid-cols-4 gap-2">
                      {CLASS_YEARS.map((yr) => {
                        const checked = classYear === yr;
                        return (
                          <label
                            key={yr}
                            className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold transition-colors ${
                              checked
                                ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1557B0]'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="classYear"
                              value={yr}
                              checked={checked}
                              onChange={() => setClassYear(yr)}
                              className="sr-only"
                            />
                            {yr}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="st-email" className="mb-1.5 block text-sm font-medium text-slate-800">
                      Email Address <span className="text-xs font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      ref={emailRef}
                      id="st-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="student@college.edu"
                      className="cm-input"
                    />
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#B3261E]"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0] disabled:opacity-60"
                  >
                    {submitting ? 'Joining class…' : 'Register & Join Class'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <p className="mt-4 text-center text-xs text-slate-500">
                  Teaching this session?{' '}
                  <Link to="/admin/login" className="font-semibold text-[#1A73E8] hover:underline">
                    Teacher Sign In
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="flex justify-center py-4">
        <PoweredByCodeHost compact />
      </footer>
    </div>
  );
}
