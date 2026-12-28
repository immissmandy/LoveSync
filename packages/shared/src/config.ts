/** Central, runtime-configurable application settings.
 *  Values on the server can be overridden via environment variables (see .env.example).
 *  The client receives the public subset via GET /api/config. */

export interface PublicConfig {
  appName: string;
  tagline: string;
  defaultLanguage: 'de' | 'en';
  allowedLanguages: readonly ('de' | 'en')[];
  maxUploadBytes: number;
  invitationTtlHours: number;
  sessionTtlDays: number;
  messagePageSize: number;
}

const env = (key: string, fallback: string): string => {
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key] as string;
  }
  return fallback;
};

function intEnv(key: string, fallback: number): number {
  const raw = env(key, String(fallback));
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const defaultPublicConfig: PublicConfig = {
  appName: env('APP_NAME', 'LoveSync'),
  tagline: env('APP_TAGLINE', 'Our little world'),
  defaultLanguage: env('DEFAULT_LANGUAGE', 'de') === 'en' ? 'en' : 'de',
  allowedLanguages: ['de', 'en'],
  maxUploadBytes: intEnv('MAX_UPLOAD_BYTES', 8 * 1024 * 1024),
  invitationTtlHours: intEnv('INVITATION_TTL_HOURS', 72),
  sessionTtlDays: intEnv('SESSION_TTL_DAYS', 180),
  messagePageSize: intEnv('MESSAGE_PAGE_SIZE', 50),
};

export const ROOM_PARTICIPANT_LIMIT = 2;

/** Live Touch constants (normalized 0..1 coordinates). */
export const TOUCH_TOLERANCE = 0.095;
export const TOUCH_HOLD_MS = 5000;
export const TOUCH_THROTTLE_MS = 45;
export const TOUCH_STALE_MS = 1400;
export const TOUCH_COOLDOWN_MS = 2200;

/** Cooperative High-Five matching window in ms. */
export const HIGHFIVE_WINDOW_MS = 1500;
export const HIGHFIVE_COOLDOWN_MS = 2000;

/** Puzzle tile lock expiry if a client stops responding. */
export const PUZZLE_LOCK_TTL_MS = 5000;

export const MOOD_OPTIONS = [
  'happy',
  'tired',
  'cuddly',
  'stressed',
  'sad',
  'excited',
  'missYou',
  'needSpace',
] as const;
export type MoodType = (typeof MOOD_OPTIONS)[number];

export const PERSONAL_COLORS = [
  '#C65D7B',
  '#E07A97',
  '#F2A5BE',
  '#A286D4',
  '#7B68B8',
  '#7BB9A0',
  '#559B82',
  '#E3A643',
  '#DC7E58',
  '#6E9EC9',
] as const;
export type PersonalColor = (typeof PERSONAL_COLORS)[number];

export const MASCOT_ANIMALS = ['cat', 'bunny', 'fox', 'bear', 'penguin'] as const;
export type MascotAnimal = (typeof MASCOT_ANIMALS)[number];

export const MASCOT_ACCESSORIES = [
  'none',
  'bow',
  'scarf',
  'crown',
  'starclip',
  'glasses',
  'beanie',
  'flower',
  'moonhat',
  'sakura',
  'headphones',
] as const;
export type MascotAccessory = (typeof MASCOT_ACCESSORIES)[number];

export const OPEN_WHEN_PRESETS = [
  'tired',
  'laugh',
  'missYou',
  'hardDay',
  'proud',
  'justBecause',
  'custom',
] as const;
export type OpenWhenCategory = (typeof OPEN_WHEN_PRESETS)[number];

export const RELATIONSHIP_MILESTONES = [7, 30, 50, 100, 180, 365, 500, 730, 1000] as const;

export const ROOM_DECORATIONS = [
  'starlight',
  'sakura',
  'meadow',
  'paper',
] as const;
export type RoomDecoration = (typeof ROOM_DECORATIONS)[number];

export const STICKER_IDS = [
  'cuddlingCats',
  'loveLetterCat',
  'blanketCat',
  'sleepingMoon',
  'wingedHeart',
  'ghostHeart',
  'teaMugs',
  'starJar',
] as const;
export type StickerId = (typeof STICKER_IDS)[number];

export const PUZZLE_PRESETS = [
  'starryCats',
  'moonGarden',
  'teaClouds',
  'paperPlanets',
] as const;
export type PuzzlePresetId = (typeof PUZZLE_PRESETS)[number];

export const DRAWING_BACKGROUNDS = ['paper', 'night', 'dots', 'grid'] as const;
export type DrawingBackground = (typeof DRAWING_BACKGROUNDS)[number];

export const DRAWING_STAMPS = ['heart', 'star', 'flower', 'moon', 'paw'] as const;
export type DrawingStamp = (typeof DRAWING_STAMPS)[number];

export const EVENING_SYMBOLS = ['heart', 'star', 'moon', 'flower', 'sparkle', 'none'] as const;
export type EveningSymbol = (typeof EVENING_SYMBOLS)[number];

export const REACTION_EMOJIS = ['❤️', '🥺', '✨', '🤗', '🌙', '🐾'] as const;

export const MEMORY_KINDS = [
  'photo',
  'drawing',
  'note',
  'capsule',
  'ritual',
  'activity',
  'milestone',
  'message',
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const STAR_SOURCES = [
  'liveTouch',
  'puzzle',
  'drawing',
  'eveningRitual',
  'dailyQuestion',
  'highFive',
  'capsule',
  'dateMatch',
] as const;
export type StarSource = (typeof STAR_SOURCES)[number];

export type ThemeChoice = 'light' | 'dark' | 'system';
export type Language = 'de' | 'en';
