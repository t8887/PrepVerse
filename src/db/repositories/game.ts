import type { Db } from '../Db';
import type { AchievementId } from '../../game/achievements';

/** Row from the achievements table. */
export interface AchievementRow {
  id: string;
  unlocked_at: number;
}

/** Row from the xp_events table. */
export interface XpEventRow {
  id: number;
  amount: number;
  source: string;
  day: string;
  earned_at: number;
}

/** CRUD for achievements and xp_events tables (T13). */
export const gameRepo = {
  /** Unlock an achievement; idempotent if already unlocked. */
  async unlock(db: Db, id: AchievementId): Promise<void> {
    await db.run(
      `INSERT INTO achievements(id) VALUES (?) ON CONFLICT(id) DO NOTHING`,
      [id],
    );
  },

  /** All unlocked achievements. */
  async listAchievements(db: Db): Promise<AchievementRow[]> {
    return db.all<AchievementRow>(
      `SELECT id, unlocked_at FROM achievements ORDER BY unlocked_at ASC`,
    );
  },

  /** Set of unlocked achievement ids. */
  async unlockedSet(db: Db): Promise<Set<AchievementId>> {
    const rows = await db.all<{ id: string }>(`SELECT id FROM achievements`);
    return new Set(rows.map((r) => r.id as AchievementId));
  },

  /** Record an XP event. */
  async recordXP(db: Db, amount: number, source: string, day: string): Promise<void> {
    await db.run(
      `INSERT INTO xp_events(amount, source, day) VALUES (?, ?, ?)`,
      [amount, source, day],
    );
  },

  /** Sum of XP earned today (from xp_events). */
  async todayXP(db: Db, day: string): Promise<number> {
    const r = await db.get<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM xp_events WHERE day = ?`,
      [day],
    );
    return r?.total ?? 0;
  },

  /** All XP events for a day. */
  async eventsForDay(db: Db, day: string): Promise<XpEventRow[]> {
    return db.all<XpEventRow>(
      `SELECT id, amount, source, day, earned_at FROM xp_events WHERE day = ? ORDER BY earned_at ASC`,
      [day],
    );
  },

  /** Erase all achievements and XP events (called by eraseProgress). */
  async eraseAll(db: Db): Promise<void> {
    await db.run(`DELETE FROM achievements`);
    await db.run(`DELETE FROM xp_events`);
  },
};
