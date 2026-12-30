import type { FastifyInstance } from 'fastify';
import { Prisma, type PrismaClient } from '@prisma/client';
import { worldSchema } from '@lovesync/shared';
import { z } from 'zod';
import * as webpush from 'web-push';
import { createSessionPreHandler } from '../auth.js';
import { AppError, parseOrThrow } from '../errors.js';
import { mapMemory, mapMessage, mapAttachment } from '../mappers.js';
import type { RealtimeHub } from '../realtime.js';
import { deletePrivateUpload } from '../uploads.js';

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
if (publicKey && privateKey)
  webpush.setVapidDetails(process.env.VAPID_CONTACT || 'mailto:admin@localhost.local', publicKey, privateKey);

export async function notifyPartner(db: PrismaClient, roomId: string, sender: string) {
  if (!publicKey || !privateKey) return;
  const devices = await db.session.findMany({
    where: {
      participant: { roomId, leftAt: null },
      participantId: { not: sender },
      revokedAt: null,
      expiresAt: { gt: new Date() },
      push: { not: Prisma.DbNull },
    },
    select: { id: true, push: true },
  });
  for (const device of devices) {
    try {
      await webpush.sendNotification(device.push as unknown as webpush.PushSubscription, 'LoveSync', {
        TTL: 1800,
        timeout: 6000,
      });
    } catch (error) {
      if (error instanceof webpush.WebPushError && [404, 410].includes(error.statusCode))
        await db.session.updateMany({ where: { id: device.id }, data: { push: Prisma.DbNull } });
    }
  }
}

export function registerWorld(app: FastifyInstance, db: PrismaClient, hub: RealtimeHub, uploadDir: string) {
  const guard = { preHandler: createSessionPreHandler(db) };
  app.get('/api/world', guard, async (req) => {
    const { roomId } = req.auth!;
    const { world, revision } = await db.room.findUniqueOrThrow({
      where: { id: roomId },
      select: { world: true, revision: true },
    });
    return { world: worldSchema.parse(world), revision };
  });
  app.put('/api/world', guard, async (req) => {
    const { roomId, participantId } = req.auth!;
    const { world, revision } = parseOrThrow(
      z.object({ world: worldSchema, revision: z.number().int().nonnegative() }),
      req.body,
    );
    const current = await db.room.findUniqueOrThrow({
      where: { id: roomId },
      select: { world: true, revision: true },
    });
    const conflict = new AppError(409, 'CHANGED', 'Refresh and try again');
    if (current.revision !== revision) throw conflict;
    const old = worldSchema.parse(current.world);
    for (const id of new Set([...Object.keys(old.cities), ...Object.keys(world.cities)])) {
      if (id !== participantId && old.cities[id] !== world.cities[id])
        throw new AppError(403, 'CITY', 'Own city only');
    }
    const updated = await db.room.updateMany({
      where: { id: roomId, revision },
      data: { world, revision: { increment: 1 } },
    });
    if (!updated.count) throw conflict;
    hub.emitToRoom(roomId, 'world:changed', { world, revision: revision + 1 });
    return { world, revision: revision + 1 };
  });
  app.get('/api/collection', guard, async (req) => {
    const { roomId, participantId } = req.auth!;
    const { world } = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { world: true } });
    const { pins } = worldSchema.parse(world);
    const [messages, hearts, stars, photos, media, pinned, pending] = await Promise.all([
      db.message.count({ where: { roomId, deletedAt: null } }),
      db.heartSignal.count({ where: { roomId } }),
      db.memoryStar.count({ where: { roomId } }),
      db.memory.findMany({
        where: { roomId },
        include: { attachment: true },
        orderBy: { occurredAt: 'desc' },
        take: 500,
      }),
      db.attachment.findMany({
        where: {
          roomId,
          OR: [
            { messages: { some: { roomId, deletedAt: null } } },
            { id: { in: worldSchema.parse(world).stickers } },
          ],
          timeCapsules: { none: {} },
        },
        orderBy: { createdAt: 'desc' },
        take: 300,
      }),
      db.message.findMany({
        where: { roomId, id: { in: pins }, deletedAt: null },
        include: { attachment: true, reactions: true, replyTo: true },
      }),
      db.scheduled.findMany({ where: { roomId, senderId: participantId }, orderBy: { due: 'asc' } }),
    ]);
    return {
      messages,
      hearts,
      stars,
      photos: photos.map(mapMemory),
      media: media.map(mapAttachment),
      pinned: pinned.map(mapMessage),
      pending,
    };
  });
  app.post('/api/later', guard, async (req) => {
    const { roomId, participantId } = req.auth!;
    const input = parseOrThrow(
      z.object({ text: z.string().trim().min(1).max(4000), due: z.iso.datetime() }),
      req.body,
    );
    if (Date.parse(input.due) <= Date.now()) throw new AppError(400, 'PAST', 'Choose a future time');
    return db.scheduled.create({ data: { ...input, roomId, senderId: participantId } });
  });
  app.delete('/api/later/:id', guard, async (req) => {
    const { roomId, participantId } = req.auth!;
    return db.scheduled.deleteMany({
      where: { roomId, senderId: participantId, id: (req.params as { id: string }).id },
    });
  });
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const due = await db.scheduled.findMany({ where: { due: { lte: new Date() } }, take: 50 });
      for (const entry of due) {
        const message = await db.$transaction(async (tx) => {
          const { count } = await tx.scheduled.deleteMany({ where: { id: entry.id } });
          if (
            !count ||
            !(await tx.participant.findFirst({
              where: { id: entry.senderId, roomId: entry.roomId, leftAt: null },
            }))
          )
            return;
          return tx.message.create({
            data: { id: entry.id, roomId: entry.roomId, senderId: entry.senderId, text: entry.text },
            include: { attachment: true, replyTo: true, reactions: true },
          });
        });
        if (message) {
          hub.emitToRoom(entry.roomId, 'message:new', mapMessage(message));
          void notifyPartner(db, entry.roomId, entry.senderId).catch(() => {});
        }
      }
    } catch (error) {
      app.log.error(error);
    } finally {
      running = false;
    }
  }, 5000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
  });
  app.get('/api/devices', guard, async (req) => {
    const { participantId, sessionId, roomId } = req.auth!;
    const devices = await db.session.findMany({
      where: { participantId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, lastUsedAt: true, push: true },
    });
    const files = await db.attachment.findMany({
      where: { roomId, uploadedById: participantId },
      select: {
        id: true,
        sizeBytes: true,
        mimeType: true,
        createdAt: true,
        purpose: true,
        _count: { select: { messages: true, memories: true, timeCapsules: true, puzzleConfigs: true } },
      },
    });
    return {
      key: publicKey && privateKey ? publicKey : null,
      devices: devices.map(({ push, ...d }) => ({ ...d, current: d.id === sessionId, subscribed: !!push })),
      files,
    };
  });
  app.delete('/api/devices/:id', guard, async (req) => {
    const { participantId, sessionId } = req.auth!;
    const id = (req.params as { id: string }).id;
    if (id === sessionId) throw new AppError(400, 'CURRENT', 'Current device');
    const result = await db.session.updateMany({
      where: { participantId, id },
      data: { revokedAt: new Date(), push: Prisma.DbNull },
    });
    if (result.count)
      for (const socket of hub.io.sockets.sockets.values())
        if (socket.data.deviceId === id) socket.disconnect(true);
    return result;
  });
  app.delete('/api/unused/:id', guard, async (req) => {
    const { roomId, participantId } = req.auth!;
    const id = (req.params as { id: string }).id;
    const file = await db.attachment.findFirst({ where: { id, roomId, uploadedById: participantId } });
    if (!file) throw new AppError(404, 'FILE', 'Not found');
    const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { world: true } });
    const state = worldSchema.parse(room.world);
    if ([state.wall, state.chatWall, ...state.stickers].includes(id))
      throw new AppError(409, 'USED', 'Still in use');
    const removed = await db.attachment.deleteMany({
      where: {
        id,
        messages: { none: {} },
        memories: { none: {} },
        timeCapsules: { none: {} },
        puzzleConfigs: { none: {} },
      },
    });
    if (!removed.count) throw new AppError(409, 'USED', 'Still in use');
    await deletePrivateUpload(uploadDir, file.storageKey);
    return removed;
  });
  app.put('/api/push', guard, async (req) => {
    const push = parseOrThrow(
      z.object({
        subscription: z
          .object({
            endpoint: z
              .string()
              .url()
              .max(4096)
              .refine((raw) => {
                const url = new URL(raw);
                return (
                  url.protocol === 'https:' &&
                  !url.port &&
                  !url.username &&
                  !url.password &&
                  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(
                    url.hostname,
                  )
                );
              }),
            keys: z.object({ auth: z.string().max(128), p256dh: z.string().max(256) }),
          })
          .nullable(),
      }),
      req.body,
    );
    await db.session.update({
      where: { id: req.auth!.sessionId },
      data: { push: push.subscription ?? Prisma.DbNull },
    });
    return { ok: true };
  });
}
