import { z } from 'zod';
import {
  DRAWING_BACKGROUNDS,
  DRAWING_STAMPS,
  EVENING_SYMBOLS,
  MASCOT_ACCESSORIES,
  MASCOT_ANIMALS,
  MEMORY_KINDS,
  MOOD_OPTIONS,
  OPEN_WHEN_PRESETS,
  PERSONAL_COLORS,
  PUZZLE_PRESETS,
  ROOM_DECORATIONS,
  STICKER_IDS,
} from './config.js';
import { isValidTimezone } from './time.js';

const shortText = (max: number) => z.string().trim().min(1).max(max);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const languageSchema = z.enum(['de', 'en']);
export const themeSchema = z.enum(['light', 'dark', 'system']);
export const mascotAnimalSchema = z.enum(MASCOT_ANIMALS);
export const mascotAccessorySchema = z.enum(MASCOT_ACCESSORIES);
export const personalColorSchema = z.enum(PERSONAL_COLORS);
export const moodSchema = z.enum(MOOD_OPTIONS);
export const roomDecorationSchema = z.enum(ROOM_DECORATIONS);
export const stickerIdSchema = z.enum(STICKER_IDS);
export const puzzlePresetSchema = z.enum(PUZZLE_PRESETS);
export const drawingBackgroundSchema = z.enum(DRAWING_BACKGROUNDS);
export const drawingStampSchema = z.enum(DRAWING_STAMPS);
export const eveningSymbolSchema = z.enum(EVENING_SYMBOLS);
export const memoryKindSchema = z.enum(MEMORY_KINDS);

/* ---------------------------------- rooms ---------------------------------- */

export const createRoomSchema = z.object({
  displayName: shortText(30),
  color: personalColorSchema,
  mascot: mascotAnimalSchema.default('cat'),
  accessory: mascotAccessorySchema.default('none'),
  roomName: shortText(40).optional(),
  relationshipStart: z.iso.datetime().optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimezone, 'Invalid timezone')
    .optional(),
  language: languageSchema.optional(),
});
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const joinRoomSchema = z.object({
  timezone: createRoomSchema.shape.timezone,
  code: z.string().trim().min(4).max(24),
  displayName: shortText(30),
  color: personalColorSchema,
  mascot: mascotAnimalSchema.default('cat'),
  accessory: mascotAccessorySchema.default('none'),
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
  accessory: mascotAccessorySchema.optional(),
  avatarFrame: z.enum(['soft', 'halo', 'stamp', 'constellation']).optional(),
  language: languageSchema.optional(),
  theme: themeSchema.optional(),
  reducedMotion: z.boolean().optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimezone, 'Invalid timezone')
    .optional(),
});
export type UpdateParticipantInput = z.infer<typeof updateParticipantSchema>;

const safeHttpUrl = z
  .string()
  .trim()
  .max(300)
  .refine((val) => {
    try {
      const u = new URL(val);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Only http(s) URLs are allowed');

export const updateRoomSchema = z.object({
  roomName: shortText(40).nullable().optional(),
  relationshipStart: z.iso.datetime().nullable().optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimezone, 'Invalid timezone')
    .optional(),
  decoration: roomDecorationSchema.optional(),
  nowPlayingTitle: shortText(80).nullable().optional(),
  nowPlayingArtist: shortText(80).nullable().optional(),
  nowPlayingUrl: safeHttpUrl.nullable().optional(),
  e2eeEnabled: z.boolean().optional(),
  e2eeSalt: z.string().trim().max(128).nullable().optional(),
});
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const deleteRoomSchema = z.object({
  confirm: z.literal('DELETE'),
});

/* ---------------------------------- chat ----------------------------------- */

export const sendMessageSchema = z
  .object({
    id: z.string().uuid(),
    text: z.string().trim().max(4000).optional(),
    stickerId: stickerIdSchema.optional(),
    attachmentId: z.string().uuid().optional(),
    replyToId: z.string().uuid().optional(),
  })
  .refine(
    (data) => Boolean((data.text && data.text.length > 0) || data.stickerId || data.attachmentId),
    'Message must contain text, a sticker, or an image',
  );
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const editMessageSchema = z.object({
  text: shortText(4000),
});
export type EditMessageInput = z.infer<typeof editMessageSchema>;

export const reactMessageSchema = z.object({
  emoji: shortText(16),
});
export type ReactMessageInput = z.infer<typeof reactMessageSchema>;

/* ---------------------------------- touch ---------------------------------- */

export const touchPointSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
});
export type TouchPoint = z.infer<typeof touchPointSchema>;

export const touchEventSchema = z.object({
  phase: z.enum(['start', 'move', 'end', 'cancel', 'heartbeat']),
  point: touchPointSchema,
  at: z.number().int().positive(),
});
export type TouchEventInput = z.infer<typeof touchEventSchema>;

/* ---------------------------------- drawing -------------------------------- */

export const drawingStrokePointSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  p: z.number().finite().min(0).max(1).default(0.5),
});

export const drawingStrokeSchema = z.object({
  opId: z.string().uuid(),
  drawingId: z.string().uuid(),
  tool: z.enum(['pen', 'eraser', 'stamp']),
  color: hexColor,
  size: z.number().finite().min(1).max(80),
  stamp: drawingStampSchema.optional(),
  points: z.array(drawingStrokePointSchema).min(1).max(800),
});
export type DrawingStroke = z.infer<typeof drawingStrokeSchema>;

export const createDrawingSchema = z.object({
  title: shortText(60).optional(),
  background: drawingBackgroundSchema.default('paper'),
});
export type CreateDrawingInput = z.infer<typeof createDrawingSchema>;

export const updateDrawingSchema = z.object({
  title: shortText(60).optional(),
  background: drawingBackgroundSchema.optional(),
});
export type UpdateDrawingInput = z.infer<typeof updateDrawingSchema>;

/* ---------------------------------- games ---------------------------------- */

export const highFiveSchema = z.object({
  at: z.number().int().positive(),
});
export type HighFiveInput = z.infer<typeof highFiveSchema>;

export const createPuzzleSchema = z.object({
  size: z.union([z.literal(3), z.literal(4), z.literal(5)]).default(3),
  presetId: puzzlePresetSchema.optional(),
  attachmentId: z.string().uuid().optional(),
  title: shortText(60).optional(),
});
export type CreatePuzzleInput = z.infer<typeof createPuzzleSchema>;

export const puzzleLockSchema = z.object({
  sessionId: z.string().uuid(),
  tileId: z.number().int().min(0).max(24),
});

export const puzzleSwapSchema = z.object({
  sessionId: z.string().uuid(),
  tileIdA: z.number().int().min(0).max(24),
  tileIdB: z.number().int().min(0).max(24),
});

/* --------------------------------- features -------------------------------- */

export const heartSchema = z.object({
  note: z.string().trim().max(80).optional(),
});
export type HeartInput = z.infer<typeof heartSchema>;

export const moodUpdateSchema = z.object({
  mood: moodSchema.nullable(),
  note: z.string().trim().max(140).optional(),
});
export type MoodUpdateInput = z.infer<typeof moodUpdateSchema>;

export const moodReactSchema = z.object({
  moodId: z.string().uuid(),
  emoji: shortText(16),
});

export const dailyAnswerSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  answer: z.string().trim().max(1200).optional(),
  skip: z.boolean().optional(),
});
export type DailyAnswerInput = z.infer<typeof dailyAnswerSchema>;

export const dateIdeaSchema = z.object({
  title: shortText(80),
  description: z.string().trim().max(500).optional(),
  category: z.enum(['movie', 'food', 'game', 'walk', 'music', 'travel', 'creative', 'other']).default('other'),
});
export type DateIdeaInput = z.infer<typeof dateIdeaSchema>;

export const dateIdeaUpdateSchema = z.object({
  scheduledFor: z.iso.datetime().nullable().optional(),
  title: shortText(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const timeCapsuleSchema = z.object({
  title: shortText(80),
  message: shortText(5000),
  openAt: z.iso.datetime(),
  attachmentId: z.string().uuid().optional(),
  drawingId: z.string().uuid().optional(),
  wish: z.string().trim().max(300).optional(),
});
export type TimeCapsuleInput = z.infer<typeof timeCapsuleSchema>;

export const eveningContributionSchema = z.object({
  color: hexColor,
  stroke: z
    .array(
      z.object({
        x: z.number().finite().min(0).max(1),
        y: z.number().finite().min(0).max(1),
      }),
    )
    .min(1)
    .max(600),
  symbol: eveningSymbolSchema.default('none'),
  thought: z.string().trim().max(280).optional(),
  title: z.string().trim().max(60).optional(),
});
export type EveningContributionInput = z.infer<typeof eveningContributionSchema>;

export const reunionSchema = z.object({
  label: z.string().trim().max(60).optional(),
  targetDate: z.iso.datetime(),
});
export type ReunionInput = z.infer<typeof reunionSchema>;

export const memorySchema = z.object({
  kind: memoryKindSchema,
  title: shortText(80),
  note: z.string().trim().max(4000).optional(),
  refId: z.string().max(64).optional(),
  attachmentId: z.string().uuid().optional(),
  occurredAt: z.iso.datetime().optional(),
  favorite: z.boolean().optional(),
});
export type MemoryInput = z.infer<typeof memorySchema>;

export const memoryUpdateSchema = z.object({
  title: shortText(80).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  favorite: z.boolean().optional(),
  occurredAt: z.iso.datetime().optional(),
});

export const surpriseRevealSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const customSurpriseSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  content: shortText(300),
});

export const createOpenWhenSchema = z.object({
  design:z.enum(['rose','sky','gold']).default('gold'),
  category: z.enum(OPEN_WHEN_PRESETS).default('custom'),
  prompt: shortText(100),
  message: shortText(3000),
});
export type CreateOpenWhenInput = z.infer<typeof createOpenWhenSchema>;

export const drawingPreviewSchema = z.object({
  drawingId: z.string().uuid(),
  color: hexColor,
  size: z.number().finite().min(1).max(80),
  tool: z.enum(['pen', 'eraser']),
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  active: z.boolean(),
});
export type DrawingPreviewInput = z.infer<typeof drawingPreviewSchema>;
