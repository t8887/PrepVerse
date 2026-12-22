import type { RecordLogItem, CardStateRow } from '../../review/scheduler';
import type { QueueCard } from '../../review/queue';
import type { Db } from '../Db';

/** Minimal file info joined onto forQueue results. */
export interface QueueCardRow extends QueueCard {
  folder: string;
}

/** Today's review counts for queue-limit enforcement. */
export interface TodayCounts {
  total: number;
  newCards: number;
}

/** Review-state and log access. */
export const reviewRepo = {
  /**
   * Returns all active cards with their current card_state (NULL for never-reviewed).
   * Includes private cards; caller filters via buildQueue.
   */
  async forQueue(db: Db): Promise<QueueCardRow[]> {
    return db.all<QueueCardRow>(`
      SELECT
        c.id, c.path, c.difficulty, c.is_private,
        f.folder_no, f.folder, f.next_review,
        c.start_line, f.domain,
        cs.due, cs.state
      FROM cards c
      JOIN files f ON f.path = c.path
      LEFT JOIN card_state cs ON cs.card_id = c.id
      WHERE c.active = 1
    `);
  },

  /** Counts today's ratings from review_log. */
  async countToday(db: Db, today: string): Promise<TodayCounts> {
    const rows = await db.all<{ card_id: string; is_new: number }>(
      `SELECT rl.card_id,
         CASE WHEN cs.reps <= 1 THEN 1 ELSE 0 END AS is_new
       FROM review_log rl
       JOIN card_state cs ON cs.card_id = rl.card_id
       WHERE date(rl.reviewed_at, '+330 minutes') = ?`,
      [today],
    );
    return {
      total: rows.length,
      newCards: rows.filter((r) => r.is_new === 1).length,
    };
  },

  /** Earliest due date after `now` (ISO string), or null if nothing is pending. */
  async nextDue(db: Db, now: Date): Promise<string | null> {
    const r = await db.get<{ due: string }>(
      `SELECT MIN(due) AS due FROM card_state
       WHERE due > ? AND card_id IN (SELECT id FROM cards WHERE active = 1)`,
      [now.toISOString()],
    );
    return r?.due ?? null;
  },

  /**
   * Saves a rating: upserts card_state and appends a review_log row.
   * Returns the new review_log id (used for undo).
   */
  async save(db: Db, cardId: string, record: RecordLogItem): Promise<number> {
    const { card: next, log } = record;
    return db.tx(async (d) => {
      await d.run(
        `INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days,
           scheduled_days, reps, lapses, state, last_review)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(card_id) DO UPDATE SET
           due = excluded.due, stability = excluded.stability,
           difficulty = excluded.difficulty, elapsed_days = excluded.elapsed_days,
           scheduled_days = excluded.scheduled_days, reps = excluded.reps,
           lapses = excluded.lapses, state = excluded.state,
           last_review = excluded.last_review`,
        [
          cardId,
          next.due.toISOString(),
          next.stability,
          next.difficulty,
          next.elapsed_days,
          next.scheduled_days,
          next.reps,
          next.lapses,
          next.state,
          next.last_review?.toISOString() ?? null,
        ],
      );
      await d.run(
        `INSERT INTO review_log(card_id, rating, reviewed_at, log)
         VALUES (?, ?, ?, ?)`,
        [
          cardId,
          log.rating,
          (log.review instanceof Date ? log.review : new Date()).toISOString(),
          JSON.stringify(log),
        ],
      );
      const row = await d.get<{ id: number }>('SELECT last_insert_rowid() AS id');
      return row!.id;
    });
  },

  /** Undoes the last rating: deletes the log row and restores the previous card_state. */
  async undo(
    db: Db,
    cardId: string,
    logId: number,
    prevState: CardStateRow | null,
  ): Promise<void> {
    await db.tx(async (d) => {
      await d.run('DELETE FROM review_log WHERE id = ?', [logId]);
      if (prevState) {
        await d.run(
          `UPDATE card_state SET due = ?, stability = ?, difficulty = ?,
             elapsed_days = ?, scheduled_days = ?, reps = ?, lapses = ?,
             state = ?, last_review = ?
           WHERE card_id = ?`,
          [
            prevState.due, prevState.stability, prevState.difficulty,
            prevState.elapsed_days, prevState.scheduled_days,
            prevState.reps, prevState.lapses, prevState.state,
            prevState.last_review, cardId,
          ],
        );
      } else {
        await d.run('DELETE FROM card_state WHERE card_id = ?', [cardId]);
      }
    });
  },

  /** Reads the current card_state row for a card, or null if never reviewed. */
  async getState(db: Db, cardId: string): Promise<CardStateRow | null> {
    return db.get<CardStateRow>('SELECT * FROM card_state WHERE card_id = ?', [cardId]);
  },

  /**
   * Returns the domain with the highest lapse rate (rating=1 / total ratings) over
   * the last `days` days, or null when no domain has at least `minReviews` ratings.
   * Local cards (no matching files row) are excluded.
   */
  async weakDomain(db: Db, days = 14, minReviews = 3): Promise<string | null> {
    const row = await db.get<{ domain: string }>(
      `SELECT f.domain,
         COUNT(*) AS total_reviews,
         SUM(CASE WHEN rl.rating = 1 THEN 1 ELSE 0 END) AS lapses
       FROM review_log rl
       JOIN cards c ON c.id = rl.card_id
       JOIN files f ON f.path = c.path
       WHERE rl.reviewed_at >= datetime('now', ? || ' days')
         AND c.is_private = 0
       GROUP BY f.domain
       HAVING total_reviews >= ?
       ORDER BY (lapses * 1.0 / total_reviews) DESC
       LIMIT 1`,
      [`-${days}`, minReviews],
    );
    return row?.domain ?? null;
  },
};
