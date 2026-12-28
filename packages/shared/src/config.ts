/** Central, runtime-configurable application settings.
 *  Every value can be overridden via environment variables (see apps/server/.env.example).
 *  The client receives the public subset via /api/config. */

export interface PublicConfig {
  appName: string;
  tagline: string;
  defaultLanguage: 'de' | 'en';
  allowedLanguages: readonly ('de' | 'en')[];
  /** max bytes for a single image attachment */
  maxUploadBytes: number;
  /** invitation code validity in hours */
  invitationTtlHours: number;
  /** session lifetime in days */
  sessionTtlDays: number;
  /** message history page size */
  messagePageSize: number;
}

const env = (key: string, fallback: string): string =>
  typeof process !== 'undefined' && process.env?.[key] ? process.env[key]! : fallback;

function intEnv(key: string, fallback: number): number {
  const raw = env(key, String(fallback));
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const publicConfig: PublicConfig = {
  appName: env('APP_NAME', 'LoveSync'),
  tagline: env('APP_TAGLINE', 'Our little world'),
  defaultLanguage: (env('DEFAULT_LANGUAGE', 'de') === 'en' ? 'en' : 'de'),
  allowedLanguages: ['de', 'en'],
  maxUploadBytes: intEnv('MAX_UPLOAD_BYTES', 8 * 1024 * 1024),
  invitationTtlHours: intEnv('INVITATION_TTL_HOURS', 72),
  sessionTtlDays: intEnv('SESSION_TTL_DAYS', 180),
  messagePageSize: intEnv('MESSAGE_PAGE_SIZE', 50),
};

/** The two participants per room. */
export const ROOM_PARTICIPANT_LIMIT = 2;

/** Tolerance for "same spot" in Live Touch, in normalized 0..1 units. */
export const TOUCH_TOLERANCE = 0.09;
/** Hold time required for a successful touch, ms. */
export const TOUCH_HOLD_MS = 5000;
/** Touch broadcast throttle, ms. */
export const TOUCH_THROTTLE_MS = 50;
/** High-five window, ms. */
export const HIGHFIVE_WINDOW_MS = 1500;
/** Drawing op batch flush interval, ms. */
export const DRAW_FLUSH_MS = 120;

export const MOOD_OPTIONS = [
  'happy', 'tired', 'cuddly', 'stressed', 'sad', 'excited', 'missYou', 'needSpace',
] as const;
export type Mood = (typeof MOOD_OPTIONS)[number];

export const PERSONAL_COLORS = [
  '#C65D7B', '#E58AA5', '#F2A5BE', '#B9A5DF', '#8E7CC3',
  '#9CCBB7', '#5FA98F', '#F0B429', '#E8834A', '#7FB3D5',
] as const;

export const MASCOT_ANIMALS = ['cat', 'bunny', 'fox', 'bear', 'penguin'] as const;
export type MascotAnimal = (typeof MASCOT_ANIMALS)[number];

export type ThemeChoice = 'light' | 'dark' | 'system';
