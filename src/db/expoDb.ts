import * as SQLite from 'expo-sqlite';
import type { Db, SqlParams } from './Db';
import { createDb } from './createDb';

/** The app's database plus a way to close it. */
export interface DbHandle extends Db {
  close(): Promise<void>;
}

/**
 * Opens `prepverse.db` on the device: loads sqlite-vec, then sets WAL and foreign keys
 * (both per connection). Migrations are run separately by `migrate`.
 */
export async function openExpoDb(name = 'prepverse.db'): Promise<DbHandle> {
  const raw = await SQLite.openDatabaseAsync(name);
  const vec = SQLite.bundledExtensions['sqlite-vec'];
  if (!vec)
    throw new Error('sqlite-vec is not bundled (enable withSQLiteVecExtension in app.json)');
  await raw.loadExtensionAsync(vec.libPath, vec.entryPoint);
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const db = createDb({
    exec: (sql) => raw.execAsync(sql),
    run: async (sql, params) => {
      const r = await raw.runAsync(sql, (params ?? []) as SQLite.SQLiteBindParams);
      return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
    },
    all: <T>(sql: string, params?: SqlParams) =>
      raw.getAllAsync<T>(sql, (params ?? []) as SQLite.SQLiteBindParams),
    get: <T>(sql: string, params?: SqlParams) =>
      raw.getFirstAsync<T>(sql, (params ?? []) as SQLite.SQLiteBindParams),
    transaction: (task) => raw.withTransactionAsync(task),
  });
  return Object.assign(db, { close: () => raw.closeAsync() });
}
