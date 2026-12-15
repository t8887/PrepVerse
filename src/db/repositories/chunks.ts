import type { Chunk } from '../../content/types';
import type { Db } from '../Db';

/** Flags copied from the file onto each of its chunks. */
export interface ChunkFlags {
  isPrivate: boolean;
  isMeta: boolean;
  /** Optional section id per chunk (same length and order as the chunks). */
  sectionIds?: (number | null)[];
}

/** Chunks and their keyword, trigram and vector index rows (all keyed by the chunk id). */
export const chunksRepo = {
  /**
   * Inserts chunks plus their `chunks_fts` and `chunks_tri` rows in one transaction and
   * returns the new chunk ids. New chunks are `embedded = 0`.
   */
  async insertMany(
    db: Db,
    path: string,
    chunks: readonly Chunk[],
    flags: ChunkFlags,
  ): Promise<number[]> {
    return db.tx(async (d) => {
      const ids: number[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i]!;
        const r = await d.run(
          `INSERT INTO chunks(path, section_id, kind, heading_path, anchor, start_line, end_line,
             text, embed_text, card_id, is_private, is_meta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            path,
            flags.sectionIds?.[i] ?? null,
            c.kind,
            c.headingPath,
            c.anchor,
            c.startLine,
            c.endLine,
            c.text,
            c.embedText,
            c.cardId ?? null,
            flags.isPrivate ? 1 : 0,
            flags.isMeta ? 1 : 0,
          ],
        );
        const id = r.lastInsertRowId;
        await d.run('INSERT INTO chunks_fts(rowid, text, heading_path) VALUES (?, ?, ?)', [
          id,
          c.text,
          c.headingPath,
        ]);
        await d.run('INSERT INTO chunks_tri(rowid, text) VALUES (?, ?)', [id, c.text]);
        ids.push(id);
      }
      return ids;
    });
  },

  /** Removes a file's chunks and every index row that points at them. */
  async deleteForPath(db: Db, path: string): Promise<void> {
    await db.tx(async (d) => {
      const ids = 'SELECT id FROM chunks WHERE path = ?';
      await d.run(`DELETE FROM chunks_fts WHERE rowid IN (${ids})`, [path]);
      await d.run(`DELETE FROM chunks_tri WHERE rowid IN (${ids})`, [path]);
      await d.run(`DELETE FROM chunk_vec WHERE rowid IN (${ids})`, [path]);
      await d.run('DELETE FROM chunks WHERE path = ?', [path]);
    });
  },

  /** Chunks still waiting for an embedding, oldest first. */
  pendingEmbedding(db: Db, limit: number): Promise<{ id: number; embed_text: string }[]> {
    return db.all('SELECT id, embed_text FROM chunks WHERE embedded = 0 ORDER BY id LIMIT ?', [
      limit,
    ]);
  },

  /** How many chunks still need an embedding. */
  async pendingCount(db: Db): Promise<number> {
    const r = await db.get<{ c: number }>('SELECT COUNT(*) AS c FROM chunks WHERE embedded = 0');
    return r?.c ?? 0;
  },

  /** Writes an embedding blob to `chunk_vec`; deletes any prior row first so the call is idempotent. */
  async saveEmbedding(db: Db, id: number, embedding: Uint8Array): Promise<void> {
    await db.tx(async (d) => {
      await d.run('DELETE FROM chunk_vec WHERE rowid = ?', [id]);
      await d.run('INSERT INTO chunk_vec(rowid, embedding) VALUES (?, ?)', [id, embedding]);
    });
  },

  /** Marks chunks as embedded. */
  async markEmbedded(db: Db, ids: readonly number[]): Promise<void> {
    await db.tx(async (d) => {
      for (let i = 0; i < ids.length; i += 500) {
        const batch = ids.slice(i, i + 500);
        await d.run(
          `UPDATE chunks SET embedded = 1 WHERE id IN (${batch.map(() => '?').join(',')})`,
          batch,
        );
      }
    });
  },
};
