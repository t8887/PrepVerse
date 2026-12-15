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
