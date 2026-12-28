import { randomInt } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Memory, MemoryStar } from '@prisma/client';

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function awardStarWithMemory(
  db: DbClient,
  opts: {
    roomId: string;
    source: MemoryStar['source'];
    title: string;
    note?: string | null;
    color?: string;
    memoryKind?: Memory['kind'];
    refId?: string | null;
    attachmentId?: string | null;
    createdById?: string | null;
    createMemory?: boolean;
  },
): Promise<{ star: MemoryStar; memory: Memory | null }> {
  const palette = ['#F2A5BE', '#B9A5DF', '#9CCBB7', '#F0C775', '#C65D7B'];
  const color = opts.color ?? palette[randomInt(0, palette.length)]!;
  let memory: Memory | null = null;

  if (opts.createMemory !== false) {
    memory = await db.memory.create({
      data: {
        roomId: opts.roomId,
        createdById: opts.createdById ?? null,
        kind: opts.memoryKind ?? 'ACTIVITY',
        title: opts.title,
        note: opts.note ?? null,
        refId: opts.refId ?? null,
        attachmentId: opts.attachmentId ?? null,
        occurredAt: new Date(),
      },
    });
  }

  const star = await db.memoryStar.create({
    data: {
      roomId: opts.roomId,
      source: opts.source,
      title: opts.title,
      note: opts.note ?? null,
      color,
      memoryId: memory?.id ?? null,
      refId: opts.refId ?? null,
      seed: randomInt(1, 1_000_000),
    },
  });

  return { star, memory };
}
