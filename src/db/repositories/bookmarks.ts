import type { Db } from '../Db';

/** A row from the `bookmarks` table. */
export interface BookmarkRow {
  id: number;
  path: string;
  anchor: string;
  label: string | null;
  created_at: string;
}

/** Bookmarks: pinned section anchors inside a note. */
export const bookmarksRepo = {
  /** Saves a new bookmark; returns its id. */
  async save(db: Db, path: string, anchor: string, label?: string): Promise<number> {
    const r = await db.run(
      `INSERT INTO bookmarks(path, anchor, label, created_at)
       VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      [path, anchor, label ?? null],
    );
    return r.lastInsertRowId;
  },

  /** All bookmarks for one note, newest first. */
  listForPath(db: Db, path: string): Promise<BookmarkRow[]> {
    return db.all<BookmarkRow>(
      'SELECT * FROM bookmarks WHERE path = ? ORDER BY id DESC',
      [path],
    );
  },

  /** All bookmarks across all notes, newest first. */
  list(db: Db): Promise<BookmarkRow[]> {
    return db.all<BookmarkRow>('SELECT * FROM bookmarks ORDER BY id DESC');
  },

  /** Deletes a bookmark by id. */
  async remove(db: Db, id: number): Promise<void> {
    await db.run('DELETE FROM bookmarks WHERE id = ?', [id]);
  },
};
