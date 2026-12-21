/** Convert a Date to Asia/Kolkata day key `YYYY-MM-DD`. IST = UTC + 05:30. */
export function toISTDate(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60_000);
  return ist.toISOString().slice(0, 10);
}

/** Subtract one calendar day from a `YYYY-MM-DD` key. */
function prevDay(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Add one calendar day to a `YYYY-MM-DD` key. */
function nextDay(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export interface StreakResult {
  /** Consecutive active days ending today (or yesterday if today is idle). */
  current: number;
  /** Longest consecutive run across all history. */
  best: number;
}

/**
 * Computes current and best streak from a list of active days.
 * Current streak ends on `today` if active, otherwise on `yesterday` ("keep it alive").
 */
export function computeStreak(activeDays: string[], today: string): StreakResult {
  const set = new Set(activeDays);

  // ── best streak: scan sorted days ───────────────────────────────────────────
  const sorted = [...set].sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    const prev = i > 0 ? nextDay(sorted[i - 1]!) : '';
    if (i === 0 || sorted[i] !== prev) {
      run = 1;
    } else {
      run++;
    }
    if (run > best) best = run;
  }

  // ── current streak ──────────────────────────────────────────────────────────
  const start = set.has(today) ? today : prevDay(today);
  if (!set.has(start)) return { current: 0, best };

  let current = 0;
  let d = start;
  while (set.has(d)) {
    current++;
    d = prevDay(d);
  }
  if (current > best) best = current;

  return { current, best };
}
