import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  Plus,
  Radio,
  Search,
  Square,
  Trash2,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { ClassMateLogo } from '../components/ClassMateLogo';
import { InstitutionLogos } from '../components/InstitutionLogos';
import { ModalDialog } from '../components/ModalDialog';
import { PoweredByCodeHost } from '../components/PoweredByCodeHost';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { api, buildMeetingShareUrl, copyToClipboard } from '../lib/api';
import type { AdminStats, AttendanceRecord, MeetingDTO, StudentRecord } from '../types';

export function AdminDashboardPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'meetings' | 'students'>('meetings');
  const [meetings, setMeetings] = useState<MeetingDTO[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [stats, setStats] = useState<AdminStats>({
    totalMeetings: 0,
    liveMeetings: 0,
    totalStudents: 0,
    totalJoins: 0,
    activeParticipants: 0,
  });
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  // Create Meeting modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAllowAV, setNewAllowAV] = useState(true);
  const [newAllowAnn, setNewAllowAnn] = useState(false);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdMeeting, setCreatedMeeting] = useState<MeetingDTO | null>(null);

  // Attendance modal
  const [attendanceModal, setAttendanceModal] = useState<{
    meetingId: string;
    title: string;
    records: AttendanceRecord[];
  } | null>(null);

  // End confirmation modal
  const [endingTarget, setEndingTarget] = useState<MeetingDTO | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [mRes, sRes, stRes] = await Promise.all([
        api.listMeetings(),
        api.listStudents(studentQuery),
        api.getStats(),
      ]);
      setMeetings(mRes.meetings);
      setStudents(sRes.students);
      setStats(stRes.stats);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [studentQuery]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      navigate('/admin/login', { replace: true });
      return;
    }
    void loadAll();

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void loadAll();
      }
    }, 4000);

    const onVisible = () => {
      if (!document.hidden) {
        void loadAll();
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authLoading, user, navigate, loadAll]);

  const handleCopyLink = async (meeting: MeetingDTO) => {
    const url = buildMeetingShareUrl(meeting.id);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedId(meeting.id);
      setStatusMessage(`Copied shareable link for ${meeting.title}`);
      window.setTimeout(() => setCopiedId((prev) => (prev === meeting.id ? null : prev)), 2200);
    } else {
      setStatusMessage('Copy failed — please copy the link manually.');
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 2) {
      setCreateError('Please enter a meeting title.');
      return;
    }
    setCreateError('');
    setCreating(true);
    try {
      const { meeting } = await api.createMeeting({
        title: newTitle.trim(),
        description: newDesc.trim(),
        allowStudentAV: newAllowAV,
        allowStudentAnnotations: newAllowAnn,
      });
      setCreatedMeeting(meeting);
      setNewTitle('');
      setNewDesc('');
      setNewAllowAV(true);
      setNewAllowAnn(false);
      await loadAll();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create meeting.');
    } finally {
      setCreating(false);
    }
  };

  const handleEndMeeting = async (meeting: MeetingDTO) => {
    try {
      await api.updateMeeting(meeting.id, { status: 'ended' });
      setEndingTarget(null);
      setStatusMessage(`Ended meeting "${meeting.title}".`);
      await loadAll();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not end meeting.');
    }
  };

  const handleDeleteMeeting = async (meeting: MeetingDTO) => {
    try {
      await api.deleteMeeting(meeting.id);
      setStatusMessage(`Deleted meeting "${meeting.title}".`);
      await loadAll();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not delete meeting.');
    }
  };

  const handleOpenAttendance = async (meeting: MeetingDTO) => {
    try {
      const data = await api.getAttendance(meeting.id);
      setAttendanceModal(data);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not load attendance.');
    }
  };

  const exportAttendanceCsv = () => {
    if (!attendanceModal) return;
    const header = ['Name', 'Role', 'Roll Number', 'Department', 'Class/Year', 'Email', 'Joined At', 'Left At'];
    const rows = attendanceModal.records.map((r) => [
      r.fullName,
      r.role,
      r.rollNumber || '',
      r.department || '',
      r.classYear || '',
      r.email || '',
      r.joinedAt,
      r.leftAt || 'Still in session',
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classmate-attendance-${attendanceModal.meetingId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    try {
      await api.deleteStudent(student.id);
      setStatusMessage(`Removed student ${student.fullName}.`);
      await loadAll();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not remove student.');
    }
  };

  const activeMeetings = meetings.filter((m) => m.status === 'live' || m.status === 'upcoming');
  const pastMeetings = meetings.filter((m) => m.status === 'ended');

  if (authLoading || !user || user.role !== 'admin') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Loading dashboard…
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      {/* Live status announcement */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/">
              <ClassMateLogo size={34} subtitle="Teacher Console" />
            </Link>
            <div className="hidden md:block">
              <InstitutionLogos compact />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-sm font-medium text-slate-700 sm:inline">
              {user.fullName}
            </span>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
        {/* Heading + Primary CTA */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Classroom Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create a live coding session, share one link with students, and start teaching.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setCreatedMeeting(null);
              setCreateError('');
              setCreateOpen(true);
            }}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1557B0]"
          >
            <Plus className="h-4.5 w-4.5" />
            New Live Session
          </button>
        </div>

        {/* Stat Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Live Sessions</span>
              <Radio className="h-4 w-4 text-[#1E8E3E]" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.liveMeetings}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Meetings</span>
              <Video className="h-4 w-4 text-[#1A73E8]" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.totalMeetings}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Registered Students</span>
              <Users className="h-4 w-4 text-[#1A73E8]" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.totalStudents}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Student Joins</span>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.totalJoins}</div>
          </div>
        </div>

        {/* Simple Tabs */}
        <div className="mt-7 flex items-center gap-1 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setTab('meetings')}
            aria-pressed={tab === 'meetings'}
            className={`relative px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === 'meetings'
                ? 'text-[#1A73E8] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1A73E8]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Meetings ({meetings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('students')}
            aria-pressed={tab === 'students'}
            className={`relative px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === 'students'
                ? 'text-[#1A73E8] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1A73E8]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Registered Students ({students.length})
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading…</div>
        ) : tab === 'meetings' ? (
          <div className="mt-5 space-y-7">
            {/* Active & Upcoming Meetings */}
            <section>
              <h2 className="mb-3 text-sm font-bold tracking-wide text-slate-700 uppercase">
                Active &amp; Upcoming
              </h2>
              {activeMeetings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                  <Video className="mx-auto h-9 w-9 text-slate-400" />
                  <p className="mt-2.5 text-sm font-semibold text-slate-800">
                    No active or upcoming lectures yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click “New Live Session” to generate a shareable ClassMate link for your class.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {activeMeetings.map((m) => (
                    <MeetingCard
                      key={m.id}
                      meeting={m}
                      copied={copiedId === m.id}
                      onCopy={() => handleCopyLink(m)}
                      onStart={() => navigate(`/m/${m.id}`)}
                      onEnd={() => setEndingTarget(m)}
                      onAttendance={() => handleOpenAttendance(m)}
                      onDelete={() => handleDeleteMeeting(m)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Previous Meetings */}
            {pastMeetings.length > 0 && (
              <section>
                <h2 className="mb-3 text-sm font-bold tracking-wide text-slate-500 uppercase">
                  Previous Sessions
                </h2>
                <div className="grid gap-3">
                  {pastMeetings.map((m) => (
                    <MeetingCard
                      key={m.id}
                      meeting={m}
                      copied={copiedId === m.id}
                      onCopy={() => handleCopyLink(m)}
                      onStart={() => navigate(`/m/${m.id}`)}
                      onEnd={() => setEndingTarget(m)}
                      onAttendance={() => handleOpenAttendance(m)}
                      onDelete={() => handleDeleteMeeting(m)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          /* Students Tab */
          <section className="mt-5">
            <search>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadAll();
                }}
                className="mb-4 flex max-w-md items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Search by name, roll no, or department…"
                    aria-label="Search registered students"
                    className="cm-input pl-10"
                  />
                </div>
              </form>
            </search>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {students.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500">
                  No registered students found. Students appear here automatically after joining a link.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Roll No</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3">Class</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3 text-center">Sessions</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            <span className="inline-flex items-center gap-2.5">
                              <UserAvatar userId={st.id} fullName={st.fullName} role="student" size={32} />
                              <span>{st.fullName}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">
                            {st.rollNumber || '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{st.department || '—'}</td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-xs font-semibold text-[#1557B0]">
                              {st.classYear || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">{st.email || '—'}</td>
                          <td className="px-4 py-3 text-center font-medium text-slate-700">
                            {st.meetingsJoined}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(st)}
                              aria-label={`Remove ${st.fullName}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-[#D93025]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="mt-8 border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 text-xs text-slate-500 sm:px-6">
          <span>ClassMate Admin Portal</span>
          <PoweredByCodeHost compact />
        </div>
      </footer>

      {/* Create Meeting Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={createdMeeting ? 'Session Ready to Share!' : 'Create New Live Session'}
        titleId="create-meeting-title"
      >
        {createdMeeting ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-[#E6F4EA] p-4">
              <p className="text-sm font-semibold text-[#1E8E3E]">
                “{createdMeeting.title}” created!
              </p>
              <p className="mt-1 text-xs text-slate-700">
                Share this link with students via WhatsApp or email. Clicking it opens the classroom directly.
              </p>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600 uppercase">
                Shareable Meeting Link
              </span>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={buildMeetingShareUrl(createdMeeting.id)}
                  className="cm-input font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  type="button"
                  onClick={() => handleCopyLink(createdMeeting)}
                  className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {copiedId === createdMeeting.id ? (
                    <>
                      <Check className="h-4 w-4 text-[#1E8E3E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  navigate(`/m/${createdMeeting.id}`);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1A73E8] px-5 text-sm font-semibold text-white hover:bg-[#1557B0]"
              >
                <Video className="h-4 w-4" />
                Enter &amp; Start Session
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateMeeting} className="space-y-4" noValidate>
            <div>
              <label htmlFor="meeting-title-input" className="mb-1.5 block text-sm font-medium text-slate-800">
                Meeting title <span className="text-[#D93025]">*</span>
              </label>
              <input
                id="meeting-title-input"
                type="text"
                required
                autoFocus
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (createError) setCreateError('');
                }}
                placeholder="e.g., FE Python Lecture 1 — Variables & Input"
                className="cm-input"
              />
            </div>

            <div>
              <label htmlFor="meeting-desc-input" className="mb-1.5 block text-sm font-medium text-slate-800">
                Description <span className="text-xs font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="meeting-desc-input"
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Topics covered, lab instructions, etc."
                className="cm-input min-h-[80px] resize-y"
              />
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={newAllowAV}
                  onChange={(e) => setNewAllowAV(e.target.checked)}
                  className="h-4 w-4 accent-[#1A73E8]"
                />
                Allow students to turn on mic / camera
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={newAllowAnn}
                  onChange={(e) => setNewAllowAnn(e.target.checked)}
                  className="h-4 w-4 accent-[#1A73E8]"
                />
                Allow students to annotate shared screen
              </label>
            </div>

            {createError && (
              <p role="alert" className="text-sm font-medium text-[#D93025]">
                {createError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] rounded-xl bg-[#1A73E8] px-5 text-sm font-semibold text-white hover:bg-[#1557B0] disabled:opacity-60"
              >
                {creating ? 'Creating…' : 'Create Session'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* End Meeting Confirmation Modal */}
      <ModalDialog
        open={Boolean(endingTarget)}
        onClose={() => setEndingTarget(null)}
        title="End this live session?"
        titleId="end-meeting-title"
      >
        {endingTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Ending <strong>{endingTarget.title}</strong> will disconnect all currently
              connected students and mark the session as ended.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setEndingTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleEndMeeting(endingTarget)}
                className="min-h-[44px] rounded-xl bg-[#D93025] px-5 text-sm font-semibold text-white hover:bg-[#B3261E]"
              >
                End Session
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Attendance Modal */}
      <ModalDialog
        open={Boolean(attendanceModal)}
        onClose={() => setAttendanceModal(null)}
        title={attendanceModal ? `Attendance — ${attendanceModal.title}` : 'Attendance'}
        titleId="attendance-title"
        maxWidthClass="!max-w-3xl"
      >
        {attendanceModal && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                {attendanceModal.records.length} join record(s)
              </p>
              <button
                type="button"
                onClick={exportAttendanceCsv}
                disabled={attendanceModal.records.length === 0}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            {attendanceModal.records.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No participants have joined this session yet.
              </p>
            ) : (
              <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Name</th>
                      <th className="px-3 py-2.5">Roll No</th>
                      <th className="px-3 py-2.5">Dept / Class</th>
                      <th className="px-3 py-2.5">Joined</th>
                      <th className="px-3 py-2.5">Left</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceModal.records.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {r.fullName}{' '}
                          {r.role === 'admin' && (
                            <span className="ml-1 rounded bg-[#E8F0FE] px-1.5 py-0.5 text-[10px] font-bold text-[#1557B0]">
                              Teacher
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{r.rollNumber || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {[r.department, r.classYear].filter(Boolean).join(' • ') || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {new Date(r.joinedAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {r.leftAt ? new Date(r.leftAt).toLocaleTimeString() : 'Active'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

function MeetingCard({
  meeting,
  copied,
  onCopy,
  onStart,
  onEnd,
  onAttendance,
  onDelete,
}: {
  meeting: MeetingDTO;
  copied: boolean;
  onCopy: () => void;
  onStart: () => void;
  onEnd: () => void;
  onAttendance: () => void;
  onDelete: () => void;
}) {
  const statusStyles = {
    live: 'bg-[#E6F4EA] text-[#1E8E3E] border-emerald-200',
    upcoming: 'bg-[#E8F0FE] text-[#1557B0] border-[#C2D7FB]',
    ended: 'bg-slate-100 text-slate-600 border-slate-200',
  }[meeting.status];

  const statusLabel = {
    live: 'Live',
    upcoming: 'Upcoming',
    ended: 'Ended',
  }[meeting.status];

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-shadow hover:shadow-sm sm:flex-row sm:items-center sm:p-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyles}`}
          >
            {meeting.status === 'live' && (
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#1E8E3E]" />
            )}
            {statusLabel}
          </span>
          <span className="font-mono text-xs text-slate-500">{meeting.id}</span>
          {(meeting.liveCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1E8E3E]">
              <Users className="h-3.5 w-3.5" />
              {meeting.liveCount} online
            </span>
          )}
          <span className="text-xs text-slate-400">
            • {meeting.totalJoins ?? 0} total participant(s)
          </span>
        </div>

        <h3 className="mt-1.5 truncate text-base font-bold text-slate-900">{meeting.title}</h3>
        {meeting.description && (
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{meeting.description}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#1E8E3E]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Link
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onAttendance}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Users className="h-3.5 w-3.5" />
          Attendance
        </button>

        {meeting.status === 'live' && (
          <button
            type="button"
            onClick={onEnd}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-[#B3261E] hover:bg-red-100"
          >
            <Square className="h-3 w-3 fill-current" />
            End
          </button>
        )}

        <button
          type="button"
          onClick={onStart}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white transition-colors ${
            meeting.status === 'ended'
              ? 'bg-slate-600 hover:bg-slate-700'
              : 'bg-[#1A73E8] hover:bg-[#1557B0]'
          }`}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {meeting.status === 'live'
            ? 'Rejoin Live'
            : meeting.status === 'ended'
              ? 'Reopen'
              : 'Start'}
        </button>

        {meeting.status !== 'live' && (
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${meeting.title}`}
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-[#D93025]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
