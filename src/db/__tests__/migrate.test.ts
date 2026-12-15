import fs from 'fs';
import os from 'os';
import path from 'path';
import { MIGRATIONS, migrate, type Migration } from '../migrate';
import { openNodeDb } from '../nodeDb';

const TABLES = [
  'meta',
  'files',
  'sections',
  'chunks',
  'chunks_fts',
  'chunks_tri',
  'chunk_vec',
  'cards',
  'card_state',
  'review_log',
  'links',
  'progress',
  'bookmarks',
  'highlights',
  'ask_threads',
  'ask_messages',
  'gaps',
  'activity',
  'stories',
];

describe('engine', () => {
  it('has SQLite >= 3.34 (trigram), FTS5 and sqlite-vec', async () => {
    const db = await openNodeDb();
    const v = await db.get<{ v: string }>('SELECT sqlite_version() AS v');
    const [maj, min] = v!.v.split('.').map(Number);
    expect(maj! > 3 || (maj === 3 && min! >= 34)).toBe(true);
    const vec = await db.get<{ v: string }>('SELECT vec_version() AS v');
    expect(vec!.v).toMatch(/^v?\d+\.\d+/);
    db.close();
  });

  it('turns on foreign keys and WAL for file databases', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pv-db-')), 'a.db');
    const db = await openNodeDb(file);
    expect((await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))!.foreign_keys).toBe(1);
    expect((await db.get<{ journal_mode: string }>('PRAGMA journal_mode'))!.journal_mode).toBe(
      'wal',
    );
    db.close();
  });
});

describe('migrate', () => {
  it('creates every table from SPEC §5 and records the version', async () => {
    const db = await openNodeDb();
    const r = await migrate(db);
    expect(r).toEqual({ from: 0, to: MIGRATIONS.length });
    const rows = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'",
    );
    const names = new Set(rows.map((x) => x.name));
    for (const t of TABLES) expect(names.has(t)).toBe(true);
    const v = await db.get<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'schema_version'",
    );
    expect(v!.value).toBe(String(MIGRATIONS.length));
    db.close();
  });

  it('is idempotent: a second run changes nothing', async () => {
    const db = await openNodeDb();
    await migrate(db);
    await db.run("INSERT INTO meta(key, value) VALUES ('repo', 'x')");
    const again = await migrate(db);
    expect(again).toEqual({ from: MIGRATIONS.length, to: MIGRATIONS.length });
    expect(
      (await db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'repo'"))!.value,
    ).toBe('x');
    db.close();
  });

  it('enforces the CHECK constraints from the schema', async () => {
    const db = await openNodeDb();
    await migrate(db);
    await expect(
      db.run(
        "INSERT INTO chunks(path, kind, heading_path, anchor, start_line, end_line, text, embed_text) VALUES ('p','bogus','','',1,1,'','')",
      ),
    ).rejects.toThrow();
    db.close();
  });

  it('applies only pending migrations, in order, and rolls back a failing one', async () => {
    const db = await openNodeDb();
    const good: Migration[] = [
      {
        version: 1,
        name: 'one',
        sql: 'CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE a (x INTEGER);',
      },
      { version: 2, name: 'two', sql: 'CREATE TABLE b (x INTEGER);' },
    ];
    await migrate(db, good);
    const bad: Migration[] = [
      ...good,
      {
        version: 3,
        name: 'three',
        sql: 'CREATE TABLE c (x INTEGER); INSERT INTO nope VALUES (1);',
      },
    ];
    await expect(migrate(db, bad)).rejects.toThrow();
    const names = (
      await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    ).map((r) => r.name);
    expect(names).toContain('b');
    expect(names).not.toContain('c');
    expect(
      (await db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'"))!
        .value,
    ).toBe('2');
    db.close();
  });

  it('rejects out-of-order migration lists', async () => {
    const db = await openNodeDb();
    await expect(
      migrate(db, [
        { version: 2, name: 'b', sql: 'SELECT 1' },
        { version: 1, name: 'a', sql: 'SELECT 1' },
      ]),
    ).rejects.toThrow(/order/i);
    db.close();
  });
});
