import type { Db } from './Db';
import { init001 } from './migrations/001_init';
import { init002 } from './migrations/002_recent_searches';
import { init003 } from './migrations/003_inbox';
import { init004 } from './migrations/004_gamification';

/** One schema step; `sql` may hold several statements. */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

/** Every migration, in order. */
export const MIGRATIONS: Migration[] = [
  { version: 1, name: 'init', sql: init001 },
  { version: 2, name: 'recent_searches', sql: init002 },
  { version: 3, name: 'inbox', sql: init003 },
  { version: 4, name: 'gamification', sql: init004 },
];

async function currentVersion(db: Db): Promise<number> {
  const t = await db.get<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'",
  );
  if (!t) return 0;
  const v = await db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'");
  return v ? parseInt(v.value, 10) : 0;
}

/**
 * Applies pending migrations, each in its own transaction together with the version bump,
 * so a failing step changes nothing. Safe to call on every start.
 */
export async function migrate(
  db: Db,
  migrations: Migration[] = MIGRATIONS,
): Promise<{ from: number; to: number }> {
  for (let i = 1; i < migrations.length; i++) {
    if (migrations[i]!.version <= migrations[i - 1]!.version) {
      throw new Error('Migrations must be listed in ascending version order');
    }
  }
  const from = await currentVersion(db);
  let to = from;
  for (const m of migrations) {
    if (m.version <= from) continue;
    await db.tx(async (d) => {
      await d.exec(m.sql);
      await d.run(
        "INSERT INTO meta(key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [String(m.version)],
      );
    });
    to = m.version;
  }
  return { from, to };
}
