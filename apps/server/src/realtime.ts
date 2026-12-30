import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { PrismaClient } from '@prisma/client';
import {
  HIGHFIVE_COOLDOWN_MS,
  HIGHFIVE_WINDOW_MS,
  PUZZLE_LOCK_TTL_MS,
  TOUCH_HOLD_MS,
  TOUCH_STALE_MS,
  TOUCH_COOLDOWN_MS,
  TOUCH_TOLERANCE,
  areTouchesMatched,
  computeHoldProgress,
  drawingPreviewSchema,
  drawingStrokeSchema,
  highFiveSchema,
  isPuzzleSolved,
  isTouchStale,
  puzzleLockSchema,
  puzzleSwapSchema,
  swapPuzzlePositions,
  touchEventSchema,
  type ClientToServerEvents,
  type PuzzleTileState,
  type ServerToClientEvents,
} from '@lovesync/shared';
import type { ServerConfig } from './env.js';
import { SESSION_COOKIE, isOriginAllowed, parseCookiesHeader, resolveSessionFromToken } from './auth.js';
import { mapDrawingOp, mapMemory, mapPuzzle, mapStar } from './mappers.js';
import { awardStarWithMemory } from './stars.js';

interface SocketAuthData {
  deviceId: string;
  participantId: string;
  roomId: string;
  color: string;
  displayName: string;
}

interface ActiveTouch {
  participantId: string;
  socketId: string;
  color: string;
  x: number;
  y: number;
  lastUpdatedAt: number;
}

interface RoomTouchState {
  touches: Map<string, ActiveTouch>;
  holdStartedAt: number | null;
  cooldownUntil: number;
  lastBroadcastAt: number;
}

interface RoomHighFiveState {
  taps: Map<string, number>;
  cooldownUntil: number;
}

export type LoveSyncIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuthData>;

export interface RealtimeHub {
  io: LoveSyncIO;
  getOnlineParticipantIds: (roomId: string) => Set<string>;
  emitToRoom: <K extends keyof ServerToClientEvents>(
    roomId: string,
    event: K,
    ...args: Parameters<ServerToClientEvents[K]>
  ) => void;
  close: () => Promise<void>;
  disconnectParticipant: (participantId: string) => void;
  clearRoomState: (roomId: string) => void;
}

const roomChannel = (roomId: string) => `room:${roomId}`;
const drawingChannel = (drawingId: string) => `drawing:${drawingId}`;
const puzzleChannel = (sessionId: string) => `puzzle:${sessionId}`;

export function createRealtimeHub(
  httpServer: HttpServer,
  prisma: PrismaClient,
  config: ServerConfig,
): RealtimeHub {
  const io: LoveSyncIO = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        // Full Origin vs Host verification is enforced in allowRequest below
        if (!origin) return callback(null, true);
        if (config.publicOrigins.length === 0 || isOriginAllowed(origin, config)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed'));
      },
      credentials: true,
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const host = req.headers.host;
      if (!isOriginAllowed(origin, config, host)) {
        return callback('Origin not allowed', false);
      }
      callback(null, true);
    },
    maxHttpBufferSize: 256 * 1024,
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  /** Track active socket count per participant so multi-tab never prematurely marks offline. */
  const participantSockets = new Map<string, Set<string>>();
  const roomParticipants = new Map<string, Set<string>>();
  const touchStates = new Map<string, RoomTouchState>();
  const highFiveStates = new Map<string, RoomHighFiveState>();
  const drawQueues = new Map<string, Promise<unknown>>();
  const clearRequests = new Map<string, { requestedById: string; requestedAt: number }>();

  const getOnlineParticipantIds = (roomId: string): Set<string> => {
    const out = new Set<string>();
    const ids = roomParticipants.get(roomId);
    if (!ids) return out;
    for (const id of ids) {
      if ((participantSockets.get(id)?.size ?? 0) > 0) out.add(id);
    }
    return out;
  };

  const getTouchState = (roomId: string): RoomTouchState => {
    let st = touchStates.get(roomId);
    if (!st) {
      st = { touches: new Map(), holdStartedAt: null, cooldownUntil: 0, lastBroadcastAt: 0 };
      touchStates.set(roomId, st);
    }
    return st;
  };

  const getHighFiveState = (roomId: string): RoomHighFiveState => {
    let st = highFiveStates.get(roomId);
    if (!st) {
      st = { taps: new Map(), cooldownUntil: 0 };
      highFiveStates.set(roomId, st);
    }
    return st;
  };

  /** Serialize drawing mutations per drawing ID so seq numbers never collide. */
  const enqueueDrawing = <T>(drawingId: string, task: () => Promise<T>): Promise<T> => {
    const prev = drawQueues.get(drawingId) ?? Promise.resolve();
    const next = prev.then(task, task);
    drawQueues.set(
      drawingId,
      next.finally(() => {
        if (drawQueues.get(drawingId) === next) drawQueues.delete(drawingId);
      }),
    );
    return next;
  };

  const resetTouchCountdown = (roomId: string, st: RoomTouchState, reason: 'release' | 'drift' | 'stale' | 'disconnect') => {
    if (st.holdStartedAt !== null) {
      st.holdStartedAt = null;
      io.to(roomChannel(roomId)).emit('touch:reset', { reason });
      io.to(roomChannel(roomId)).emit('touch:countdown', {
        active: false,
        matched: false,
        startedAt: null,
        durationMs: TOUCH_HOLD_MS,
        remainingMs: TOUCH_HOLD_MS,
        progress: 0,
      });
    }
  };

  const evaluateTouchState = async (roomId: string, nowMs: number) => {
    const st = touchStates.get(roomId);
    if (!st) return;

    // Remove stale touches so frozen connections can never trigger a false match
    for (const [pid, touch] of [...st.touches.entries()]) {
      if (isTouchStale(touch.lastUpdatedAt, nowMs, TOUCH_STALE_MS)) {
        st.touches.delete(pid);
        io.to(roomChannel(roomId)).emit('touch:peer', {
          participantId: pid,
          active: false,
          x: touch.x,
          y: touch.y,
          color: touch.color,
          serverAt: nowMs,
        });
        resetTouchCountdown(roomId, st, 'stale');
      }
    }

    if (nowMs < st.cooldownUntil) return;

    const entries = [...st.touches.values()];
    if (entries.length < 2) {
      resetTouchCountdown(roomId, st, 'release');
      return;
    }

    const [a, b] = entries;
    if (!a || !b) return;

    if (!areTouchesMatched(a, b, TOUCH_TOLERANCE)) {
      resetTouchCountdown(roomId, st, 'drift');
      return;
    }

    if (st.holdStartedAt === null) {
      st.holdStartedAt = nowMs;
      st.lastBroadcastAt = 0;
    }

    const status = computeHoldProgress(st.holdStartedAt, nowMs, TOUCH_HOLD_MS);
    if (status.completed) {
      st.holdStartedAt = null;
      st.cooldownUntil = nowMs + TOUCH_COOLDOWN_MS;
      st.touches.clear();

      try {
        const result = await prisma.$transaction(async (tx) => {
          return awardStarWithMemory(tx, {
            roomId,
            source: 'LIVE_TOUCH',
            title: 'Live Touch',
            note: '5s heart hold',
            color: '#F2A5BE',
            memoryKind: 'ACTIVITY',
          });
        });

        io.to(roomChannel(roomId)).emit('touch:countdown', {
          active: false,
          matched: true,
          startedAt: null,
          durationMs: TOUCH_HOLD_MS,
          remainingMs: 0,
          progress: 1,
        });
        io.to(roomChannel(roomId)).emit('touch:success', {
          star: mapStar(result.star),
          memory: mapMemory(result.memory!),
          at: nowMs,
        });
        io.to(roomChannel(roomId)).emit('star:earned', mapStar(result.star));
        io.to(roomChannel(roomId)).emit('memory:created', mapMemory(result.memory!));
      } catch {
        // Ignore if room was concurrently deleted
      }
      return;
    }

    if (nowMs - st.lastBroadcastAt >= 90) {
      st.lastBroadcastAt = nowMs;
      io.to(roomChannel(roomId)).emit('touch:countdown', {
        active: true,
        matched: false,
        startedAt: st.holdStartedAt,
        durationMs: TOUCH_HOLD_MS,
        remainingMs: status.remainingMs,
        progress: status.progress,
      });
    }
  };

  // Authoritative 100ms ticker for active Live Touch rooms
  const touchInterval = setInterval(() => {
    const nowMs = Date.now();
    for (const [roomId, st] of touchStates.entries()) {
      if (st.touches.size === 0 && st.holdStartedAt === null) continue;
      void evaluateTouchState(roomId, nowMs);
    }
  }, 100);
  touchInterval.unref();

  // Authenticate every WebSocket handshake via HttpOnly session cookie
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookiesHeader(socket.handshake.headers.cookie);
      const auth = await resolveSessionFromToken(prisma, cookies[SESSION_COOKIE]);
      if (!auth) return next(new Error('Unauthorized'));

      const participant = await prisma.participant.findUnique({
        where: { id: auth.participantId },
        select: { id: true, roomId: true, color: true, displayName: true, leftAt: true },
      });
      if (!participant || participant.leftAt) return next(new Error('Unauthorized'));

      socket.data.deviceId = auth.sessionId;
      socket.data.participantId = participant.id;
      socket.data.roomId = participant.roomId;
      socket.data.color = participant.color;
      socket.data.displayName = participant.displayName;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    const { participantId, roomId } = socket.data;
    socket.join(roomChannel(roomId));

    let sockSet = participantSockets.get(participantId);
    const wasOffline = !sockSet || sockSet.size === 0;
    if (!sockSet) {
      sockSet = new Set();
      participantSockets.set(participantId, sockSet);
    }
    sockSet.add(socket.id);

    let roomSet = roomParticipants.get(roomId);
    if (!roomSet) {
      roomSet = new Set();
      roomParticipants.set(roomId, roomSet);
    }
    roomSet.add(participantId);

    const now = new Date();
    void prisma.participant
      .update({ where: { id: participantId }, data: { lastSeenAt: now } })
      .catch(() => {});

    if (wasOffline) {
      io.to(roomChannel(roomId)).emit('presence:update', {
        participantId,
        isOnline: true,
        lastSeenAt: now.toISOString(),
      });
    }

    // --- Typing indicator ---
    let lastSignal=0;
    socket.on('pair:send',kind=>{
      const at=Date.now();
      if(!['hug','release','pulse','miss'].includes(kind)|| (kind!=='release'&&at-lastSignal<350))return;
      lastSignal=at;
      io.to(roomChannel(roomId)).emit('pair:signal',{kind,sender:participantId,at});
    });

    socket.on('typing:set', (payload) => {
      if (typeof payload?.isTyping !== 'boolean') return;
      socket.to(roomChannel(roomId)).emit('typing:update', {
        participantId,
        isTyping: payload.isTyping,
      });
    });

    // --- Read receipts ---
    socket.on('message:read', async (payload) => {
      if (!Array.isArray(payload?.messageIds) || payload.messageIds.length === 0) return;
      const ids = payload.messageIds
        .filter((id): id is string => typeof id === 'string' && id.length <= 64)
        .slice(0, 100);
      if (ids.length === 0) return;
      const readAt = new Date();
      try {
        const result = await prisma.message.updateMany({
          where: {
            roomId,
            id: { in: ids },
            senderId: { not: participantId },
            readByPartnerAt: null,
          },
          data: { readByPartnerAt: readAt },
        });
        if (result.count > 0) {
          io.to(roomChannel(roomId)).emit('message:read', {
            participantId,
            readAt: readAt.toISOString(),
            messageIds: ids,
          });
        }
      } catch {
        // ignore transient error
      }
    });

    // --- Live Touch (server-authoritative 5s hold) ---
    let lastTouchHandled = 0;
    socket.on('touch:event', (rawPayload) => {
      const parsed = touchEventSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const nowMs = Date.now();
      const { phase, point } = parsed.data;

      // Throttle rapid move spam server-side while never dropping start/end/cancel
      if (phase === 'move' && nowMs - lastTouchHandled < 20) return;
      lastTouchHandled = nowMs;

      const st = getTouchState(roomId);

      if (phase === 'end' || phase === 'cancel') {
        st.touches.delete(participantId);
        socket.to(roomChannel(roomId)).emit('touch:peer', {
          participantId,
          active: false,
          x: point.x,
          y: point.y,
          color: socket.data.color,
          serverAt: nowMs,
        });
        resetTouchCountdown(roomId, st, 'release');
        return;
      }

      if (phase === 'heartbeat') {
        const existing = st.touches.get(participantId);
        if (existing && existing.socketId === socket.id) {
          existing.lastUpdatedAt = nowMs;
        }
        return;
      }

      // start or move
      const activeTouch: ActiveTouch = {
        participantId,
        socketId: socket.id,
        color: socket.data.color,
        x: point.x,
        y: point.y,
        lastUpdatedAt: nowMs,
      };
      st.touches.set(participantId, activeTouch);

      socket.to(roomChannel(roomId)).emit('touch:peer', {
        participantId,
        active: true,
        x: point.x,
        y: point.y,
        color: socket.data.color,
        serverAt: nowMs,
      });

      void evaluateTouchState(roomId, nowMs);
    });

    // --- Collaborative Drawing ---
    socket.on('drawing:join', async (payload) => {
      if (typeof payload?.drawingId !== 'string') return;
      const exists = await prisma.drawing.findFirst({
        where: { id: payload.drawingId, roomId },
        select: { id: true },
      });
      if (!exists) return;
      socket.join(drawingChannel(payload.drawingId));
    });

    socket.on('drawing:leave', (payload) => {
      if (typeof payload?.drawingId !== 'string') return;
      socket.leave(drawingChannel(payload.drawingId));
    });

    // Ephemeral live stroke preview & partner cursor (no DB writes while dragging!)
    let lastPreviewAt = 0;
    socket.on('drawing:preview', (rawPayload) => {
      const nowMs = Date.now();
      if (rawPayload?.active && nowMs - lastPreviewAt < 28) return;
      const parsed = drawingPreviewSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      lastPreviewAt = nowMs;
      if (!socket.rooms.has(drawingChannel(parsed.data.drawingId))) return;
      socket.to(drawingChannel(parsed.data.drawingId)).emit('drawing:preview', {
        ...parsed.data,
        participantId,
        displayName: socket.data.displayName,
      });
    });

    socket.on('drawing:op', async (rawPayload, ack) => {
      const parsed = drawingStrokeSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_STROKE' });
        return;
      }
      const data = parsed.data;
      try {
        const drawing = await prisma.drawing.findFirst({
          where: { id: data.drawingId, roomId },
          select: { id: true },
        });
        if (!drawing) {
          ack?.({ ok: false, error: 'NOT_FOUND' });
          return;
        }

        const op = await enqueueDrawing(data.drawingId, async () => {
          const existing = await prisma.drawingOperation.findUnique({
            where: { opId: data.opId },
          });
          if (existing) {
            if (existing.drawingId !== data.drawingId) {
              throw new Error('OP_ID_CONFLICT');
            }
            return existing;
          }
          const last = await prisma.drawingOperation.findFirst({
            where: { drawingId: data.drawingId },
            orderBy: { seq: 'desc' },
            select: { seq: true },
          });
          const seq = (last?.seq ?? 0) + 1;
          const created = await prisma.drawingOperation.create({
            data: {
              opId: data.opId,
              drawingId: data.drawingId,
              participantId,
              seq,
              tool: data.tool.toUpperCase() as 'PEN' | 'ERASER' | 'STAMP',
              color: data.color,
              size: data.size,
              stamp: data.stamp ?? null,
              points: data.points,
            },
          });
          await prisma.drawing.update({
            where: { id: data.drawingId },
            data: { updatedAt: new Date() },
          });
          return created;
        });

        const dto = mapDrawingOp(op);
        io.to(drawingChannel(data.drawingId)).emit('drawing:op', {
          drawingId: data.drawingId,
          op: dto,
        });
        ack?.({ ok: true, op: dto });
      } catch {
        ack?.({ ok: false, error: 'SAVE_FAILED' });
      }
    });

    socket.on('drawing:undo', async (payload, ack) => {
      if (typeof payload?.drawingId !== 'string') {
        ack?.({ ok: false, error: 'INVALID_ID' });
        return;
      }
      try {
        const drawing = await prisma.drawing.findFirst({
          where: { id: payload.drawingId, roomId },
          select: { id: true },
        });
        if (!drawing) {
          ack?.({ ok: false, error: 'NOT_FOUND' });
          return;
        }
        const undoneOp = await enqueueDrawing(payload.drawingId, async () => {
          const latestMine = await prisma.drawingOperation.findFirst({
            where: { drawingId: payload.drawingId, participantId, undone: false },
            orderBy: { seq: 'desc' },
          });
          if (!latestMine) return null;
          return prisma.drawingOperation.update({
            where: { id: latestMine.id },
            data: { undone: true },
          });
        });
        if (!undoneOp) {
          ack?.({ ok: false, error: 'NOTHING_TO_UNDO' });
          return;
        }
        io.to(drawingChannel(payload.drawingId)).emit('drawing:undo', {
          drawingId: payload.drawingId,
          opId: undoneOp.opId,
        });
        ack?.({ ok: true, opId: undoneOp.opId });
      } catch {
        ack?.({ ok: false, error: 'UNDO_FAILED' });
      }
    });

    socket.on('drawing:clear-request', async (payload) => {
      if (typeof payload?.drawingId !== 'string') return;
      const drawing = await prisma.drawing.findFirst({
        where: { id: payload.drawingId, roomId },
        select: { id: true },
      });
      if (!drawing) return;
      const requestedAt = Date.now();
      clearRequests.set(payload.drawingId, { requestedById: participantId, requestedAt });
      io.to(drawingChannel(payload.drawingId)).emit('drawing:clear-request', {
        drawingId: payload.drawingId,
        requestedById: participantId,
        requestedAt,
      });
    });

    socket.on('drawing:clear-confirm', async (payload) => {
      if (typeof payload?.drawingId !== 'string') return;
      const drawing = await prisma.drawing.findFirst({
        where: { id: payload.drawingId, roomId },
        select: { id: true },
      });
      if (!drawing) return;
      if (!payload.confirmed) {
        clearRequests.delete(payload.drawingId);
        return;
      }
      clearRequests.delete(payload.drawingId);
      await enqueueDrawing(payload.drawingId, async () => {
        await prisma.drawingOperation.deleteMany({ where: { drawingId: payload.drawingId } });
        await prisma.drawing.update({
          where: { id: payload.drawingId },
          data: { updatedAt: new Date() },
        });
      });
      io.to(drawingChannel(payload.drawingId)).emit('drawing:cleared', {
        drawingId: payload.drawingId,
      });
    });

    // --- Virtual High-Five (server-coordinated 1.5s window) ---
    socket.on('highfive:tap', async (rawPayload, ack) => {
      const parsed = highFiveSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
        return;
      }
      const nowMs = Date.now();
      const st = getHighFiveState(roomId);
      if (nowMs < st.cooldownUntil) {
        ack?.({ ok: true, matched: false });
        return;
      }

      // Drop stale taps older than window
      for (const [pid, tapAt] of [...st.taps.entries()]) {
        if (nowMs - tapAt > HIGHFIVE_WINDOW_MS) {
          st.taps.delete(pid);
        }
      }

      st.taps.set(participantId, nowMs);
      io.to(roomChannel(roomId)).emit('highfive:tap', {
        participantId,
        at: nowMs,
        windowMs: HIGHFIVE_WINDOW_MS,
      });

      // Check if partner tapped within HIGHFIVE_WINDOW_MS
      const partnerEntry = [...st.taps.entries()].find(([pid]) => pid !== participantId);
      if (partnerEntry && Math.abs(nowMs - partnerEntry[1]) <= HIGHFIVE_WINDOW_MS) {
        st.taps.clear();
        st.cooldownUntil = nowMs + HIGHFIVE_COOLDOWN_MS;
        try {
          const result = await prisma.$transaction((tx) =>
            awardStarWithMemory(tx, {
              roomId,
              source: 'HIGH_FIVE',
              title: 'High-Five',
              note: 'Paws met in sync',
              color: '#9CCBB7',
              memoryKind: 'ACTIVITY',
            }),
          );
          io.to(roomChannel(roomId)).emit('highfive:success', {
            star: mapStar(result.star),
            memory: mapMemory(result.memory!),
            at: nowMs,
          });
          io.to(roomChannel(roomId)).emit('star:earned', mapStar(result.star));
          io.to(roomChannel(roomId)).emit('memory:created', mapMemory(result.memory!));
          ack?.({ ok: true, matched: true });
          return;
        } catch {
          ack?.({ ok: false, error: 'DB_ERROR' });
          return;
        }
      }

      ack?.({ ok: true, matched: false });
    });

    // --- Cooperative Puzzle ---
    socket.on('puzzle:join', async (payload) => {
      if (typeof payload?.sessionId !== 'string') return;
      const session = await prisma.gameSession.findFirst({
        where: { id: payload.sessionId, roomId, type: 'PUZZLE' },
        select: { id: true },
      });
      if (!session) return;
      socket.join(puzzleChannel(payload.sessionId));
    });

    socket.on('puzzle:lock', async (rawPayload, ack) => {
      const parsed = puzzleLockSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
        return;
      }
      const { sessionId, tileId } = parsed.data;
      try {
        const result = await prisma.$transaction(async (tx) => {
          const session = await tx.gameSession.findFirst({
            where: { id: sessionId, roomId, type: 'PUZZLE' },
            include: { attachment: true },
          });
          if (!session || session.status === 'COMPLETED') return { error: 'NOT_ACTIVE' as const };
          const nowMs = Date.now();
          const tiles = session.state as unknown as PuzzleTileState[];
          const target = tiles.find((t) => t.tileId === tileId);
          if (!target) return { error: 'TILE_NOT_FOUND' as const };
          if (
            target.lockedBy &&
            target.lockedBy !== participantId &&
            target.lockedAt &&
            nowMs - target.lockedAt < PUZZLE_LOCK_TTL_MS
          ) {
            return { error: 'LOCKED_BY_PARTNER' as const };
          }
          const updatedTiles = tiles.map((t) => {
            if (t.tileId === tileId) return { ...t, lockedBy: participantId, lockedAt: nowMs };
            if (t.lockedBy === participantId) return { ...t, lockedBy: null, lockedAt: null };
            return t;
          });
          const updated = await tx.gameSession.update({
            where: { id: session.id },
            data: { state: updatedTiles as unknown as object },
            include: { attachment: true },
          });
          return { puzzle: mapPuzzle(updated) };
        });
        if ('error' in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }
        io.to(puzzleChannel(sessionId)).emit('puzzle:state', { puzzle: result.puzzle });
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'LOCK_FAILED' });
      }
    });

    socket.on('puzzle:unlock', async (rawPayload) => {
      const parsed = puzzleLockSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const { sessionId, tileId } = parsed.data;
      try {
        const session = await prisma.gameSession.findFirst({
          where: { id: sessionId, roomId, type: 'PUZZLE' },
          include: { attachment: true },
        });
        if (!session) return;
        const tiles = session.state as unknown as PuzzleTileState[];
        const updatedTiles = tiles.map((t) =>
          t.tileId === tileId && t.lockedBy === participantId
            ? { ...t, lockedBy: null, lockedAt: null }
            : t,
        );
        const updated = await prisma.gameSession.update({
          where: { id: session.id },
          data: { state: updatedTiles as unknown as object },
          include: { attachment: true },
        });
        io.to(puzzleChannel(sessionId)).emit('puzzle:state', { puzzle: mapPuzzle(updated) });
      } catch {
        // ignore
      }
    });

    socket.on('puzzle:swap', async (rawPayload, ack) => {
      const parsed = puzzleSwapSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
        return;
      }
      const { sessionId, tileIdA, tileIdB } = parsed.data;
      try {
        const result = await prisma.$transaction(async (tx) => {
          const session = await tx.gameSession.findFirst({
            where: { id: sessionId, roomId, type: 'PUZZLE' },
            include: { attachment: true },
          });
          if (!session) return { error: 'NOT_FOUND' as const };
          if (session.status === 'COMPLETED') return { error: 'ALREADY_COMPLETED' as const };
          const tiles = session.state as unknown as PuzzleTileState[];
          const swapRes = swapPuzzlePositions(
            tiles,
            tileIdA,
            tileIdB,
            participantId,
            Date.now(),
            PUZZLE_LOCK_TTL_MS,
          );
          if (!swapRes.ok) return { error: swapRes.reason };

          const solved = swapRes.swapped && isPuzzleSolved(swapRes.tiles);
          const now = new Date();
          const updated = await tx.gameSession.update({
            where: { id: session.id },
            data: {
              state: swapRes.tiles as unknown as object,
              moves: swapRes.swapped ? session.moves + 1 : session.moves,
              status: solved ? 'COMPLETED' : 'ACTIVE',
              completedAt: solved ? now : null,
            },
            include: { attachment: true },
          });

          if (solved) {
            await tx.gameCompletion.create({
              data: {
                roomId,
                sessionId: session.id,
                type: 'PUZZLE',
                summary: `${session.size}x${session.size} Puzzle`,
                metadata: { moves: updated.moves, presetId: session.presetId },
              },
            });
            const awarded = await awardStarWithMemory(tx, {
              roomId,
              source: 'PUZZLE',
              title: session.title,
              note: `${session.size}×${session.size} · ${updated.moves} moves`,
              color: '#B9A5DF',
              memoryKind: 'ACTIVITY',
              refId: session.id,
              attachmentId: session.attachmentId,
              createdById: participantId,
            });
            return { puzzle: mapPuzzle(updated), completed: awarded };
          }

          return { puzzle: mapPuzzle(updated), completed: null };
        });

        if ('error' in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(puzzleChannel(sessionId)).emit('puzzle:state', { puzzle: result.puzzle });
        if (result.completed) {
          io.to(roomChannel(roomId)).emit('puzzle:completed', {
            puzzle: result.puzzle,
            star: mapStar(result.completed.star),
            memory: mapMemory(result.completed.memory!),
          });
          io.to(roomChannel(roomId)).emit('star:earned', mapStar(result.completed.star));
          io.to(roomChannel(roomId)).emit('memory:created', mapMemory(result.completed.memory!));
        }
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'SWAP_FAILED' });
      }
    });

    // --- Disconnect cleanup ---
    socket.on('disconnect', () => {
      // Remove active Live Touch owned by this socket
      const st = touchStates.get(roomId);
      if (st) {
        const active = st.touches.get(participantId);
        if (active && active.socketId === socket.id) {
          st.touches.delete(participantId);
          socket.to(roomChannel(roomId)).emit('touch:peer', {
            participantId,
            active: false,
            x: active.x,
            y: active.y,
            color: active.color,
            serverAt: Date.now(),
          });
          resetTouchCountdown(roomId, st, 'disconnect');
        }
      }

      const set = participantSockets.get(participantId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          participantSockets.delete(participantId);
          const leftAt = new Date();
          void prisma.participant
            .update({ where: { id: participantId }, data: { lastSeenAt: leftAt } })
            .catch(() => {});
          socket.to(roomChannel(roomId)).emit('typing:update', {
            participantId,
            isTyping: false,
          });
          io.to(roomChannel(roomId)).emit('presence:update', {
            participantId,
            isOnline: false,
            lastSeenAt: leftAt.toISOString(),
          });
        }
      }
    });
  });

  return {
    io,
    getOnlineParticipantIds,
    emitToRoom: (roomId, event, ...args) => {
      io.to(roomChannel(roomId)).emit(event, ...args);
    },
    disconnectParticipant: (participantId) => {
      const ids = participantSockets.get(participantId);
      if (!ids) return;
      for (const sid of [...ids]) {
        io.sockets.sockets.get(sid)?.disconnect(true);
      }
    },
    clearRoomState: (roomId) => {
      touchStates.delete(roomId);
      highFiveStates.delete(roomId);
      roomParticipants.delete(roomId);
    },
    close: async () => {
      clearInterval(touchInterval);
      await io.close();
    },
  };
}
