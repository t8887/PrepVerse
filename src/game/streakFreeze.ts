/**
 * Streak-freeze logic.
 * Earn one freeze for every completed 7-day streak. Hold at most 2.
 * A freeze is consumed automatically when a day is missed, extending the streak.
 * Pure module — no React Native imports.
 */

/** Max streak freezes a user can hold. */
export const MAX_FREEZES = 2;

/**
 * How many freezes have been earned for a given streak count.
 * One freeze per completed 7-day multiple; total freezes awarded, not net remaining.
 * Caller tracks how many have been used.
 */
export function freezesEarned(longestStreak: number): number {
  return Math.min(Math.floor(longestStreak / 7), MAX_FREEZES);
}

/**
 * Applies streak freezes to plug gaps in activeDays.
 * Returns a new activeDays set (sorted ascending) with up to `availableFreezes`
 * single-day gaps bridged, starting from the most recent gap.
 * Also returns how many freezes were consumed.
 */
export function applyStreakFreezes(
  activeDays: string[],
  today: string,
  availableFreezes: number,
): { patchedDays: string[]; consumed: number } {
  if (availableFreezes <= 0) return { patchedDays: activeDays, consumed: 0 };

  const set = new Set(activeDays);
  let consumed = 0;

  // Scan backwards from yesterday, patching single-day gaps
  const prevDay = (d: string) => {
    const dt = new Date(d + 'T00:00:00Z');
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
  };

  let d = prevDay(today); // start at yesterday
  while (consumed < availableFreezes) {
    if (set.has(d)) {
      // Active day — step back one more
      d = prevDay(d);
      continue;
    }
    // Gap: check if the day before was active (single-day gap)
    const dayBefore = prevDay(d);
    if (!set.has(dayBefore)) {
      break; // Gap is more than one day — stop
    }
    set.add(d);
    consumed++;
    d = prevDay(d);
  }

  return { patchedDays: [...set].sort(), consumed };
}
