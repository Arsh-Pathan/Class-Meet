import { Router } from 'express';
import { AccessToken } from 'livekit-server-sdk';
import { config } from '../config.js';
import {
  closeOpenAttendanceForMeeting,
  createMeeting,
  deleteMeeting,
  getChatHistory,
  getMeetingAttendance,
  getMeetingById,
  listMeetings,
  toMeetingDTO,
  updateMeeting,
} from '../db/database.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import type { RoomManager } from '../socket/roomManager.js';
import { MeetingStatus } from '../types.js';
import { sanitizeText } from '../utils/security.js';

function getRequestOrigin(req: import('express').Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.get('host');
  if (host) {
    return `${proto}://${host}`;
  }
  return config.appUrl;
}

export function createMeetingsRouter(getRoomManager: () => RoomManager | null): Router {
  const router = Router();

  // Public meeting summary so students opening a shared link see the lecture title immediately
  router.get('/:id/public', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const meeting = getMeetingById(id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found. Please check the link and try again.' });
      return;
    }
    const rm = getRoomManager();
    const liveCount = rm?.getLiveCount(meeting.id) ?? 0;
    const waitingCount = rm?.getWaitingCount(meeting.id) ?? 0;
    res.json({
      meeting: {
        id: meeting.id,
        title: meeting.title,
        description: meeting.description,
        status: meeting.status,
        hostName: meeting.host_name || config.adminName,
        liveCount,
        waitingCount,
      },
    });
  });

  // List all meetings (admin only)
  router.get('/', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const origin = getRequestOrigin(req);
    const rm = getRoomManager();
    const meetings = listMeetings().map((row) =>
      toMeetingDTO(row, origin, rm?.getLiveCount(row.id) ?? 0)
    );
    res.json({ meetings });
  });

  // Create a new meeting (admin only)
  router.post('/', requireAdmin, (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const description = sanitizeText(req.body?.description, 600);
    const allowStudentAnnotations = Boolean(req.body?.allowStudentAnnotations);
    const allowStudentAV =
      req.body?.allowStudentAV === undefined ? true : Boolean(req.body.allowStudentAV);

    if (title.length < 2) {
      res.status(400).json({ error: 'Please enter a meeting title.' });
      return;
    }

    const row = createMeeting({
      title,
      description,
      createdBy: req.user!.id,
      allowStudentAnnotations,
      allowStudentAV,
    });

    res.status(201).json({
      meeting: toMeetingDTO(row, getRequestOrigin(req), 0),
    });
  });

  // Issue LiveKit SFU access token (for 30+ concurrent users) OR fall back to P2P ICE config
  router.post('/:id/rtc-token', requireAuth, async (req, res) => {
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const meeting = getMeetingById(id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    const user = req.user!;
    if (meeting.status === 'ended' && user.role !== 'admin') {
      res.status(403).json({ error: 'This meeting has already ended.' });
      return;
    }

    if (config.livekitApiKey && config.livekitApiSecret && config.livekitInternalUrl) {
      const origin = getRequestOrigin(req);
      const wsOrigin = origin.replace(/^http/i, 'ws');
      const livekitUrl = `${wsOrigin}/livekit`;

      const at = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
        identity: user.id,
        name: user.fullName,
        ttl: '4h',
        metadata: JSON.stringify({ role: user.role, rollNumber: user.rollNumber }),
      });

      at.addGrant({
        roomJoin: true,
        room: meeting.id,
        canSubscribe: true,
        canPublish: user.role === 'admin' || meeting.allow_student_av === 1,
        canPublishData: false,
      });

      const token = await at.toJwt();
      res.json({
        mode: 'livekit',
        url: livekitUrl,
        token,
      });
      return;
    }

    res.json({
      mode: 'p2p',
      iceServers: config.iceServers,
    });
  });

  // Fetch full meeting info + chat history (authenticated users)
  router.get('/:id', requireAuth, (req, res) => {
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const row = getMeetingById(id);
    if (!row) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    const rm = getRoomManager();
    const dto = toMeetingDTO(row, getRequestOrigin(req), rm?.getLiveCount(row.id) ?? 0);
    const messages = getChatHistory(row.id, 200);
    res.json({ meeting: dto, messages });
  });

  // Update meeting (admin only)
  router.patch('/:id', requireAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const title = req.body?.title !== undefined ? sanitizeText(req.body.title, 120) : undefined;
    const description =
      req.body?.description !== undefined ? sanitizeText(req.body.description, 600) : undefined;
    const statusRaw = req.body?.status;
    const validStatuses: MeetingStatus[] = ['upcoming', 'live', 'ended'];
    const status = validStatuses.includes(statusRaw) ? (statusRaw as MeetingStatus) : undefined;
    const allowStudentAnnotations =
      req.body?.allowStudentAnnotations !== undefined
        ? Boolean(req.body.allowStudentAnnotations)
        : undefined;
    const allowStudentAV =
      req.body?.allowStudentAV !== undefined ? Boolean(req.body.allowStudentAV) : undefined;

    if (title !== undefined && title.length < 2) {
      res.status(400).json({ error: 'Meeting title must be at least 2 characters.' });
      return;
    }

    const updated = updateMeeting(id, {
      title,
      description,
      status,
      allowStudentAnnotations,
      allowStudentAV,
    });

    if (!updated) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const rm = getRoomManager();
    if (status === 'ended') {
      closeOpenAttendanceForMeeting(id);
      rm?.endMeetingRoom(id);
    } else {
      if (status === 'live') {
        rm?.notifyMeetingStarted(id);
      }
      rm?.syncRoomSettings(id, {
        allowStudentAnnotations: updated.allow_student_annotations === 1,
        allowStudentAV: updated.allow_student_av === 1,
      });
    }

    res.json({
      meeting: toMeetingDTO(updated, getRequestOrigin(req), rm?.getLiveCount(id) ?? 0),
    });
  });

  // Delete meeting (admin only)
  router.delete('/:id', requireAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const rm = getRoomManager();
    rm?.endMeetingRoom(id);
    const deleted = deleteMeeting(id);
    if (!deleted) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Attendance records (admin only)
  router.get('/:id/attendance', requireAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 32).toLowerCase();
    const meeting = getMeetingById(id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    const records = getMeetingAttendance(id);
    res.json({ meetingId: id, title: meeting.title, records });
  });

  return router;
}
