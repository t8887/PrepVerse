import { inboxRepo } from '../inbox';
import type { InboxRow } from '../inbox';
import { openMigratedDb } from '../../__tests__/testDb';

describe('inboxRepo.add / list', () => {
  it('stores an item and returns it', async () => {
    const db = await openMigratedDb();
    await inboxRepo.add(db, 'Hello world', 'My subject');
    const rows = await inboxRepo.list(db);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.text).toBe('Hello world');
    expect(rows[0]!.subject).toBe('My subject');
    db.close();
  });

  it('defaults subject to empty string', async () => {
    const db = await openMigratedDb();
    await inboxRepo.add(db, 'No subject', '');
    const rows = await inboxRepo.list(db);
    expect(rows[0]!.subject).toBe('');
    db.close();
  });

  it('returns items newest first', async () => {
    const db = await openMigratedDb();
    await inboxRepo.add(db, 'first', '');
    await inboxRepo.add(db, 'second', '');
    const rows = await inboxRepo.list(db);
    expect(rows[0]!.text).toBe('second');
    expect(rows[1]!.text).toBe('first');
    db.close();
  });

  it('sets created_at as a unix timestamp', async () => {
    const db = await openMigratedDb();
    const before = Math.floor(Date.now() / 1000) - 2;
    await inboxRepo.add(db, 'ts test', '');
    const after = Math.floor(Date.now() / 1000) + 2;
    const rows = await inboxRepo.list(db);
    expect(rows[0]!.created_at).toBeGreaterThanOrEqual(before);
    expect(rows[0]!.created_at).toBeLessThanOrEqual(after);
    db.close();
  });
});

describe('inboxRepo.remove', () => {
  it('removes an item by id', async () => {
    const db = await openMigratedDb();
    await inboxRepo.add(db, 'keep', '');
    await inboxRepo.add(db, 'delete me', '');
    const before = await inboxRepo.list(db);
    const target = before.find((r) => r.text === 'delete me')!;
    await inboxRepo.remove(db, target.id);
    const after = await inboxRepo.list(db);
    expect(after.map((r) => r.text)).toEqual(['keep']);
    db.close();
  });

  it('is a no-op for a non-existent id', async () => {
    const db = await openMigratedDb();
    await expect(inboxRepo.remove(db, 9999)).resolves.toBeUndefined();
    db.close();
  });
});

describe('inboxRepo.exportMarkdown', () => {
  it('returns empty placeholder for no items', () => {
    const md = inboxRepo.exportMarkdown([]);
    expect(md).toContain('*(empty)*');
  });

  it('includes heading and text for each item', () => {
    const items: InboxRow[] = [
      { id: 1, text: 'Some link content', subject: 'Page title', created_at: 1700000000 },
    ];
    const md = inboxRepo.exportMarkdown(items);
    expect(md).toContain('## Page title');
    expect(md).toContain('Some link content');
    expect(md).toContain('---');
  });

  it('omits heading line when subject is empty', () => {
    const items: InboxRow[] = [
      { id: 1, text: 'Just text', subject: '', created_at: 1700000000 },
    ];
    const md = inboxRepo.exportMarkdown(items);
    expect(md).not.toContain('## ');
    expect(md).toContain('Just text');
  });

  it('formats created_at as ISO date', () => {
    const items: InboxRow[] = [
      { id: 1, text: 'x', subject: '', created_at: 1700000000 },
    ];
    const md = inboxRepo.exportMarkdown(items);
    // 1700000000 → 2023-11-14T22:13:20Z
    expect(md).toContain('2023-11-14');
  });
});
