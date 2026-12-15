import { recentSearchesRepo } from '../recentSearches';
import { openMigratedDb } from '../../__tests__/testDb';

describe('recentSearchesRepo', () => {
  it('saves a query and returns it', async () => {
    const db = await openMigratedDb();
    await recentSearchesRepo.save(db, 'closure');
    const rows = await recentSearchesRepo.list(db);
    expect(rows).toEqual(['closure']);
    db.close();
  });

  it('deduplicates: saving the same query again updates its timestamp', async () => {
    const db = await openMigratedDb();
    await recentSearchesRepo.save(db, 'event loop');
    await recentSearchesRepo.save(db, 'closure');
    await recentSearchesRepo.save(db, 'event loop'); // repeat
    const rows = await recentSearchesRepo.list(db);
    // event loop is now most recent, should appear once
    expect(rows[0]).toBe('event loop');
    expect(rows.filter((q) => q === 'event loop')).toHaveLength(1);
    db.close();
  });

  it('returns most recent first', async () => {
    const db = await openMigratedDb();
    await recentSearchesRepo.save(db, 'alpha');
    await recentSearchesRepo.save(db, 'beta');
    await recentSearchesRepo.save(db, 'gamma');
    const rows = await recentSearchesRepo.list(db);
    expect(rows[0]).toBe('gamma');
    db.close();
  });

  it('returns empty array when nothing has been saved', async () => {
    const db = await openMigratedDb();
    expect(await recentSearchesRepo.list(db)).toEqual([]);
    db.close();
  });

  it('caps at 10 entries, dropping the oldest', async () => {
    const db = await openMigratedDb();
    for (let i = 0; i < 12; i++) {
      await recentSearchesRepo.save(db, `query-${i}`);
    }
    const rows = await recentSearchesRepo.list(db);
    expect(rows).toHaveLength(10);
    // most recent (query-11) should be first
    expect(rows[0]).toBe('query-11');
    // oldest (query-0, query-1) should be gone
    expect(rows).not.toContain('query-0');
    expect(rows).not.toContain('query-1');
    db.close();
  });

  it('clear removes all entries', async () => {
    const db = await openMigratedDb();
    await recentSearchesRepo.save(db, 'one');
    await recentSearchesRepo.save(db, 'two');
    await recentSearchesRepo.clear(db);
    expect(await recentSearchesRepo.list(db)).toEqual([]);
    db.close();
  });
});
