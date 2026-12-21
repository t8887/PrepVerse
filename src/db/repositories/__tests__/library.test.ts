import { progressRepo } from '../progress';
import { libraryRepo } from '../library';
import { openMigratedDb } from '../../__tests__/testDb';

const NOW = '2026-12-15T10:00:00.000Z';

/** Minimal file upsert without needing a full ParsedFile. */
async function insertFile(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  patch: {
    path: string;
    folder: string;
    folderNo: number | null;
    domain: string;
    isPrivate?: boolean;
    isMeta?: boolean;
    status?: string | null;
    wordCount?: number;
    questionCount?: number;
  },
) {
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       status, level, next_review, frontmatter, word_count, question_count,
       render_path, warnings, indexed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, NULL, '[]', ?)`,
    [
      patch.path,
      'sha-' + patch.path,
      patch.folder,
      patch.folderNo,
      patch.domain,
      patch.path.split('/').pop() ?? patch.path,
      patch.isPrivate ? 1 : 0,
      patch.isMeta ? 1 : 0,
      patch.status ?? null,
      patch.wordCount ?? 100,
      patch.questionCount ?? 5,
      NOW,
    ],
  );
}

describe('libraryRepo.folders', () => {
  it('groups by folder and sums counts', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript', wordCount: 1000, questionCount: 10 });
    await insertFile(db, { path: '01-JS/b.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript', wordCount: 500, questionCount: 3 });
    await insertFile(db, { path: '02-TS/a.md', folder: '02-TS', folderNo: 2, domain: 'TypeScript', wordCount: 200, questionCount: 7 });

    const folders = await libraryRepo.folders(db, true);
    expect(folders).toHaveLength(2);
    const js = folders.find((f) => f.folder === '01-JS')!;
    expect(js.file_count).toBe(2);
    expect(js.word_count).toBe(1500);
    expect(js.question_count).toBe(13);
    expect(js.folder_no).toBe(1);
    expect(js.domain).toBe('JavaScript');
    db.close();
  });

  it('sorts non-meta folders by folder_no, meta last', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: 'META/readme.md', folder: 'META', folderNo: null, domain: 'Meta', isMeta: true });
    await insertFile(db, { path: '03-Node/a.md', folder: '03-Node', folderNo: 3, domain: 'Node.js' });
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });

    const folders = await libraryRepo.folders(db, true);
    expect(folders.map((f) => f.folder)).toEqual(['01-JS', '03-Node', 'META']);
    expect(folders[2]!.is_meta).toBe(1);
    db.close();
  });

  it('excludes private folders when showPrivate=false', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertFile(db, { path: '12-Company/a.md', folder: '12-Company', folderNo: 12, domain: 'Company', isPrivate: true });

    const folders = await libraryRepo.folders(db, false);
    expect(folders.map((f) => f.folder)).toEqual(['01-JS']);
    db.close();
  });

  it('marks a folder private when any file is private', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '12-Company/a.md', folder: '12-Company', folderNo: 12, domain: 'Company', isPrivate: true });
    await insertFile(db, { path: '12-Company/b.md', folder: '12-Company', folderNo: 12, domain: 'Company', isPrivate: false });

    const folders = await libraryRepo.folders(db, true);
    expect(folders).toHaveLength(1);
    expect(folders[0]!.is_private).toBe(1);
    db.close();
  });

  it('returns empty array when no files', async () => {
    const db = await openMigratedDb();
    expect(await libraryRepo.folders(db, true)).toEqual([]);
    db.close();
  });
});

describe('libraryRepo.filesForFolder', () => {
  it('returns files in a folder with default read_pct=0', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript', questionCount: 5, wordCount: 1000 });
    await insertFile(db, { path: '01-JS/b.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript', questionCount: 3, wordCount: 500 });

    const files = await libraryRepo.filesForFolder(db, '01-JS', true);
    expect(files).toHaveLength(2);
    expect(files.every((f) => f.read_pct === 0)).toBe(true);
    expect(files.every((f) => f.last_opened_at === null)).toBe(true);
    db.close();
  });

  it('joins progress for read_pct and last_opened_at', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await progressRepo.save(db, '01-JS/a.md', { readPct: 42, lastAnchor: 'h1', at: NOW });

    const files = await libraryRepo.filesForFolder(db, '01-JS', true);
    expect(files[0]!.read_pct).toBe(42);
    expect(files[0]!.last_opened_at).toBe(NOW);
    db.close();
  });

  it('excludes private files when showPrivate=false', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '12-Company/public.md', folder: '12-Company', folderNo: 12, domain: 'Company', isPrivate: false });
    await insertFile(db, { path: '12-Company/secret.md', folder: '12-Company', folderNo: 12, domain: 'Company', isPrivate: true });

    const files = await libraryRepo.filesForFolder(db, '12-Company', false);
    expect(files.map((f) => f.path)).toEqual(['12-Company/public.md']);
    db.close();
  });

  it('returns nothing for a folder with no files', async () => {
    const db = await openMigratedDb();
    expect(await libraryRepo.filesForFolder(db, 'nonexistent', true)).toEqual([]);
    db.close();
  });

  it('orders files by path', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/z.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });

    const files = await libraryRepo.filesForFolder(db, '01-JS', true);
    expect(files.map((f) => f.path)).toEqual(['01-JS/a.md', '01-JS/z.md']);
    db.close();
  });
});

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
  stability: number,
) {
  await db.run(
    `INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days,
       scheduled_days, reps, lapses, state, last_review)
     VALUES (?, datetime('now'), ?, 5.0, 0, 1, 1, 0, 2, datetime('now'))`,
    [cardId, stability],
  );
}

describe('libraryRepo.domainRings', () => {
  it('returns empty array when no cards have been reviewed', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    // no card_state row → no active cards
    expect(await libraryRepo.domainRings(db)).toEqual([]);
    db.close();
  });

  it('counts active and retained cards per domain', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCard(db, 'c2', '01-JS/a.md');
    await insertCardState(db, 'c1', 25); // retained (≥21)
    await insertCardState(db, 'c2', 10); // not retained

    const rings = await libraryRepo.domainRings(db);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.domain).toBe('JavaScript');
    expect(rings[0]!.active).toBe(2);
    expect(rings[0]!.retained).toBe(1);
    expect(rings[0]!.ratio).toBeCloseTo(0.5);
    db.close();
  });

  it('computes ratio = 1 when all active cards are retained', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCardState(db, 'c1', 30);

    const rings = await libraryRepo.domainRings(db);
    expect(rings[0]!.ratio).toBe(1);
    db.close();
  });

  it('groups rings by domain across files', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertFile(db, { path: '01-JS/b.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCard(db, 'c2', '01-JS/b.md');
    await insertCardState(db, 'c1', 22);
    await insertCardState(db, 'c2', 22);

    const rings = await libraryRepo.domainRings(db);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.active).toBe(2);
    expect(rings[0]!.retained).toBe(2);
    db.close();
  });

  it('returns separate rings for separate domains', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertFile(db, { path: '02-TS/a.md', folder: '02-TS', folderNo: 2, domain: 'TypeScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    await insertCard(db, 'c2', '02-TS/a.md');
    await insertCardState(db, 'c1', 25);
    await insertCardState(db, 'c2', 5);

    const rings = await libraryRepo.domainRings(db);
    expect(rings).toHaveLength(2);
    const js = rings.find((r) => r.domain === 'JavaScript')!;
    const ts = rings.find((r) => r.domain === 'TypeScript')!;
    expect(js.ratio).toBe(1);
    expect(ts.ratio).toBe(0);
    db.close();
  });

  it('excludes inactive cards from counts', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', folderNo: 1, domain: 'JavaScript' });
    await insertCard(db, 'c1', '01-JS/a.md');
    // insert inactive card
    await db.run(
      `INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md,
         follow_ups, has_answer, is_private, active)
       VALUES ('c-inactive', '01-JS/a.md', 'q2', 2, 'QH', 'Q?', 'A.', '[]', 1, 0, 0)`,
    );
    await insertCardState(db, 'c1', 25);
    await insertCardState(db, 'c-inactive', 25);

    const rings = await libraryRepo.domainRings(db);
    expect(rings[0]!.active).toBe(1); // inactive card excluded
    db.close();
  });
});
