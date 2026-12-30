import { z } from 'zod';
import type { Plan } from '@lovesync/shared';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import {
  createDrawingSchema,
  createOpenWhenSchema,
  createPuzzleSchema,
  customSurpriseSchema,
  dailyAnswerSchema,
  dateIdeaSchema,
  dateIdeaUpdateSchema,
  dateKeyInTimezone,
  dayOfYearFromDateKey,
  eveningContributionSchema,
  heartSchema,
  memorySchema,
  memoryUpdateSchema,
  moodReactSchema,
  moodUpdateSchema,
  reunionSchema,
  shufflePuzzleTiles,
  surpriseRevealSchema,
  timeCapsuleSchema,
  updateDrawingSchema,
  type DailyQuestionStateDTO,
  type DailySurpriseDTO,
} from '@lovesync/shared';
import { questionForDay, surpriseForDay } from '@lovesync/shared/questions';
import { createSessionPreHandler } from '../auth.js';
import { AppError, parseOrThrow } from '../errors.js';
import {
  mapDateIdea,
  mapDrawingDetail,
  mapDrawingSummary,
  mapEveningRitual,
  mapHeart,
  mapMemory,
  mapMood,
  mapOpenWhen,
  mapPuzzle,
  mapReunion,
  mapRoomSettings,
  mapStar,
  mapTimeCapsule,
  memoryKindToEnum,
  moodKeyToEnum,
} from '../mappers.js';
import type { RealtimeHub } from '../realtime.js';
import { awardStarWithMemory } from '../stars.js';

async function getRoomTimezone(prisma: PrismaClient, roomId: string): Promise<string> {
  const settings = await prisma.roomSettings.findUnique({
    where: { roomId },
    select: { timezone: true },
  });
  return settings?.timezone ?? 'Europe/Berlin';
}

async function buildDailyQuestionState(
  prisma: PrismaClient,
  roomId: string,
  meId: string,
  dateKey: string,
): Promise<DailyQuestionStateDTO> {
  const dayOfYear = dayOfYearFromDateKey(dateKey);
  const qEntry = questionForDay(dayOfYear);

  // Ensure FK row exists (if seed hasn't run on a fresh test DB yet, keep resilient)
  const dbQuestion = await prisma.dailyQuestion.findUnique({ where: { dayOfYear } });
  const answers = await prisma.dailyAnswer.findMany({ where: { roomId, dateKey } });

  const myRow = answers.find((a) => a.participantId === meId);
  const partnerRow = answers.find((a) => a.participantId !== meId);

  const myAnswered = Boolean(myRow && myRow.answer && !myRow.skipped);
  const partnerAnswered = Boolean(partnerRow && partnerRow.answer && !partnerRow.skipped);
  // STRICT server-side reveal rule: partner's answer is ONLY returned when both answered!
  const revealed = myAnswered && partnerAnswered;

  return {
    dateKey,
    dayOfYear,
    questionDe: dbQuestion?.questionDe ?? qEntry.de,
    questionEn: dbQuestion?.questionEn ?? qEntry.en,
    myAnswer: myRow?.skipped ? null : (myRow?.answer ?? null),
    mySkipped: Boolean(myRow?.skipped),
    partnerAnswered,
    partnerSkipped: Boolean(partnerRow?.skipped),
    partnerAnswer: revealed ? (partnerRow?.answer ?? null) : null,
    revealed,
  };
}

export function registerFeatureRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  hub: RealtimeHub,
) {
  const requireAuth = createSessionPreHandler(prisma);


  const planAction = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('wish'), title: z.string().trim().min(1).max(80) }),
    z.object({ kind: z.literal('slot'), start: z.iso.datetime(), end: z.iso.datetime() }),
    z.object({ kind: z.literal('remove'), id: z.uuid() }),
    z.object({ kind: z.literal('complete'), id: z.uuid() }),
  ]);
  const activePlans = (plans: unknown) =>
    (plans as Plan[]).filter((plan) => plan.kind === 'wish' || Date.parse(plan.end) > Date.now());
  app.get('/api/plans', { preHandler: requireAuth }, async (req) => {
    const room = await prisma.room.findUniqueOrThrow({
      where: { id: req.auth!.roomId },
      select: { plans: true },
    });
    return activePlans(room.plans);
  });
  app.post('/api/plans', { preHandler: requireAuth }, async (req) => {
    const { roomId, participantId } = req.auth!;
    const action = parseOrThrow(planAction, req.body);
    const memory = await prisma.$transaction(async (tx) => {
      const [room] = await tx.$queryRaw<
        { plans: Plan[] }[]
      >`SELECT plans FROM "Room" WHERE id = ${roomId} FOR UPDATE`;
      if (!room) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room unavailable');
      let plans = activePlans(room.plans);
      let created = null;
      if ('id' in action) {
        const item = plans.find((p) => p.id === action.id);
        if (!item || (item.kind === 'slot' && item.author !== participantId))
          throw new AppError(404, 'PLAN_NOT_FOUND', 'Plan unavailable');
        if (action.kind === 'complete' && item.kind === 'wish') {
          created = await tx.memory.create({
            data: {
              roomId,
              createdById: participantId,
              kind: 'MILESTONE',
              title: item.title,
              refId: item.id,
            },
            include: { attachment: true },
          });
        }
        plans = plans.filter((p) => p.id !== item.id);
      } else {
        if (
          plans.length >= 200 ||
          (action.kind === 'slot' && Date.parse(action.end) <= Math.max(Date.now(), Date.parse(action.start)))
        )
          throw new AppError(400, 'INVALID_PLAN', 'Invalid interval or list full');
        plans.push({ ...action, author: participantId, id: crypto.randomUUID() });
      }
      await tx.room.update({ where: { id: roomId }, data: { plans } });
      return created;
    });
    if (memory) hub.emitToRoom(roomId, 'memory:created', mapMemory(memory));
    hub.emitToRoom(roomId, 'plans:updated');
    return { ok: true };
  });

  app.get('/api/album/today', { preHandler: requireAuth }, async (req) => {
    const { roomId } = req.auth!;
    const tz = await getRoomTimezone(prisma, roomId);
    const today = dateKeyInTimezone(new Date(), tz);
    const lastYear = String(Number(today.slice(0, 4)) - 1) + today.slice(4);
    const day = Date.parse(lastYear);
    const rows = await prisma.memory.findMany({
      where: {
        roomId,
        OR: [
          { refId: 'day:' + today },
          { occurredAt: { gte: new Date(day - 86400000), lt: new Date(day + 172800000) } },
        ],
      },
      include: { attachment: true },
      orderBy: { occurredAt: 'desc' },
    });
    const past = rows.find((m) => dateKeyInTimezone(m.occurredAt, tz) === lastYear);
    const notes = past
      ? await prisma.memory.findMany({
          where: { roomId, refId: 'note:' + past.id },
          include: { attachment: true },
        })
      : [];
    return {
      today,
      photos: rows.filter((m) => m.refId === 'day:' + today).map(mapMemory),
      past: past ? mapMemory(past) : null,
      notes: notes.map(mapMemory),
    };
  });
  app.post('/api/album/photo', { preHandler: requireAuth }, async (req) => {
    const { roomId, participantId } = req.auth!;
    const input = parseOrThrow(
      z.object({ attachmentId: z.uuid(), title: z.string().trim().min(1).max(80) }),
      req.body,
    );
    const refId = 'day:' + dateKeyInTimezone(new Date(), await getRoomTimezone(prisma, roomId));
    const photo = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Room" WHERE id = ${roomId} FOR UPDATE`;
      const where = { roomId, createdById: participantId, refId };
      const att = await tx.attachment.findFirst({
        where: {
          id: input.attachmentId,
          roomId,
          uploadedById: participantId,
          purpose: 'memory',
          mimeType: { startsWith: 'image/' },
        },
      });
      if (!att || (await tx.memory.findFirst({ where })))
        throw new AppError(409, 'PHOTO_UNAVAILABLE', 'Photo unavailable');
      return tx.memory.create({ data: { ...where, ...input, kind: 'PHOTO' }, include: { attachment: true } });
    });
    hub.emitToRoom(roomId, 'memory:created', mapMemory(photo));
    return { ok: true };
  });

  /* ------------------------------ Heart Signals ------------------------------ */

  app.post('/api/hearts', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(heartSchema, req.body ?? {});
    const created = await prisma.heartSignal.create({
      data: {
        roomId: auth.roomId,
        senderId: auth.participantId,
        note: input.note && input.note.length > 0 ? input.note : null,
      },
    });
    const dto = mapHeart(created);
    hub.emitToRoom(auth.roomId, 'heart:received', dto);
    return reply.status(201).send({ heart: dto });
  });

  app.post('/api/hearts/seen', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const result = await prisma.heartSignal.updateMany({
      where: {
        roomId: auth.roomId,
        senderId: { not: auth.participantId },
        seenAt: null,
      },
      data: { seenAt: new Date() },
    });
    return { marked: result.count };
  });

  /* ---------------------------------- Moods ---------------------------------- */

  app.get('/api/moods', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const moods = await prisma.mood.findMany({ where: { roomId: auth.roomId } });
    return { moods: moods.map(mapMood) };
  });

  app.put('/api/mood', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(moodUpdateSchema, req.body);

    if (input.mood === null) {
      await prisma.mood.deleteMany({ where: { participantId: auth.participantId } });
      hub.emitToRoom(auth.roomId, 'mood:updated', {
        participantId: auth.participantId,
        mood: null,
      });
      return { mood: null };
    }

    const updated = await prisma.mood.upsert({
      where: { participantId: auth.participantId },
      create: {
        roomId: auth.roomId,
        participantId: auth.participantId,
        mood: moodKeyToEnum(input.mood),
        note: input.note && input.note.length > 0 ? input.note : null,
      },
      update: {
        mood: moodKeyToEnum(input.mood),
        note: input.note !== undefined ? (input.note.length > 0 ? input.note : null) : undefined,
        reactionEmoji: null,
        reactionById: null,
      },
    });
    const dto = mapMood(updated);
    hub.emitToRoom(auth.roomId, 'mood:updated', {
      participantId: auth.participantId,
      mood: dto,
    });
    return { mood: dto };
  });

  app.post('/api/mood/react', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(moodReactSchema, req.body);
    const mood = await prisma.mood.findFirst({
      where: { id: input.moodId, roomId: auth.roomId },
    });
    if (!mood) throw new AppError(404, 'MOOD_NOT_FOUND', 'Mood not found.');
    const updated = await prisma.mood.update({
      where: { id: mood.id },
      data: { reactionEmoji: input.emoji, reactionById: auth.participantId },
    });
    const dto = mapMood(updated);
    hub.emitToRoom(auth.roomId, 'mood:updated', {
      participantId: updated.participantId,
      mood: dto,
    });
    return { mood: dto };
  });

  /* -------------------------------- Drawings --------------------------------- */

  app.get('/api/drawings', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const drawings = await prisma.drawing.findMany({
      where: { roomId: auth.roomId },
      include: { _count: { select: { operations: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return {
      drawings: drawings.map((d) => mapDrawingSummary(d, d._count.operations)),
    };
  });

  app.post('/api/drawings', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(createDrawingSchema, req.body ?? {});
    const created = await prisma.drawing.create({
      data: {
        roomId: auth.roomId,
        title: input.title ?? 'Our Sketch',
        background: input.background.toUpperCase() as 'PAPER' | 'NIGHT' | 'DOTS' | 'GRID',
      },
      include: { operations: true },
    });
    const summary = mapDrawingSummary(created, 0);
    hub.emitToRoom(auth.roomId, 'drawing:updated', { drawing: summary });
    return reply.status(201).send({ drawing: mapDrawingDetail(created) });
  });

  app.get('/api/drawings/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const drawing = await prisma.drawing.findFirst({
      where: { id, roomId: auth.roomId },
      include: { operations: { orderBy: { seq: 'asc' } } },
    });
    if (!drawing) throw new AppError(404, 'DRAWING_NOT_FOUND', 'Drawing not found.');
    return { drawing: mapDrawingDetail(drawing) };
  });

  app.patch('/api/drawings/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const input = parseOrThrow(updateDrawingSchema, req.body);
    const existing = await prisma.drawing.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'DRAWING_NOT_FOUND', 'Drawing not found.');
    const updated = await prisma.drawing.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.background !== undefined
          ? { background: input.background.toUpperCase() as 'PAPER' | 'NIGHT' | 'DOTS' | 'GRID' }
          : {}),
      },
      include: { _count: { select: { operations: true } } },
    });
    const summary = mapDrawingSummary(updated, updated._count.operations);
    hub.emitToRoom(auth.roomId, 'drawing:updated', { drawing: summary });
    return { drawing: summary };
  });

  app.delete('/api/drawings/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.drawing.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'DRAWING_NOT_FOUND', 'Drawing not found.');
    await prisma.drawing.delete({ where: { id } });
    return { ok: true };
  });

  app.post('/api/drawings/:id/save-memory', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { attachmentId?: string; title?: string; note?: string };
    const drawing = await prisma.drawing.findFirst({ where: { id, roomId: auth.roomId } });
    if (!drawing) throw new AppError(404, 'DRAWING_NOT_FOUND', 'Drawing not found.');

    if (body.attachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: body.attachmentId, roomId: auth.roomId },
      });
      if (!att) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }

    const awarded = await prisma.$transaction((tx) =>
      awardStarWithMemory(tx, {
        roomId: auth.roomId,
        source: 'DRAWING',
        title: body.title?.trim() || drawing.title,
        note: body.note?.trim() || null,
        color: '#E58AA5',
        memoryKind: 'DRAWING',
        refId: drawing.id,
        attachmentId: body.attachmentId ?? null,
        createdById: auth.participantId,
      }),
    );

    const memoryDto = mapMemory(awarded.memory!);
    const starDto = mapStar(awarded.star);
    hub.emitToRoom(auth.roomId, 'memory:created', memoryDto);
    hub.emitToRoom(auth.roomId, 'star:earned', starDto);
    return reply.status(201).send({ memory: memoryDto, star: starDto });
  });

  /* --------------------------------- Puzzles --------------------------------- */

  app.get('/api/puzzles', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const rows = await prisma.gameSession.findMany({
      where: { roomId: auth.roomId, type: 'PUZZLE' },
      include: { attachment: true },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    return { puzzles: rows.map(mapPuzzle) };
  });

  app.post('/api/puzzles', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(createPuzzleSchema, req.body ?? {});
    if (input.attachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.attachmentId, roomId: auth.roomId },
      });
      if (!att) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }
    const tiles = shufflePuzzleTiles(input.size);
    const created = await prisma.gameSession.create({
      data: {
        roomId: auth.roomId,
        type: 'PUZZLE',
        title: input.title ?? 'Cozy Puzzle',
        status: 'ACTIVE',
        size: input.size,
        presetId: input.attachmentId ? null : (input.presetId ?? 'starryCats'),
        attachmentId: input.attachmentId ?? null,
        state: tiles as unknown as object,
        moves: 0,
      },
      include: { attachment: true },
    });
    const dto = mapPuzzle(created);
    hub.emitToRoom(auth.roomId, 'puzzle:state', { puzzle: dto });
    return reply.status(201).send({ puzzle: dto });
  });

  app.get('/api/puzzles/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const row = await prisma.gameSession.findFirst({
      where: { id, roomId: auth.roomId, type: 'PUZZLE' },
      include: { attachment: true },
    });
    if (!row) throw new AppError(404, 'PUZZLE_NOT_FOUND', 'Puzzle not found.');
    return { puzzle: mapPuzzle(row) };
  });

  app.delete('/api/puzzles/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.gameSession.findFirst({
      where: { id, roomId: auth.roomId, type: 'PUZZLE' },
    });
    if (!existing) throw new AppError(404, 'PUZZLE_NOT_FOUND', 'Puzzle not found.');
    await prisma.gameSession.delete({ where: { id } });
    return { ok: true };
  });

  /* ----------------------------- Daily Questions ----------------------------- */

  app.get('/api/daily-question', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = dateKeyInTimezone(new Date(), tz);
    const state = await buildDailyQuestionState(prisma, auth.roomId, auth.participantId, dateKey);
    return { question: state };
  });

  app.post('/api/daily-question', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(dailyAnswerSchema, req.body);
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = input.dateKey ?? dateKeyInTimezone(new Date(), tz);
    const dayOfYear = dayOfYearFromDateKey(dateKey);
    const qEntry = questionForDay(dayOfYear);

    // Ensure DailyQuestion FK row exists
    await prisma.dailyQuestion.upsert({
      where: { dayOfYear },
      update: {},
      create: { dayOfYear, questionDe: qEntry.de, questionEn: qEntry.en },
    });

    if (!input.skip && (!input.answer || input.answer.trim().length === 0)) {
      throw new AppError(400, 'ANSWER_REQUIRED', 'Please enter an answer or skip the question.');
    }

    const beforeAnswers = await prisma.dailyAnswer.findMany({
      where: { roomId: auth.roomId, dateKey },
    });
    const partnerAlreadyAnswered = beforeAnswers.some(
      (a) => a.participantId !== auth.participantId && a.answer && !a.skipped,
    );
    const iAlreadyAnswered = beforeAnswers.some(
      (a) => a.participantId === auth.participantId && a.answer && !a.skipped,
    );

    await prisma.dailyAnswer.upsert({
      where: {
        roomId_dateKey_participantId: {
          roomId: auth.roomId,
          dateKey,
          participantId: auth.participantId,
        },
      },
      create: {
        roomId: auth.roomId,
        dateKey,
        dayOfYear,
        participantId: auth.participantId,
        answer: input.skip ? null : input.answer!.trim(),
        skipped: Boolean(input.skip),
      },
      update: {
        answer: input.skip ? null : input.answer!.trim(),
        skipped: Boolean(input.skip),
      },
    });

    // Award star when BOTH partners have answered for the first time on this dateKey!
    if (!input.skip && partnerAlreadyAnswered && !iAlreadyAnswered) {
      const awarded = await prisma.$transaction((tx) =>
        awardStarWithMemory(tx, {
          roomId: auth.roomId,
          source: 'DAILY_QUESTION',
          title: 'dailyQuestion:star',
          note: dateKey,
          color: '#B9A5DF',
          memoryKind: 'NOTE',
          refId: dateKey,
          createdById: auth.participantId,
        }),
      );
      hub.emitToRoom(auth.roomId, 'star:earned', mapStar(awarded.star));
      hub.emitToRoom(auth.roomId, 'memory:created', mapMemory(awarded.memory!));
    }

    const myState = await buildDailyQuestionState(prisma, auth.roomId, auth.participantId, dateKey);
    const partner = await prisma.participant.findFirst({
      where: { roomId: auth.roomId, id: { not: auth.participantId } },
      select: { id: true },
    });
    if (partner) {
      const partnerState = await buildDailyQuestionState(prisma, auth.roomId, partner.id, dateKey);
      // Emit redacted notification; each client refetches /api/daily-question under its own session
      hub.emitToRoom(auth.roomId, 'question:updated', {
        ...partnerState,
        myAnswer: null,
        partnerAnswer: null,
      });
    }

    return { question: myState };
  });

  app.get('/api/daily-question/archive', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const rows = await prisma.dailyAnswer.findMany({
      where: { roomId: auth.roomId, skipped: false, answer: { not: null } },
      include: { question: true },
      orderBy: { dateKey: 'desc' },
      take: 200,
    });
    const byDate = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byDate.get(r.dateKey) ?? [];
      list.push(r);
      byDate.set(r.dateKey, list);
    }
    const items = [];
    for (const [dateKey, list] of byDate.entries()) {
      // Strictly only expose past entries where BOTH partners answered!
      if (list.length >= 2) {
        const q = list[0]!.question;
        items.push({
          dateKey,
          questionDe: q.questionDe,
          questionEn: q.questionEn,
          answers: list.map((a) => ({
            participantId: a.participantId,
            answer: a.answer!,
          })),
        });
      }
    }
    return { archive: items };
  });

  /* ------------------------------- Date Ideas -------------------------------- */

  app.get('/api/dates', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const rows = await prisma.dateIdea.findMany({
      where: { roomId: auth.roomId },
      include: { votes: true },
      orderBy: [{ matchedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return { dates: rows.map((d) => mapDateIdea(d, auth.participantId)) };
  });

  app.post('/api/dates', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(dateIdeaSchema, req.body);
    const created = await prisma.dateIdea.create({
      data: {
        roomId: auth.roomId,
        createdById: auth.participantId,
        title: input.title,
        description: input.description ?? null,
        category: input.category,
        // Creator automatically votes yes on their own suggestion
        votes: { create: { participantId: auth.participantId } },
      },
      include: { votes: true },
    });
    const dto = mapDateIdea(created, auth.participantId);
    hub.emitToRoom(auth.roomId, 'date:updated', dto);
    return reply.status(201).send({ date: dto });
  });

  app.post('/api/dates/:id/vote', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const idea = await prisma.dateIdea.findFirst({
      where: { id, roomId: auth.roomId },
      include: { votes: true },
    });
    if (!idea) throw new AppError(404, 'DATE_NOT_FOUND', 'Date idea not found.');

    const existingVote = idea.votes.find((v) => v.participantId === auth.participantId);
    let newlyMatched = false;

    const updated = await prisma.$transaction(async (tx) => {
      if (existingVote) {
        await tx.dateVote.delete({ where: { id: existingVote.id } });
      } else {
        await tx.dateVote.create({
          data: { dateIdeaId: id, participantId: auth.participantId },
        });
      }
      const allVotes = await tx.dateVote.findMany({ where: { dateIdeaId: id } });
      const distinctVoters = new Set(allVotes.map((v) => v.participantId));
      const shouldMatch = distinctVoters.size >= 2;
      if (shouldMatch && !idea.matchedAt) {
        newlyMatched = true;
      }
      return tx.dateIdea.update({
        where: { id },
        data: {
          matchedAt: shouldMatch ? (idea.matchedAt ?? new Date()) : null,
        },
        include: { votes: true },
      });
    });

    const dto = mapDateIdea(updated, auth.participantId);
    hub.emitToRoom(auth.roomId, 'date:updated', dto);

    if (newlyMatched) {
      const awarded = await prisma.$transaction((tx) =>
        awardStarWithMemory(tx, {
          roomId: auth.roomId,
          source: 'DATE_MATCH',
          title: updated.title,
          note: 'Date Match',
          color: '#F2A5BE',
          memoryKind: 'MILESTONE',
          refId: updated.id,
          createdById: auth.participantId,
        }),
      );
      const starDto = mapStar(awarded.star);
      hub.emitToRoom(auth.roomId, 'date:matched', { idea: dto, star: starDto });
      hub.emitToRoom(auth.roomId, 'star:earned', starDto);
      hub.emitToRoom(auth.roomId, 'memory:created', mapMemory(awarded.memory!));
    }

    return { date: dto, newlyMatched };
  });

  app.patch('/api/dates/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const input = parseOrThrow(dateIdeaUpdateSchema, req.body);
    const existing = await prisma.dateIdea.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'DATE_NOT_FOUND', 'Date idea not found.');
    const updated = await prisma.dateIdea.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.scheduledFor !== undefined
          ? { scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null }
          : {}),
      },
      include: { votes: true },
    });
    const dto = mapDateIdea(updated, auth.participantId);
    hub.emitToRoom(auth.roomId, 'date:updated', dto);
    return { date: dto };
  });

  app.delete('/api/dates/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.dateIdea.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'DATE_NOT_FOUND', 'Date idea not found.');
    await prisma.dateIdea.delete({ where: { id } });
    hub.emitToRoom(auth.roomId, 'date:deleted', { id });
    return { ok: true };
  });

  /* ------------------------------ Time Capsules ------------------------------ */

  app.get('/api/capsules', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const nowMs = Date.now();
    const rows = await prisma.timeCapsule.findMany({
      where: { roomId: auth.roomId },
      include: { attachment: true },
      orderBy: { openAt: 'asc' },
    });
    return {
      capsules: rows.map((c) => mapTimeCapsule(c, nowMs)),
      serverTime: new Date(nowMs).toISOString(),
    };
  });

  app.post('/api/capsules', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(timeCapsuleSchema, req.body);
    const openAt = new Date(input.openAt);
    if (openAt.getTime() <= Date.now()) {
      throw new AppError(400, 'OPEN_AT_IN_PAST', 'Opening date must be in the future.');
    }

    if (input.attachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.attachmentId, roomId: auth.roomId },
      });
      if (!att) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }
    if (input.drawingId) {
      const d = await prisma.drawing.findFirst({
        where: { id: input.drawingId, roomId: auth.roomId },
      });
      if (!d) throw new AppError(404, 'DRAWING_NOT_FOUND', 'Drawing not found.');
    }

    const created = await prisma.timeCapsule.create({
      data: {
        roomId: auth.roomId,
        createdById: auth.participantId,
        title: input.title,
        message: input.message,
        wish: input.wish ?? null,
        attachmentId: input.attachmentId ?? null,
        drawingId: input.drawingId ?? null,
        openAt,
      },
      include: { attachment: true },
    });

    const dto = mapTimeCapsule(created);
    hub.emitToRoom(auth.roomId, 'capsule:updated', dto);
    return reply.status(201).send({ capsule: dto });
  });

  app.post('/api/capsules/:id/open', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const capsule = await prisma.timeCapsule.findFirst({
      where: { id, roomId: auth.roomId },
      include: { attachment: true },
    });
    if (!capsule) throw new AppError(404, 'CAPSULE_NOT_FOUND', 'Time capsule not found.');

    const now = new Date();
    // STRICT server-time enforcement!
    if (now.getTime() < capsule.openAt.getTime()) {
      throw new AppError(403, 'CAPSULE_LOCKED', 'This time capsule cannot be opened yet.');
    }

    const wasAlreadyOpen = Boolean(capsule.openedAt);
    const updated = wasAlreadyOpen
      ? capsule
      : await prisma.timeCapsule.update({
          where: { id },
          data: { openedAt: now },
          include: { attachment: true },
        });

    if (!wasAlreadyOpen) {
      const awarded = await prisma.$transaction((tx) =>
        awardStarWithMemory(tx, {
          roomId: auth.roomId,
          source: 'CAPSULE',
          title: updated.title,
          note: updated.message.slice(0, 240),
          color: '#F0C775',
          memoryKind: 'CAPSULE',
          refId: updated.id,
          attachmentId: updated.attachmentId,
          createdById: auth.participantId,
        }),
      );
      hub.emitToRoom(auth.roomId, 'star:earned', mapStar(awarded.star));
      hub.emitToRoom(auth.roomId, 'memory:created', mapMemory(awarded.memory!));
    }

    const dto = mapTimeCapsule(updated, now.getTime());
    hub.emitToRoom(auth.roomId, 'capsule:updated', dto);
    return { capsule: dto, firstOpen: !wasAlreadyOpen };
  });

  app.delete('/api/capsules/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const capsule = await prisma.timeCapsule.findFirst({ where: { id, roomId: auth.roomId } });
    if (!capsule) throw new AppError(404, 'CAPSULE_NOT_FOUND', 'Time capsule not found.');
    await prisma.timeCapsule.delete({ where: { id } });
    return { ok: true };
  });

  /* -------------------------------- Star Jar --------------------------------- */

  app.get('/api/stars', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const stars = await prisma.memoryStar.findMany({
      where: { roomId: auth.roomId },
      include: { memory: { include: { attachment: true } } },
      orderBy: { earnedAt: 'desc' },
    });
    return {
      stars: stars.map((s) => ({
        ...mapStar(s),
        memory: s.memory ? mapMemory(s.memory) : null,
      })),
    };
  });

  /* ----------------------------- Evening Ritual ------------------------------ */

  app.get('/api/rituals', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const rows = await prisma.eveningRitual.findMany({
      where: { roomId: auth.roomId },
      include: { contributions: true },
      orderBy: { dateKey: 'desc' },
      take: 60,
    });
    return { rituals: rows.map(mapEveningRitual) };
  });

  app.get('/api/rituals/today', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = dateKeyInTimezone(new Date(), tz);
    const ritual = await prisma.eveningRitual.findUnique({
      where: { roomId_dateKey: { roomId: auth.roomId, dateKey } },
      include: { contributions: true },
    });
    return { dateKey, ritual: ritual ? mapEveningRitual(ritual) : null };
  });

  app.post('/api/rituals/today', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(eveningContributionSchema, req.body);
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = dateKeyInTimezone(new Date(), tz);

    const outcome = await prisma.$transaction(async (tx) => {
      const ritual = await tx.eveningRitual.upsert({
        where: { roomId_dateKey: { roomId: auth.roomId, dateKey } },
        create: {
          roomId: auth.roomId,
          dateKey,
          title: input.title ?? null,
        },
        update: {
          ...(input.title ? { title: input.title } : {}),
        },
      });

      await tx.eveningContribution.upsert({
        where: {
          ritualId_participantId: {
            ritualId: ritual.id,
            participantId: auth.participantId,
          },
        },
        create: {
          ritualId: ritual.id,
          participantId: auth.participantId,
          color: input.color,
          stroke: input.stroke,
          symbol: input.symbol,
          thought: input.thought ?? null,
        },
        update: {
          color: input.color,
          stroke: input.stroke,
          symbol: input.symbol,
          thought: input.thought ?? null,
        },
      });

      const full = await tx.eveningRitual.findUniqueOrThrow({
        where: { id: ritual.id },
        include: { contributions: true },
      });

      let completedNow: Awaited<ReturnType<typeof awardStarWithMemory>> | null = null;
      if (full.contributions.length >= 2 && !full.completedAt) {
        const thoughts = full.contributions
          .map((c) => c.thought)
          .filter(Boolean)
          .join(' · ');
        completedNow = await awardStarWithMemory(tx, {
          roomId: auth.roomId,
          source: 'EVENING_RITUAL',
          title: full.title ?? dateKey,
          note: thoughts || dateKey,
          color: input.color,
          memoryKind: 'RITUAL',
          refId: full.id,
        });
        await tx.eveningRitual.update({
          where: { id: full.id },
          data: { completedAt: new Date(), memoryId: completedNow.memory?.id ?? null },
        });
      }

      const refreshed = await tx.eveningRitual.findUniqueOrThrow({
        where: { id: ritual.id },
        include: { contributions: true },
      });
      return { ritual: refreshed, completedNow };
    });

    const dto = mapEveningRitual(outcome.ritual);
    hub.emitToRoom(auth.roomId, 'ritual:updated', dto);
    if (outcome.completedNow) {
      const starDto = mapStar(outcome.completedNow.star);
      const memDto = mapMemory(outcome.completedNow.memory!);
      hub.emitToRoom(auth.roomId, 'ritual:completed', {
        ritual: dto,
        star: starDto,
        memory: memDto,
      });
      hub.emitToRoom(auth.roomId, 'star:earned', starDto);
      hub.emitToRoom(auth.roomId, 'memory:created', memDto);
    }

    return { ritual: dto, completed: Boolean(outcome.completedNow) };
  });

  app.patch('/api/rituals/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { title?: string };
    const existing = await prisma.eveningRitual.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'RITUAL_NOT_FOUND', 'Ritual not found.');
    const updated = await prisma.eveningRitual.update({
      where: { id },
      data: { title: body.title?.trim().slice(0, 60) || null },
      include: { contributions: true },
    });
    const dto = mapEveningRitual(updated);
    hub.emitToRoom(auth.roomId, 'ritual:updated', dto);
    return { ritual: dto };
  });

  /* ---------------------------- Reunion Countdown ---------------------------- */

  app.get('/api/reunion', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const reunion = await prisma.reunionCountdown.findUnique({ where: { roomId: auth.roomId } });
    return { reunion: mapReunion(reunion) };
  });

  app.put('/api/reunion', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(reunionSchema, req.body);
    const updated = await prisma.reunionCountdown.upsert({
      where: { roomId: auth.roomId },
      create: {
        roomId: auth.roomId,
        label: input.label ?? null,
        targetDate: new Date(input.targetDate),
        startedAt: new Date(),
      },
      update: {
        label: input.label ?? null,
        targetDate: new Date(input.targetDate),
        startedAt: new Date(),
      },
    });
    const settings = await prisma.roomSettings.findUnique({ where: { roomId: auth.roomId } });
    hub.emitToRoom(auth.roomId, 'room:updated', {
      settings: mapRoomSettings(settings),
      reunion: mapReunion(updated),
    });
    return { reunion: mapReunion(updated) };
  });

  /* --------------------------- Open When Letters ----------------------------- */

  app.get('/api/open-when', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const rows = await prisma.openWhenLetter.findMany({
      where: { roomId: auth.roomId },
      orderBy: [{ openedAt: 'asc' }, { createdAt: 'desc' }],
    });
    return { letters: rows.map(mapOpenWhen) };
  });

  app.post('/api/open-when', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(createOpenWhenSchema, req.body);
    const created = await prisma.openWhenLetter.create({
      data: {
        roomId: auth.roomId,
        createdById: auth.participantId,
        category: input.category,
        prompt: input.prompt,
        design: input.design,
        message: input.message,
      },
    });
    hub.emitToRoom(auth.roomId, 'openwhen:updated', { id: created.id });
    return reply.status(201).send({ letter: mapOpenWhen(created) });
  });

  app.post('/api/open-when/:id/open', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.openWhenLetter.findFirst({
      where: { id, roomId: auth.roomId },
    });
    if (!existing) throw new AppError(404, 'LETTER_NOT_FOUND', 'Letter not found.');
    const updated = existing.openedAt
      ? existing
      : await prisma.openWhenLetter.update({
          where: { id },
          data: { openedAt: new Date() },
        });
    hub.emitToRoom(auth.roomId, 'openwhen:updated', { id: updated.id });
    return { letter: mapOpenWhen(updated), firstOpen: !existing.openedAt };
  });

  app.delete('/api/open-when/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.openWhenLetter.findFirst({
      where: { id, roomId: auth.roomId },
    });
    if (!existing) throw new AppError(404, 'LETTER_NOT_FOUND', 'Letter not found.');
    await prisma.openWhenLetter.delete({ where: { id } });
    hub.emitToRoom(auth.roomId, 'openwhen:updated', { id });
    return { ok: true };
  });

  app.delete('/api/reunion', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    await prisma.reunionCountdown.deleteMany({ where: { roomId: auth.roomId } });
    return { ok: true };
  });

  /* ----------------------------- Daily Surprises ----------------------------- */

  app.get('/api/surprise/today', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = dateKeyInTimezone(new Date(), tz);
    const dayOfYear = dayOfYearFromDateKey(dateKey);

    let row = await prisma.dailySurprise.findUnique({
      where: { roomId_dateKey: { roomId: auth.roomId, dateKey } },
    });
    if (!row) {
      const pick = surpriseForDay(dayOfYear);
      row = await prisma.dailySurprise.create({
        data: {
          roomId: auth.roomId,
          dateKey,
          kind: pick.kind,
          contentDe: pick.de,
          contentEn: pick.en,
          isCustom: false,
        },
      });
    }

    const revealed = row.revealedByIds.includes(auth.participantId);
    const dto: DailySurpriseDTO = {
      dateKey: row.dateKey,
      revealed,
      revealedAt: revealed && row.revealedAt ? row.revealedAt.toISOString() : null,
      isCustom: row.isCustom,
      kind: (row.isCustom ? 'custom' : row.kind) as DailySurpriseDTO['kind'],
      // Only expose surprise text once scratched open (or if author views their own note)
      contentDe: revealed || row.authoredById === auth.participantId ? row.contentDe : '',
      contentEn: revealed || row.authoredById === auth.participantId ? row.contentEn : '',
      authoredByPartner: Boolean(row.authoredById && row.authoredById !== auth.participantId),
    };
    return { surprise: dto };
  });

  app.post('/api/surprise/reveal', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const input = parseOrThrow(surpriseRevealSchema, req.body);
    const dayOfYear = dayOfYearFromDateKey(input.dateKey);
    const pick = surpriseForDay(dayOfYear);

    const row = await prisma.dailySurprise.upsert({
      where: { roomId_dateKey: { roomId: auth.roomId, dateKey: input.dateKey } },
      create: {
        roomId: auth.roomId,
        dateKey: input.dateKey,
        kind: pick.kind,
        contentDe: pick.de,
        contentEn: pick.en,
        revealedAt: new Date(),
        revealedByIds: [auth.participantId],
      },
      update: {},
    });

    const nextIds = row.revealedByIds.includes(auth.participantId)
      ? row.revealedByIds
      : [...row.revealedByIds, auth.participantId];
    const updated = await prisma.dailySurprise.update({
      where: { id: row.id },
      data: {
        revealedAt: row.revealedAt ?? new Date(),
        revealedByIds: nextIds,
      },
    });

    const dto: DailySurpriseDTO = {
      dateKey: updated.dateKey,
      revealed: true,
      revealedAt: updated.revealedAt ? updated.revealedAt.toISOString() : new Date().toISOString(),
      isCustom: updated.isCustom,
      kind: (updated.isCustom ? 'custom' : updated.kind) as DailySurpriseDTO['kind'],
      contentDe: updated.contentDe,
      contentEn: updated.contentEn,
      authoredByPartner: Boolean(updated.authoredById && updated.authoredById !== auth.participantId),
    };
    return { surprise: dto };
  });

  app.post('/api/surprise/custom', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(customSurpriseSchema, req.body);
    const tz = await getRoomTimezone(prisma, auth.roomId);
    const dateKey = input.dateKey ?? dateKeyInTimezone(new Date(), tz);
    const updated = await prisma.dailySurprise.upsert({
      where: { roomId_dateKey: { roomId: auth.roomId, dateKey } },
      create: {
        roomId: auth.roomId,
        dateKey,
        kind: 'custom',
        contentDe: input.content,
        contentEn: input.content,
        isCustom: true,
        authoredById: auth.participantId,
        revealedByIds: [auth.participantId],
      },
      update: {
        kind: 'custom',
        contentDe: input.content,
        contentEn: input.content,
        isCustom: true,
        authoredById: auth.participantId,
        revealedByIds: [auth.participantId],
        revealedAt: null,
      },
    });
    return reply.status(201).send({ dateKey: updated.dateKey, ok: true });
  });

  /* -------------------------------- Memories --------------------------------- */

  app.get('/api/memories', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const query = req.query as { kind?: string; favorite?: string; limit?: string };
    const where: Record<string, unknown> = { roomId: auth.roomId };
    if (query.kind && ['photo', 'drawing', 'note', 'capsule', 'ritual', 'activity', 'milestone', 'message'].includes(query.kind)) {
      where.kind = query.kind.toUpperCase();
    }
    if (query.favorite === 'true') where.favorite = true;

    const take = Math.min(Math.max(Number.parseInt(query.limit ?? '120', 10) || 120, 1), 300);
    const rows = await prisma.memory.findMany({
      where,
      include: { attachment: true },
      orderBy: { occurredAt: 'desc' },
      take,
    });
    return { memories: rows.map(mapMemory) };
  });

  app.post('/api/memories', { preHandler: requireAuth }, async (req, reply) => {
    const auth = req.auth!;
    const input = parseOrThrow(memorySchema, req.body);
    if (input.refId?.startsWith('day:')) throw new AppError(400,'INVALID_REF','Reserved reference');
    if (input.attachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.attachmentId, roomId: auth.roomId },
      });
      if (!att) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }
    const created = await prisma.memory.create({
      data: {
        roomId: auth.roomId,
        createdById: auth.participantId,
        kind: memoryKindToEnum(input.kind),
        title: input.title,
        note: input.note ?? null,
        refId: input.refId ?? null,
        attachmentId: input.attachmentId ?? null,
        favorite: Boolean(input.favorite),
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
      },
      include: { attachment: true },
    });
    const dto = mapMemory(created);
    hub.emitToRoom(auth.roomId, 'memory:created', dto);
    return reply.status(201).send({ memory: dto });
  });

  app.patch('/api/memories/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const input = parseOrThrow(memoryUpdateSchema, req.body);
    const existing = await prisma.memory.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'MEMORY_NOT_FOUND', 'Memory not found.');
    const updated = await prisma.memory.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.favorite !== undefined ? { favorite: input.favorite } : {}),
        ...(input.occurredAt !== undefined ? { occurredAt: new Date(input.occurredAt) } : {}),
      },
      include: { attachment: true },
    });
    const dto = mapMemory(updated);
    hub.emitToRoom(auth.roomId, 'memory:updated', dto);
    return { memory: dto };
  });

  app.delete('/api/memories/:id', { preHandler: requireAuth }, async (req) => {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const existing = await prisma.memory.findFirst({ where: { id, roomId: auth.roomId } });
    if (!existing) throw new AppError(404, 'MEMORY_NOT_FOUND', 'Memory not found.');
    await prisma.memory.delete({ where: { id } });
    hub.emitToRoom(auth.roomId, 'memory:deleted', { id });
    return { ok: true };
  });
}
