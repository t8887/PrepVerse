import { openMigratedDb } from '../../__tests__/testDb';
import { missionRepo } from '../mission';

const NOW = '2026-12-22T10:00:00.000Z';

async function insertFile(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  path: string,
  folder = '01-JS',
) {
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       status, level, next_review, frontmatter, word_count, question_count,
       render_path, warnings, indexed_at)
     VALUES (?, ?, ?, NULL, 'JavaScript', ?, 0, 0, NULL, NULL, NULL, NULL, 100, 0, NULL, '[]', ?)`,
    [path, 'sha-' + path, folder, path.split('/').pop() ?? path, NOW],
  );
}

async function insertLink(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  fromPath: string,
  toPath: string,
  kind: 'prereq' | 'related' | 'body',
) {
  await db.run(
    `INSERT INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, NULL, ?)`,
    [fromPath, toPath, kind],
  );
}

describe('missionRepo.hasPrereqs', () => {
  it('returns true when the note has at least one prereq link', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '01-JS/b.md');
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'prereq');

    expect(await missionRepo.hasPrereqs(db, '01-JS/b.md')).toBe(true);
    db.close();
  });

  it('returns false when the note has no prereq links', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');

    expect(await missionRepo.hasPrereqs(db, '01-JS/a.md')).toBe(false);
    db.close();
  });

  it('returns false for a note that only has related links (not prereq)', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '01-JS/b.md');
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'related');

    expect(await missionRepo.hasPrereqs(db, '01-JS/b.md')).toBe(false);
    db.close();
  });
});

describe('missionRepo.prereqEdges', () => {
  it('returns all prereq-kind links', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '01-JS/b.md');
    await insertFile(db, '01-JS/c.md');
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'prereq');
    await insertLink(db, '01-JS/c.md', '01-JS/b.md', 'prereq');

    const edges = await missionRepo.prereqEdges(db);
    expect(edges).toHaveLength(2);
    expect(edges.map((e) => e.from_path).sort()).toEqual(['01-JS/b.md', '01-JS/c.md']);
    db.close();
  });

  it('excludes related and body links', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '01-JS/b.md');
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'related');
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'body');

    const edges = await missionRepo.prereqEdges(db);
    expect(edges).toHaveLength(0);
    db.close();
  });
});

describe('missionRepo.filesByPaths', () => {
  it('returns titles for the given paths', async () => {
    const db = await openMigratedDb();
    await insertFile(db, '01-JS/a.md');
    await insertFile(db, '01-JS/b.md');

    const rows = await missionRepo.filesByPaths(db, ['01-JS/a.md', '01-JS/b.md']);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.path).sort()).toEqual(['01-JS/a.md', '01-JS/b.md']);
    db.close();
  });

  it('returns empty array for empty input', async () => {
    const db = await openMigratedDb();
    const rows = await missionRepo.filesByPaths(db, []);
    expect(rows).toHaveLength(0);
    db.close();
  });
});
