import { openMigratedDb } from '../../db/__tests__/testDb';
import { chunksRepo } from '../../db/repositories';
import type { Db } from '../../db/Db';
import { retrieve } from '../retrieval';

const EMBED_DIM = 384;

/** Null embedder — skips the vec step (vec0 not available in nodeDb). */
const nullEmbedder = null;

/** Seeds one file and n chunks with the given text prefix. All chunks contain the word "javascript". */
async function seedFile(
  db: Db,
  path: string,
  n: number,
  opts: { isPrivate?: boolean; isMeta?: boolean; wordCount?: number } = {},
): Promise<void> {
  await db.run(
    `INSERT OR IGNORE INTO files(path, blob_sha, folder, folder_no, domain, title,
       is_private, is_meta, word_count, indexed_at)
     VALUES (?, 'sha', '01-JS', 1, 'js', ?, ?, ?, ?, '2026-01-01T00:00:00.000Z')`,
    [
      path,
      path,
      opts.isPrivate ? 1 : 0,
      opts.isMeta ? 1 : 0,
      opts.wordCount ?? 100,
    ],
  );
  const chunks = Array.from({ length: n }, (_, i) => ({
    kind: 'text' as const,
    headingPath: 'JavaScript > Event Loop',
    anchor: `h${i}`,
    startLine: i * 10 + 1,
    endLine: i * 10 + 9,
    text: `javascript event loop phase ${i} explains how node handles async callbacks`,
    embedText: `javascript event loop phase ${i}`,
    cardId: undefined,
  }));
  await chunksRepo.insertMany(db, path, chunks, {
    isPrivate: opts.isPrivate ?? false,
    isMeta: opts.isMeta ?? false,
  });
}

describe('retrieve', () => {
  it('excludes meta chunks', async () => {
    const db = await openMigratedDb();
    await seedFile(db, '00-Meta/meta.md', 2, { isMeta: true });
    await seedFile(db, '01-JS/normal.md', 2, { isMeta: false });

    const result = await retrieve(db, 'javascript event loop', nullEmbedder);

    const paths = result.notes.map((n) => n.path);
    expect(paths).not.toContain('00-Meta/meta.md');
    expect(paths.some((p) => p.includes('normal.md'))).toBe(true);
    db.close();
  });

  it('excludes private chunks when showPrivate is false', async () => {
    const db = await openMigratedDb();
    await seedFile(db, '12-Company/secret.md', 2, { isPrivate: true });
    await seedFile(db, '01-JS/public.md', 2, { isPrivate: false });

    const result = await retrieve(db, 'javascript event loop', nullEmbedder, {
      showPrivate: false,
    });

    const paths = result.notes.map((n) => n.path);
    expect(paths).not.toContain('12-Company/secret.md');
    db.close();
  });

  it('returns at most 2 notes from the same file', async () => {
    const db = await openMigratedDb();
    // 4 chunks in one file, all matching the query
    await seedFile(db, '01-JS/big.md', 4);

    const result = await retrieve(db, 'javascript event loop', nullEmbedder);

    const fromBig = result.notes.filter((n) => n.path === '01-JS/big.md');
    expect(fromBig.length).toBeLessThanOrEqual(2);
    db.close();
  });

  it('respects the token budget', async () => {
    const db = await openMigratedDb();
    // Each chunk has ~10 words; at TOKEN_FACTOR 1.35 that's ~13.5 tokens each.
    // Budget of 30 tokens admits at most 2 chunks.
    await seedFile(db, '01-JS/a.md', 1);
    await seedFile(db, '02-TS/b.md', 1);
    await seedFile(db, '03-Node/c.md', 1);

    const result = await retrieve(db, 'javascript event loop', nullEmbedder, {
      tokenBudget: 30,
    });

    expect(result.notes.length).toBeLessThanOrEqual(2);
    db.close();
  });
});
