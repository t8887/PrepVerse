import { highlightsRepo } from '../highlights';
import { openMigratedDb } from '../../__tests__/testDb';

describe('highlightsRepo', () => {
  it('saves and retrieves a highlight', async () => {
    const db = await openMigratedDb();
    const id = await highlightsRepo.save(db, '01-NodeJS/index.md', 'event-loop', 'The event loop runs tasks one at a time.');
    const rows = await highlightsRepo.listForPath(db, '01-NodeJS/index.md');
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(id);
    expect(rows[0].quote).toBe('The event loop runs tasks one at a time.');
    expect(rows[0].anchor).toBe('event-loop');
    db.close();
  });

  it('listForPath returns in insertion order (oldest first)', async () => {
    const db = await openMigratedDb();
    await highlightsRepo.save(db, 'a.md', 'h1', 'First highlight');
    await highlightsRepo.save(db, 'a.md', 'h2', 'Second highlight');
    const rows = await highlightsRepo.listForPath(db, 'a.md');
    expect(rows[0].quote).toBe('First highlight');
    expect(rows[1].quote).toBe('Second highlight');
    db.close();
  });

  it('listForPath isolates by note path', async () => {
    const db = await openMigratedDb();
    await highlightsRepo.save(db, 'a.md', 'h1', 'in a');
    await highlightsRepo.save(db, 'b.md', 'h1', 'in b');
    expect(await highlightsRepo.listForPath(db, 'a.md')).toHaveLength(1);
    expect(await highlightsRepo.listForPath(db, 'b.md')).toHaveLength(1);
    db.close();
  });

  it('remove deletes by id and leaves others', async () => {
    const db = await openMigratedDb();
    const id1 = await highlightsRepo.save(db, 'a.md', 'h1', 'keep this');
    const id2 = await highlightsRepo.save(db, 'a.md', 'h2', 'remove this');
    await highlightsRepo.remove(db, id2);
    const rows = await highlightsRepo.listForPath(db, 'a.md');
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(id1);
    db.close();
  });

  it('note column defaults to null', async () => {
    const db = await openMigratedDb();
    await highlightsRepo.save(db, 'a.md', 'h1', 'quote');
    const rows = await highlightsRepo.listForPath(db, 'a.md');
    expect(rows[0].note).toBeNull();
    db.close();
  });
});
