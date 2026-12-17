import { openMigratedDb } from '../../__tests__/testDb';
import { linksRepo } from '../links';
import { chunksRepo } from '../chunks';

async function insertFile(db: Awaited<ReturnType<typeof openMigratedDb>>, path: string, title = path) {
  await db.run(
    `INSERT OR IGNORE INTO files(path, blob_sha, folder, folder_no, domain, title,
       word_count, question_count, indexed_at)
     VALUES (?, 'sha', 'folder', 1, 'domain', ?, 100, 0, '2026-01-01T00:00:00Z')`,
    [path, title],
  );
}

async function insertChunk(db: Awaited<ReturnType<typeof openMigratedDb>>, path: string): Promise<number> {
  const r = await db.run(
    `INSERT INTO chunks(path, kind, heading_path, anchor, start_line, end_line,
       text, embed_text, is_private, is_meta)
     VALUES (?, 'text', '', '', 1, 2, 'hello world', 'hello world', 0, 0)`,
    [path],
  );
  const id = r.lastInsertRowId;
  await db.run('INSERT INTO chunks_fts(rowid, text, heading_path) VALUES (?, ?, ?)', [id, 'hello world', '']);
  await db.run('INSERT INTO chunks_tri(rowid, text) VALUES (?, ?)', [id, 'hello world']);
  return id;
}

describe('linksRepo.incomingWithTitle', () => {
  it('returns distinct source files with titles', async () => {
    const db = await openMigratedDb();
    await insertFile(db, 'a.md', 'Note A');
    await insertFile(db, 'b.md', 'Note B');
    await insertFile(db, 'target.md', 'Target');
    await db.run("INSERT INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, NULL, 'related')", ['a.md', 'target.md']);
    await db.run("INSERT INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, NULL, 'related')", ['b.md', 'target.md']);

    const rows = await linksRepo.incomingWithTitle(db, 'target.md');
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.path).sort()).toEqual(['a.md', 'b.md']);
    expect(rows.find((r) => r.path === 'a.md')?.title).toBe('Note A');
    db.close();
  });

  it('deduplicates multiple link kinds from the same source', async () => {
    const db = await openMigratedDb();
    await insertFile(db, 'src.md', 'Src');
    await insertFile(db, 'dst.md', 'Dst');
    await db.run("INSERT INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, NULL, 'related')", ['src.md', 'dst.md']);
    await db.run("INSERT INTO links(from_path, to_path, to_anchor, kind) VALUES (?, ?, 'sec', 'prereq')", ['src.md', 'dst.md']);

    const rows = await linksRepo.incomingWithTitle(db, 'dst.md');
    expect(rows).toHaveLength(1);
    db.close();
  });

  it('returns empty array when no backlinks', async () => {
    const db = await openMigratedDb();
    await insertFile(db, 'lone.md', 'Lone');
    const rows = await linksRepo.incomingWithTitle(db, 'lone.md');
    expect(rows).toHaveLength(0);
    db.close();
  });
});

describe('chunksRepo.firstEmbeddedId', () => {
  it('returns null when no embedded chunks exist for the path', async () => {
    const db = await openMigratedDb();
    await insertFile(db, 'x.md');
    await insertChunk(db, 'x.md');
    const id = await chunksRepo.firstEmbeddedId(db, 'x.md');
    expect(id).toBeNull();
    db.close();
  });
});

describe('chunksRepo.nearbyNotes', () => {
  it('returns empty array when chunk_vec is empty', async () => {
    const db = await openMigratedDb();
    const dummy = new Uint8Array(384 * 4);
    const result = await chunksRepo.nearbyNotes(db, dummy, 'any.md', 5);
    expect(result).toEqual([]);
    db.close();
  });
});
