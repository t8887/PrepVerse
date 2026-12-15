import type { Section } from '../../content/types';
import type { Db } from '../Db';

/** A row of the `sections` table. */
export interface SectionRow {
  id: number;
  path: string;
  level: number;
  heading: string;
  heading_path: string;
  anchor: string;
  start_line: number;
  end_line: number;
}

/** Heading sections of a file. */
export const sectionsRepo = {
  /** Inserts a file's sections in order and returns their ids in the same order. */
  async insertMany(db: Db, path: string, sections: readonly Section[]): Promise<number[]> {
    return db.tx(async (d) => {
      const ids: number[] = [];
      for (const s of sections) {
        const r = await d.run(
          'INSERT INTO sections(path, level, heading, heading_path, anchor, start_line, end_line) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [path, s.level, s.heading, s.headingPath, s.anchor, s.startLine, s.endLine],
        );
        ids.push(r.lastInsertRowId);
      }
      return ids;
    });
  },

  /** Deletes all sections of a file (chunks keep a null section id). */
  async deleteForPath(db: Db, path: string): Promise<void> {
    await db.run('DELETE FROM sections WHERE path = ?', [path]);
  },

  /** Sections of one file in document order. */
  listForPath(db: Db, path: string): Promise<SectionRow[]> {
    return db.all<SectionRow>('SELECT * FROM sections WHERE path = ? ORDER BY id', [path]);
  },
};
