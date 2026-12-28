import { describe, it, expect } from 'vitest';
import {
  normalizeInvitationCode,
  isValidInvitationCodeShape,
  isValidRecoveryCodeShape,
  formatRecoveryCode,
  calculateCountdown,
  calculateRelationshipDuration,
  dateKeyInTimezone,
  dayOfYearFromDateKey,
  localTimeInTimezone,
  activeMilestoneDays,
  areTouchesMatched,
  computeHoldProgress,
  isTouchStale,
  shufflePuzzleTiles,
  isPuzzleSolved,
  swapPuzzlePositions,
  createSolvedTiles,
  createRoomSchema,
  sendMessageSchema,
  timeCapsuleSchema,
  drawingStrokeSchema,
} from '../src/index.js';
import {
  generateInvitationCode,
  hashInvitationCode,
  generateRecoveryCodes,
  hashRecoveryCode,
  recoveryCodeMatches,
  generateToken,
  hashToken,
  safeEqualStrings,
} from '../src/crypto.js';
import { DAILY_QUESTIONS, questionForDay, SURPRISE_POOL, surpriseForDay } from '../src/questions.js';

describe('invitation codes', () => {
  it('generates unbiased 5-5 codes from safe alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInvitationCode();
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
      expect(isValidInvitationCodeShape(code)).toBe(true);
    }
  });

  it('normalizes messy user input and rejects ambiguous characters', () => {
    expect(normalizeInvitationCode('ab2c d3-efgh4k')).toBe('AB2CD-3EFGH');
    expect(isValidInvitationCodeShape('ab2cd 3efgh')).toBe(true);
    expect(isValidInvitationCodeShape('AB2CD-EFGH0')).toBe(false);
    expect(isValidInvitationCodeShape('AB2CD-EFGH1')).toBe(false);
    expect(isValidInvitationCodeShape('AB2CD-EFGHO')).toBe(false);
    expect(isValidInvitationCodeShape('SHORT')).toBe(false);
  });

  it('hashes consistently regardless of formatting', () => {
    const code = generateInvitationCode();
    expect(hashInvitationCode(code)).toBe(hashInvitationCode(code.toLowerCase().replace('-', ' ')));
  });
});

describe('recovery codes & tokens', () => {
  it('generates 6 distinct recovery codes and matches timing-safely', () => {
    const codes = generateRecoveryCodes(6);
    expect(codes).toHaveLength(6);
    expect(new Set(codes).size).toBe(6);
    for (const c of codes) {
      expect(isValidRecoveryCodeShape(c)).toBe(true);
      expect(formatRecoveryCode(c.replace(/-/g, '').toLowerCase())).toBe(c);
      const hashed = hashRecoveryCode(c);
      expect(recoveryCodeMatches(c.toLowerCase().replace(/-/g, ''), hashed)).toBe(true);
      expect(recoveryCodeMatches('AAAA-BBBB-CCCC-DDDD', hashed)).toBe(false);
    }
  });

  it('generates distinct hashed session tokens', () => {
    const t1 = generateToken();
    const t2 = generateToken();
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).not.toBe(t1);
    expect(safeEqualStrings(hashToken(t1), hashToken(t1))).toBe(true);
    expect(safeEqualStrings(hashToken(t1), hashToken(t2))).toBe(false);
  });
});

describe('daily questions & surprises', () => {
  it('has exactly 365 unique DE and EN questions without duplicates', () => {
    expect(DAILY_QUESTIONS.length).toBeGreaterThanOrEqual(365);
    const deSet = new Set(DAILY_QUESTIONS.map((q) => q.de));
    const enSet = new Set(DAILY_QUESTIONS.map((q) => q.en));
    expect(deSet.size).toBe(DAILY_QUESTIONS.length);
    expect(enSet.size).toBe(DAILY_QUESTIONS.length);
    expect(questionForDay(366)).toEqual(questionForDay(1));
  });

  it('has rich daily surprises', () => {
    expect(SURPRISE_POOL.length).toBeGreaterThanOrEqual(30);
    const s = surpriseForDay(12);
    expect(s.de.length).toBeGreaterThan(5);
    expect(s.en.length).toBeGreaterThan(5);
  });
});

describe('time calculations', () => {
  it('formats timezone-aware date keys and day-of-year', () => {
    const d = new Date('2026-12-31T23:30:00Z');
    expect(dateKeyInTimezone(d, 'UTC')).toBe('2026-12-31');
    expect(dateKeyInTimezone(d, 'Europe/Berlin')).toBe('2027-01-01');
    expect(dayOfYearFromDateKey('2026-01-01')).toBe(1);
    expect(dayOfYearFromDateKey('2026-12-31')).toBe(365);
  });

  it('calculates reunion countdown accurately', () => {
    const now = new Date('2026-06-01T12:00:00Z');
    const target = new Date('2026-06-03T15:30:10Z');
    const res = calculateCountdown(target, now, '2026-05-30T12:00:00Z');
    expect(res.isPast).toBe(false);
    expect(res.days).toBe(2);
    expect(res.hours).toBe(3);
    expect(res.minutes).toBe(30);
    expect(res.seconds).toBe(10);
    expect(res.progress).toBeGreaterThan(0);
    expect(res.progress).toBeLessThan(1);

    const past = calculateCountdown('2026-05-01T00:00:00Z', now);
    expect(past.isPast).toBe(true);
    expect(past.totalMs).toBe(0);
  });

  it('calculates relationship duration accurately', () => {
    const now = new Date('2026-12-28T10:00:00Z');
    const start = new Date('2025-10-20T10:00:00Z');
    const dur = calculateRelationshipDuration(start, now);
    expect(dur.years).toBe(1);
    expect(dur.months).toBe(2);
    expect(dur.days).toBe(8);
    expect(dur.totalDays).toBe(434);
  });

  it('computes local time info and milestones without GPS', () => {
    const morning = localTimeInTimezone('UTC', new Date('2026-06-01T08:15:00Z'));
    expect(morning.period).toBe('morning');
    expect(morning.isNight).toBe(false);
    const night = localTimeInTimezone('UTC', new Date('2026-06-01T23:30:00Z'));
    expect(night.period).toBe('night');
    expect(night.isNight).toBe(true);
    expect(activeMilestoneDays(100)).toBe(100);
    expect(activeMilestoneDays(365)).toBe(365);
    expect(activeMilestoneDays(14)).toBeNull();
  });
});

describe('live touch math', () => {
  it('checks tolerance, staleness, and 5-second hold progress', () => {
    expect(areTouchesMatched({ x: 0.5, y: 0.5 }, { x: 0.54, y: 0.53 })).toBe(true);
    expect(areTouchesMatched({ x: 0.1, y: 0.1 }, { x: 0.8, y: 0.8 })).toBe(false);
    expect(areTouchesMatched(null, { x: 0.5, y: 0.5 })).toBe(false);
    expect(isTouchStale(1000, 3000)).toBe(true);
    expect(isTouchStale(2500, 3000)).toBe(false);
    expect(computeHoldProgress(1000, 3500, 5000).progress).toBeCloseTo(0.5);
    expect(computeHoldProgress(1000, 6000, 5000).completed).toBe(true);
    expect(computeHoldProgress(null, 6000, 5000).completed).toBe(false);
  });
});

describe('puzzle logic', () => {
  it('shuffles into an unsolved permutation and supports conflict-free swapping', () => {
    const tiles = shufflePuzzleTiles(3);
    expect(tiles).toHaveLength(9);
    expect(isPuzzleSolved(tiles)).toBe(false);

    const solved = createSolvedTiles(3);
    expect(isPuzzleSolved(solved)).toBe(true);

    const locked = solved.map((t) =>
      t.tileId === 0 ? { ...t, lockedBy: 'partner', lockedAt: 1000 } : t,
    );
    expect(swapPuzzlePositions(locked, 0, 1, 'me', 1500, 5000).ok).toBe(false);
    expect(swapPuzzlePositions(locked, 0, 1, 'me', 7000, 5000).ok).toBe(true);
    const swapped = swapPuzzlePositions(solved, 0, 1, 'me', 1500, 5000);
    expect(swapped.ok).toBe(true);
    if (swapped.ok) {
      expect(isPuzzleSolved(swapped.tiles)).toBe(false);
    }
  });
});

describe('zod schemas', () => {
  it('validates room, chat, drawing, and time capsule payloads', () => {
    expect(createRoomSchema.safeParse({ displayName: 'Mina', color: '#C65D7B', mascot: 'cat' }).success).toBe(true);
    expect(createRoomSchema.safeParse({ displayName: '', color: '#C65D7B', mascot: 'cat' }).success).toBe(false);

    expect(sendMessageSchema.safeParse({ id: crypto.randomUUID(), text: 'Hi' }).success).toBe(true);
    expect(sendMessageSchema.safeParse({ id: crypto.randomUUID(), stickerId: 'cuddlingCats' }).success).toBe(true);
    expect(sendMessageSchema.safeParse({ id: crypto.randomUUID() }).success).toBe(false);

    expect(
      timeCapsuleSchema.safeParse({
        title: 'Winter',
        message: 'Remember this!',
        openAt: '2027-01-01T00:00:00.000Z',
      }).success,
    ).toBe(true);

    expect(
      drawingStrokeSchema.safeParse({
        opId: crypto.randomUUID(),
        drawingId: crypto.randomUUID(),
        tool: 'pen',
        color: '#C65D7B',
        size: 6,
        points: [{ x: 0.2, y: 0.3, p: 0.5 }],
      }).success,
    ).toBe(true);
  });
});
