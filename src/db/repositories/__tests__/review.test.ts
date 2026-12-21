import type { Grade } from 'ts-fsrs';
import { createEmptyCard, scheduler } from '../../../review/scheduler';
import { reviewRepo } from '../review';
import { openMigratedDb } from '../../__tests__/testDb';

const G = { Again: 1, Hard: 2, Good: 3, Easy: 4 } as const satisfies Record<string, Grade>;

/** Insert a minimal file + card row for testing. */
async function seedCard(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  id: string,
  path = '01-NodeJS/index.md',
  isPrivate = 0,
) {
  await db.run(
    `INSERT OR IGNORE INTO files(path, blob_sha, folder, folder_no, domain, title,
       is_private, is_meta, word_count, indexed_at)
     VALUES (?, 'abc', '01-NodeJS', 1, 'NodeJS', 'NodeJS', ?, 0, 100, ?)`,
    [path, isPrivate, new Date().toISOString()],
  );
  await db.run(
    `INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md,
       follow_ups, has_answer, is_private, active)
     VALUES (?, ?, 'q1', 1, 'QH', 'What is X?', 'X is Y.', '[]', 1, ?, 1)`,
    [id, path, isPrivate],
  );
}

describe('reviewRepo.forQueue', () => {
  it('returns active cards with null due for never-reviewed cards', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const rows = await reviewRepo.forQueue(db);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('c1');
    expect(rows[0].due).toBeNull();
    expect(rows[0].state).toBeNull();
    db.close();
  });

  it('returns due and state from card_state after a rating', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const record = scheduler.next(createEmptyCard(now), now, G.Good);
    await reviewRepo.save(db, 'c1', record);
    const rows = await reviewRepo.forQueue(db);
    expect(rows[0].due).not.toBeNull();
    expect(rows[0].state).not.toBeNull();
    db.close();
  });

  it('excludes inactive cards', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    await db.run('UPDATE cards SET active = 0 WHERE id = ?', ['c1']);
    const rows = await reviewRepo.forQueue(db);
    expect(rows).toHaveLength(0);
    db.close();
  });
});

describe('reviewRepo.save and undo', () => {
  it('upserts card_state and inserts a review_log row', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const record = scheduler.next(createEmptyCard(now), now, G.Good);
    const logId = await reviewRepo.save(db, 'c1', record);
    expect(typeof logId).toBe('number');
    const state = await reviewRepo.getState(db, 'c1');
    expect(state).not.toBeNull();
    expect(state!.reps).toBe(1);
    db.close();
  });

  it('undo removes the log row and deletes card_state for a first-ever review', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const record = scheduler.next(createEmptyCard(now), now, G.Good);
    const logId = await reviewRepo.save(db, 'c1', record);
    await reviewRepo.undo(db, 'c1', logId, null);
    expect(await reviewRepo.getState(db, 'c1')).toBeNull();
    const logs = await db.all<{ id: number }>('SELECT id FROM review_log WHERE card_id = ?', ['c1']);
    expect(logs).toHaveLength(0);
    db.close();
  });

  it('undo restores previous card_state for a re-review', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const r1 = scheduler.next(createEmptyCard(now), now, G.Good);
    await reviewRepo.save(db, 'c1', r1);
    const prevState = await reviewRepo.getState(db, 'c1');
    const r2 = scheduler.next(r1.card, now, G.Easy);
    const logId2 = await reviewRepo.save(db, 'c1', r2);
    await reviewRepo.undo(db, 'c1', logId2, prevState!);
    const restored = await reviewRepo.getState(db, 'c1');
    expect(restored!.reps).toBe(prevState!.reps);
    expect(restored!.stability).toBeCloseTo(prevState!.stability);
    db.close();
  });
});

describe('reviewRepo.countToday', () => {
  it('returns zero when nothing rated today', async () => {
    const db = await openMigratedDb();
    const counts = await reviewRepo.countToday(db, '2026-12-22');
    expect(counts.total).toBe(0);
    expect(counts.newCards).toBe(0);
    db.close();
  });

  it('counts one entry after a first rating', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const record = scheduler.next(createEmptyCard(now), now, G.Good);
    await reviewRepo.save(db, 'c1', record);
    const today = now.toISOString().slice(0, 10);
    const counts = await reviewRepo.countToday(db, today);
    expect(counts.total).toBe(1);
    db.close();
  });
});

describe('reviewRepo.nextDue', () => {
  it('returns null when no cards have a card_state', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    expect(await reviewRepo.nextDue(db, new Date())).toBeNull();
    db.close();
  });

  it('returns future due date after a rating', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1');
    const now = new Date();
    const record = scheduler.next(createEmptyCard(now), now, G.Good);
    await reviewRepo.save(db, 'c1', record);
    const result = await reviewRepo.nextDue(db, now);
    expect(result).not.toBeNull();
    expect(new Date(result!).getTime()).toBeGreaterThan(now.getTime());
    db.close();
  });
});
