import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import {
  ChatMessageDTO,
  MeetingDTO,
  MeetingRecord,
  MeetingStatus,
  PublicUser,
  toPublicUser,
  UserRecord,
} from '../types.js';
import { generateId, generateMeetingId, hashPassword } from '../utils/security.js';
import { logger } from '../utils/logger.js';

const dbDir = path.dirname(config.dbPath);
fs.mkdirSync(dbDir, { recursive: true });

export const db = new DatabaseSync(config.dbPath);

// Configure SQLite for reliability and concurrent reads
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('admin', 'student')),
      full_name TEXT NOT NULL,
      email TEXT,
      password_hash TEXT,
      department TEXT,
      class_year TEXT,
      roll_number TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_admin_email
      ON users(email)
      WHERE role = 'admin' AND email IS NOT NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_student_roll_dept
      ON users(lower(roll_number), lower(department))
      WHERE role = 'student' AND roll_number IS NOT NULL AND department IS NOT NULL;

    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'ended')),
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      allow_student_annotations INTEGER NOT NULL DEFAULT 0,
      allow_student_av INTEGER NOT NULL DEFAULT 1,
      shared_code TEXT NOT NULL DEFAULT '',
      shared_code_title TEXT NOT NULL DEFAULT 'Example Program',
      shared_code_visible INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS meeting_participants (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      left_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_participants_meeting
      ON meeting_participants(meeting_id, joined_at DESC);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('admin', 'student')),
      content TEXT NOT NULL,
      is_announcement INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_chat_meeting
      ON chat_messages(meeting_id, created_at ASC);
  `);

  // Ensure configured administrator exists and stays synced with .env
  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' AND lower(email) = lower(?) LIMIT 1")
    .get(config.adminEmail) as { id: string } | undefined;

  const now = new Date().toISOString();
  if (!existingAdmin) {
    db.prepare(`
      INSERT INTO users (id, role, full_name, email, password_hash, department, created_at, last_seen_at)
      VALUES (?, 'admin', ?, ?, ?, 'Administration', ?, ?)
    `).run(
      generateId(),
      config.adminName,
      config.adminEmail,
      hashPassword(config.adminPassword),
      now,
      now
    );
    logger.info(`Seeded admin account: ${config.adminEmail}`);
  } else {
    db.prepare(`
      UPDATE users
      SET full_name = ?, password_hash = ?
      WHERE id = ?
    `).run(config.adminName, hashPassword(config.adminPassword), existingAdmin.id);
    logger.info(`Synced admin account credentials from env: ${config.adminEmail}`);
  }
}

function shareUrlFor(meetingId: string, baseUrl?: string): string {
  const origin = (baseUrl || config.appUrl).replace(/\/+$/, '');
  return `${origin}/m/${meetingId}`;
}

export function toMeetingDTO(
  row: MeetingRecord & { host_name?: string; total_joins?: number },
  baseUrl?: string,
  liveCount = 0
): MeetingDTO {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdBy: row.created_by,
    hostName: row.host_name,
    allowStudentAnnotations: row.allow_student_annotations === 1,
    allowStudentAV: row.allow_student_av === 1,
    sharedCode: row.shared_code,
    sharedCodeTitle: row.shared_code_title,
    sharedCodeVisible: row.shared_code_visible === 1,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    shareUrl: shareUrlFor(row.id, baseUrl),
    liveCount,
    totalJoins: row.total_joins ?? 0,
  };
}

// --- Users ---

export function getUserById(id: string): UserRecord | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRecord | undefined;
}

export function getAdminByEmail(email: string): UserRecord | undefined {
  return db
    .prepare("SELECT * FROM users WHERE role = 'admin' AND lower(email) = lower(?) LIMIT 1")
    .get(email) as UserRecord | undefined;
}

export function touchUserLastSeen(id: string): void {
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), id);
}

export function upsertStudent(input: {
  fullName: string;
  rollNumber: string;
  department: string;
  classYear: string;
  email?: string | null;
}): PublicUser {
  const now = new Date().toISOString();
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

  const existing = db
    .prepare(
      `SELECT * FROM users
       WHERE role = 'student' AND lower(roll_number) = lower(?) AND lower(department) = lower(?)
       LIMIT 1`
    )
    .get(input.rollNumber, input.department) as UserRecord | undefined;

  if (existing) {
    db.prepare(
      `UPDATE users
       SET full_name = ?, class_year = ?, email = ?, last_seen_at = ?
       WHERE id = ?`
    ).run(input.fullName, input.classYear, normalizedEmail ?? existing.email, now, existing.id);
    const updated = getUserById(existing.id)!;
    return toPublicUser(updated);
  }

  const id = generateId();
  db.prepare(
    `INSERT INTO users (id, role, full_name, email, department, class_year, roll_number, created_at, last_seen_at)
     VALUES (?, 'student', ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, input.fullName, normalizedEmail, input.department, input.classYear, input.rollNumber, now, now);

  return toPublicUser(getUserById(id)!);
}

export function listStudents(search = ''): Array<PublicUser & { meetingsJoined: number }> {
  const q = search.trim();
  let rows: Array<UserRecord & { meetings_joined: number }>;

  if (q) {
    const like = `%${q}%`;
    rows = db
      .prepare(
        `SELECT u.*, COUNT(DISTINCT mp.meeting_id) AS meetings_joined
         FROM users u
         LEFT JOIN meeting_participants mp ON mp.user_id = u.id
         WHERE u.role = 'student'
           AND (u.full_name LIKE ? OR u.roll_number LIKE ? OR u.department LIKE ? OR u.class_year LIKE ? OR IFNULL(u.email, '') LIKE ?)
         GROUP BY u.id
         ORDER BY u.last_seen_at DESC`
      )
      .all(like, like, like, like, like) as unknown as Array<UserRecord & { meetings_joined: number }>;
  } else {
    rows = db
      .prepare(
        `SELECT u.*, COUNT(DISTINCT mp.meeting_id) AS meetings_joined
         FROM users u
         LEFT JOIN meeting_participants mp ON mp.user_id = u.id
         WHERE u.role = 'student'
         GROUP BY u.id
         ORDER BY u.last_seen_at DESC`
      )
      .all() as unknown as Array<UserRecord & { meetings_joined: number }>;
  }

  return rows.map((row) => ({
    ...toPublicUser(row),
    meetingsJoined: row.meetings_joined ?? 0,
  }));
}

export function deleteStudent(id: string): boolean {
  const res = db.prepare("DELETE FROM users WHERE id = ? AND role = 'student'").run(id);
  return Number(res.changes) > 0;
}

// --- Meetings ---

export function createMeeting(input: {
  title: string;
  description: string;
  createdBy: string;
  allowStudentAnnotations: boolean;
  allowStudentAV: boolean;
}): MeetingRecord & { host_name?: string } {
  let id = generateMeetingId();
  for (let attempt = 0; attempt < 5; attempt++) {
    const exists = db.prepare('SELECT id FROM meetings WHERE id = ?').get(id);
    if (!exists) break;
    id = generateMeetingId();
  }
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO meetings
       (id, title, description, status, created_by, allow_student_annotations, allow_student_av, created_at)
     VALUES (?, ?, ?, 'upcoming', ?, ?, ?, ?)`
  ).run(
    id,
    input.title,
    input.description,
    input.createdBy,
    input.allowStudentAnnotations ? 1 : 0,
    input.allowStudentAV ? 1 : 0,
    now
  );
  return getMeetingById(id)!;
}

export function getMeetingById(
  id: string
): (MeetingRecord & { host_name?: string; total_joins?: number }) | undefined {
  return db
    .prepare(
      `SELECT m.*, u.full_name AS host_name,
         (SELECT COUNT(DISTINCT mp.user_id) FROM meeting_participants mp WHERE mp.meeting_id = m.id) AS total_joins
       FROM meetings m
       LEFT JOIN users u ON u.id = m.created_by
       WHERE m.id = ?`
    )
    .get(id) as (MeetingRecord & { host_name?: string; total_joins?: number }) | undefined;
}

export function listMeetings(): Array<MeetingRecord & { host_name?: string; total_joins?: number }> {
  return db
    .prepare(
      `SELECT m.*, u.full_name AS host_name,
         (SELECT COUNT(DISTINCT mp.user_id) FROM meeting_participants mp WHERE mp.meeting_id = m.id) AS total_joins
       FROM meetings m
       LEFT JOIN users u ON u.id = m.created_by
       ORDER BY
         CASE m.status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
         m.created_at DESC`
    )
    .all() as unknown as Array<MeetingRecord & { host_name?: string; total_joins?: number }>;
}

export function updateMeeting(
  id: string,
  updates: {
    title?: string;
    description?: string;
    status?: MeetingStatus;
    allowStudentAnnotations?: boolean;
    allowStudentAV?: boolean;
  }
): (MeetingRecord & { host_name?: string; total_joins?: number }) | undefined {
  const current = getMeetingById(id);
  if (!current) return undefined;

  const title = updates.title ?? current.title;
  const description = updates.description ?? current.description;
  const status = updates.status ?? current.status;
  const allowAnn =
    updates.allowStudentAnnotations !== undefined
      ? updates.allowStudentAnnotations ? 1 : 0
      : current.allow_student_annotations;
  const allowAV =
    updates.allowStudentAV !== undefined
      ? updates.allowStudentAV ? 1 : 0
      : current.allow_student_av;

  const now = new Date().toISOString();
  const startedAt =
    status === 'live' && !current.started_at ? now : current.started_at;
  const endedAt =
    status === 'ended' ? now : status === 'live' ? null : current.ended_at;

  db.prepare(
    `UPDATE meetings
     SET title = ?, description = ?, status = ?, allow_student_annotations = ?, allow_student_av = ?,
         started_at = ?, ended_at = ?
     WHERE id = ?`
  ).run(title, description, status, allowAnn, allowAV, startedAt, endedAt, id);

  return getMeetingById(id);
}

export function updateMeetingSharedCode(
  id: string,
  sharedCode: string,
  sharedCodeTitle: string,
  visible: boolean
): void {
  db.prepare(
    `UPDATE meetings
     SET shared_code = ?, shared_code_title = ?, shared_code_visible = ?
     WHERE id = ?`
  ).run(sharedCode, sharedCodeTitle, visible ? 1 : 0, id);
}

export function deleteMeeting(id: string): boolean {
  const res = db.prepare('DELETE FROM meetings WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// --- Attendance ---

export function recordJoin(meetingId: string, userId: string): string {
  const id = generateId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO meeting_participants (id, meeting_id, user_id, joined_at)
     VALUES (?, ?, ?, ?)`
  ).run(id, meetingId, userId, now);
  touchUserLastSeen(userId);
  return id;
}

export function recordLeave(attendanceId: string): void {
  db.prepare('UPDATE meeting_participants SET left_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    attendanceId
  );
}

export function closeOpenAttendanceForMeeting(meetingId: string): void {
  db.prepare(
    'UPDATE meeting_participants SET left_at = ? WHERE meeting_id = ? AND left_at IS NULL'
  ).run(new Date().toISOString(), meetingId);
}

export function getMeetingAttendance(meetingId: string): Array<{
  id: string;
  userId: string;
  fullName: string;
  role: string;
  rollNumber: string | null;
  department: string | null;
  classYear: string | null;
  email: string | null;
  joinedAt: string;
  leftAt: string | null;
}> {
  const rows = db
    .prepare(
      `SELECT mp.id, mp.user_id, mp.joined_at, mp.left_at,
              u.full_name, u.role, u.roll_number, u.department, u.class_year, u.email
       FROM meeting_participants mp
       JOIN users u ON u.id = mp.user_id
       WHERE mp.meeting_id = ?
       ORDER BY mp.joined_at DESC`
    )
    .all(meetingId) as Array<{
    id: string;
    user_id: string;
    joined_at: string;
    left_at: string | null;
    full_name: string;
    role: string;
    roll_number: string | null;
    department: string | null;
    class_year: string | null;
    email: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    fullName: r.full_name,
    role: r.role,
    rollNumber: r.roll_number,
    department: r.department,
    classYear: r.class_year,
    email: r.email,
    joinedAt: r.joined_at,
    leftAt: r.left_at,
  }));
}

// --- Chat Messages ---

export function saveChatMessage(input: {
  meetingId: string;
  userId: string;
  senderName: string;
  senderRole: 'admin' | 'student';
  content: string;
  isAnnouncement: boolean;
}): ChatMessageDTO {
  const id = generateId();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO chat_messages (id, meeting_id, user_id, sender_name, sender_role, content, is_announcement, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.meetingId,
    input.userId,
    input.senderName,
    input.senderRole,
    input.content,
    input.isAnnouncement ? 1 : 0,
    createdAt
  );

  return {
    id,
    meetingId: input.meetingId,
    userId: input.userId,
    senderName: input.senderName,
    senderRole: input.senderRole,
    content: input.content,
    isAnnouncement: input.isAnnouncement,
    createdAt,
  };
}

export function getChatHistory(meetingId: string, limit = 200): ChatMessageDTO[] {
  const rows = db
    .prepare(
      `SELECT id, meeting_id, user_id, sender_name, sender_role, content, is_announcement, created_at
       FROM chat_messages
       WHERE meeting_id = ?
       ORDER BY created_at ASC
       LIMIT ?`
    )
    .all(meetingId, limit) as Array<{
    id: string;
    meeting_id: string;
    user_id: string;
    sender_name: string;
    sender_role: 'admin' | 'student';
    content: string;
    is_announcement: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    meetingId: r.meeting_id,
    userId: r.user_id,
    senderName: r.sender_name,
    senderRole: r.sender_role,
    content: r.content,
    isAnnouncement: r.is_announcement === 1,
    createdAt: r.created_at,
  }));
}

// --- Admin Stats ---

export function getAdminStats(): {
  totalMeetings: number;
  liveMeetings: number;
  totalStudents: number;
  totalJoins: number;
} {
  const totalMeetings = (db.prepare('SELECT COUNT(*) AS c FROM meetings').get() as { c: number }).c;
  const liveMeetings = (
    db.prepare("SELECT COUNT(*) AS c FROM meetings WHERE status = 'live'").get() as { c: number }
  ).c;
  const totalStudents = (
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student'").get() as { c: number }
  ).c;
  const totalJoins = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM meeting_participants mp
         JOIN users u ON u.id = mp.user_id
         WHERE u.role = 'student'`
      )
      .get() as { c: number }
  ).c;

  return { totalMeetings, liveMeetings, totalStudents, totalJoins };
}
