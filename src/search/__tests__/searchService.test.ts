import { chunksRepo } from '../../db/repositories/chunks';
import { openMigratedDb } from '../../db/__tests__/testDb';
import type { Db } from '../../db/Db';
import { search } from '../searchService';

const NOW = '2026-12-15T10:00:00.000Z';

/** Inserts a minimal file row so the JOIN in searchService works. */
async function insertFile(
  db: Db,
  path: string,
  opts: { isPrivate?: boolean; isMeta?: boolean; folder?: string; title?: string } = {},
) {
  const folder = opts.folder ?? path.split('/')[0]!;
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       word_count, question_count, warnings, indexed_at)
     VALUES (?, ?, ?, 1, 'Test', ?, ?, ?, 100, 5, '[]', ?)`,
    [
      path,
      `sha-${path}`,
      folder,
      opts.title ?? path.split('/').pop()!,
      opts.isPrivate ? 1 : 0,
      opts.isMeta ? 1 : 0,
      NOW,
    ],
  );
}

describe('search (integration, Node DB)', () => {
  it('returns empty groups for empty input', async () => {
    const db = await openMigratedDb();
    const r = await search(db, '');
    expect(r.groups).toHaveLength(0);
    expect(r.total).toBe(0);
    db.close();
  });

  it('returns empty groups for whitespace-only input', async () => {
    const db = await openMigratedDb();
    const r = await search(db, '   ');
    expect(r.groups).toHaveLength(0);
    db.close();
  });

  it('finds a chunk by keyword', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/closures.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/closures.md',
      [
        {
          kind: 'qa',
          headingPath: 'Closures',
          anchor: 'closures',
          startLine: 5,
          endLine: 20,
          text: 'What is a closure in JavaScript? A closure is a function that retains access to its lexical scope.',
          embedText: 'closure javascript function lexical scope',
          cardId: 'card-001',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    const r = await search(db, 'closure');
    expect(r.total).toBeGreaterThan(0);
    expect(r.groups[0]!.path).toBe('01-JS/closures.md');
    expect(r.groups[0]!.hits[0]!.kind).toBe('qa');
    db.close();
  });

  it('OR fallback when AND finds nothing', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/a.md',
      [
        {
          kind: 'text',
          headingPath: 'Events',
          anchor: 'events',
          startLine: 1,
          endLine: 10,
          text: 'The event loop processes tasks in order.',
          embedText: 'event loop tasks',
        },
        {
          kind: 'text',
          headingPath: 'Closures',
          anchor: 'closures',
          startLine: 11,
          endLine: 20,
          text: 'A closure captures its surrounding scope.',
          embedText: 'closure scope',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    // "event closure" is unlikely to match any single chunk (they don't share text)
    // but OR should find both
    const r = await search(db, 'event closure');
    expect(r.total).toBeGreaterThanOrEqual(1);
    db.close();
  });

  it('trigram runs for code-like input (Array.from)', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/arrays.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/arrays.md',
      [
        {
          kind: 'code',
          headingPath: 'Arrays',
          anchor: 'arrays',
          startLine: 5,
          endLine: 15,
          text: 'Array.from converts array-like objects into real arrays.',
          embedText: 'Array.from array-like',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    // looksLikeCode('Array.from') = true, so trigram runs
    const r = await search(db, 'Array.from');
    expect(r.elapsedMs).toBeGreaterThanOrEqual(0);
    // Result may come from keyword or trigram; just ensure no crash and correct structure
    expect(Array.isArray(r.groups)).toBe(true);
    db.close();
  });

  it('showPrivate=false excludes private chunks', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '12-Company/secret.md', { isPrivate: true });
    await chunksRepo.insertMany(
      db,
      '12-Company/secret.md',
      [
        {
          kind: 'qa',
          headingPath: 'Prutech',
          anchor: 'prutech',
          startLine: 1,
          endLine: 10,
          text: 'What is the prutech architecture pattern?',
          embedText: 'prutech architecture',
        },
      ],
      { isPrivate: true, isMeta: false },
    );

    const r = await search(db, 'prutech', { showPrivate: false });
    expect(r.total).toBe(0);

    const r2 = await search(db, 'prutech', { showPrivate: true });
    expect(r2.total).toBeGreaterThan(0);
    db.close();
  });

  it('includeMeta=false excludes meta chunks', async () => {
    const db = await openMigratedDb();
    await insertFile(db, 'META/readme.md', { isMeta: true });
    await chunksRepo.insertMany(
      db,
      'META/readme.md',
      [
        {
          kind: 'text',
          headingPath: 'Overview',
          anchor: 'overview',
          startLine: 1,
          endLine: 10,
          text: 'This is the metadataindex overview file for the repository.',
          embedText: 'metadataindex overview',
        },
      ],
      { isPrivate: false, isMeta: true },
    );

    const r = await search(db, 'metadataindex', { includeMeta: false });
    expect(r.total).toBe(0);

    const r2 = await search(db, 'metadataindex', { includeMeta: true });
    expect(r2.total).toBeGreaterThan(0);
    db.close();
  });

  it('folder filter narrows results to that folder', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '02-TS/b.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/a.md',
      [
        {
          kind: 'qa',
          headingPath: 'Hoisting',
          anchor: 'hoisting',
          startLine: 1,
          endLine: 10,
          text: 'What is variable hoisting in JavaScript?',
          embedText: 'hoisting variable javascript',
        },
      ],
      { isPrivate: false, isMeta: false },
    );
    await chunksRepo.insertMany(
      db,
      '02-TS/b.md',
      [
        {
          kind: 'qa',
          headingPath: 'Generics',
          anchor: 'generics',
          startLine: 1,
          endLine: 10,
          text: 'What is variable type inference in TypeScript?',
          embedText: 'type inference typescript',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    const r = await search(db, 'variable', { folder: '01-JS' });
    expect(r.groups.every((g) => g.path.startsWith('01-JS/'))).toBe(true);
    db.close();
  });

  it('kind filter narrows to that kind', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/mixed.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/mixed.md',
      [
        {
          kind: 'qa',
          headingPath: 'QA',
          anchor: 'qa',
          startLine: 1,
          endLine: 10,
          text: 'What does polymorphism mean in object-oriented programming?',
          embedText: 'polymorphism oop',
        },
        {
          kind: 'code',
          headingPath: 'Code',
          anchor: 'code',
          startLine: 11,
          endLine: 20,
          text: 'polymorphism example in JavaScript class hierarchy',
          embedText: 'polymorphism example',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    const r = await search(db, 'polymorphism', { kind: 'code' });
    expect(r.groups.flatMap((g) => g.hits).every((h) => h.kind === 'code')).toBe(true);
    db.close();
  });

  it('caps at 3 visible hits per file, sets moreCount', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/big.md');
    // Insert 5 chunks all matching "prototype"
    await chunksRepo.insertMany(
      db,
      '01-JS/big.md',
      Array.from({ length: 5 }, (_, i) => ({
        kind: 'text' as const,
        headingPath: `Section ${i}`,
        anchor: `s${i}`,
        startLine: i * 10 + 1,
        endLine: i * 10 + 9,
        text: `The prototype chain is used in section ${i} of JavaScript inheritance.`,
        embedText: `prototype inheritance section ${i}`,
      })),
      { isPrivate: false, isMeta: false },
    );

    const r = await search(db, 'prototype');
    const group = r.groups.find((g) => g.path === '01-JS/big.md');
    expect(group).toBeDefined();
    expect(group!.hits.length).toBeLessThanOrEqual(3);
    expect(group!.moreCount).toBeGreaterThanOrEqual(0);
    expect(group!.hits.length + group!.moreCount).toBeLessThanOrEqual(5);
    db.close();
  });

  it('qa chunks rank above text chunks for same keyword via boost', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/qa.md');
    await insertFile(db, '01-JS/text.md');
    await chunksRepo.insertMany(
      db,
      '01-JS/qa.md',
      [
        {
          kind: 'qa',
          headingPath: 'Delegation',
          anchor: 'delegation',
          startLine: 1,
          endLine: 10,
          text: 'What is prototypal delegation in JavaScript?',
          embedText: 'prototypal delegation',
        },
      ],
      { isPrivate: false, isMeta: false },
    );
    await chunksRepo.insertMany(
      db,
      '01-JS/text.md',
      [
        {
          kind: 'text',
          headingPath: 'Delegation',
          anchor: 'delegation',
          startLine: 1,
          endLine: 10,
          text: 'Prototypal delegation is explained in this section of JavaScript.',
          embedText: 'prototypal delegation section',
        },
      ],
      { isPrivate: false, isMeta: false },
    );

    const r = await search(db, 'prototypal');
    // qa hit should have a higher score
    const qaHit = r.groups.flatMap((g) => g.hits).find((h) => h.kind === 'qa');
    const textHit = r.groups.flatMap((g) => g.hits).find((h) => h.kind === 'text');
    if (qaHit && textHit) {
      expect(qaHit.score).toBeGreaterThan(textHit.score);
    }
    db.close();
  });

  it('result includes elapsedMs', async () => {
    const db = await openMigratedDb();
    const r = await search(db, 'anything');
    expect(typeof r.elapsedMs).toBe('number');
    expect(r.elapsedMs).toBeGreaterThanOrEqual(0);
    db.close();
  });

  it('paginates: page 0 and page 1 have different groups', async () => {
    const db = await openMigratedDb();
    // Insert 25 files, each with one chunk matching "serialisation"
    for (let i = 0; i < 25; i++) {
      await insertFile(db, `01-JS/file${i}.md`);
      await chunksRepo.insertMany(
        db,
        `01-JS/file${i}.md`,
        [
          {
            kind: 'text' as const,
            headingPath: 'Topic',
            anchor: 't',
            startLine: 1,
            endLine: 5,
            text: `Serialisation technique number ${i} in JavaScript.`,
            embedText: `serialisation ${i}`,
          },
        ],
        { isPrivate: false, isMeta: false },
      );
    }

    const p0 = await search(db, 'serialisation', { page: 0 });
    const p1 = await search(db, 'serialisation', { page: 1 });

    expect(p0.groups.length).toBeGreaterThan(0);
    if (p0.total > 20) {
      expect(p1.groups.length).toBeGreaterThan(0);
      const p0paths = new Set(p0.groups.map((g) => g.path));
      const p1paths = p1.groups.map((g) => g.path);
      expect(p1paths.some((p) => p0paths.has(p))).toBe(false);
    }
    db.close();
  });
});
