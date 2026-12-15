import { Mutex } from '../utils/mutex';
import type { Db, RunResult, SqlParams } from './Db';

/** What a platform adapter (expo-sqlite or better-sqlite3) must provide. */
export interface RawDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParams): Promise<RunResult>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  /** Runs `task` between BEGIN and COMMIT, rolling back if it throws. */
  transaction(task: () => Promise<void>): Promise<void>;
}

/**
 * Wraps a driver so one connection is shared safely: every statement and transaction goes
 * through a mutex, so a transaction never captures unrelated queries.
 */
export function createDb(raw: RawDriver): Db {
  const mutex = new Mutex();
  const inTx: Db = {
    exec: (sql) => raw.exec(sql),
    run: (sql, params) => raw.run(sql, params),
    all: (sql, params) => raw.all(sql, params),
    get: (sql, params) => raw.get(sql, params),
    tx: (fn) => fn(inTx),
  };
  return {
    exec: (sql) => mutex.run(() => raw.exec(sql)),
    run: (sql, params) => mutex.run(() => raw.run(sql, params)),
    all: (sql, params) => mutex.run(() => raw.all(sql, params)),
    get: (sql, params) => mutex.run(() => raw.get(sql, params)),
    tx: <T>(fn: (db: Db) => Promise<T>) =>
      mutex.run(async () => {
        let result: T;
        await raw.transaction(async () => {
          result = await fn(inTx);
        });
        return result!;
      }),
  };
}
