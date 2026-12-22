/**
 * Daily XP goal logic.
 * Default goal is 30 XP; user can choose 15, 30, 50 or 80.
 * Pure module — no React Native imports.
 */

/** Available daily XP goal options. */
export const GOAL_OPTIONS = [15, 30, 50, 80] as const;
export type GoalOption = (typeof GOAL_OPTIONS)[number];

/** Default daily goal XP. */
export const DEFAULT_GOAL: GoalOption = 30;

/** True when today's XP meets or exceeds the goal. */
export function isGoalMet(todayXP: number, goal: number): boolean {
  return todayXP >= goal;
}

/** Fraction of goal completed (0–1, capped at 1). */
export function goalFraction(todayXP: number, goal: number): number {
  if (goal <= 0) return 1;
  return Math.min(todayXP / goal, 1);
}
