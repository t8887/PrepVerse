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

  /** Id of the first embedded chunk for a path, or null if none. */
  async firstEmbeddedId(db: Db, path: string): Promise<number | null> {
    const r = await db.get<{ id: number }>(
      `SELECT c.id FROM chunks c
       JOIN chunk_vec cv ON cv.rowid = c.id
       WHERE c.path = ?
       ORDER BY c.id LIMIT 1`,
      [path],
    );
    return r?.id ?? null;
  },

  /** Retrieves the raw embedding blob for a chunk id, or null if not stored. */
  async getEmbeddingBlob(db: Db, id: number): Promise<Uint8Array | null> {
    const r = await db.get<{ embedding: Uint8Array | null }>(
      'SELECT embedding FROM chunk_vec WHERE rowid = ?',
      [id],
    );
    if (!r?.embedding) return null;
    return r.embedding instanceof Uint8Array ? r.embedding : new Uint8Array(r.embedding);
  },

  /**
   * Finds the top `limit` notes (excluding `excludePath`) most similar to the
   * given embedding. Returns [] when chunk_vec is empty or the query fails.
   */
  async nearbyNotes(
    db: Db,
    embedding: Uint8Array,
    excludePath: string,
    limit = 5,
  ): Promise<{ path: string; title: string }[]> {
    try {
      const knn = await db.all<{ id: number; distance: number }>(
        'SELECT rowid AS id, distance FROM chunk_vec WHERE embedding MATCH ? AND k = ?',
        [embedding, limit * 4],
      );
      if (knn.length === 0) return [];
      const idList = knn.map((r) => r.id);
      const distMap = new Map(knn.map((r) => [r.id, r.distance]));

      const rows = await db.all<{ id: number; path: string; title: string }>(
        `SELECT c.id, c.path, f.title
         FROM chunks c
         JOIN files f ON f.path = c.path
         WHERE c.id IN (${idList.map(() => '?').join(',')})
           AND c.path != ?
           AND c.is_private = 0`,
        [...idList, excludePath],
      );

      // Group by path, keep the nearest chunk distance per note.
      const best = new Map<string, { title: string; distance: number }>();
      for (const row of rows) {
        const d = distMap.get(row.id) ?? Infinity;
        const prev = best.get(row.path);
        if (!prev || d < prev.distance) best.set(row.path, { title: row.title, distance: d });
      }

      return [...best.entries()]
        .sort((a, b) => a[1].distance - b[1].distance)
        .slice(0, limit)
        .map(([path, { title }]) => ({ path, title }));
    } catch {
      return [];
    }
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

  /**
   * Returns the concatenated text of all chunks belonging to the section
   * identified by its anchor within a file. Falls back to the file's first
   * 10 chunks when the section is not found.
   */
  async textForSection(db: Db, path: string, anchor: string): Promise<string> {
    const rows = await db.all<{ text: string }>(
      `SELECT c.text FROM chunks c
       WHERE c.section_id = (SELECT id FROM sections WHERE path = ? AND anchor = ?)
       ORDER BY c.start_line`,
      [path, anchor],
    );
    if (rows.length > 0) return rows.map((r) => r.text).join('\n\n');
    // Fallback: first 10 chunks of the file
    const fallback = await db.all<{ text: string }>(
      `SELECT text FROM chunks WHERE path = ? ORDER BY start_line LIMIT 10`,
      [path],
    );
    return fallback.map((r) => r.text).join('\n\n');
  },
};
