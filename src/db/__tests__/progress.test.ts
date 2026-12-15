import { progressRepo } from '../repositories';
import { openMigratedDb } from './testDb';

describe('progressRepo', () => {
  it('is empty before a note is opened', async () => {
    const db = await openMigratedDb();
    expect(await progressRepo.get(db, 'a.md')).toBeNull();
    db.close();
  });

  it('touch records the open time without losing progress', async () => {
    const db = await openMigratedDb();
    await progressRepo.touch(db, 'a.md', '2026-12-15T10:00:00Z');
    expect(await progressRepo.get(db, 'a.md')).toEqual({
      path: 'a.md',
      last_opened_at: '2026-12-15T10:00:00Z',
      read_pct: 0,
      last_anchor: null,
    });
    await progressRepo.save(db, 'a.md', {
      readPct: 40,
      lastAnchor: 'part',
      at: '2026-12-15T10:05:00Z',
    });
    await progressRepo.touch(db, 'a.md', '2026-12-16T09:00:00Z');
    expect(await progressRepo.get(db, 'a.md')).toMatchObject({
      last_opened_at: '2026-12-16T09:00:00Z',
      read_pct: 40,
      last_anchor: 'part',
    });
    db.close();
  });

  it('keeps the furthest read percentage but the latest anchor', async () => {
    const db = await openMigratedDb();
    await progressRepo.save(db, 'a.md', { readPct: 80, lastAnchor: 'end', at: 't1' });
    await progressRepo.save(db, 'a.md', { readPct: 20, lastAnchor: 'start', at: 't2' });
    expect(await progressRepo.get(db, 'a.md')).toMatchObject({
      read_pct: 80,
      last_anchor: 'start',
      last_opened_at: 't2',
    });
    db.close();
  });

  it('lists the most recently opened notes first', async () => {
    const db = await openMigratedDb();
    await progressRepo.touch(db, 'a.md', '2026-12-10T00:00:00Z');
    await progressRepo.touch(db, 'b.md', '2026-12-12T00:00:00Z');
    await progressRepo.touch(db, 'c.md', '2026-12-11T00:00:00Z');
    expect((await progressRepo.recent(db, 2)).map((r) => r.path)).toEqual(['b.md', 'c.md']);
    db.close();
  });
});
