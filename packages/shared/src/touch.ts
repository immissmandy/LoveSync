import { TOUCH_HOLD_MS, TOUCH_STALE_MS, TOUCH_TOLERANCE } from './config.js';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function normalizedDistance(a: NormalizedPoint, b: NormalizedPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function areTouchesMatched(
  a: NormalizedPoint | null | undefined,
  b: NormalizedPoint | null | undefined,
  tolerance = TOUCH_TOLERANCE,
): boolean {
  if (!a || !b) return false;
  return normalizedDistance(a, b) <= tolerance;
}

export function isTouchStale(lastUpdatedAtMs: number, nowMs: number, staleMs = TOUCH_STALE_MS): boolean {
  return nowMs - lastUpdatedAtMs > staleMs;
}

export function computeHoldProgress(startedAtMs: number | null, nowMs: number, holdMs = TOUCH_HOLD_MS): {
  progress: number;
  remainingMs: number;
  completed: boolean;
} {
  if (startedAtMs === null) {
    return { progress: 0, remainingMs: holdMs, completed: false };
  }
  const elapsed = Math.max(0, nowMs - startedAtMs);
  const progress = Math.min(1, elapsed / holdMs);
  const remainingMs = Math.max(0, holdMs - elapsed);
  return {
    progress,
    remainingMs,
    completed: elapsed >= holdMs,
  };
}
