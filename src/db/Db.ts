/** Values SQLite can bind. Named parameter keys include their prefix (`$name`). */
export type SqlParams =
  (string | number | null | Uint8Array)[] | Record<string, string | number | null | Uint8Array>;

/** Outcome of a write statement. */
export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * The only database surface the app uses. `tx` runs `fn` in one transaction; inside it use
 * the `Db` passed to `fn`, never the outer one (that would wait on its own lock). A nested
 * `tx` joins the open transaction.
 */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParams): Promise<RunResult>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}
