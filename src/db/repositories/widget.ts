import type { Db } from '../Db';

/** A due, non-private card surfaced to the home-screen widget. */
export interface DuePublicCard {
  id: string;
  question: string;
}

/** Queries for the home-screen widget. Never returns private content (R5). */
export const widgetRepo = {
  /**
   * The single most-overdue non-private card, or null when nothing is due.
   * Both the card and its parent file must be non-private.
   */
  async nextDuePublicCard(db: Db): Promise<DuePublicCard | null> {
    return db.get<DuePublicCard>(
      `SELECT c.id, c.question
       FROM cards c
       JOIN files f ON f.path = c.path
       JOIN card_state cs ON cs.card_id = c.id
       WHERE f.is_private = 0
         AND c.is_private = 0
         AND c.active = 1
         AND cs.due <= datetime('now')
       ORDER BY cs.due ASC
       LIMIT 1`,
    );
  },
};
