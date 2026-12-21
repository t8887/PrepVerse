/** An entry from the progress table relevant to continue-reading. */
export interface ProgressEntry {
  path: string;
  read_pct: number;
}

/**
 * Picks the best note to show in "Continue reading".
 * Returns the most recently opened entry with read_pct < 100 (entries sorted
 * newest-first by last_opened_at). Returns null when every entry is complete.
 */
export function pickContinueReading(
  entries: ProgressEntry[],
): ProgressEntry | null {
  return entries.find(e => e.read_pct < 100) ?? null;
}
