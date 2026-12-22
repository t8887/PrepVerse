/**
 * Folder mastery: 0–5 crowns based on the average FSRS stability of the folder's cards.
 * Stability scale is empirical; tune from SPEC §11.4.
 * Pure module — no React Native imports.
 */

/**
 * Crown thresholds: each entry is [minAvgStability, crowns].
 * Stability ≥ 365 days → 5 crowns (fully mastered).
 */
const CROWN_THRESHOLDS: [number, number][] = [
  [365, 5],
  [90, 4],
  [30, 3],
  [7, 2],
  [1, 1],
];

/** Returns 0–5 crowns for a folder given the mean FSRS stability of its cards. */
export function crownsForStability(avgStability: number): number {
  for (const [threshold, c] of CROWN_THRESHOLDS) {
    if (avgStability >= threshold) return c;
  }
  return 0;
}

/** True when every card in a folder has been rated Good or better (stability >= 1). */
export function isFolderMastered(cardStabilities: number[]): boolean {
  if (cardStabilities.length === 0) return false;
  return cardStabilities.every((s) => s >= 1);
}
