import { activityRepo } from '../activity';
import { openMigratedDb } from '../../__tests__/testDb';

describe('activityRepo.record', () => {
  it('creates a row on first record', async () => {
    const db = await openMigratedDb();
    await activityRepo.record(db, '2026-12-22', 3);
    const days = await activityRepo.activeDays(db);
    expect(days).toEqual(['2026-12-22']);
    db.close();
  });

  it('increments actions and xp on subsequent records', async () => {
    const db = await openMigratedDb();
    await activityRepo.record(db, '2026-12-22', 3);
    await activityRepo.record(db, '2026-12-22', 1);
    const map = await activityRepo.heatmap(db, 52);
    expect(map['2026-12-22']!.actions).toBe(2);
    expect(map['2026-12-22']!.xp).toBe(4);
    db.close();
  });

  it('records separate days independently', async () => {
    const db = await openMigratedDb();
    await activityRepo.record(db, '2026-12-21', 5);
    await activityRepo.record(db, '2026-12-22', 3);
    const days = await activityRepo.activeDays(db);
    expect(days).toEqual(['2026-12-21', '2026-12-22']);
    db.close();
  });
});

describe('activityRepo.totalXP', () => {
  it('returns 0 when no activity', async () => {
    const db = await openMigratedDb();
    expect(await activityRepo.totalXP(db)).toBe(0);
    db.close();
  });

  it('sums XP across all days', async () => {
    const db = await openMigratedDb();
    await activityRepo.record(db, '2026-12-21', 5);
    await activityRepo.record(db, '2026-12-22', 3);
    await activityRepo.record(db, '2026-12-22', 1);
    expect(await activityRepo.totalXP(db)).toBe(9);
    db.close();
  });
});

describe('activityRepo.heatmap', () => {
  it('returns only days within the cutoff window', async () => {
    const db = await openMigratedDb();
    await activityRepo.record(db, '2000-01-01', 1); // ancient, outside any window
    await activityRepo.record(db, '2026-12-22', 3);
    const map = await activityRepo.heatmap(db, 26);
    expect('2000-01-01' in map).toBe(false);
    expect('2026-12-22' in map).toBe(true);
    db.close();
  });
});

describe('activityRepo.dueCount', () => {
  it('returns 0 when no card_state rows', async () => {
    const db = await openMigratedDb();
    const count = await activityRepo.dueCount(db, new Date());
    expect(count).toBe(0);
    db.close();
  });
});
