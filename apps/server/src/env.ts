import path from 'node:path';
import type { PublicConfig } from '@lovesync/shared';

function intEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function boolEnv(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (!raw) return fallback;
  return raw === 'true' || raw === '1';
}

export interface ServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  host: string;
  port: number;
  databaseUrl: string;
  publicOrigins: string[];
  cookieSecure: boolean;
  trustProxy: boolean;
  uploadDir: string;
  staticDir: string;
  logLevel: string;
  publicConfig: PublicConfig;
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const originRaw = process.env.PUBLIC_ORIGIN ?? 'http://localhost:5173,http://localhost:3001';
  const publicOrigins = originRaw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return {
    nodeEnv,
    isProduction,
    host: process.env.HOST ?? '0.0.0.0',
    port: intEnv('PORT', 3001),
    databaseUrl: process.env.DATABASE_URL ?? '',
    publicOrigins,
    cookieSecure: boolEnv('COOKIE_SECURE', isProduction),
    trustProxy: boolEnv('TRUST_PROXY', isProduction),
    uploadDir: path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads')),
    staticDir: path.resolve(process.env.STATIC_DIR ?? path.join(process.cwd(), '../web/dist')),
    logLevel: process.env.LOG_LEVEL ?? (isProduction ? 'info' : 'info'),
    publicConfig: {
      appName: process.env.APP_NAME ?? 'LoveSync',
      tagline: process.env.APP_TAGLINE ?? 'Our little world',
      defaultLanguage: process.env.DEFAULT_LANGUAGE === 'en' ? 'en' : 'de',
      allowedLanguages: ['de', 'en'],
      maxUploadBytes: intEnv('MAX_UPLOAD_BYTES', 8 * 1024 * 1024),
      invitationTtlHours: intEnv('INVITATION_TTL_HOURS', 72),
      sessionTtlDays: intEnv('SESSION_TTL_DAYS', 180),
      messagePageSize: intEnv('MESSAGE_PAGE_SIZE', 50),
    },
  };
}
