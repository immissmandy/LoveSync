import {notifyPartner} from './world.js';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import {
  editMessageSchema,
  reactMessageSchema,
  sendMessageSchema,
} from '@lovesync/shared';
import type { ServerConfig } from '../env.js';
import { createSessionPreHandler } from '../auth.js';
import { AppError, parseOrThrow } from '../errors.js';
import { mapAttachment, mapMessage } from '../mappers.js';
import type { RealtimeHub } from '../realtime.js';
import { readPrivateUpload, savePrivateUpload } from '../uploads.js';

export function registerChatRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  config: ServerConfig,
  hub: RealtimeHub,
) {
  const requireAuth = createSessionPreHandler(prisma);

  // Paginated chat history (cursor = createdAt ISO|id or message id)
  app.get('/api/messages', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const query = req.query as { before?: string; limit?: string };
    const limit = Math.min(
      Math.max(Number.parseInt(query.limit ?? String(config.publicConfig.messagePageSize), 10) || 50, 1),
      100,
    );

    let beforeCreatedAt: Date | undefined;
    if (query.before) {
      const cursorMsg = await prisma.message.findFirst({
        where: { id: query.before, roomId: auth.roomId },
        select: { createdAt: true },
      });
      if (cursorMsg) beforeCreatedAt = cursorMsg.createdAt;
    }

    const rows = await prisma.message.findMany({
      where: {
        roomId: auth.roomId,
        ...(beforeCreatedAt ? { createdAt: { lt: beforeCreatedAt } } : {}),
      },
      include: {
        attachment: true,
        replyTo: true,
        reactions: true,
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    return {
      messages: page.map(mapMessage),
      hasMore,
      nextCursor: hasMore && page[0] ? page[0].id : null,
    };
  });

  // Room-scoped message search (skips E2EE ciphertext messages)
  app.get('/api/messages/search', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const query = req.query as { q?: string };
    const q = (query.q ?? '').trim();
    if (q.length < 2) return { messages: [] };
    const rows = await prisma.message.findMany({
      where: {
        roomId: auth.roomId,
        deletedAt: null,
        text: {
          contains: q.slice(0, 80),
          mode: 'insensitive',
          not: { startsWith: 'ls-e2ee:' },
        },
      },
      include: { attachment: true, replyTo: true, reactions: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { messages: rows.map(mapMessage) };
  });

  // Send message (idempotent by client-generated UUID!)
  app.post('/api/messages', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(sendMessageSchema, req.body);

    const existing = await prisma.message.findUnique({
      where: { id: input.id },
      include: { attachment: true, replyTo: true, reactions: true },
    });
    if (existing) {
      if (existing.roomId !== auth.roomId) {
        throw new AppError(409, 'ID_CONFLICT', 'Message identifier already in use.');
      }
      return { message: mapMessage(existing), duplicate: true };
    }

    if (input.attachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.attachmentId, roomId: auth.roomId },
      });
      if (!att) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }

    if (input.replyToId) {
      const replyTarget = await prisma.message.findFirst({
        where: { id: input.replyToId, roomId: auth.roomId },
        select: { id: true },
      });
      if (!replyTarget) throw new AppError(404, 'REPLY_NOT_FOUND', 'Reply target not found.');
    }

    const created = await prisma.message.create({
      data: {
        id: input.id,
        roomId: auth.roomId,
        senderId: auth.participantId,
        text: input.text && input.text.length > 0 ? input.text : null,
        stickerId: input.stickerId ?? null,
        attachmentId: input.attachmentId ?? null,
        replyToId: input.replyToId ?? null,
      },
      include: { attachment: true, replyTo: true, reactions: true },
    });

    const dto = mapMessage(created);
    hub.emitToRoom(auth.roomId, 'message:new', dto);
    void notifyPartner(prisma,auth.roomId,auth.participantId).catch(()=>{});
    return reply.status(201).send({ message: dto, duplicate: false });
  });

  // Edit own message
  app.patch('/api/messages/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const input = parseOrThrow(editMessageSchema, req.body);

    const existing = await prisma.message.findFirst({
      where: { id, roomId: auth.roomId },
    });
    if (!existing || existing.deletedAt) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found.');
    }
    if (existing.senderId !== auth.participantId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only edit your own messages.');
    }

    const updated = await prisma.message.update({
      where: { id },
      data: { text: input.text, editedAt: new Date() },
      include: { attachment: true, replyTo: true, reactions: true },
    });

    const dto = mapMessage(updated);
    hub.emitToRoom(auth.roomId, 'message:updated', dto);
    return { message: dto };
  });

  // Soft-delete own message
  app.delete('/api/messages/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const existing = await prisma.message.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found.');
    if (existing.senderId !== auth.participantId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only delete your own messages.');
    }

    const deletedAt = new Date();
    await prisma.message.update({
      where: { id },
      data: { deletedAt, text: null, stickerId: null, attachmentId: null },
    });
    hub.emitToRoom(auth.roomId, 'message:deleted', {
      id,
      deletedAt: deletedAt.toISOString(),
    });
    return { ok: true, deletedAt: deletedAt.toISOString() };
  });

  // Toggle emoji reaction
  app.post('/api/messages/:id/reactions', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const input = parseOrThrow(reactMessageSchema, req.body);

    const msg = await prisma.message.findFirst({ where: { id, roomId: auth.roomId } });
    if (!msg || msg.deletedAt) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found.');
    }

    const existing = await prisma.messageReaction.findUnique({
      where: {
        messageId_participantId_emoji: {
          messageId: id,
          participantId: auth.participantId,
          emoji: input.emoji,
        },
      },
    });
    if (existing) {
      await prisma.messageReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.messageReaction.create({
        data: { messageId: id, participantId: auth.participantId, emoji: input.emoji },
      });
    }

    const reactions = await prisma.messageReaction.findMany({ where: { messageId: id } });
    const dto = reactions.map((r) => ({
      id: r.id,
      participantId: r.participantId,
      emoji: r.emoji,
    }));
    hub.emitToRoom(auth.roomId, 'message:reaction', { messageId: id, reactions: dto });
    return { reactions: dto };
  });

  // Mark partner messages as read
  app.post('/api/messages/read', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const readAt = new Date();
    const unread = await prisma.message.findMany({
      where: {
        roomId: auth.roomId,
        senderId: { not: auth.participantId },
        readByPartnerAt: null,
      },
      select: { id: true },
      take: 200,
    });
    if (unread.length === 0) return { count: 0 };
    const ids = unread.map((u) => u.id);
    await prisma.message.updateMany({
      where: { id: { in: ids } },
      data: { readByPartnerAt: readAt },
    });
    hub.emitToRoom(auth.roomId, 'message:read', {
      participantId: auth.participantId,
      readAt: readAt.toISOString(),
      messageIds: ids,
    });
    return { count: ids.length };
  });

  // Private image upload (magic-byte verified, never publicly exposed)
  app.post(
    '/api/attachments',
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 30, timeWindow: '15 minutes' } },
    },
    async (req, reply) => {
      const auth = req.auth!;
      const query = req.query as { purpose?: string; durationSec?: string };
      const allowedPurposes = ['sealed', 'general', 'chat', 'voice', 'memory', 'capsule', 'puzzle', 'drawing'];
      const purpose = allowedPurposes.includes(query.purpose ?? '') ? query.purpose! : 'general';
      const allowAudio = purpose === 'voice' || purpose === 'chat';
      const parsedDur = query.durationSec ? Number.parseFloat(query.durationSec) : NaN;
      const durationSec = Number.isFinite(parsedDur) && parsedDur > 0 && parsedDur <= 600 ? parsedDur : null;

      const data = await req.file({ limits: { fileSize: config.publicConfig.maxUploadBytes } });
      if (!data) {
        throw new AppError(400, 'NO_FILE', 'No media file provided.');
      }
      const buffer = await data.toBuffer();
      const { storageKey, detected, finalBytes } = await savePrivateUpload(
        config.uploadDir,
        buffer,
        config.publicConfig.maxUploadBytes,
        allowAudio,
        purpose === 'sealed',
      );

      const att = await prisma.attachment.create({
        data: {
          roomId: auth.roomId,
          uploadedById: auth.participantId,
          storageKey,
          mimeType: detected.mimeType,
          sizeBytes: finalBytes,
          width: detected.width,
          height: detected.height,
          durationSec: detected.isAudio ? durationSec : null,
          purpose,
        },
      });

      return reply.status(201).send({ attachment: mapAttachment(att) });
    },
  );

  // Private image retrieval (strictly room-scoped AND respects locked time capsules!)
  app.get('/api/attachments/:id', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const att = await prisma.attachment.findUnique({
      where: { id },
      include: { timeCapsules: { select: { openAt: true, openedAt: true } } },
    });
    if (!att || att.roomId !== auth.roomId) {
      throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }

    // If linked to any still-locked capsule, deny direct download until openAt!
    const lockedCapsule = att.timeCapsules.find(
      (c) => Date.now() < c.openAt.getTime() || !c.openedAt,
    );
    if (lockedCapsule) {
      throw new AppError(403, 'CAPSULE_LOCKED', 'This time capsule is still sealed.');
    }

    const bytes = await readPrivateUpload(config.uploadDir, att.storageKey);
    return reply
      .header('Content-Type', att.mimeType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', 'inline')
      .header('Cache-Control', 'private, max-age=3600')
      .send(bytes);
  });
}
