import { reviewRepo } from '../review';
import { openMigratedDb } from '../../__tests__/testDb';

/** Insert a minimal file + card row. */
async function seedCard(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  id: string,
  path: string,
  domain: string,
) {
  await db.run(
    `INSERT OR IGNORE INTO files(path, blob_sha, folder, folder_no, domain, title,
       is_private, is_meta, word_count, indexed_at)
     VALUES (?, 'abc', ?, 1, ?, ?, 0, 0, 100, ?)`,
    [path, path.split('/')[0] ?? domain, domain, domain, new Date().toISOString()],
  );
  await db.run(
    `INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md,
       follow_ups, has_answer, is_private, active)
     VALUES (?, ?, 'q1', 1, 'QH', 'What?', 'Answer.', '[]', 1, 0, 1)`,
    [id, path],
  );
}

/** Insert a review_log row directly (bypasses scheduler for test simplicity). */
async function seedReview(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  cardId: string,
  rating: 1 | 2 | 3 | 4,
  daysAgo = 0,
) {
  const when = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  await db.run(
    `INSERT INTO review_log(card_id, rating, reviewed_at, log) VALUES (?, ?, ?, '{}')`,
    [cardId, rating, when],
  );
}

describe('reviewRepo.weakDomain', () => {
  it('returns null when there is no review history', async () => {
    const db = await openMigratedDb();
    expect(await reviewRepo.weakDomain(db)).toBeNull();
    db.close();
  });

  it('returns null when no domain has the minimum number of reviews', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1', 'NodeJS/index.md', 'NodeJS');
    // Only 2 reviews — below the default minReviews=3
    await seedReview(db, 'c1', 1);
    await seedReview(db, 'c1', 1);
    expect(await reviewRepo.weakDomain(db)).toBeNull();
    db.close();
  });

  it('returns the domain with the highest lapse rate', async () => {
    const db = await openMigratedDb();
    // NodeJS: 2 lapses out of 4 → 50%
    await seedCard(db, 'n1', 'NodeJS/index.md', 'NodeJS');
    await seedReview(db, 'n1', 1);
    await seedReview(db, 'n1', 1);
    await seedReview(db, 'n1', 3);
    await seedReview(db, 'n1', 3);
    // React: 1 lapse out of 4 → 25%
    await seedCard(db, 'r1', 'React/index.md', 'React');
    await seedReview(db, 'r1', 1);
    await seedReview(db, 'r1', 3);
    await seedReview(db, 'r1', 3);
    await seedReview(db, 'r1', 3);
    expect(await reviewRepo.weakDomain(db)).toBe('NodeJS');
    db.close();
  });

  it('ignores reviews older than the window', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1', 'NodeJS/index.md', 'NodeJS');
    // 3 lapses, all 15 days ago (outside the 14-day window)
    await seedReview(db, 'c1', 1, 15);
    await seedReview(db, 'c1', 1, 15);
    await seedReview(db, 'c1', 1, 15);
    expect(await reviewRepo.weakDomain(db)).toBeNull();
    db.close();
  });

  it('respects the custom days parameter', async () => {
    const db = await openMigratedDb();
    await seedCard(db, 'c1', 'NodeJS/index.md', 'NodeJS');
    // 3 lapses, 20 days ago — inside 30-day window, outside 14-day default
    await seedReview(db, 'c1', 1, 20);
    await seedReview(db, 'c1', 1, 20);
    await seedReview(db, 'c1', 1, 20);
    expect(await reviewRepo.weakDomain(db, 30)).toBe('NodeJS');
    expect(await reviewRepo.weakDomain(db, 14)).toBeNull();
    db.close();
  });
});
