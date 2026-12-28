/** Timezone-aware date helpers shared by server and web client. */

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Formats a Date as YYYY-MM-DD in the given IANA timezone. */
export function dateKeyInTimezone(date: Date, timeZone = 'Europe/Berlin'): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/** Returns 1..366 day-of-year for a YYYY-MM-DD date key. */
export function dayOfYearFromDateKey(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return 1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, month - 1, day);
  return Math.floor((current - start) / 86_400_000) + 1;
}

export interface CountdownBreakdown {
  isPast: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  progress: number;
}

export function calculateCountdown(
  targetIso: string | Date,
  now: Date = new Date(),
  startedAtIso?: string | Date | null,
): CountdownBreakdown {
  const targetMs = typeof targetIso === 'string' ? Date.parse(targetIso) : targetIso.getTime();
  const nowMs = now.getTime();
  if (!Number.isFinite(targetMs)) {
    return { isPast: true, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, progress: 1 };
  }
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { isPast: true, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, progress: 1 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let progress = 0;
  if (startedAtIso) {
    const startMs = typeof startedAtIso === 'string' ? Date.parse(startedAtIso) : startedAtIso.getTime();
    if (Number.isFinite(startMs) && targetMs > startMs) {
      progress = Math.max(0, Math.min(1, (nowMs - startMs) / (targetMs - startMs)));
    }
  } else {
    // Graceful visual span when no start anchor was recorded (e.g., 30-day ring).
    const thirtyDays = 30 * 86_400_000;
    progress = Math.max(0, Math.min(1, 1 - Math.min(diff, thirtyDays) / thirtyDays));
  }

  return { isPast: false, totalMs: diff, days, hours, minutes, seconds, progress };
}

export interface DurationBreakdown {
  totalDays: number;
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
}

export function calculateRelationshipDuration(startIso: string | Date, now: Date = new Date()): DurationBreakdown {
  const start = typeof startIso === 'string' ? new Date(startIso) : startIso;
  const startMs = start.getTime();
  const nowMs = now.getTime();
  if (!Number.isFinite(startMs) || nowMs < startMs) {
    return { totalDays: 0, years: 0, months: 0, days: 0, hours: 0, minutes: 0 };
  }
  const diffMs = nowMs - startMs;
  const totalDays = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diffMs % 3_600_000) / 60_000);

  let years = now.getUTCFullYear() - start.getUTCFullYear();
  let months = now.getUTCMonth() - start.getUTCMonth();
  let days = now.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { totalDays, years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days), hours, minutes };
}

export interface LocalTimeInfo {
  formatted: string;
  hour: number;
  period: 'morning' | 'afternoon' | 'evening' | 'night';
  isNight: boolean;
}

export function localTimeInTimezone(timeZone: string, now: Date = new Date()): LocalTimeInfo {
  const safeTz = isValidTimezone(timeZone) ? timeZone : 'UTC';
  const formatted = new Intl.DateTimeFormat(undefined, {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10) % 24;
  const period: LocalTimeInfo['period'] =
    hour >= 6 && hour < 12
      ? 'morning'
      : hour >= 12 && hour < 18
        ? 'afternoon'
        : hour >= 18 && hour < 22
          ? 'evening'
          : 'night';
  return {
    formatted,
    hour,
    period,
    isNight: period === 'night',
  };
}

/** Returns a milestone badge when totalDays hits/recently passes a special count (within 2 days), else null. */
export function activeMilestoneDays(totalDays: number): number | null {
  const milestones = [1000, 730, 500, 365, 180, 100, 50, 30, 7];
  for (const m of milestones) {
    if (totalDays >= m && totalDays <= m + 2) return m;
  }
  return null;
}
