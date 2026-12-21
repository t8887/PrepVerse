import { packRepo } from '../pack';
import { openMigratedDb } from '../../__tests__/testDb';

const NOW = '2026-12-22T10:00:00.000Z';
const DUE_SOON = '2026-12-23T10:00:00.000Z';
const DUE_LATER = '2026-12-30T10:00:00.000Z';

async function insertFile(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  path: string,
  domain: string,
  isPrivate = 0,
  title = '',
) {
  const folder = path.split('/')[0]!;
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       word_count, indexed_at)
     VALUES (?, ?, ?, 1, ?, ?, ?, 0, 100, ?)`,
    [path, 'sha-' + path, folder, domain, title || path, isPrivate, NOW],
  );
}

async function insertCard(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  id: string,
  path: string,
) {
  await db.run(
    `INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md,
       follow_ups, has_answer, is_private, active)
     VALUES (?, ?, 'q1', 1, 'QH', 'Q?', 'A.', '[]', 1, 0, 1)`,
    [id, path],
  );
}

async function insertCardState(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  cardId: string,
  due: string,
  lapses: number,
) {
  await db.run(
    `INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days,
       scheduled_days, reps, lapses, state, last_review)
     VALUES (?, ?, 10.0, 5.0, 1, 7, 2, ?, 2, ?)`,
    [cardId, due, lapses, NOW],
  );
}

async function insertLink(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  fromPath: string,
  toPath: string,
) {
  await db.run(
    `INSERT OR IGNORE INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, NULL, 'related')`,
    [fromPath, toPath],
  );
}

describe('packRepo.forFile', () => {
  it('returns file title', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'Company', 1, 'Google Interview');
    const pack = await packRepo.forFile(db, '12-Company/google.md');
    expect(pack.fileTitle).toBe('Google Interview');
    db.close();
  });

  it('returns cards from the file, due first then new', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'Company', 1);
    await insertCard(db, 'c-new', '12-Company/google.md');
    await insertCard(db, 'c-due-soon', '12-Company/google.md');
    await insertCard(db, 'c-due-later', '12-Company/google.md');
    // c-new has no card_state (never reviewed)
    await insertCardState(db, 'c-due-soon', DUE_SOON, 0);
    await insertCardState(db, 'c-due-later', DUE_LATER, 0);

    const pack = await packRepo.forFile(db, '12-Company/google.md');
    const fileCards = pack.cards.filter((c) => c.source === 'file');
    expect(fileCards).toHaveLength(3);
    // due soon first, due later second, new last
    expect(fileCards[0]!.id).toBe('c-due-soon');
    expect(fileCards[1]!.id).toBe('c-due-later');
    expect(fileCards[2]!.id).toBe('c-new');
    db.close();
  });

  it('returns linked notes (non-private only)', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'Company', 1);
    await insertFile(db, '01-JS/closures.md', 'JavaScript', 0, 'Closures');
    await insertFile(db, '12-Company/secret.md', 'Company', 1, 'Secret');
    await insertLink(db, '12-Company/google.md', '01-JS/closures.md');
    await insertLink(db, '12-Company/google.md', '12-Company/secret.md');

    const pack = await packRepo.forFile(db, '12-Company/google.md');
    expect(pack.linkedNotes).toHaveLength(1);
    expect(pack.linkedNotes[0]!.path).toBe('01-JS/closures.md');
    expect(pack.linkedNotes[0]!.title).toBe('Closures');
    db.close();
  });

  it('includes up to 10 weak cards from same domain, excluding file cards', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'JavaScript', 1);
    await insertFile(db, '01-JS/a.md', 'JavaScript', 0);
    await insertCard(db, 'cg', '12-Company/google.md'); // file card, excluded from weak
    // insert 11 weak cards
    for (let i = 0; i < 11; i++) {
      await insertCard(db, `w${i}`, '01-JS/a.md');
      await insertCardState(db, `w${i}`, DUE_SOON, 10 - i); // lapses 10, 9, ..., 0
    }

    const pack = await packRepo.forFile(db, '12-Company/google.md');
    const weakCards = pack.cards.filter((c) => c.source === 'weak');
    expect(weakCards).toHaveLength(10);
    // sorted by most lapses first
    expect(weakCards[0]!.lapses).toBe(10);
    expect(weakCards[9]!.lapses).toBe(1);
    db.close();
  });

  it('deduplicates cards that appear in both file and weak pool', async () => {
    // A file card should not also appear as a weak card even if its domain matches
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'JavaScript', 1);
    await insertCard(db, 'cg', '12-Company/google.md');
    await insertCardState(db, 'cg', DUE_SOON, 99); // very high lapses — would be in weak pool if not filtered

    const pack = await packRepo.forFile(db, '12-Company/google.md');
    const ids = pack.cards.map((c) => c.id);
    const unique = new Set(ids);
    expect(ids.length).toBe(unique.size);
    db.close();
  });

  it('returns empty arrays when file has no cards and no links', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/google.md', 'Company', 1);
    const pack = await packRepo.forFile(db, '12-Company/google.md');
    expect(pack.cards).toEqual([]);
    expect(pack.linkedNotes).toEqual([]);
    db.close();
  });
});
