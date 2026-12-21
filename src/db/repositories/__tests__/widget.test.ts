import { widgetRepo } from '../widget';
import { openMigratedDb } from '../../__tests__/testDb';

const NOW = new Date().toISOString();
const PAST = new Date(Date.now() - 86_400_000).toISOString(); // yesterday
const FUTURE = new Date(Date.now() + 86_400_000).toISOString(); // tomorrow

async function insertFile(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  path: string,
  isPrivate = 0,
) {
  const folder = path.split('/')[0]!;
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       word_count, indexed_at)
     VALUES (?, ?, ?, 1, 'JS', ?, ?, 0, 100, ?)`,
    [path, 'sha-' + path, folder, path, isPrivate, NOW],
  );
}

async function insertCard(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  id: string,
  path: string,
  isPrivate = 0,
) {
  await db.run(
    `INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md,
       follow_ups, has_answer, is_private, active)
     VALUES (?, ?, 'q1', 1, 'QH', 'Q?', 'A.', '[]', 1, ?, 1)`,
    [id, path, isPrivate],
  );
}

async function insertCardState(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  cardId: string,
  due: string,
) {
  await db.run(
    `INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days,
       scheduled_days, reps, lapses, state, last_review)
     VALUES (?, ?, 10.0, 5.0, 1, 7, 2, 0, 2, ?)`,
    [cardId, due, NOW],
  );
}

describe('widgetRepo.nextDuePublicCard', () => {
  it('returns null when no cards are due', async () => {
    const db = await openMigratedDb();
    expect(await widgetRepo.nextDuePublicCard(db)).toBeNull();
    db.close();
  });

  it('returns the most overdue public card', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCardState(db, 'c1', PAST);
    const result = await widgetRepo.nextDuePublicCard(db);
    expect(result).not.toBeNull();
    expect(result!.id).toBe('c1');
    db.close();
  });

  it('returns null when due date is in the future', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCardState(db, 'c1', FUTURE);
    expect(await widgetRepo.nextDuePublicCard(db)).toBeNull();
    db.close();
  });

  it('excludes cards from private files', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/secret.md', 1);
    await insertCard(db, 'c1', '12-Company/secret.md');
    await insertCardState(db, 'c1', PAST);
    expect(await widgetRepo.nextDuePublicCard(db)).toBeNull();
    db.close();
  });

  it('excludes private cards even when file is public', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md', 0);
    await insertCard(db, 'c1', '01-JS/a.md', 1); // card is private
    await insertCardState(db, 'c1', PAST);
    expect(await widgetRepo.nextDuePublicCard(db)).toBeNull();
    db.close();
  });

  it('returns the earliest due card among multiple', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertCard(db, 'c-older', '01-JS/a.md');
    await insertCard(db, 'c-newer', '01-JS/a.md');
    await insertCardState(db, 'c-older', new Date(Date.now() - 2 * 86_400_000).toISOString());
    await insertCardState(db, 'c-newer', PAST);
    const result = await widgetRepo.nextDuePublicCard(db);
    expect(result!.id).toBe('c-older');
    db.close();
  });

  it('excludes cards with no card_state row', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertCard(db, 'c-new', '01-JS/a.md'); // no card_state
    expect(await widgetRepo.nextDuePublicCard(db)).toBeNull();
    db.close();
  });
});
