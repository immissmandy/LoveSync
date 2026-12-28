import { z } from 'zod';
import { MOOD_OPTIONS, PERSONAL_COLORS, MASCOT_ANIMALS } from './config.js';

const shortText = (max: number) => z.string().trim().min(1).max(max);

export const languageSchema = z.enum(['de', 'en']);
export const themeSchema = z.enum(['light', 'dark', 'system']);
export const mascotAnimalSchema = z.enum(MASCOT_ANIMALS);
export const personalColorSchema = z.enum(PERSONAL_COLORS);
export const moodSchema = z.enum(MOOD_OPTIONS);

/* ---------------------------------- rooms ---------------------------------- */

export const createRoomSchema = z.object({
  displayName: shortText(30),
  color: personalColorSchema,
  mascot: mascotAnimalSchema,
  roomName: shortText(40).optional(),
  relationshipStart: z.iso.datetime().optional(),
  language: languageSchema.optional(),
});
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const joinRoomSchema = z.object({
  code: z.string().trim().min(4).max(20),
  displayName: shortText(30),
  color: personalColorSchema,
  mascot: mascotAnimalSchema,
  language: languageSchema.optional(),
});
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;

export const recoverSchema = z.object({
  recoveryCode: z.string().trim().min(10).max(40),
});
export type RecoverInput = z.infer<typeof recoverSchema>;

export const updateParticipantSchema = z.object({
  displayName: shortText(30).optional(),
  color: personalColorSchema.optional(),
  mascot: mascotAnimalSchema.optional(),
  accessory: z.string().trim().max(40).nullable().optional(),
  language: languageSchema.optional(),
  theme: themeSchema.optional(),
  reducedMotion: z.boolean().optional(),
});
export type UpdateParticipantInput = z.infer<typeof updateParticipantSchema>;

export const updateRoomSchema = z.object({
  roomName: shortText(40).nullable().optional(),
  relationshipStart: z.iso.datetime().nullable().optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
});
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

/* ---------------------------------- chat ----------------------------------- */

export const sendMessageSchema = z.object({
  id: z.string().uuid(), // client-generated idempotency id
  text: z.string().trim().min(1).max(4000),
  replyToId: z.string().uuid().optional(),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const editMessageSchema = z.object({
  text: z.string().trim().min(1).max(4000),
});
export const reactMessageSchema = z.object({
  emoji: z.string().trim().min(1).max(16),
});

/* ---------------------------------- touch ---------------------------------- */

export const touchPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type TouchPoint = z.infer<typeof touchPointSchema>;

export const touchEventSchema = z.object({
  phase: z.enum(['start', 'move', 'end', 'cancel']),
  point: touchPointSchema,
  at: z.number().int().positive(),
});
export type TouchEvent = z.infer<typeof touchEventSchema>;

/* ---------------------------------- drawing -------------------------------- */

export const drawingStrokeSchema = z.object({
  opId: z.string().uuid(),
  tool: z.enum(['pen', 'eraser', 'stamp']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: z.number().min(1).max(80),
  stamp: z.enum(['heart', 'star', 'flower', 'moon', 'paw']).optional(),
  points: z.array(touchPointSchema.extend({ p: z.number().min(0).max(1) })).min(1).max(500),
});
export type DrawingStroke = z.infer<typeof drawingStrokeSchema>;

export const createDrawingSchema = z.object({
  title: shortText(60).optional(),
  background: z.enum(['paper', 'night', 'dots', 'grid']).default('paper'),
});
export type CreateDrawingInput = z.infer<typeof createDrawingSchema>;

/* ---------------------------------- games ---------------------------------- */

export const highFiveSchema = z.object({
  at: z.number().int().positive(),
});
export type HighFiveInput = z.infer<typeof highFiveSchema>;

export const puzzleStateSchema = z.object({
  size: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  moves: z.number().int().min(0),
});
export type PuzzleState = z.infer<typeof puzzleStateSchema>;

export const puzzleMoveSchema = z.object({
  tileId: z.number().int().min(0).max(24),
  position: z.number().int().min(0).max(24),
});
export type PuzzleMoveInput = z.infer<typeof puzzleMoveSchema>;

/* --------------------------------- features -------------------------------- */

export const moodUpdateSchema = z.object({
  mood: moodSchema.nullable(),
  note: z.string().trim().max(140).optional(),
});
export type MoodUpdateInput = z.infer<typeof moodUpdateSchema>;

export const dailyAnswerSchema = z.object({
  answer: z.string().trim().min(1).max(1000),
});
export type DailyAnswerInput = z.infer<typeof dailyAnswerSchema>;

export const dateIdeaSchema = z.object({
  title: shortText(80),
  description: z.string().trim().max(500).optional(),
});
export type DateIdeaInput = z.infer<typeof dateIdeaSchema>;

export const timeCapsuleSchema = z.object({
  title: shortText(80),
  message: z.string().trim().min(1).max(5000),
  openAt: z.iso.datetime(),
});
export type TimeCapsuleInput = z.infer<typeof timeCapsuleSchema>;

export const eveningContributionSchema = z.object({
  color: personalColorSchema,
  stroke: z.array(z.number().min(0).max(1)).min(2).max(2000),
  symbol: z.enum(['heart', 'star', 'moon', 'flower', 'none']).default('none'),
  thought: z.string().trim().max(280).optional(),
});
export type EveningContributionInput = z.infer<typeof eveningContributionSchema>;

export const reunionSchema = z.object({
  date: z.iso.datetime(),
});
export type ReunionInput = z.infer<typeof reunionSchema>;

export const memorySchema = z.object({
  kind: z.enum(['photo', 'drawing', 'note', 'capsule', 'ritual', 'activity', 'milestone']),
  title: shortText(80),
  note: z.string().trim().max(2000).optional(),
  refId: z.string().max(64).optional(),
  occurredAt: z.iso.datetime().optional(),
});
export type MemoryInput = z.infer<typeof memorySchema>;

export const surpriseRevealSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD in room timezone
});
export type SurpriseRevealInput = z.infer<typeof surpriseRevealSchema>;

export const heartSchema = z.object({
  text: z.string().trim().max(60).optional(),
});
export type HeartInput = z.infer<typeof heartSchema>;

/* --------------------------------- responses ------------------------------- */

export interface ApiError {
  error: { code: string; message: string };
}

export interface SessionInfo {
  participantId: string;
  roomId: string;
  role: 'creator' | 'joiner';
  isOnline: boolean;
  lastSeenAt: string | null;
}

export interface InvitationInfo {
  code: string;
  expiresAt: string;
  joinUrl: string;
}

export interface RecoveryInfo {
  codes: string[];
  shownOnce: true;
}
