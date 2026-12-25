import type { Server, Socket } from 'socket.io';
import { config } from '../config.js';
import {
  closeOpenAttendanceForMeeting,
  getChatHistory,
  getMeetingById,
  recordJoin,
  recordLeave,
  saveChatMessage,
  updateMeeting,
  updateMeetingSharedCode,
} from '../db/database.js';
import { parseCookieHeader, verifySessionToken } from '../middleware/auth.js';
import { PythonExecutionManager } from '../services/pythonRunner.js';
import {
  AnnotationItem,
  AnnotationTool,
  PollDTO,
  PublicUser,
  RoomParticipant,
  WhiteboardViewport,
} from '../types.js';
import { sanitizeText } from '../utils/security.js';

interface SharedCodeState {
  code: string;
  title: string;
  visible: boolean;
  liveSync: boolean;
  lastOutput: string;
  updatedAt: string;
}

interface RoomState {
  meetingId: string;
  participants: Map<string, RoomParticipant>; // socketId -> participant
  attendanceIds: Map<string, string>; // socketId -> attendance row id
  annotations: AnnotationItem[];
  polls: PollDTO[];
  allowStudentAnnotations: boolean;
  allowStudentAV: boolean;
  whiteboardActive: boolean;
  whiteboardView: WhiteboardViewport;
  sharedCode: SharedCodeState;
}

const VALID_ANNOTATION_TOOLS: AnnotationTool[] = [
  'freehand',
  'arrow',
  'rect',
  'circle',
  'text',
  'image',
];

const DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function clampCoord(n: unknown): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-20, Math.min(20, num));
}

function sanitizeViewport(raw: unknown): WhiteboardViewport {
  if (!raw || typeof raw !== 'object') return { panX: 0, panY: 0, zoom: 1 };
  const obj = raw as Record<string, unknown>;
  const zoomRaw = Number(obj.zoom);
  const zoom = Number.isFinite(zoomRaw) ? Math.max(0.25, Math.min(3, zoomRaw)) : 1;
  const panXRaw = Number(obj.panX);
  const panYRaw = Number(obj.panY);
  const panX = Number.isFinite(panXRaw) ? Math.max(-10, Math.min(10, panXRaw)) : 0;
  const panY = Number.isFinite(panYRaw) ? Math.max(-10, Math.min(10, panYRaw)) : 0;
  return { panX, panY, zoom };
}

function sanitizeAnnotation(raw: unknown, user: PublicUser): AnnotationItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const tool = obj.tool as AnnotationTool;
  if (!VALID_ANNOTATION_TOOLS.includes(tool)) return null;

  const rawPoints = Array.isArray(obj.points) ? obj.points.slice(0, 1200) : [];
  const points = rawPoints
    .filter((p) => p && typeof p === 'object')
    .map((p) => {
      const pt = p as Record<string, unknown>;
      return { x: clampCoord(pt.x), y: clampCoord(pt.y) };
    });

  if (points.length === 0) return null;

  const color =
    typeof obj.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.color)
      ? obj.color
      : '#EF4444';

  const strokeWidthRaw = Number(obj.strokeWidth);
  const strokeWidth = Number.isFinite(strokeWidthRaw)
    ? Math.max(1, Math.min(16, strokeWidthRaw))
    : 3;

  const id = sanitizeText(obj.id, 64) || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const text = tool === 'text' ? sanitizeText(obj.text, 240) : undefined;

  let imageData: string | undefined;
  let width: number | undefined;
  let height: number | undefined;
  if (tool === 'image') {
    if (
      typeof obj.imageData === 'string' &&
      obj.imageData.length <= 1_400_000 &&
      DATA_IMAGE_REGEX.test(obj.imageData)
    ) {
      imageData = obj.imageData;
    } else if (typeof obj.imageData === 'undefined') {
      // Allow updates that omit imageData to preserve existing server copy
      imageData = undefined;
    } else {
      return null;
    }
    const w = Number(obj.width);
    const h = Number(obj.height);
    width = Number.isFinite(w) ? Math.max(0.04, Math.min(4, w)) : 0.36;
    height = Number.isFinite(h) ? Math.max(0.04, Math.min(4, h)) : 0.27;
  }

  return {
    id,
    tool,
    color,
    strokeWidth,
    points,
    text,
    ...(tool === 'image' ? { imageData, width, height } : {}),
    authorId: user.id,
    authorName: user.fullName,
    createdAt: Date.now(),
  };
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, RoomState>();
  private socketToRoom = new Map<string, string>();
  private pythonManager = new PythonExecutionManager();

  constructor(io: Server) {
    this.io = io;
    this.setupAuthMiddleware();
    this.setupConnections();
  }

  private setupAuthMiddleware(): void {
    this.io.use((socket, next) => {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const tokenFromCookie = cookies[config.cookieName];
      const tokenFromAuth =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      const user = verifySessionToken(tokenFromCookie || tokenFromAuth);
      if (!user) {
        next(new Error('UNAUTHORIZED'));
        return;
      }
      socket.data.user = user;
      next();
    });
  }

  private getOrCreateRoom(meetingId: string): RoomState | null {
    const existing = this.rooms.get(meetingId);
    if (existing) return existing;

    const meeting = getMeetingById(meetingId);
    if (!meeting) return null;

    const room: RoomState = {
      meetingId: meeting.id,
      participants: new Map(),
      attendanceIds: new Map(),
      annotations: [],
      polls: [],
      allowStudentAnnotations: meeting.allow_student_annotations === 1,
      allowStudentAV: meeting.allow_student_av === 1,
      whiteboardActive: false,
      whiteboardView: { panX: 0, panY: 0, zoom: 1 },
      sharedCode: {
        code: meeting.shared_code || '',
        title: meeting.shared_code_title || 'Example Program',
        visible: meeting.shared_code_visible === 1,
        liveSync: false,
        lastOutput: '',
        updatedAt: new Date().toISOString(),
      },
    };
    this.rooms.set(meetingId, room);
    return room;
  }

  public getLiveCount(meetingId: string): number {
    return this.rooms.get(meetingId)?.participants.size ?? 0;
  }

  public getWaitingCount(meetingId: string): number {
    return this.io.sockets.adapter.rooms.get(`wait:${meetingId}`)?.size ?? 0;
  }

  public notifyMeetingStarted(meetingId: string): void {
    this.io.to(`wait:${meetingId}`).emit('room:started', { meetingId });
  }

  public getTotalLiveParticipants(): number {
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.participants.size;
    }
    return total;
  }

  public syncRoomSettings(
    meetingId: string,
    settings: { allowStudentAnnotations?: boolean; allowStudentAV?: boolean }
  ): void {
    const room = this.rooms.get(meetingId);
    if (!room) return;
    if (settings.allowStudentAnnotations !== undefined) {
      room.allowStudentAnnotations = settings.allowStudentAnnotations;
    }
    if (settings.allowStudentAV !== undefined) {
      room.allowStudentAV = settings.allowStudentAV;
    }
    this.io.to(meetingId).emit('room:settings', {
      allowStudentAnnotations: room.allowStudentAnnotations,
      allowStudentAV: room.allowStudentAV,
    });
  }

  public endMeetingRoom(meetingId: string): void {
    const room = this.rooms.get(meetingId);
    if (!room) return;
    this.io.to(meetingId).emit('room:ended', {
      meetingId,
      message: 'This session has been ended by the teacher.',
    });
    for (const socketId of room.participants.keys()) {
      this.pythonManager.cleanupSocket(socketId);
      const sock = this.io.sockets.sockets.get(socketId);
      if (sock) {
        sock.leave(meetingId);
      }
      this.socketToRoom.delete(socketId);
    }
    this.rooms.delete(meetingId);
  }

  private canAnnotate(user: PublicUser, room: RoomState): boolean {
    return user.role === 'admin' || room.allowStudentAnnotations;
  }

  private leaveCurrentRoom(socket: Socket): void {
    const meetingId = this.socketToRoom.get(socket.id);
    if (!meetingId) return;
    this.socketToRoom.delete(socket.id);
    socket.leave(meetingId);

    const room = this.rooms.get(meetingId);
    if (!room) return;

    const participant = room.participants.get(socket.id);
    const attendanceId = room.attendanceIds.get(socket.id);
    if (attendanceId) {
      recordLeave(attendanceId);
      room.attendanceIds.delete(socket.id);
    }
    room.participants.delete(socket.id);

    if (participant) {
      if (participant.role === 'admin' && participant.whiteboardActive) {
        room.whiteboardActive = false;
        this.io.to(meetingId).emit('stage:whiteboard', { active: false });
      }
      this.io.to(meetingId).emit('room:user-left', {
        socketId: socket.id,
        userId: participant.userId,
        fullName: participant.fullName,
        role: participant.role,
        participantCount: room.participants.size,
      });
    }

    if (room.participants.size === 0) {
      // Keep annotations empty after everyone leaves
      room.whiteboardActive = false;
    }
  }

  private setupConnections(): void {
    this.io.on('connection', (socket) => {
      const user = socket.data.user as PublicUser;

      socket.on('room:join', (payload: { meetingId?: string }) => {
        const meetingId = sanitizeText(payload?.meetingId, 32).toLowerCase();
        const meeting = getMeetingById(meetingId);
        if (!meeting) {
          socket.emit('room:error', { message: 'Meeting not found.' });
          return;
        }
        if (meeting.status === 'ended' && user.role !== 'admin') {
          socket.emit('room:ended', {
            meetingId,
            message: 'This meeting has already ended.',
          });
          return;
        }

        // Real waiting room: hold students in wait lobby until teacher starts the class
        if (meeting.status === 'upcoming' && user.role !== 'admin') {
          this.leaveCurrentRoom(socket);
          socket.join(`wait:${meetingId}`);
          socket.emit('room:waiting', {
            meetingId,
            message: 'Waiting for the teacher to start the class…',
          });
          return;
        }

        // Leave waiting room & any previous room this socket was in
        socket.leave(`wait:${meetingId}`);
        this.leaveCurrentRoom(socket);

        // Auto-start upcoming (or reopen ended if admin joins)
        if (user.role === 'admin' && meeting.status !== 'live') {
          updateMeeting(meetingId, { status: 'live' });
          this.notifyMeetingStarted(meetingId);
        }

        const room = this.getOrCreateRoom(meetingId);
        if (!room) {
          socket.emit('room:error', { message: 'Could not initialize room.' });
          return;
        }

        // Remove stale ghost socket for the same user (e.g., IP change / WiFi->hotspot reconnect)
        for (const [oldSocketId, existing] of Array.from(room.participants.entries())) {
          if (oldSocketId !== socket.id && existing.userId === user.id) {
            const oldSock = this.io.sockets.sockets.get(oldSocketId);
            if (!oldSock || !oldSock.connected) {
              const oldAtt = room.attendanceIds.get(oldSocketId);
              if (oldAtt) {
                recordLeave(oldAtt);
                room.attendanceIds.delete(oldSocketId);
              }
              room.participants.delete(oldSocketId);
              this.socketToRoom.delete(oldSocketId);
              this.io.to(meetingId).emit('room:user-left', {
                socketId: oldSocketId,
                userId: existing.userId,
                fullName: existing.fullName,
                role: existing.role,
                participantCount: room.participants.size,
              });
            }
          }
        }

        const participant: RoomParticipant = {
          socketId: socket.id,
          userId: user.id,
          fullName: user.fullName,
          role: user.role,
          rollNumber: user.rollNumber,
          department: user.department,
          classYear: user.classYear,
          micOn: false,
          camOn: false,
          screenSharing: false,
          whiteboardActive: false,
          handRaised: false,
          joinedAt: new Date().toISOString(),
        };

        room.participants.set(socket.id, participant);
        const attendanceId = recordJoin(meetingId, user.id);
        room.attendanceIds.set(socket.id, attendanceId);
        this.socketToRoom.set(socket.id, meetingId);
        socket.join(meetingId);

        const refreshedMeeting = getMeetingById(meetingId)!;
        const chatHistory = getChatHistory(meetingId, 200);

        socket.emit('room:state', {
          meetingId,
          status: refreshedMeeting.status,
          selfSocketId: socket.id,
          participants: Array.from(room.participants.values()),
          annotations: room.annotations,
          polls: room.polls,
          messages: chatHistory,
          allowStudentAnnotations: room.allowStudentAnnotations,
          allowStudentAV: room.allowStudentAV,
          whiteboardActive: room.whiteboardActive,
          whiteboardView: room.whiteboardView,
          sharedCode: room.sharedCode,
        });

        socket.to(meetingId).emit('room:user-joined', {
          participant,
          participantCount: room.participants.size,
        });
      });

      socket.on('room:leave', () => {
        this.pythonManager.stop(socket.id);
        this.leaveCurrentRoom(socket);
      });

      socket.on('room:end', () => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        updateMeeting(meetingId, { status: 'ended' });
        closeOpenAttendanceForMeeting(meetingId);
        this.endMeetingRoom(meetingId);
      });

      // --- Room Admin Controls ---
      socket.on('room:toggle-student-annotations', (payload: { allow?: boolean }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const allow = Boolean(payload?.allow);
        updateMeeting(meetingId, { allowStudentAnnotations: allow });
        this.syncRoomSettings(meetingId, { allowStudentAnnotations: allow });
      });

      socket.on('room:toggle-student-av', (payload: { allow?: boolean }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const allow = Boolean(payload?.allow);
        updateMeeting(meetingId, { allowStudentAV: allow });
        this.syncRoomSettings(meetingId, { allowStudentAV: allow });
        if (!allow) {
          const room = this.rooms.get(meetingId);
          if (room) {
            for (const [sid, p] of room.participants.entries()) {
              if (p.role === 'admin') continue;
              p.micOn = false;
              p.camOn = false;
              this.io.to(meetingId).emit('rtc:media-state', {
                socketId: sid,
                micOn: false,
                camOn: false,
                screenSharing: p.screenSharing,
              });
              this.io.to(sid).emit('room:force-mute', { includeCamera: true });
            }
          }
        }
      });

      socket.on('room:mute-all', () => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room) return;
        let mutedCount = 0;
        for (const [sid, p] of room.participants.entries()) {
          if (p.role === 'admin') continue;
          p.micOn = false;
          mutedCount += 1;
          this.io.to(meetingId).emit('rtc:media-state', {
            socketId: sid,
            micOn: false,
            camOn: p.camOn,
            screenSharing: p.screenSharing,
          });
          this.io.to(sid).emit('room:force-mute', { includeCamera: false });
        }
        socket.emit('room:mute-all-done', { mutedCount });
      });

      socket.on('room:kick', (payload: { targetSocketId?: string }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.targetSocketId) return;
        const room = this.rooms.get(meetingId);
        const target = room?.participants.get(payload.targetSocketId);
        if (!target || target.role === 'admin') return;
        const targetSocket = this.io.sockets.sockets.get(payload.targetSocketId);
        if (targetSocket) {
          targetSocket.emit('room:kicked', {
            message: 'You were removed from the meeting by the teacher.',
          });
          this.leaveCurrentRoom(targetSocket);
        }
      });

      // --- WebRTC Signaling ---
      socket.on('rtc:offer', (payload: { to: string; sdp: unknown; streamMeta?: Record<string, string> }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.to) return;
        const room = this.rooms.get(meetingId);
        if (!room?.participants.has(payload.to)) return;
        this.io.to(payload.to).emit('rtc:offer', {
          from: socket.id,
          sdp: payload.sdp,
          streamMeta: payload.streamMeta || {},
        });
      });

      socket.on('rtc:answer', (payload: { to: string; sdp: unknown; streamMeta?: Record<string, string> }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.to) return;
        const room = this.rooms.get(meetingId);
        if (!room?.participants.has(payload.to)) return;
        this.io.to(payload.to).emit('rtc:answer', {
          from: socket.id,
          sdp: payload.sdp,
          streamMeta: payload.streamMeta || {},
        });
      });

      socket.on('rtc:ice-candidate', (payload: { to: string; candidate: unknown }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.to) return;
        const room = this.rooms.get(meetingId);
        if (!room?.participants.has(payload.to)) return;
        this.io.to(payload.to).emit('rtc:ice-candidate', {
          from: socket.id,
          candidate: payload.candidate,
        });
      });

      socket.on(
        'rtc:media-state',
        (payload: { micOn?: boolean; camOn?: boolean; screenSharing?: boolean }) => {
          const meetingId = this.socketToRoom.get(socket.id);
          if (!meetingId) return;
          const room = this.rooms.get(meetingId);
          const participant = room?.participants.get(socket.id);
          if (!participant) return;

          const allowAV = user.role === 'admin' || room!.allowStudentAV;
          if (payload.micOn !== undefined) {
            participant.micOn = allowAV ? Boolean(payload.micOn) : false;
          }
          if (payload.camOn !== undefined) {
            participant.camOn = allowAV ? Boolean(payload.camOn) : false;
          }
          if (payload.screenSharing !== undefined && user.role === 'admin') {
            participant.screenSharing = Boolean(payload.screenSharing);
          }

          this.io.to(meetingId).emit('rtc:media-state', {
            socketId: socket.id,
            micOn: participant.micOn,
            camOn: participant.camOn,
            screenSharing: participant.screenSharing,
          });
        }
      );

      // --- Whiteboard Teaching Stage Toggle ---
      socket.on('stage:whiteboard-toggle', (payload: { active?: boolean }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room) return;
        const active = Boolean(payload?.active);
        room.whiteboardActive = active;
        const participant = room.participants.get(socket.id);
        if (participant) participant.whiteboardActive = active;
        this.io.to(meetingId).emit('stage:whiteboard', { active, teacherSocketId: socket.id });
      });

      // --- Real-Time Annotations ---
      socket.on('annotation:preview', (payload: { item: unknown }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        const item = sanitizeAnnotation(payload?.item, user);
        if (!item) return;
        socket.to(meetingId).emit('annotation:preview', { item });
      });

      socket.on('annotation:add', (payload: { item: unknown }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        const item = sanitizeAnnotation(payload?.item, user);
        if (!item) return;
        if (item.tool === 'image') {
          if (!item.imageData) return;
          const imgCount = room.annotations.filter((a) => a.tool === 'image').length;
          if (imgCount >= 15) {
            const oldestIdx = room.annotations.findIndex((a) => a.tool === 'image');
            if (oldestIdx !== -1) {
              const [removed] = room.annotations.splice(oldestIdx, 1);
              this.io.to(meetingId).emit('annotation:delete', { id: removed.id });
            }
          }
        }
        room.annotations.push(item);
        if (room.annotations.length > 500) {
          room.annotations.shift();
        }
        this.io.to(meetingId).emit('annotation:add', { item });
      });

      socket.on('annotation:update', (payload: { item: unknown }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        const incoming = sanitizeAnnotation(payload?.item, user);
        if (!incoming) return;
        const idx = room.annotations.findIndex((a) => a.id === incoming.id);
        if (idx === -1) return;
        const existing = room.annotations[idx];
        if (user.role !== 'admin' && existing.authorId !== user.id) return;
        room.annotations[idx] = {
          ...existing,
          points: incoming.points,
          color: incoming.color,
          strokeWidth: incoming.strokeWidth,
          text: incoming.text,
          ...(existing.tool === 'image'
            ? {
                width: incoming.width ?? existing.width,
                height: incoming.height ?? existing.height,
                imageData: existing.imageData,
              }
            : {}),
        };
        this.io.to(meetingId).emit('annotation:update', { item: room.annotations[idx] });
      });

      socket.on('annotation:delete', (payload: { id?: string }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.id) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        const idx = room.annotations.findIndex((a) => a.id === payload.id);
        if (idx === -1) return;
        if (user.role !== 'admin' && room.annotations[idx].authorId !== user.id) return;
        const [removed] = room.annotations.splice(idx, 1);
        this.io.to(meetingId).emit('annotation:delete', { id: removed.id });
      });

      socket.on('annotation:undo', () => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;

        let removeIdx = -1;
        for (let i = room.annotations.length - 1; i >= 0; i--) {
          if (user.role === 'admin' || room.annotations[i].authorId === user.id) {
            removeIdx = i;
            break;
          }
        }
        if (removeIdx !== -1) {
          const [removed] = room.annotations.splice(removeIdx, 1);
          this.io.to(meetingId).emit('annotation:delete', { id: removed.id });
        }
      });

      socket.on('annotation:clear', () => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        if (user.role === 'admin') {
          room.annotations = [];
          this.io.to(meetingId).emit('annotation:clear', { clearedBy: user.fullName });
        } else {
          const kept = room.annotations.filter((a) => a.authorId !== user.id);
          const removedIds = room.annotations
            .filter((a) => a.authorId === user.id)
            .map((a) => a.id);
          room.annotations = kept;
          for (const id of removedIds) {
            this.io.to(meetingId).emit('annotation:delete', { id });
          }
        }
      });

      socket.on('annotation:pointer', (payload: { x: number; y: number; active: boolean }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room || !this.canAnnotate(user, room)) return;
        socket.to(meetingId).emit('annotation:pointer', {
          authorId: user.id,
          authorName: user.fullName,
          x: clampCoord(payload?.x),
          y: clampCoord(payload?.y),
          active: Boolean(payload?.active),
        });
      });

      socket.on('whiteboard:viewport', (payload: { view?: unknown }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room) return;
        room.whiteboardView = sanitizeViewport(payload?.view);
        socket.to(meetingId).emit('whiteboard:viewport', { view: room.whiteboardView });
      });

      // --- Chat & Announcements ---
      socket.on('chat:send', (payload: { content?: string; isAnnouncement?: boolean }) => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const content = sanitizeText(payload?.content, 1500);
        if (!content) return;
        const isAnnouncement = user.role === 'admin' && Boolean(payload?.isAnnouncement);
        const message = saveChatMessage({
          meetingId,
          userId: user.id,
          senderName: user.fullName,
          senderRole: user.role,
          content,
          isAnnouncement,
        });
        this.io.to(meetingId).emit('chat:message', { message });
      });

      // --- In-Chat Live Polls ---
      socket.on(
        'poll:create',
        (payload: { question?: string; options?: unknown }) => {
          if (user.role !== 'admin') return;
          const meetingId = this.socketToRoom.get(socket.id);
          if (!meetingId) return;
          const room = this.rooms.get(meetingId);
          if (!room) return;

          const question = sanitizeText(payload?.question, 240);
          const rawOpts = Array.isArray(payload?.options) ? payload.options : [];
          const options = rawOpts
            .map((o) => sanitizeText(o, 120))
            .filter((o) => o.length > 0)
            .slice(0, 6);

          if (!question || options.length < 2) return;

          const poll: PollDTO = {
            id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            meetingId,
            question,
            options: options.map((text, idx) => ({
              id: `opt-${idx}`,
              text,
              votes: [],
            })),
            closed: false,
            createdBy: user.id,
            createdByName: user.fullName,
            createdAt: new Date().toISOString(),
          };

          room.polls.push(poll);
          if (room.polls.length > 50) {
            room.polls.shift();
          }
          this.io.to(meetingId).emit('poll:created', { poll });
        }
      );

      socket.on(
        'poll:vote',
        (payload: { pollId?: string; optionId?: string }) => {
          const meetingId = this.socketToRoom.get(socket.id);
          if (!meetingId) return;
          const room = this.rooms.get(meetingId);
          if (!room) return;

          const pollId = sanitizeText(payload?.pollId, 64);
          const optionId = sanitizeText(payload?.optionId, 32);
          const poll = room.polls.find((p) => p.id === pollId);
          if (!poll || poll.closed) return;

          const targetOpt = poll.options.find((o) => o.id === optionId);
          if (!targetOpt) return;

          // Move user's single vote to the chosen option
          for (const opt of poll.options) {
            const idx = opt.votes.indexOf(user.id);
            if (idx !== -1) {
              opt.votes.splice(idx, 1);
            }
          }
          targetOpt.votes.push(user.id);
          this.io.to(meetingId).emit('poll:updated', { poll });
        }
      );

      socket.on('poll:close', (payload: { pollId?: string }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room) return;

        const pollId = sanitizeText(payload?.pollId, 64);
        const poll = room.polls.find((p) => p.id === pollId);
        if (!poll || poll.closed) return;

        poll.closed = true;
        this.io.to(meetingId).emit('poll:updated', { poll });
      });

      // --- Raise Hand ---
      socket.on('hand:toggle', () => {
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        const participant = room?.participants.get(socket.id);
        if (!participant) return;
        participant.handRaised = !participant.handRaised;
        this.io.to(meetingId).emit('hand:updated', {
          socketId: socket.id,
          userId: participant.userId,
          fullName: participant.fullName,
          handRaised: participant.handRaised,
        });
      });

      socket.on('hand:lower', (payload: { targetSocketId?: string }) => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId || !payload?.targetSocketId) return;
        const room = this.rooms.get(meetingId);
        const participant = room?.participants.get(payload.targetSocketId);
        if (!participant) return;
        participant.handRaised = false;
        this.io.to(meetingId).emit('hand:updated', {
          socketId: participant.socketId,
          userId: participant.userId,
          fullName: participant.fullName,
          handRaised: false,
        });
      });

      // --- Shared Teacher Python Code ---
      socket.on(
        'code:share',
        (payload: { code?: string; title?: string; lastOutput?: string; liveSync?: boolean }) => {
          if (user.role !== 'admin') return;
          const meetingId = this.socketToRoom.get(socket.id);
          if (!meetingId) return;
          const room = this.rooms.get(meetingId);
          if (!room) return;
          const code = typeof payload?.code === 'string' ? payload.code.slice(0, 30_000) : '';
          const title = sanitizeText(payload?.title, 100) || "Teacher's Example";
          const lastOutput =
            typeof payload?.lastOutput === 'string' ? payload.lastOutput.slice(0, 16_000) : '';
          const liveSync =
            payload?.liveSync !== undefined ? Boolean(payload.liveSync) : room.sharedCode.liveSync;

          room.sharedCode = {
            code,
            title,
            visible: true,
            liveSync,
            lastOutput,
            updatedAt: new Date().toISOString(),
          };
          updateMeetingSharedCode(meetingId, code, title, true);
          this.io.to(meetingId).emit('code:shared', {
            sharedCode: room.sharedCode,
            notify: true,
            sharedBy: user.fullName,
          });
        }
      );

      socket.on(
        'code:live-update',
        (payload: { code?: string; title?: string; lastOutput?: string; liveSync?: boolean }) => {
          if (user.role !== 'admin') return;
          const meetingId = this.socketToRoom.get(socket.id);
          if (!meetingId) return;
          const room = this.rooms.get(meetingId);
          if (!room) return;
          if (payload?.liveSync !== undefined) {
            room.sharedCode.liveSync = Boolean(payload.liveSync);
          }
          if (typeof payload?.code === 'string') {
            room.sharedCode.code = payload.code.slice(0, 30_000);
          }
          if (payload?.title !== undefined) {
            room.sharedCode.title = sanitizeText(payload.title, 100) || "Teacher's Example";
          }
          if (typeof payload?.lastOutput === 'string') {
            room.sharedCode.lastOutput = payload.lastOutput.slice(0, 16_000);
          }
          room.sharedCode.visible = room.sharedCode.visible || room.sharedCode.liveSync;
          room.sharedCode.updatedAt = new Date().toISOString();

          socket.to(meetingId).emit('code:shared', {
            sharedCode: room.sharedCode,
            notify: false,
          });
        }
      );

      socket.on('code:reset', () => {
        if (user.role !== 'admin') return;
        const meetingId = this.socketToRoom.get(socket.id);
        if (!meetingId) return;
        const room = this.rooms.get(meetingId);
        if (!room) return;
        room.sharedCode = {
          code: '',
          title: "Teacher's Example",
          visible: false,
          liveSync: false,
          lastOutput: '',
          updatedAt: new Date().toISOString(),
        };
        updateMeetingSharedCode(meetingId, '', "Teacher's Example", false);
        this.io.to(meetingId).emit('code:shared', {
          sharedCode: room.sharedCode,
          notify: false,
          reset: true,
        });
      });

      // --- Sandboxed Interactive Python Execution ---
      socket.on('python:run', (payload: { code?: string; runId?: string }) => {
        const code = typeof payload?.code === 'string' ? payload.code : '';
        const runId = sanitizeText(payload?.runId, 64) || String(Date.now());
        this.pythonManager.run(socket.id, code, {
          onStdout: (chunk) => socket.emit('python:stdout', { runId, chunk }),
          onStderr: (chunk) => socket.emit('python:stderr', { runId, chunk }),
          onInputRequest: (prompt) => socket.emit('python:input_request', { runId, prompt }),
          onExit: (info) => socket.emit('python:exit', { runId, ...info }),
        });
      });

      socket.on('python:stdin', (payload: { line?: string }) => {
        this.pythonManager.sendInput(socket.id, payload?.line ?? '');
      });

      socket.on('python:stop', () => {
        this.pythonManager.stop(socket.id);
      });

      socket.on('disconnect', () => {
        this.pythonManager.cleanupSocket(socket.id);
        this.leaveCurrentRoom(socket);
      });
    });
  }
}
