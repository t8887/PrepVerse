import type { Grade } from 'ts-fsrs';

/** XP for a card rating: Good/Easy → 3, Again/Hard → 1 (§11.4). */
export function xpForRating(grade: Grade): number {
  return grade === 3 || grade === 4 ? 3 : 1;
}

/** XP for the first read of a note to 80% on a given day. */
export function xpForRead(): number { return 5; }

/** XP for receiving an Ask answer. */
export function xpForAsk(): number { return 1; }

/** XP for completing an explain drill. */
export function xpForDrill(): number { return 5; }
