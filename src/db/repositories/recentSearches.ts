import type { Db } from '../Db';

const MAX_RECENT = 10;

/** CRUD for the recent_searches table (§8.5). */
export const recentSearchesRepo = {
  /** Upsert a query (DELETE + INSERT to get a new id) and prune to 10 most recent. */
  async save(db: Db, query: string): Promise<void> {
    await db.tx(async (d) => {
      await d.run(`DELETE FROM recent_searches WHERE query = ?`, [query]);
      await d.run(
        `INSERT INTO recent_searches(query, searched_at) VALUES (?, strftime('%Y-%m-%dT%H:%M:%f', 'now'))`,
        [query],
      );
      // Keep only the MAX_RECENT most recent rows (highest ids)
      await d.run(
        `DELETE FROM recent_searches WHERE id NOT IN (
           SELECT id FROM recent_searches ORDER BY id DESC LIMIT ?
         )`,
        [MAX_RECENT],
      );
    });
  },

  /** Returns up to 10 queries, most recent first (highest id first). */
  async list(db: Db): Promise<string[]> {
    const rows = await db.all<{ query: string }>(
      `SELECT query FROM recent_searches ORDER BY id DESC LIMIT ?`,
      [MAX_RECENT],
    );
    return rows.map((r) => r.query);
  },

  /** Deletes all recent search history. */
  async clear(db: Db): Promise<void> {
    await db.run(`DELETE FROM recent_searches`);
  },
};
