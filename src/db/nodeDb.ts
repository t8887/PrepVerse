import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import type { Db, SqlParams } from './Db';
import { createDb } from './createDb';

/** A `Db` backed by better-sqlite3, with `close()`. For tests and Node scripts only. */
export interface NodeDb extends Db {
  close(): void;
}

/**
 * better-sqlite3 binds JS numbers as REAL; sqlite-vec needs integer rowids and expo-sqlite
 * binds whole numbers as INTEGER, so do the same here.
 */
function toBindable(v: string | number | null | Uint8Array): unknown {
  if (v instanceof Uint8Array) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (typeof v === 'number' && Number.isInteger(v)) return BigInt(v);
  return v;
}

function bind(params: SqlParams | undefined): unknown[] | [Record<string, unknown>] {
  if (!params) return [];
  if (Array.isArray(params)) return params.map(toBindable);
  const named: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    // expo-sqlite wants `$name` keys; better-sqlite3 wants the bare name.
    named[k.replace(/^[$:@]/, '')] = toBindable(v);
  }
  return [named];
}

/** Opens a database with sqlite-vec loaded, WAL and foreign keys on (migrations not run). */
export async function openNodeDb(file = ':memory:'): Promise<NodeDb> {
  const raw = new Database(file);
  sqliteVec.load(raw);
  raw.pragma('journal_mode = WAL');
  raw.pragma('foreign_keys = ON');
  const db = createDb({
    exec: async (sql) => {
      raw.exec(sql);
    },
    run: async (sql, params) => {
      const r = raw.prepare(sql).run(...bind(params));
      return { changes: r.changes, lastInsertRowId: Number(r.lastInsertRowid) };
    },
    all: async <T>(sql: string, params?: SqlParams) => raw.prepare(sql).all(...bind(params)) as T[],
    get: async <T>(sql: string, params?: SqlParams) =>
      (raw.prepare(sql).get(...bind(params)) as T | undefined) ?? null,
    transaction: async (task) => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  });
  return Object.assign(db, { close: () => raw.close() });
}
