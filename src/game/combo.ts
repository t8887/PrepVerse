/**
 * Combo tracking: consecutive Good (3) or Easy (4) ratings in a session.
 * Every 5 in a row triggers +2 bonus XP.
 * Pure module — no React Native imports.
 */
import type { Grade } from 'ts-fsrs';

/** Returns the new combo count after a rating (Again/Hard resets to 0). */
export function incrementCombo(currentCombo: number, grade: Grade): number {
  if (grade === 3 || grade === 4) return currentCombo + 1;
  return 0;
}

/** Bonus XP when the combo reaches a multiple of 5 (0 otherwise). */
export function comboBonus(newCombo: number): number {
  if (newCombo > 0 && newCombo % 5 === 0) return 2;
  return 0;
}
