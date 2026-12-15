import type { Db } from '../Db';

/** A row of the `progress` table. */
export interface ProgressRow {
  path: string;
  last_opened_at: string | null;
  read_pct: number;
  last_anchor: string | null;
}

/** How far into each note you have read, and where to resume. */
export const progressRepo = {
  /** Progress for one note, or null if it was never opened. */
  get(db: Db, path: string): Promise<ProgressRow | null> {
    return db.get<ProgressRow>('SELECT * FROM progress WHERE path = ?', [path]);
  },

  /** Records that a note was opened, keeping any saved position. */
  async touch(db: Db, path: string, at: string): Promise<void> {
    await db.run(
      `INSERT INTO progress(path, last_opened_at) VALUES (?, ?)
       ON CONFLICT(path) DO UPDATE SET last_opened_at = excluded.last_opened_at`,
      [path, at],
    );
  },

  /** Saves the reading position: furthest percentage so far, newest anchor. */
  async save(
    db: Db,
    path: string,
    p: { readPct: number; lastAnchor: string; at: string },
  ): Promise<void> {
    await db.run(
      `INSERT INTO progress(path, last_opened_at, read_pct, last_anchor) VALUES (?, ?, ?, ?)
       ON CONFLICT(path) DO UPDATE SET
         last_opened_at = excluded.last_opened_at,
         read_pct = MAX(progress.read_pct, excluded.read_pct),
         last_anchor = excluded.last_anchor`,
      [path, p.at, p.readPct, p.lastAnchor],
    );
  },

  /** Most recently opened notes first. */
  recent(db: Db, limit: number): Promise<ProgressRow[]> {
    return db.all<ProgressRow>(
      'SELECT * FROM progress WHERE last_opened_at IS NOT NULL ORDER BY last_opened_at DESC LIMIT ?',
      [limit],
    );
  },
};
