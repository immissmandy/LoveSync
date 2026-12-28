import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { generateCsrfToken, generateToken, hashToken, safeEqualStrings } from '@lovesync/shared/crypto';
import type { ServerConfig } from './env.js';
import { AppError } from './errors.js';

export const SESSION_COOKIE = 'ls_session';
export const CSRF_COOKIE = 'ls_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export interface AuthContext {
  sessionId: string;
  sessionCreatedAt: Date;
  participantId: string;
  roomId: string;
  role: 'CREATOR' | 'JOINER';
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

export function isOriginAllowed(origin: string | undefined, config: ServerConfig, hostHeader?: string): boolean {
  if (!origin) return true; // non-browser clients (curl/healthchecks) or same-origin navigation without Origin
  const normalized = origin.replace(/\/+$/, '');
  if (config.publicOrigins.includes(normalized)) return true;
  if (hostHeader) {
    try {
      const parsed = new URL(normalized);
      if (parsed.host === hostHeader) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function ensureCsrfCookie(req: FastifyRequest, reply: FastifyReply, config: ServerConfig): string {
  const existing = req.cookies[CSRF_COOKIE];
  if (existing && existing.length >= 20) return existing;
  const token = generateCsrfToken();
  reply.setCookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: config.publicConfig.sessionTtlDays * 86400,
  });
  return token;
}

export function setSessionCookie(reply: FastifyReply, rawToken: string, config: ServerConfig): void {
  reply.setCookie(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: config.publicConfig.sessionTtlDays * 86400,
  });
}

export function clearSessionCookie(reply: FastifyReply, config: ServerConfig): void {
  reply.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
  });
}

export function verifyCsrfAndOrigin(req: FastifyRequest, config: ServerConfig): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin, config, req.headers.host)) {
    throw new AppError(403, 'ORIGIN_FORBIDDEN', 'Request origin is not allowed.');
  }

  const cookieToken = req.cookies[CSRF_COOKIE];
  const headerToken = req.headers[CSRF_HEADER];
  const rawHeader = Array.isArray(headerToken) ? headerToken[0] : headerToken;
  if (!cookieToken || !rawHeader || !safeEqualStrings(cookieToken, rawHeader)) {
    throw new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token.');
  }
}

export async function resolveSessionFromToken(
  prisma: PrismaClient,
  rawToken: string | undefined,
): Promise<AuthContext | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      participant: {
        select: { id: true, roomId: true, role: true, leftAt: true },
      },
    },
  });
  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (session.participant.leftAt) return null;

  // Throttle lastUsedAt updates to avoid unnecessary writes
  if (Date.now() - session.lastUsedAt.getTime() > 60_000) {
    prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    sessionCreatedAt: session.createdAt,
    participantId: session.participant.id,
    roomId: session.participant.roomId,
    role: session.participant.role,
  };
}

export function createSessionPreHandler(prisma: PrismaClient) {
  return async function requireAuth(req: FastifyRequest): Promise<void> {
    const raw = req.cookies[SESSION_COOKIE];
    const auth = await resolveSessionFromToken(prisma, raw);
    if (!auth) {
      throw new AppError(401, 'UNAUTHORIZED', 'Please join or create your room first.');
    }
    req.auth = auth;
  };
}

export async function issueNewSession(
  prisma: PrismaClient,
  participantId: string,
  userAgent: string | undefined,
  ttlDays: number,
): Promise<{ rawToken: string; expiresAt: Date; sessionId: string }> {
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);
  const created = await prisma.session.create({
    data: {
      participantId,
      tokenHash,
      userAgent: userAgent ? userAgent.slice(0, 200) : null,
      expiresAt,
    },
  });
  return { rawToken, expiresAt, sessionId: created.id };
}

export function parseCookiesHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}
