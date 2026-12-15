import { bookmarksRepo } from '../bookmarks';
import { openMigratedDb } from '../../__tests__/testDb';

describe('bookmarksRepo', () => {
  it('saves and retrieves a bookmark', async () => {
    const db = await openMigratedDb();
    const id = await bookmarksRepo.save(db, '01-NodeJS/index.md', 'event-loop', 'NodeJS');
    const rows = await bookmarksRepo.listForPath(db, '01-NodeJS/index.md');
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(id);
    expect(rows[0].anchor).toBe('event-loop');
    expect(rows[0].label).toBe('NodeJS');
    db.close();
  });

  it('save without label stores null', async () => {
    const db = await openMigratedDb();
    await bookmarksRepo.save(db, '01-NodeJS/index.md', 'intro');
    const rows = await bookmarksRepo.listForPath(db, '01-NodeJS/index.md');
    expect(rows[0].label).toBeNull();
    db.close();
  });

  it('listForPath returns newest first', async () => {
    const db = await openMigratedDb();
    await bookmarksRepo.save(db, 'a.md', 'anchor-1');
    await bookmarksRepo.save(db, 'a.md', 'anchor-2');
    const rows = await bookmarksRepo.listForPath(db, 'a.md');
    expect(rows[0].anchor).toBe('anchor-2');
    expect(rows[1].anchor).toBe('anchor-1');
    db.close();
  });

  it('listForPath isolates by note path', async () => {
    const db = await openMigratedDb();
    await bookmarksRepo.save(db, 'a.md', 'sec-1');
    await bookmarksRepo.save(db, 'b.md', 'sec-2');
    expect(await bookmarksRepo.listForPath(db, 'a.md')).toHaveLength(1);
    expect(await bookmarksRepo.listForPath(db, 'b.md')).toHaveLength(1);
    db.close();
  });

  it('list returns all bookmarks across notes, newest first', async () => {
    const db = await openMigratedDb();
    await bookmarksRepo.save(db, 'a.md', 'h1');
    await bookmarksRepo.save(db, 'b.md', 'h2');
    const all = await bookmarksRepo.list(db);
    expect(all).toHaveLength(2);
    expect(all[0].anchor).toBe('h2');
    db.close();
  });

  it('remove deletes by id', async () => {
    const db = await openMigratedDb();
    const id = await bookmarksRepo.save(db, 'a.md', 'h1');
    await bookmarksRepo.remove(db, id);
    expect(await bookmarksRepo.listForPath(db, 'a.md')).toHaveLength(0);
    db.close();
  });
});
