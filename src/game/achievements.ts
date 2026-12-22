/**
 * Achievement definitions and unlock logic.
 * Local-only; never shared. Pure module — no React Native imports.
 */

export type AchievementId =
  | 'first_steps'
  | 'on_fire'
  | 'unstoppable'
  | 'bookworm'
  | 'folder_master'
  | 'curious'
  | 'speaker'
  | 'night_owl';

export interface Achievement {
  id: AchievementId;
  title: string;
  description: string;
}

/** All achievement definitions. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_steps',   title: 'First steps',    description: 'Complete your first review.' },
  { id: 'on_fire',       title: 'On fire',         description: 'Reach a 7-day streak.' },
  { id: 'unstoppable',   title: 'Unstoppable',     description: 'Reach a 30-day streak.' },
  { id: 'bookworm',      title: 'Bookworm',        description: 'Finish reading 10 notes.' },
  { id: 'folder_master', title: 'Folder master',   description: 'Rate every card in a folder Good or better.' },
  { id: 'curious',       title: 'Curious',         description: 'Ask 10 questions.' },
  { id: 'speaker',       title: 'Speaker',         description: 'Complete 5 explain drills.' },
  { id: 'night_owl',     title: 'Night owl',       description: 'Complete a review after 23:00 IST.' },
];

/** Input stats used to determine which achievements have been newly unlocked. */
export interface AchievementStats {
  totalReviews: number;
  streakDays: number;
  notesRead: number;
  folderMastered: boolean;
  askCount: number;
  drillCount: number;
  reviewHourIST: number; // 0–23
}

/**
 * Returns achievement IDs newly unlocked by these stats.
 * Pass `already` to avoid re-triggering achievements already earned.
 */
export function checkAchievements(
  stats: AchievementStats,
  already: Set<AchievementId> = new Set(),
): AchievementId[] {
  const unlocked: AchievementId[] = [];

  function earn(id: AchievementId, condition: boolean) {
    if (condition && !already.has(id)) unlocked.push(id);
  }

  earn('first_steps',   stats.totalReviews >= 1);
  earn('on_fire',       stats.streakDays >= 7);
  earn('unstoppable',   stats.streakDays >= 30);
  earn('bookworm',      stats.notesRead >= 10);
  earn('folder_master', stats.folderMastered);
  earn('curious',       stats.askCount >= 10);
  earn('speaker',       stats.drillCount >= 5);
  earn('night_owl',     stats.reviewHourIST >= 23);

  return unlocked;
}
