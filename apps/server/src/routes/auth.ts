import type { FastifyInstance } from 'fastify';
import { Prisma, type PrismaClient } from '@prisma/client';
import {
  ROOM_PARTICIPANT_LIMIT,
  createRoomSchema,
  deleteRoomSchema,
  isValidInvitationCodeShape,
  isValidRecoveryCodeShape,
  joinRoomSchema,
  normalizeInvitationCode,
  recoverSchema,
  updateParticipantSchema,
  updateRoomSchema,
} from '@lovesync/shared';
import {
  generateInvitationCode,
  generateRecoveryCodes,
  hashInvitationCode,
  hashRecoveryCode,
} from '@lovesync/shared/crypto';
import type { ServerConfig } from '../env.js';
import {
  clearSessionCookie,
  createSessionPreHandler,
  issueNewSession,
  setSessionCookie,
} from '../auth.js';
import { AppError, parseOrThrow } from '../errors.js';
import {
  mapParticipant,
  mapReunion,
  mapRoomSettings,
  mapTimeCapsule,
} from '../mappers.js';
import type { RealtimeHub } from '../realtime.js';
import { deletePrivateUpload } from '../uploads.js';

function buildJoinUrl(origin: string | undefined, host: string | undefined, code: string): string {
  const base = origin?.replace(/\/+$/, '') || (host ? `http://${host}` : '');
  return `${base}/join?code=${encodeURIComponent(code)}`;
}

export function registerAuthRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  config: ServerConfig,
  hub: RealtimeHub,
) {
  const requireAuth = createSessionPreHandler(prisma);

  // Create a brand new private room + single-use invitation + recovery codes + session
  app.post(
    '/api/rooms',
    {
      config: {
        rateLimit: { max: 15, timeWindow: '15 minutes' },
      },
    },
    async (req, reply) => {
      const input = parseOrThrow(createRoomSchema, req.body);
      const language = input.language ?? config.publicConfig.defaultLanguage;
      const inviteCode = generateInvitationCode();
      const inviteHash = hashInvitationCode(inviteCode);
      const inviteExpiresAt = new Date(
        Date.now() + config.publicConfig.invitationTtlHours * 3_600_000,
      );
      const recoveryCodes = generateRecoveryCodes(6);

      const created = await prisma.$transaction(async (tx) => {
        const room = await tx.room.create({
          data: { status: 'OPEN' },
        });
        const settings = await tx.roomSettings.create({
          data: {
            roomId: room.id,
            roomName: input.roomName ?? null,
            relationshipStart: input.relationshipStart ? new Date(input.relationshipStart) : null,
            timezone: input.timezone ?? 'Europe/Berlin',
            decoration: 'starlight',
          },
        });
        const participant = await tx.participant.create({
          data: {
            roomId: room.id,
            role: 'CREATOR',
            displayName: input.displayName,
            color: input.color,
            mascot: input.mascot,
            accessory: input.accessory,
            timezone: input.timezone ?? 'Europe/Berlin',
            lastSeenAt: new Date(),
          },
        });
        const participantSettings = await tx.participantSettings.create({
          data: {
            participantId: participant.id,
            language,
            theme: 'system',
            reducedMotion: false,
          },
        });
        const invitation = await tx.invitation.create({
          data: {
            roomId: room.id,
            codeHash: inviteHash,
            codePreview: `${inviteCode.slice(0, 3)}••-••${inviteCode.slice(-2)}`,
            expiresAt: inviteExpiresAt,
          },
        });
        await tx.recoveryCredential.createMany({
          data: recoveryCodes.map((c) => ({
            participantId: participant.id,
            codeHash: hashRecoveryCode(c),
          })),
        });
        // Add a welcoming milestone memory (language-neutral key localized on client)
        await tx.memory.create({
          data: {
            roomId: room.id,
            createdById: participant.id,
            kind: 'MILESTONE',
            title: input.roomName ?? config.publicConfig.appName,
            note: 'milestone:origin',
            occurredAt: input.relationshipStart ? new Date(input.relationshipStart) : new Date(),
          },
        });
        return { room, settings, participant: { ...participant, settings: participantSettings }, invitation };
      });

      const session = await issueNewSession(
        prisma,
        created.participant.id,
        req.headers['user-agent'],
        config.publicConfig.sessionTtlDays,
      );
      setSessionCookie(reply, session.rawToken, config);

      const joinUrl = buildJoinUrl(
        config.publicOrigins[0] || req.headers.origin,
        req.headers.host,
        inviteCode,
      );

      return reply.status(201).send({
        roomId: created.room.id,
        me: mapParticipant(created.participant, new Set([created.participant.id])),
        settings: mapRoomSettings(created.settings),
        invitation: {
          id: created.invitation.id,
          code: inviteCode,
          expiresAt: created.invitation.expiresAt.toISOString(),
          joinUrl,
        },
        recoveryCodes,
      });
    },
  );

  // Join an existing room with atomic participant limit check (max 2 people)
  app.post(
    '/api/rooms/join',
    {
      config: {
        rateLimit: { max: 12, timeWindow: '15 minutes' },
      },
    },
    async (req, reply) => {
      const input = parseOrThrow(joinRoomSchema, req.body);
      const normalized = normalizeInvitationCode(input.code);
      if (!isValidInvitationCodeShape(normalized)) {
        throw new AppError(400, 'INVITE_INVALID', 'Invalid invitation code format.');
      }
      const codeHash = hashInvitationCode(normalized);
      const language = input.language ?? config.publicConfig.defaultLanguage;
      const recoveryCodes = generateRecoveryCodes(6);

      let joined;
      try {
        joined = await prisma.$transaction(
          async (tx) => {
            const invite = await tx.invitation.findUnique({ where: { codeHash } });
            if (!invite || invite.revokedAt) {
              throw new AppError(404, 'INVITE_NOT_FOUND', 'Invitation code is invalid.');
            }
            if (invite.usedAt) {
              throw new AppError(409, 'INVITE_USED', 'This invitation code has already been used.');
            }
            if (invite.expiresAt.getTime() <= Date.now()) {
              throw new AppError(410, 'INVITE_EXPIRED', 'This invitation code has expired.');
            }

            // Row-level lock on room ensures concurrent join attempts serialize cleanly and cannot exceed 2 participants
            const lockedRooms = await tx.$queryRaw<{ id: string; status: string }[]>`
              SELECT id, status FROM "Room" WHERE id = ${invite.roomId} FOR UPDATE
            `;
            const room = lockedRooms[0];
            if (!room || room.status !== 'OPEN') {
              throw new AppError(409, 'ROOM_FULL', 'This room is already complete.');
            }

            const existingCount = await tx.participant.count({ where: { roomId: invite.roomId } });
            if (existingCount >= ROOM_PARTICIPANT_LIMIT) {
              throw new AppError(409, 'ROOM_FULL', 'This room already has two people.');
            }

            // Atomic conditional update to consume invitation exactly once
            const consumed = await tx.invitation.updateMany({
              where: { id: invite.id, usedAt: null, revokedAt: null },
              data: { usedAt: new Date() },
            });
            if (consumed.count !== 1) {
              throw new AppError(409, 'INVITE_USED', 'This invitation code has already been used.');
            }

            // Invalidate any remaining unused invitations for this room
            await tx.invitation.updateMany({
              where: { roomId: invite.roomId, id: { not: invite.id }, revokedAt: null },
              data: { revokedAt: new Date() },
            });

            const joiner = await tx.participant.create({
              data: {
                roomId: invite.roomId,
                role: 'JOINER',
                timezone: input.timezone,
                displayName: input.displayName,
                color: input.color,
                mascot: input.mascot,
                accessory: input.accessory,
                lastSeenAt: new Date(),
              },
            });
            const joinerSettings = await tx.participantSettings.create({
              data: {
                participantId: joiner.id,
                language,
                theme: 'system',
                reducedMotion: false,
              },
            });
            await tx.recoveryCredential.createMany({
              data: recoveryCodes.map((c) => ({
                participantId: joiner.id,
                codeHash: hashRecoveryCode(c),
              })),
            });
            await tx.room.update({
              where: { id: invite.roomId },
              data: { status: 'FULL' },
            });

            const settings = await tx.roomSettings.findUnique({ where: { roomId: invite.roomId } });
            return {
              roomId: invite.roomId,
              joiner: { ...joiner, settings: joinerSettings },
              settings,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
        );
      } catch (err) {
        if (err instanceof AppError) throw err;
        const msg = err instanceof Error ? err.message : '';
        if (
          (err instanceof Prisma.PrismaClientKnownRequestError &&
            (err.code === 'P2002' || err.code === 'P2034')) ||
          msg.includes('40001') ||
          msg.includes('23505')
        ) {
          throw new AppError(409, 'ROOM_FULL', 'This room is already complete.');
        }
        throw err;
      }

      const session = await issueNewSession(
        prisma,
        joined.joiner.id,
        req.headers['user-agent'],
        config.publicConfig.sessionTtlDays,
      );
      setSessionCookie(reply, session.rawToken, config);

      const dto = mapParticipant(joined.joiner, new Set([joined.joiner.id]));
      hub.emitToRoom(joined.roomId, 'room:joined', { partner: dto });

      return reply.status(201).send({
        roomId: joined.roomId,
        me: dto,
        settings: mapRoomSettings(joined.settings),
        recoveryCodes,
      });
    },
  );

  // Rotate invitation code (creator only, while room is still OPEN)
  app.post(
    '/api/invitations/rotate',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
    },
    async (req) => {
      const auth = req.auth!;
      const room = await prisma.room.findUnique({ where: { id: auth.roomId } });
      if (!room || room.status !== 'OPEN') {
        throw new AppError(409, 'ROOM_FULL', 'Room is already complete.');
      }
      const inviteCode = generateInvitationCode();
      const inviteHash = hashInvitationCode(inviteCode);
      const expiresAt = new Date(Date.now() + config.publicConfig.invitationTtlHours * 3_600_000);

      const created = await prisma.$transaction(async (tx) => {
        await tx.invitation.updateMany({
          where: { roomId: auth.roomId, revokedAt: null, usedAt: null },
          data: { revokedAt: new Date() },
        });
        return tx.invitation.create({
          data: {
            roomId: auth.roomId,
            codeHash: inviteHash,
            codePreview: `${inviteCode.slice(0, 3)}••-••${inviteCode.slice(-2)}`,
            expiresAt,
          },
        });
      });

      return {
        invitation: {
          id: created.id,
          code: inviteCode,
          expiresAt: created.expiresAt.toISOString(),
          joinUrl: buildJoinUrl(
            config.publicOrigins[0] || req.headers.origin,
            req.headers.host,
            inviteCode,
          ),
        },
      };
    },
  );

  // Redeem a single-use recovery code on a new device; revokes ALL old sessions!
  app.post(
    '/api/auth/recover',
    {
      config: { rateLimit: { max: 8, timeWindow: '15 minutes' } },
    },
    async (req, reply) => {
      const input = parseOrThrow(recoverSchema, req.body);
      if (!isValidRecoveryCodeShape(input.recoveryCode)) {
        throw new AppError(400, 'RECOVERY_INVALID', 'Invalid recovery code format.');
      }
      const codeHash = hashRecoveryCode(input.recoveryCode);

      const recovered = await prisma.$transaction(async (tx) => {
        const cred = await tx.recoveryCredential.findUnique({
          where: { codeHash },
          include: {
            participant: {
              include: { settings: true },
            },
          },
        });
        if (!cred || cred.usedAt || cred.revokedAt || cred.participant.leftAt) {
          throw new AppError(401, 'RECOVERY_INVALID', 'Recovery code is invalid or already used.');
        }

        // Consume atomically
        const consumed = await tx.recoveryCredential.updateMany({
          where: { id: cred.id, usedAt: null, revokedAt: null },
          data: { usedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new AppError(401, 'RECOVERY_INVALID', 'Recovery code has already been used.');
        }

        // Revoke all previous sessions for security during device change
        await tx.session.updateMany({
          where: { participantId: cred.participantId, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        return cred.participant;
      });

      hub.disconnectParticipant(recovered.id);

      const session = await issueNewSession(
        prisma,
        recovered.id,
        req.headers['user-agent'],
        config.publicConfig.sessionTtlDays,
      );
      setSessionCookie(reply, session.rawToken, config);

      return {
        roomId: recovered.roomId,
        me: mapParticipant(recovered, new Set([recovered.id])),
      };
    },
  );

  // Rotate current session token
  app.post('/api/auth/rotate', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    await prisma.session.update({
      where: { id: auth.sessionId },
      data: { revokedAt: new Date() },
    });
    const issued = await issueNewSession(
      prisma,
      auth.participantId,
      req.headers['user-agent'],
      config.publicConfig.sessionTtlDays,
    );
    setSessionCookie(reply, issued.rawToken, config);
    return { ok: true, expiresAt: issued.expiresAt.toISOString() };
  });

  // Regenerate personal recovery codes (revokes old unused codes)
  app.post(
    '/api/recovery/regenerate',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (req) => {
      const auth = req.auth!;
      const codes = generateRecoveryCodes(6);
      await prisma.$transaction(async (tx) => {
        await tx.recoveryCredential.updateMany({
          where: { participantId: auth.participantId, usedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.recoveryCredential.createMany({
          data: codes.map((c) => ({
            participantId: auth.participantId,
            codeHash: hashRecoveryCode(c),
          })),
        });
      });
      return { recoveryCodes: codes, shownOnce: true as const };
    },
  );

  // Log out this device only (revokes current session)
  app.post('/api/auth/logout', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    await prisma.session.update({
      where: { id: auth.sessionId },
      data: { revokedAt: new Date() },
    });
    clearSessionCookie(reply, config);
    return { ok: true };
  });

  // Update own profile & settings
  app.patch('/api/me', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(updateParticipantSchema, req.body);

    const updated = await prisma.$transaction(async (tx) => {
      if (
        input.displayName !== undefined ||
        input.color !== undefined ||
        input.mascot !== undefined ||
        input.accessory !== undefined ||
        input.avatarFrame !== undefined ||
        input.timezone !== undefined
      ) {
        await tx.participant.update({
          where: { id: auth.participantId },
          data: {
            ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
            ...(input.color !== undefined ? { color: input.color } : {}),
            ...(input.mascot !== undefined ? { mascot: input.mascot } : {}),
            ...(input.accessory !== undefined ? { accessory: input.accessory } : {}),
            ...(input.avatarFrame !== undefined ? { avatarFrame: input.avatarFrame } : {}),
            ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          },
        });
      }
      if (
        input.language !== undefined ||
        input.theme !== undefined ||
        input.reducedMotion !== undefined
      ) {
        await tx.participantSettings.upsert({
          where: { participantId: auth.participantId },
          create: {
            participantId: auth.participantId,
            language: input.language ?? 'de',
            theme: input.theme ?? 'system',
            reducedMotion: input.reducedMotion ?? false,
          },
          update: {
            ...(input.language !== undefined ? { language: input.language } : {}),
            ...(input.theme !== undefined ? { theme: input.theme } : {}),
            ...(input.reducedMotion !== undefined ? { reducedMotion: input.reducedMotion } : {}),
          },
        });
      }
      return tx.participant.findUniqueOrThrow({
        where: { id: auth.participantId },
        include: { settings: true },
      });
    });

    const dto = mapParticipant(updated, hub.getOnlineParticipantIds(auth.roomId));
    hub.emitToRoom(auth.roomId, 'participant:updated', { participant: dto });
    return { me: dto };
  });

  // Update shared room settings
  app.patch('/api/room', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(updateRoomSchema, req.body);

    const updated = await prisma.roomSettings.upsert({
      where: { roomId: auth.roomId },
      create: {
        roomId: auth.roomId,
        roomName: input.roomName ?? null,
        relationshipStart: input.relationshipStart ? new Date(input.relationshipStart) : null,
        timezone: input.timezone ?? 'Europe/Berlin',
        decoration: input.decoration ?? 'starlight',
        nowPlayingTitle: input.nowPlayingTitle ?? null,
        nowPlayingArtist: input.nowPlayingArtist ?? null,
        nowPlayingUrl: input.nowPlayingUrl ?? null,
        e2eeEnabled: input.e2eeEnabled ?? false,
        e2eeSalt: input.e2eeSalt ?? null,
      },
      update: {
        ...(input.roomName !== undefined ? { roomName: input.roomName } : {}),
        ...(input.relationshipStart !== undefined
          ? { relationshipStart: input.relationshipStart ? new Date(input.relationshipStart) : null }
          : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.decoration !== undefined ? { decoration: input.decoration } : {}),
        ...(input.nowPlayingTitle !== undefined ? { nowPlayingTitle: input.nowPlayingTitle } : {}),
        ...(input.nowPlayingArtist !== undefined ? { nowPlayingArtist: input.nowPlayingArtist } : {}),
        ...(input.nowPlayingUrl !== undefined ? { nowPlayingUrl: input.nowPlayingUrl } : {}),
        ...(input.e2eeEnabled !== undefined ? { e2eeEnabled: input.e2eeEnabled } : {}),
        ...(input.e2eeSalt !== undefined ? { e2eeSalt: input.e2eeSalt } : {}),
      },
    });
    const reunion = await prisma.reunionCountdown.findUnique({ where: { roomId: auth.roomId } });
    const dto = mapRoomSettings(updated);
    hub.emitToRoom(auth.roomId, 'room:updated', { settings: dto, reunion: mapReunion(reunion) });
    return { settings: dto };
  });

  // Export room data as JSON (strictly excludes token hashes, recovery hashes, and locked capsules)
  app.get('/api/room/export', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const [room, settings, reunion, participants, messages, memories, stars, dateIdeas, capsules, drawings, rituals] =
      await Promise.all([
        prisma.room.findUnique({ where: { id: auth.roomId } }),
        prisma.roomSettings.findUnique({ where: { roomId: auth.roomId } }),
        prisma.reunionCountdown.findUnique({ where: { roomId: auth.roomId } }),
        prisma.participant.findMany({
          where: { roomId: auth.roomId },
          select: { id: true, role: true, displayName: true, color: true, mascot: true, accessory: true, createdAt: true },
        }),
        prisma.message.findMany({
          where: { roomId: auth.roomId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true, senderId: true, text: true, stickerId: true, createdAt: true, editedAt: true },
        }),
        prisma.memory.findMany({
          where: { roomId: auth.roomId },
          orderBy: { occurredAt: 'desc' },
          select: { id: true, kind: true, title: true, note: true, favorite: true, occurredAt: true },
        }),
        prisma.memoryStar.findMany({
          where: { roomId: auth.roomId },
          orderBy: { earnedAt: 'desc' },
          select: { id: true, source: true, title: true, note: true, color: true, earnedAt: true },
        }),
        prisma.dateIdea.findMany({
          where: { roomId: auth.roomId },
          include: { votes: { select: { participantId: true } } },
        }),
        prisma.timeCapsule.findMany({
          where: { roomId: auth.roomId },
          include: { attachment: true },
        }),
        prisma.drawing.findMany({
          where: { roomId: auth.roomId },
          select: { id: true, title: true, background: true, createdAt: true, updatedAt: true },
        }),
        prisma.eveningRitual.findMany({
          where: { roomId: auth.roomId },
          include: {
            contributions: {
              select: { participantId: true, color: true, symbol: true, thought: true, createdAt: true },
            },
          },
        }),
      ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      appName: config.publicConfig.appName,
      room: { id: room?.id, status: room?.status, createdAt: room?.createdAt, plans: room?.plans },
      settings: mapRoomSettings(settings),
      reunion: mapReunion(reunion),
      participants,
      messages,
      memories,
      stars,
      dateIdeas,
      // Strictly redact locked time capsules in exports too
      timeCapsules: capsules.map((c) => mapTimeCapsule(c)),
      drawings,
      eveningRituals: rituals,
    };

    reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="lovesync-export.json"')
      .send(JSON.stringify(payload, null, 2));
  });

  // Leave room individually (revokes own sessions & recovery codes, closes room from further writes)
  app.post('/api/room/leave', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    await prisma.$transaction(async (tx) => {
      await tx.participant.update({
        where: { id: auth.participantId },
        data: { leftAt: new Date() },
      });
      await tx.session.updateMany({
        where: { participantId: auth.participantId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.recoveryCredential.updateMany({
        where: { participantId: auth.participantId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.room.update({
        where: { id: auth.roomId },
        data: { status: 'CLOSED' },
      });
    });
    hub.disconnectParticipant(auth.participantId);
    clearSessionCookie(reply, config);
    return { ok: true };
  });

  // Delete entire room + private files on disk
  app.delete('/api/room', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    parseOrThrow(deleteRoomSchema, req.body);

    const attachments = await prisma.attachment.findMany({
      where: { roomId: auth.roomId },
      select: { storageKey: true },
    });

    hub.emitToRoom(auth.roomId, 'room:deleted');
    await prisma.room.delete({ where: { id: auth.roomId } });
    hub.clearRoomState(auth.roomId);

    for (const att of attachments) {
      await deletePrivateUpload(config.uploadDir, att.storageKey);
    }

    clearSessionCookie(reply, config);
    return { ok: true };
  });
}
