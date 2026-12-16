import type { Db } from '../Db';

/** Row from the gaps table. */
export interface GapRow {
  id: number;
  question: string;
  asked_at: string;
  resolved: number;
}

/** CRUD for the gaps table (§10.7). */
export const gapsRepo = {
  /**
   * Inserts a question that the notes could not answer.
   * UNIQUE constraint on `question` silently ignores duplicates.
   */
  async add(db: Db, question: string): Promise<void> {
    await db.run(
      `INSERT OR IGNORE INTO gaps(question, asked_at) VALUES (?, strftime('%Y-%m-%dT%H:%M:%f', 'now'))`,
      [question],
    );
  },

  /** Returns all unresolved gaps, newest first. */
  async list(db: Db): Promise<GapRow[]> {
    return db.all<GapRow>(
      `SELECT id, question, asked_at, resolved FROM gaps WHERE resolved = 0 ORDER BY id DESC`,
    );
  },

  /** Marks a gap as resolved by id. */
  async resolve(db: Db, id: number): Promise<void> {
    await db.run(`UPDATE gaps SET resolved = 1 WHERE id = ?`, [id]);
  },

  /** Returns the total count of unresolved gaps. */
  async unresolvedCount(db: Db): Promise<number> {
    const row = await db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM gaps WHERE resolved = 0`,
    );
    return row?.n ?? 0;
  },
};
