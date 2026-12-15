import type { Db } from '../Db';

/** Key-value settings stored in the `meta` table (schema version, synced commit, ...). */
export const metaRepo = {
  /** Returns the value for `key`, or null when unset. */
  async get(db: Db, key: string): Promise<string | null> {
    const r = await db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return r ? r.value : null;
  },

  /** Inserts or overwrites `key`. */
  async set(db: Db, key: string, value: string): Promise<void> {
    await db.run(
      'INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  },

  /** Deletes `key` if present. */
  async remove(db: Db, key: string): Promise<void> {
    await db.run('DELETE FROM meta WHERE key = ?', [key]);
  },
};
