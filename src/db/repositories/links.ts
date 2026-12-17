import type { Link, LinkKind } from '../../content/types';
import type { Db } from '../Db';

/** A row of the `links` table. */
export interface LinkRow {
  from_path: string;
  to_path: string;
  to_anchor: string | null;
  kind: LinkKind;
}

/** Links between notes. */
export const linksRepo = {
  /** Replaces all outgoing links of `fromPath`. */
  async replaceForPath(db: Db, fromPath: string, links: readonly Link[]): Promise<void> {
    await db.tx(async (d) => {
      await d.run('DELETE FROM links WHERE from_path = ?', [fromPath]);
      for (const l of links) {
        await d.run(
          'INSERT OR IGNORE INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, ?, ?)',
          [fromPath, l.toPath, l.toAnchor ?? null, l.kind],
        );
      }
    });
  },

  /** Links leaving a note, by target path. */
  outgoing(db: Db, fromPath: string): Promise<LinkRow[]> {
    return db.all<LinkRow>('SELECT * FROM links WHERE from_path = ? ORDER BY to_path, kind', [
      fromPath,
    ]);
  },

  /** Links pointing at a note (backlinks), by source path. */
  incoming(db: Db, toPath: string): Promise<LinkRow[]> {
    return db.all<LinkRow>('SELECT * FROM links WHERE to_path = ? ORDER BY from_path, kind', [
      toPath,
    ]);
  },

  /** Distinct source files whose links point at a note, with their display titles. */
  incomingWithTitle(db: Db, toPath: string): Promise<{ path: string; title: string }[]> {
    return db.all<{ path: string; title: string }>(
      `SELECT DISTINCT l.from_path AS path, f.title
       FROM links l
       JOIN files f ON f.path = l.from_path
       WHERE l.to_path = ?
       ORDER BY l.from_path`,
      [toPath],
    );
  },

  /** Deletes every link leaving a note. */
  async removeForPath(db: Db, fromPath: string): Promise<void> {
    await db.run('DELETE FROM links WHERE from_path = ?', [fromPath]);
  },
};
