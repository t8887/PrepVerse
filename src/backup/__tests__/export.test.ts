import { buildBackup, backupCounts } from '../export';
import { BackupSchema } from '../schema';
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

test('buildBackup produces a schema-valid object', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'abc123')`);
  const backup = await buildBackup(db, SETTINGS);
  expect(() => BackupSchema.parse(backup)).not.toThrow();
  await db.close();
});

test('buildBackup reflects synced_commit from meta', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'deadbeef')`);
  const backup = await buildBackup(db, SETTINGS);
  expect(backup.contentCommit).toBe('deadbeef');
  await db.close();
});

test('buildBackup includes inserted progress row', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'x')`);
  await db.run(`INSERT INTO progress(path, read_pct) VALUES ('foo.md', 0.75)`);
  const backup = await buildBackup(db, SETTINGS);
  expect(backup.progress).toHaveLength(1);
  expect(backup.progress[0]!.read_pct).toBe(0.75);
  await db.close();
});

test('buildBackup includes activity row', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'x')`);
  await db.run(`INSERT INTO activity(day, actions, xp) VALUES ('2026-12-22', 3, 9)`);
  const backup = await buildBackup(db, SETTINGS);
  expect(backup.activity).toHaveLength(1);
  expect(backup.activity[0]!.xp).toBe(9);
  await db.close();
});

test('backupCounts returns correct numbers', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'x')`);
  await db.run(`INSERT INTO progress(path, read_pct) VALUES ('a.md', 0.5)`);
  await db.run(`INSERT INTO activity(day, actions, xp) VALUES ('2026-12-22', 1, 3)`);
  const backup = await buildBackup(db, SETTINGS);
  const counts = backupCounts(backup);
  expect(counts.progress).toBe(1);
  expect(counts.activity).toBe(1);
  expect(counts.cardStates).toBe(0);
  await db.close();
});

test('buildBackup copies settings', async () => {
  const db = await openMigratedDb();
  await db.run(`INSERT INTO meta(key, value) VALUES ('synced_commit', 'x')`);
  const backup = await buildBackup(db, { ...SETTINGS, theme: 'dark', newCardsPerDay: 20 });
  expect(backup.settings.theme).toBe('dark');
  expect(backup.settings.newCardsPerDay).toBe(20);
  await db.close();
});
