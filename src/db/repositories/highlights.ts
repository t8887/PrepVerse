import type { Db } from '../Db';

/** A row from the `highlights` table. */
export interface HighlightRow {
  id: number;
  path: string;
  anchor: string;
  quote: string;
  note: string | null;
  created_at: string;
}

/** Highlights: text selections saved from the note reader. */
export const highlightsRepo = {
  /** Saves a new highlight; returns its id. */
  async save(db: Db, path: string, anchor: string, quote: string): Promise<number> {
    const r = await db.run(
      `INSERT INTO highlights(path, anchor, quote, created_at)
       VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      [path, anchor, quote],
    );
    return r.lastInsertRowId;
  },

  /** All highlights for one note, in insertion order. */
  listForPath(db: Db, path: string): Promise<HighlightRow[]> {
    return db.all<HighlightRow>(
      'SELECT * FROM highlights WHERE path = ? ORDER BY id',
      [path],
    );
  },

  /** Deletes a highlight by id. */
  async remove(db: Db, id: number): Promise<void> {
    await db.run('DELETE FROM highlights WHERE id = ?', [id]);
  },
};
