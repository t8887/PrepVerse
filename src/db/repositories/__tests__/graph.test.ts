import { openMigratedDb } from '../../__tests__/testDb';
import { graphRepo } from '../graph';

const NOW = '2026-12-22T10:00:00.000Z';

async function insertFile(
  db: Awaited<ReturnType<typeof openMigratedDb>>,
  patch: {
    path: string;
    folder: string;
    domain: string;
    isPrivate?: boolean;
    isMeta?: boolean;
  },
) {
  await db.run(
    `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
       status, level, next_review, frontmatter, word_count, question_count,
       render_path, warnings, indexed_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 100, 5, NULL, '[]', ?)`,
    [
      patch.path,
      'sha-' + patch.path,
      patch.folder,
      patch.domain,
      patch.path.split('/').pop() ?? patch.path,
      patch.isPrivate ? 1 : 0,
      patch.isMeta ? 1 : 0,
      NOW,
    ],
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

describe('graphRepo.nodes', () => {
  it('returns all visible files', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '02-TS/b.md', folder: '02-TS', domain: 'TypeScript' });

    const nodes = await graphRepo.nodes(db, true, true);
    expect(nodes).toHaveLength(2);
    expect(nodes.map((n) => n.path)).toContain('01-JS/a.md');
    db.close();
  });

  it('filters private files when showPrivate=false', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '12-Company/b.md', folder: '12-Company', domain: 'Company', isPrivate: true });

    const nodes = await graphRepo.nodes(db, false, true);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.path).toBe('01-JS/a.md');
    db.close();
  });

  it('filters meta files when includeMeta=false', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '00-Meta/index.md', folder: '00-Meta', domain: 'Meta', isMeta: true });

    const nodes = await graphRepo.nodes(db, true, false);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.path).toBe('01-JS/a.md');
    db.close();
  });

  it('shows private files when showPrivate=true', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '12-Company/b.md', folder: '12-Company', domain: 'Company', isPrivate: true });

    const nodes = await graphRepo.nodes(db, true, true);
    expect(nodes).toHaveLength(1);
    db.close();
  });

  it('node row has path, title, domain, folder fields', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });

    const [node] = await graphRepo.nodes(db, true, true);
    expect(node).toHaveProperty('path');
    expect(node).toHaveProperty('title');
    expect(node).toHaveProperty('domain');
    expect(node).toHaveProperty('folder');
    db.close();
  });
});

describe('graphRepo.edges', () => {
  it('returns edges connecting visible nodes', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '02-TS/b.md', folder: '02-TS', domain: 'TypeScript' });
    await insertLink(db, '02-TS/b.md', '01-JS/a.md', 'prereq');

    const edges = await graphRepo.edges(db, true, true);
    expect(edges).toHaveLength(1);
    expect(edges[0]!.kind).toBe('prereq');
    db.close();
  });

  it('excludes edges whose endpoints are filtered out', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '12-Company/b.md', folder: '12-Company', domain: 'Company', isPrivate: true });
    await insertLink(db, '12-Company/b.md', '01-JS/a.md', 'related');

    const edges = await graphRepo.edges(db, false, true);
    expect(edges).toHaveLength(0);
    db.close();
  });

  it('returns prereq, related and body kinds', async () => {
    const db = await openMigratedDb();
    await insertFile(db, { path: '01-JS/a.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '01-JS/b.md', folder: '01-JS', domain: 'JavaScript' });
    await insertFile(db, { path: '01-JS/c.md', folder: '01-JS', domain: 'JavaScript' });
    await insertLink(db, '01-JS/b.md', '01-JS/a.md', 'prereq');
    await insertLink(db, '01-JS/c.md', '01-JS/a.md', 'related');
    await insertLink(db, '01-JS/c.md', '01-JS/b.md', 'body');

    const edges = await graphRepo.edges(db, true, true);
    const kinds = edges.map((e) => e.kind).sort();
    expect(kinds).toEqual(['body', 'prereq', 'related']);
    db.close();
  });
});
