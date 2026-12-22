import { buildBackup } from '../export';
import { importBackup, parseBackup, eraseProgress } from '../import';
import { openMigratedDb } from '../../db/__tests__/testDb';

const SETTINGS = {
  theme: 'system' as const,
  showPrivate: true,
  autoSyncWifi: true,
  newCardsPerDay: 15,
  reminderTime: null,
  defaultGenerator: null,
  includeMeta: false,
  allowMobileDataDownloads: false,
  reminderEnabled: false,
  reminderHour: 20,
  reminderMinute: 30,
  reminderDays: [] as number[],
  gameSounds: false,
  gameHaptics: true,
  gameAnimations: true,
  dailyGoal: 30 as 30,
};

test('export → erase → import restores the same counts', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'abc')`);
  await db.run(`INSERT INTO progress(path, read_pct) VALUES ('a.md', 0.5)`);
  await db.run(`INSERT INTO activity(day, actions, xp) VALUES ('2026-12-22', 2, 6)`);

  const backup = await buildBackup(db, SETTINGS);
  const json = JSON.stringify(backup);

  await eraseProgress(db, 'RESET');
  const afterErase = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM progress');
  expect(afterErase?.n).toBe(0);

  const counts = await importBackup(db, parseBackup(json));
  expect(counts.progress).toBe(1);
  expect(counts.activity).toBe(1);

  const afterImport = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM progress');
  expect(afterImport?.n).toBe(1);
  await db.close();
});

test('importBackup replaces existing rows', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'abc')`);
  await db.run(`INSERT INTO progress(path, read_pct) VALUES ('old.md', 0.1)`);

  const backup = await buildBackup(db, SETTINGS);
  backup.progress = [{ path: 'new.md', last_opened_at: null, read_pct: 0.9, last_anchor: null }];

  await importBackup(db, backup);

  const rows = await db.all<{ path: string }>('SELECT path FROM progress');
  expect(rows.map((r) => r.path)).toEqual(['new.md']);
  await db.close();
});

test('card_state rows for nonexistent cards are still restored (inactive history)', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'abc')`);

  const backup = await buildBackup(db, SETTINGS);
  backup.cardStates = [{
    card_id: 'ghost-card-id', due: '2026-12-25T00:00:00Z',
    stability: 1.5, difficulty: 0.3, elapsed_days: 1, scheduled_days: 2,
    reps: 3, lapses: 0, state: 2, last_review: '2026-12-22T10:00:00Z',
  }];

  const counts = await importBackup(db, backup);
  expect(counts.cardStates).toBe(1);

  const row = await db.get<{ card_id: string }>('SELECT card_id FROM card_state');
  expect(row?.card_id).toBe('ghost-card-id');
  await db.close();
});

test('eraseProgress clears all progress tables', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'abc')`);
  await db.run(`INSERT INTO progress(path, read_pct) VALUES ('a.md', 1)`);
  await db.run(`INSERT INTO activity(day, actions, xp) VALUES ('2026-12-22', 1, 3)`);

  await eraseProgress(db, 'RESET');

  const p = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM progress');
  const a = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM activity');
  expect(p?.n).toBe(0);
  expect(a?.n).toBe(0);
  await db.close();
});

test('eraseProgress throws if confirmation is wrong', async () => {
  const db = await openMigratedDb();
  await expect(eraseProgress(db, 'reset')).rejects.toThrow('RESET');
  await db.close();
});

test('parseBackup throws on invalid JSON', () => {
  expect(() => parseBackup('not json')).toThrow();
});

test('parseBackup throws on missing version field', () => {
  expect(() => parseBackup(JSON.stringify({ contentCommit: 'x' }))).toThrow();
});
