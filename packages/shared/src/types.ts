import type {
  DrawingBackground,
  DrawingStamp,
  EveningSymbol,
  Language,
  MascotAccessory,
  MascotAnimal,
  MemoryKind,
  MoodType,
  OpenWhenCategory,
  PuzzlePresetId,
  RoomDecoration,
  StarSource,
  StickerId,
  ThemeChoice,
} from './config.js';
import type { PuzzleTileState } from './puzzle.js';

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export interface ParticipantDTO {
  id: string;
  role: 'creator' | 'joiner';
  displayName: string;
  color: string;
  mascot: MascotAnimal;
  accessory: MascotAccessory;
  avatarFrame: string;
  language: Language;
  theme: ThemeChoice;
  reducedMotion: boolean;
  timezone: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  leftAt: string | null;
}

export interface RoomSettingsDTO {
  roomName: string | null;
  relationshipStart: string | null;
  timezone: string;
  decoration: RoomDecoration;
  nowPlayingTitle: string | null;
  nowPlayingArtist: string | null;
  nowPlayingUrl: string | null;
  e2eeEnabled: boolean;
  e2eeSalt: string | null;
}

export interface ReunionDTO {
  id: string;
  label: string | null;
  targetDate: string;
  startedAt: string;
}

export interface MoodDTO {
  id: string;
  participantId: string;
  mood: MoodType;
  note: string | null;
  reactionEmoji: string | null;
  reactionById: string | null;
  updatedAt: string;
}

export interface InvitationDTO {
  id: string;
  code?: string; // only returned immediately upon creation/rotation
  expiresAt: string;
  usedAt: string | null;
  joinUrl?: string;
}

export interface BootstrapDTO {
  authenticated: true;
  csrfToken: string;
  me: ParticipantDTO;
  partner: ParticipantDTO | null;
  room: {
    id: string;
    status: 'OPEN' | 'FULL' | 'CLOSED';
    createdAt: string;
    settings: RoomSettingsDTO;
    reunion: ReunionDTO | null;
    invitation: InvitationDTO | null;
  };
  moods: MoodDTO[];
  unreadHeartsCount: number;
  pendingHearts: HeartSignalDTO[];
  unreadMessagesCount: number;
  starsCount: number;
  serverTime: string;
}

export interface UnauthenticatedBootstrapDTO {
  authenticated: false;
  csrfToken: string;
  serverTime: string;
}

export interface HeartSignalDTO {
  id: string;
  senderId: string;
  note: string | null;
  createdAt: string;
  seenAt: string | null;
}

export interface MessageReactionDTO {
  id: string;
  participantId: string;
  emoji: string;
}

export interface AttachmentDTO {
  id: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  url: string;
  createdAt: string;
}

export interface OpenWhenLetterDTO {
  design?:string;
  id: string;
  createdById: string;
  category: OpenWhenCategory;
  prompt: string;
  isOpen: boolean;
  openedAt: string | null;
  message: string | null; // hidden until opened
  createdAt: string;
}

export interface DrawingPreviewEvent {
  drawingId: string;
  participantId: string;
  displayName: string;
  color: string;
  size: number;
  tool: 'pen' | 'eraser';
  x: number;
  y: number;
  active: boolean;
}

export interface MessageReplyPreviewDTO {
  id: string;
  senderId: string;
  text: string | null;
  stickerId: StickerId | null;
  hasAttachment: boolean;
  deletedAt: string | null;
}

export interface MessageDTO {
  id: string;
  roomId: string;
  senderId: string;
  text: string | null;
  stickerId: StickerId | null;
  attachment: AttachmentDTO | null;
  replyTo: MessageReplyPreviewDTO | null;
  reactions: MessageReactionDTO[];
  readByPartnerAt: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  /** Client-only marker for offline queue */
  localStatus?: 'sending' | 'queued' | 'failed';
}

export interface DrawingOpDTO {
  id: string;
  opId: string;
  seq: number;
  participantId: string;
  tool: 'pen' | 'eraser' | 'stamp';
  color: string;
  size: number;
  stamp: DrawingStamp | null;
  points: { x: number; y: number; p: number }[];
  undone: boolean;
  createdAt: string;
}

export interface DrawingSummaryDTO {
  id: string;
  title: string;
  background: DrawingBackground;
  opCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DrawingDetailDTO extends DrawingSummaryDTO {
  operations: DrawingOpDTO[];
}

export interface PuzzleSessionDTO {
  id: string;
  title: string;
  size: 3 | 4 | 5;
  presetId: PuzzlePresetId | null;
  attachment: AttachmentDTO | null;
  tiles: PuzzleTileState[];
  moves: number;
  status: 'active' | 'completed';
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyQuestionStateDTO {
  dateKey: string;
  dayOfYear: number;
  questionDe: string;
  questionEn: string;
  myAnswer: string | null;
  mySkipped: boolean;
  partnerAnswered: boolean;
  partnerSkipped: boolean;
  partnerAnswer: string | null; // strictly null until both answered!
  revealed: boolean;
}

export interface DailyQuestionArchiveItemDTO {
  dateKey: string;
  questionDe: string;
  questionEn: string;
  answers: { participantId: string; answer: string }[];
}

export interface DateIdeaDTO {
  id: string;
  createdById: string;
  title: string;
  description: string | null;
  category: string;
  matchedAt: string | null;
  scheduledFor: string | null;
  myVote: boolean;
  partnerVote: boolean;
  voteCount: number;
  createdAt: string;
}

export interface TimeCapsuleDTO {
  id: string;
  createdById: string;
  title: string;
  openAt: string;
  openedAt: string | null;
  isLocked: boolean;
  canOpen: boolean;
  hasAttachment: boolean;
  hasDrawing: boolean;
  // Strictly omitted/null while isLocked is true:
  message: string | null;
  wish: string | null;
  attachment: AttachmentDTO | null;
  drawingId: string | null;
  createdAt: string;
}

export interface MemoryDTO {
  id: string;
  kind: MemoryKind;
  title: string;
  note: string | null;
  refId: string | null;
  attachment: AttachmentDTO | null;
  favorite: boolean;
  occurredAt: string;
  createdById: string | null;
  createdAt: string;
}

export interface MemoryStarDTO {
  id: string;
  source: StarSource;
  title: string;
  note: string | null;
  color: string;
  memoryId: string | null;
  refId: string | null;
  seed: number;
  earnedAt: string;
}

export interface EveningContributionDTO {
  id: string;
  participantId: string;
  color: string;
  stroke: { x: number; y: number }[];
  symbol: EveningSymbol;
  thought: string | null;
  createdAt: string;
}

export interface EveningRitualDTO {
  id: string;
  dateKey: string;
  title: string | null;
  completedAt: string | null;
  contributions: EveningContributionDTO[];
  isComplete: boolean;
  memoryId: string | null;
}

export interface DailySurpriseDTO {
  dateKey: string;
  revealed: boolean;
  revealedAt: string | null;
  isCustom: boolean;
  kind: 'compliment' | 'task' | 'question' | 'memory' | 'custom';
  contentDe: string;
  contentEn: string;
  authoredByPartner: boolean;
}

/* ---------------------------- Socket.IO events ----------------------------- */

export interface LiveTouchPeerPayload {
  participantId: string;
  active: boolean;
  x: number;
  y: number;
  color: string;
  serverAt: number;
}

export interface TouchCountdownPayload {
  active: boolean;
  matched: boolean;
  startedAt: number | null;
  durationMs: number;
  remainingMs: number;
  progress: number;
}

export interface ServerToClientEvents {
 'world:changed': (state:{revision:number;world:import('./world.js').World}) => void;
 'pair:signal': (event:{kind:import('./world.js').Signal;sender:string;at:number})=>void;
  'presence:update': (payload: { participantId: string; isOnline: boolean; lastSeenAt: string }) => void;
  'room:joined': (payload: { partner: ParticipantDTO }) => void;
  'plans:updated': () => void;
  'room:updated': (payload: { settings: RoomSettingsDTO; reunion: ReunionDTO | null }) => void;
  'participant:updated': (payload: { participant: ParticipantDTO }) => void;
  'heart:received': (payload: HeartSignalDTO) => void;
  'message:new': (payload: MessageDTO) => void;
  'message:updated': (payload: MessageDTO) => void;
  'message:deleted': (payload: { id: string; deletedAt: string }) => void;
  'message:reaction': (payload: { messageId: string; reactions: MessageReactionDTO[] }) => void;
  'message:read': (payload: { participantId: string; readAt: string; messageIds: string[] }) => void;
  'typing:update': (payload: { participantId: string; isTyping: boolean }) => void;
  'mood:updated': (payload: { participantId: string; mood: MoodDTO | null }) => void;
  'touch:peer': (payload: LiveTouchPeerPayload) => void;
  'touch:countdown': (payload: TouchCountdownPayload) => void;
  'touch:reset': (payload: { reason: 'release' | 'drift' | 'stale' | 'disconnect' }) => void;
  'touch:success': (payload: { star: MemoryStarDTO; memory: MemoryDTO; at: number }) => void;
  'drawing:op': (payload: { drawingId: string; op: DrawingOpDTO }) => void;
  'drawing:preview': (payload: DrawingPreviewEvent) => void;
  'drawing:undo': (payload: { drawingId: string; opId: string }) => void;
  'drawing:clear-request': (payload: { drawingId: string; requestedById: string; requestedAt: number }) => void;
  'drawing:cleared': (payload: { drawingId: string }) => void;
  'drawing:updated': (payload: { drawing: DrawingSummaryDTO }) => void;
  'highfive:tap': (payload: { participantId: string; at: number; windowMs: number }) => void;
  'highfive:success': (payload: { star: MemoryStarDTO; memory: MemoryDTO; at: number }) => void;
  'puzzle:state': (payload: { puzzle: PuzzleSessionDTO }) => void;
  'puzzle:completed': (payload: { puzzle: PuzzleSessionDTO; star: MemoryStarDTO; memory: MemoryDTO }) => void;
  'question:updated': (payload: DailyQuestionStateDTO) => void;
  'date:deleted': (payload: { id: string }) => void;
  'date:updated': (payload: DateIdeaDTO) => void;
  'date:matched': (payload: { idea: DateIdeaDTO; star: MemoryStarDTO }) => void;
  'capsule:updated': (payload: TimeCapsuleDTO) => void;
  'openwhen:updated': (payload: { id: string }) => void;
  'ritual:updated': (payload: EveningRitualDTO) => void;
  'ritual:completed': (payload: { ritual: EveningRitualDTO; star: MemoryStarDTO; memory: MemoryDTO }) => void;
  'memory:created': (payload: MemoryDTO) => void;
  'memory:updated': (payload: MemoryDTO) => void;
  'memory:deleted': (payload: { id: string }) => void;
  'star:earned': (payload: MemoryStarDTO) => void;
  'room:deleted': () => void;
}

export interface ClientToServerEvents {
 'pair:send':(kind:import('./world.js').Signal)=>void;
  'typing:set': (payload: { isTyping: boolean }) => void;
  'message:read': (payload: { messageIds: string[] }) => void;
  'touch:event': (payload: {
    phase: 'start' | 'move' | 'end' | 'cancel' | 'heartbeat';
    point: { x: number; y: number };
    at: number;
  }) => void;
  'drawing:join': (payload: { drawingId: string }) => void;
  'drawing:leave': (payload: { drawingId: string }) => void;
  'drawing:preview': (payload: {
    drawingId: string;
    color: string;
    size: number;
    tool: 'pen' | 'eraser';
    x: number;
    y: number;
    active: boolean;
  }) => void;
  'drawing:op': (
    payload: {
      opId: string;
      drawingId: string;
      tool: 'pen' | 'eraser' | 'stamp';
      color: string;
      size: number;
      stamp?: DrawingStamp;
      points: { x: number; y: number; p: number }[];
    },
    ack?: (res: { ok: boolean; op?: DrawingOpDTO; error?: string }) => void,
  ) => void;
  'drawing:undo': (
    payload: { drawingId: string },
    ack?: (res: { ok: boolean; opId?: string; error?: string }) => void,
  ) => void;
  'drawing:clear-request': (payload: { drawingId: string }) => void;
  'drawing:clear-confirm': (payload: { drawingId: string; confirmed: boolean }) => void;
  'highfive:tap': (
    payload: { at: number },
    ack?: (res: { ok: boolean; matched?: boolean; error?: string }) => void,
  ) => void;
  'puzzle:join': (payload: { sessionId: string }) => void;
  'puzzle:lock': (
    payload: { sessionId: string; tileId: number },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'puzzle:unlock': (payload: { sessionId: string; tileId: number }) => void;
  'puzzle:swap': (
    payload: { sessionId: string; tileIdA: number; tileIdB: number },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
}

export type Plan = { id: string; author: string } & (
  | { kind: 'wish'; title: string }
  | { kind: 'slot'; start: string; end: string }
);
