export type UserRole = 'admin' | 'student';
export type MeetingStatus = 'upcoming' | 'live' | 'ended';

export interface PublicUser {
  id: string;
  role: UserRole;
  fullName: string;
  email: string | null;
  department: string | null;
  classYear: string | null;
  rollNumber: string | null;
  createdAt: string;
  lastSeenAt: string;
}

export interface StudentRecord extends PublicUser {
  meetingsJoined: number;
}

export interface MeetingDTO {
  id: string;
  title: string;
  description: string;
  status: MeetingStatus;
  createdBy: string;
  hostName?: string;
  allowStudentAnnotations: boolean;
  allowStudentAV: boolean;
  sharedCode: string;
  sharedCodeTitle: string;
  sharedCodeVisible: boolean;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  shareUrl: string;
  liveCount?: number;
  totalJoins?: number;
}

export interface PublicMeetingSummary {
  id: string;
  title: string;
  description: string;
  status: MeetingStatus;
  hostName: string;
  liveCount: number;
  waitingCount?: number;
}

export interface AttendanceRecord {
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
}

export interface AdminStats {
  totalMeetings: number;
  liveMeetings: number;
  totalStudents: number;
  totalJoins: number;
  activeParticipants: number;
}

export interface ChatMessageDTO {
  id: string;
  meetingId: string;
  userId: string;
  senderName: string;
  senderRole: UserRole;
  content: string;
  isAnnouncement: boolean;
  createdAt: string;
}

export interface PollOptionDTO {
  id: string;
  text: string;
  votes: string[]; // userIds who voted for this option
}

export interface PollDTO {
  id: string;
  meetingId: string;
  question: string;
  options: PollOptionDTO[];
  closed: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface RoomParticipant {
  socketId: string;
  userId: string;
  fullName: string;
  role: UserRole;
  rollNumber: string | null;
  department: string | null;
  classYear: string | null;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  whiteboardActive: boolean;
  handRaised: boolean;
  joinedAt: string;
}

export type AnnotationTool =
  | 'select'
  | 'pan'
  | 'pointer'
  | 'freehand'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'text'
  | 'image';

export type DrawableAnnotationTool = 'freehand' | 'arrow' | 'rect' | 'circle' | 'text' | 'image';

export interface AnnotationPoint {
  x: number;
  y: number;
}

export interface AnnotationItem {
  id: string;
  tool: DrawableAnnotationTool;
  color: string;
  strokeWidth: number;
  points: AnnotationPoint[];
  text?: string;
  imageData?: string;
  width?: number;
  height?: number;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface WhiteboardViewport {
  panX: number;
  panY: number;
  zoom: number;
}

export interface SharedCodeState {
  code: string;
  title: string;
  visible: boolean;
  liveSync: boolean;
  lastOutput: string;
  updatedAt: string;
}
