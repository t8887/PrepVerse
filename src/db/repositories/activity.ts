import { toISTDate } from '../../review/streak';
import type { Db } from '../Db';

export interface ActivityDay {
  day: string;
  actions: number;
  xp: number;
}

/** CRUD for the `activity` table (§11.4). */
export const activityRepo = {
  /**
   * Records a study action for `day`: increments `actions` by 1 and `xp` by `xpDelta`.
   * Creates the row if it doesn't exist.
   */
  async record(db: Db, day: string, xpDelta: number): Promise<void> {
    await db.run(
      `INSERT INTO activity(day, actions, xp) VALUES (?, 1, ?)
       ON CONFLICT(day) DO UPDATE SET actions = actions + 1, xp = xp + ?`,
      [day, xpDelta, xpDelta],
    );
  },

  /** All days with at least one action, sorted ascending. */
  async activeDays(db: Db): Promise<string[]> {
    const rows = await db.all<{ day: string }>(
      'SELECT day FROM activity WHERE actions > 0 ORDER BY day ASC',
    );
    return rows.map((r) => r.day);
  },

  /**
   * Returns the last `weeks` weeks of activity as a map of `YYYY-MM-DD → ActivityDay`.
   * Days with no record are omitted from the map.
   */
  async heatmap(db: Db, weeks = 26): Promise<Record<string, ActivityDay>> {
    const cutoff = toISTDate(new Date(Date.now() - weeks * 7 * 86_400_000));
    const rows = await db.all<ActivityDay>(
      'SELECT day, actions, xp FROM activity WHERE day >= ? ORDER BY day ASC',
      [cutoff],
    );
    const map: Record<string, ActivityDay> = {};
    for (const r of rows) map[r.day] = r;
    return map;
  },

  /** Sum of all XP ever earned. */
  async totalXP(db: Db): Promise<number> {
    const r = await db.get<{ total: number }>('SELECT COALESCE(SUM(xp), 0) AS total FROM activity');
    return r?.total ?? 0;
  },

  /** Number of active cards due on or before `now`. */
  async dueCount(db: Db, now: Date): Promise<number> {
    const r = await db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM card_state cs
       JOIN cards c ON c.id = cs.card_id
       WHERE cs.due <= ? AND c.active = 1`,
      [now.toISOString()],
    );
    return r?.n ?? 0;
  },
};
