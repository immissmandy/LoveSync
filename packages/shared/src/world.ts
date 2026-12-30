import { z } from 'zod';

const point = z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]);
export const themes = ['sakura', 'coffee', 'midnight', 'lavender', 'forest'] as const;
export const worldSchema = z.object({
  theme: z.enum(themes).optional(),
  wall: z.uuid().optional(),
  chatWall: z.uuid().optional(),
  chatColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  furniture: z.partialRecord(z.enum(['sofa', 'plant', 'photo', 'lights', 'bed', 'toy']), point).default({}),
  pet: z
    .object({
      name: z.string().max(28),
      food: z.number().int().nonnegative(),
      play: z.number().int().nonnegative(),
    })
    .default({ name: 'Mochi', food: 0, play: 0 }),
  cities: z.record(z.uuid(), z.string().max(70)).default({}),
  events: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string().trim().min(1).max(80),
        date: z.iso.date(),
        annual: z.boolean(),
      }),
    )
    .max(300)
    .default([]),
  pins: z.array(z.uuid()).max(12).default([]),
  stickers: z.array(z.uuid()).max(24).default([]),
  game: z
    .object({
      mode: z.enum(['three', 'four', 'pairs', 'quiz', 'dare', 'either', 'draw', 'date']),
      turn: z.uuid(),
      cells: z.array(z.string().max(40)).max(42),
      face: z.array(z.number().int()).max(2),
      score: z.record(z.uuid(), z.number().int()),
      round: z.number().int().nonnegative(),
      answers: z.record(z.uuid(), z.string().max(120)),
      winner: z.string().max(40),
      lines: z.array(z.array(point).max(300)).max(60),
    })
    .optional(),
});
export type World = z.output<typeof worldSchema>;
export type Game = NonNullable<World['game']>;
export type Signal = 'hug' | 'release' | 'pulse' | 'miss';
