import type {
  AdminStats,
  AttendanceRecord,
  ChatMessageDTO,
  MeetingDTO,
  MeetingStatus,
  PublicMeetingSummary,
  PublicUser,
  StudentRecord,
} from '../types';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  me: () => request<{ user: PublicUser | null }>('/api/auth/me'),
  adminLogin: (email: string, password: string, rememberMe = true) =>
    request<{ user: PublicUser }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    }),
  studentRegister: (payload: {
    fullName: string;
    rollNumber: string;
    department: string;
    classYear: string;
    email?: string;
  }) =>
    request<{ user: PublicUser }>('/api/auth/student/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Meetings
  getPublicMeeting: (id: string) =>
    request<{ meeting: PublicMeetingSummary }>(
      `/api/meetings/${encodeURIComponent(id)}/public`,
      { cache: 'no-store' }
    ),
  getMeeting: (id: string) =>
    request<{ meeting: MeetingDTO; messages: ChatMessageDTO[] }>(
      `/api/meetings/${encodeURIComponent(id)}`
    ),
  listMeetings: () =>
    request<{ meetings: MeetingDTO[] }>('/api/meetings', { cache: 'no-store' }),
  createMeeting: (payload: {
    title: string;
    description?: string;
    allowStudentAnnotations?: boolean;
    allowStudentAV?: boolean;
  }) =>
    request<{ meeting: MeetingDTO }>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMeeting: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      status?: MeetingStatus;
      allowStudentAnnotations?: boolean;
      allowStudentAV?: boolean;
    }
  ) =>
    request<{ meeting: MeetingDTO }>(`/api/meetings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteMeeting: (id: string) =>
    request<{ ok: boolean }>(`/api/meetings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getAttendance: (id: string) =>
    request<{ meetingId: string; title: string; records: AttendanceRecord[] }>(
      `/api/meetings/${encodeURIComponent(id)}/attendance`
    ),

  // Admin
  getStats: () => request<{ stats: AdminStats }>('/api/admin/stats', { cache: 'no-store' }),
  listStudents: (q = '') =>
    request<{ students: StudentRecord[] }>(
      `/api/admin/students${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),
  deleteStudent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // WebRTC / LiveKit SFU
  getRtcConfig: () => request<{ iceServers: RTCIceServer[] }>('/api/rtc-config'),
  getRtcToken: (meetingId: string) =>
    request<
      | { mode: 'livekit'; url: string; token: string }
      | { mode: 'p2p'; iceServers: RTCIceServer[] }
    >(`/api/meetings/${encodeURIComponent(meetingId)}/rtc-token`, { method: 'POST' }),
};

export function extractMeetingId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/m\/([a-zA-Z0-9-]+)/);
  if (match) return match[1].toLowerCase();
  return trimmed.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

export function buildMeetingShareUrl(meetingId: string): string {
  return `${window.location.origin}/m/${meetingId}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      textarea.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
