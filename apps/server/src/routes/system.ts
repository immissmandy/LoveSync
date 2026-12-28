import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { BootstrapDTO, UnauthenticatedBootstrapDTO } from '@lovesync/shared';
import type { ServerConfig } from '../env.js';
import { checkDatabaseHealth } from '../db.js';
import { SESSION_COOKIE, ensureCsrfCookie, resolveSessionFromToken } from '../auth.js';
import {
  mapHeart,
  mapMood,
  mapParticipant,
  mapReunion,
  mapRoomSettings,
} from '../mappers.js';
import type { RealtimeHub } from '../realtime.js';

export function registerSystemRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  config: ServerConfig,
  hub: RealtimeHub,
) {
  app.get('/api/health', async () => ({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));

  app.get('/api/ready', async (_req, reply) => {
    const dbOk = await checkDatabaseHealth(prisma);
    if (!dbOk) {
      return reply.status(503).send({ status: 'degraded', db: false });
    }
    return { status: 'ready', db: true };
  });

  app.get('/api/config', async () => config.publicConfig);

  app.get('/api/csrf', async (req, reply) => {
    const csrfToken = ensureCsrfCookie(req, reply, config);
    return { csrfToken };
  });

  app.get('/api/bootstrap', async (req, reply) => {
    const csrfToken = ensureCsrfCookie(req, reply, config);
    const auth = await resolveSessionFromToken(prisma, req.cookies[SESSION_COOKIE]);
    if (!auth) {
      const body: UnauthenticatedBootstrapDTO = {
        authenticated: false,
        csrfToken,
        serverTime: new Date().toISOString(),
      };
      return body;
    }

    const room = await prisma.room.findUnique({
      where: { id: auth.roomId },
      include: {
        settings: true,
        reunion: true,
        participants: {
          include: { settings: true },
          orderBy: { createdAt: 'asc' },
        },
        moods: true,
        invitations: {
          where: { revokedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!room) {
      const body: UnauthenticatedBootstrapDTO = {
        authenticated: false,
        csrfToken,
        serverTime: new Date().toISOString(),
      };
      return body;
    }

    const onlineIds = hub.getOnlineParticipantIds(room.id);
    const meRaw = room.participants.find((p) => p.id === auth.participantId);
    if (!meRaw || meRaw.leftAt) {
      const body: UnauthenticatedBootstrapDTO = {
        authenticated: false,
        csrfToken,
        serverTime: new Date().toISOString(),
      };
      return body;
    }
    const partnerRaw = room.participants.find((p) => p.id !== auth.participantId) ?? null;

    const [pendingHearts, unreadMessagesCount, starsCount] = await Promise.all([
      prisma.heartSignal.findMany({
        where: { roomId: room.id, senderId: { not: auth.participantId }, seenAt: null },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.message.count({
        where: {
          roomId: room.id,
          senderId: { not: auth.participantId },
          readByPartnerAt: null,
          deletedAt: null,
        },
      }),
      prisma.memoryStar.count({ where: { roomId: room.id } }),
    ]);

    const latestInvite = room.invitations[0];
    const body: BootstrapDTO = {
      authenticated: true,
      csrfToken,
      me: mapParticipant(meRaw, onlineIds),
      partner: partnerRaw ? mapParticipant(partnerRaw, onlineIds) : null,
      room: {
        id: room.id,
        status: room.status,
        createdAt: room.createdAt.toISOString(),
        settings: mapRoomSettings(room.settings),
        reunion: mapReunion(room.reunion),
        invitation:
          room.status === 'OPEN' && latestInvite && !latestInvite.usedAt
            ? {
                id: latestInvite.id,
                expiresAt: latestInvite.expiresAt.toISOString(),
                usedAt: null,
              }
            : null,
      },
      moods: room.moods.map(mapMood),
      unreadHeartsCount: pendingHearts.length,
      pendingHearts: pendingHearts.map(mapHeart),
      unreadMessagesCount,
      starsCount,
      serverTime: new Date().toISOString(),
    };
    return body;
  });
}
