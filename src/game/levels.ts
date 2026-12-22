/**
 * Level and XP thresholds.
 * XP needed to reach level n = 50 × n × (n + 1) / 2
 * Level 1 starts at 0 XP; level 2 at 50; level 3 at 150; level 4 at 300.
 * Pure module — no React Native imports.
 */

/** Cumulative XP required to reach level n (n >= 1). */
export function xpForLevel(n: number): number {
  if (n <= 1) return 0;
  return 50 * (n - 1) * n / 2;
}

/** Current level for a given total XP (always >= 1). */
export function levelForXP(totalXP: number): number {
  if (totalXP <= 0) return 1;
  // Solve 50 × n × (n-1) / 2 <= totalXP → n^2 - n - totalXP/25 <= 0
  // n = floor((1 + sqrt(1 + 8*totalXP/50)) / 2)
  const n = Math.floor((1 + Math.sqrt(1 + 8 * totalXP / 50)) / 2);
  // Ensure xpForLevel(n) <= totalXP < xpForLevel(n+1)
  while (xpForLevel(n + 1) <= totalXP) return n + 1;
  return n;
}

/** Progress within the current level: { level, current, needed, fraction }. */
export function levelProgress(totalXP: number): {
  level: number;
  current: number;
  needed: number;
  fraction: number;
} {
  const level = levelForXP(totalXP);
  const floorXP = xpForLevel(level);
  const ceilXP = xpForLevel(level + 1);
  const needed = ceilXP - floorXP;
  const current = totalXP - floorXP;
  return {
    level,
    current,
    needed,
    fraction: needed > 0 ? current / needed : 1,
  };
}
