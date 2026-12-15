import { parseFile } from '../../content/parseFile';
import type { ParsedFile } from '../../content/types';
import { excerpt } from '../../content/__tests__/helpers';
import type { Db } from '../Db';
import {
  cardsRepo,
  chunksRepo,
  filesRepo,
  linksRepo,
  metaRepo,
  sectionsRepo,
} from '../repositories';
import { openMigratedDb } from './testDb';

const NOW = '2026-12-15T10:00:00.000Z';

function sample(): ParsedFile {
  return parseFile('03-NodeJS/06-mnc-frequently-asked.md', excerpt('nodejs-faq.md'));
}

async function count(db: Db, sql: string, params: (string | number)[] = []): Promise<number> {
  return (await db.get<{ c: number }>(sql, params))!.c;
}

/** Stores a parsed file the way the indexer will: file, sections, chunks, cards. */
async function store(db: Db, f: ParsedFile, blob = 'blob1') {
  await filesRepo.upsert(db, f, blob, NOW);
  const sectionIds = await sectionsRepo.insertMany(db, f.path, f.sections);
  const chunkIds = await chunksRepo.insertMany(db, f.path, f.chunks, {
    isPrivate: f.isPrivate,
    isMeta: f.isMeta,
  });
  await cardsRepo.syncForFile(db, f.path, f.cards, f.isPrivate);
  await linksRepo.replaceForPath(db, f.path, f.links);
  return { sectionIds, chunkIds };
}

describe('metaRepo', () => {
  it('gets, sets, overwrites and removes values', async () => {
    const db = await openMigratedDb();
    expect(await metaRepo.get(db, 'synced_commit')).toBeNull();
    await metaRepo.set(db, 'synced_commit', 'abc');
    await metaRepo.set(db, 'synced_commit', 'def');
    expect(await metaRepo.get(db, 'synced_commit')).toBe('def');
    await metaRepo.remove(db, 'synced_commit');
    expect(await metaRepo.get(db, 'synced_commit')).toBeNull();
    db.close();
  });
});

describe('filesRepo', () => {
  it('upserts a parsed file with frontmatter columns and JSON fields', async () => {
    const db = await openMigratedDb();
    const f = parseFile(
      '12-Company/acme.md',
      '---\ntopic: Acme\nstatus: draft\nlevel: senior\nnext_review: 2026-12-20\n---\n# Acme\n### Q1: One?\nans\n',
    );
    await filesRepo.upsert(db, f, 'sha-1', NOW);
    const row = (await filesRepo.get(db, '12-Company/acme.md'))!;
    expect(row).toMatchObject({
      path: '12-Company/acme.md',
      blob_sha: 'sha-1',
      folder: '12-Company',
      folder_no: 12,
      domain: 'Company Prep',
      title: 'Acme',
      is_private: 1,
      is_meta: 0,
      status: 'draft',
      level: 'senior',
      next_review: '2026-12-20',
      question_count: 1,
      render_path: null,
      indexed_at: NOW,
    });
    expect(JSON.parse(row.frontmatter!)).toMatchObject({ topic: 'Acme' });
    expect(JSON.parse(row.warnings!)).toEqual([]);
    db.close();
  });

  it('updates in place and lists, maps blob shas, sets the render path', async () => {
    const db = await openMigratedDb();
    const a = parseFile('03-NodeJS/b.md', '# B');
    const b = parseFile('01-JavaScript/a.md', '# A');
    await filesRepo.upsert(db, a, 'sha-a', NOW);
    await filesRepo.upsert(db, b, 'sha-b', NOW);
    await filesRepo.upsert(db, a, 'sha-a2', NOW);
    expect((await filesRepo.list(db)).map((r) => r.path)).toEqual([
      '01-JavaScript/a.md',
      '03-NodeJS/b.md',
    ]);
    expect(await filesRepo.blobShas(db)).toEqual(
      new Map([
        ['01-JavaScript/a.md', 'sha-b'],
        ['03-NodeJS/b.md', 'sha-a2'],
      ]),
    );
    await filesRepo.setRenderPath(db, '03-NodeJS/b.md', 'render/sha-a2.html');
    expect((await filesRepo.get(db, '03-NodeJS/b.md'))!.render_path).toBe('render/sha-a2.html');
    expect(await filesRepo.get(db, 'nope.md')).toBeNull();
    db.close();
  });

  it('remove deletes the file, its index rows and links, and deactivates its cards', async () => {
    const db = await openMigratedDb();
    const f = sample();
    const { chunkIds } = await store(db, f);
    await db.run('INSERT INTO chunk_vec(rowid, embedding) VALUES (?, ?)', [
      chunkIds[0]!,
      new Uint8Array(new Float32Array(384).fill(0.1).buffer),
    ]);
    await db.run(
      'INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state) VALUES (?, ?, 1, 1, 0, 1, 1, 0, 2)',
      [f.cards[0]!.id, NOW],
    );

    await filesRepo.remove(db, f.path);

    expect(await filesRepo.get(db, f.path)).toBeNull();
    expect(await count(db, 'SELECT COUNT(*) AS c FROM sections')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_fts')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_tri')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunk_vec')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM cards WHERE active = 1')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM cards')).toBe(f.cards.length);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM card_state')).toBe(1);
    db.close();
  });
});

describe('sectionsRepo and chunksRepo', () => {
  it('stores sections in order and chunks with ids, flags and FTS rows', async () => {
    const db = await openMigratedDb();
    const f = sample();
    const { sectionIds, chunkIds } = await store(db, f);

    const sections = await sectionsRepo.listForPath(db, f.path);
    expect(sections.map((s) => s.anchor)).toEqual(f.sections.map((s) => s.anchor));
    expect(sectionIds).toEqual(sections.map((s) => s.id));

    expect(chunkIds).toHaveLength(f.chunks.length);
    const first = await db.get<{
      embedded: number;
      is_private: number;
      is_meta: number;
      kind: string;
    }>('SELECT embedded, is_private, is_meta, kind FROM chunks WHERE id = ?', [chunkIds[0]!]);
    expect(first).toMatchObject({ embedded: 0, is_private: 0, is_meta: 0 });
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_fts')).toBe(f.chunks.length);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_tri')).toBe(f.chunks.length);
    db.close();
  });

  it('indexes text for porter keyword search and trigram substring search', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await store(db, f);
    const kw = await db.all<{ id: number; path: string }>(
      'SELECT c.id, c.path FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid WHERE chunks_fts MATCH ?',
      ['"thread"'],
    );
    expect(kw.length).toBeGreaterThan(0);
    expect(kw[0]!.path).toBe(f.path);
    const stem = await db.all('SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH ?', [
      '"threads"',
    ]);
    expect(stem.length).toBe(kw.length);
    const tri = await db.all('SELECT rowid FROM chunks_tri WHERE chunks_tri MATCH ?', [
      '"ibuv thr"',
    ]);
    expect(tri.length).toBeGreaterThan(0);
    db.close();
  });

  it('flags private and meta chunks from the file', async () => {
    const db = await openMigratedDb();
    const f = parseFile('12-Company/x.md', '# T\n\nsome words here\n');
    await filesRepo.upsert(db, f, 's', NOW);
    await chunksRepo.insertMany(db, f.path, f.chunks, { isPrivate: true, isMeta: false });
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks WHERE is_private = 1')).toBe(1);
    db.close();
  });

  it('deleteForPath removes chunk, fts, trigram and vector rows for that file only', async () => {
    const db = await openMigratedDb();
    const a = sample();
    const b = parseFile('02-TypeScript/x.md', '# T\n\ngeneric constraints narrow things\n');
    const { chunkIds } = await store(db, a);
    await store(db, b);
    await db.run('INSERT INTO chunk_vec(rowid, embedding) VALUES (?, ?)', [
      chunkIds[0]!,
      new Uint8Array(new Float32Array(384).fill(0.5).buffer),
    ]);
    await chunksRepo.deleteForPath(db, a.path);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks WHERE path = ?', [a.path])).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks')).toBe(b.chunks.length);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_fts')).toBe(b.chunks.length);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_tri')).toBe(b.chunks.length);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunk_vec')).toBe(0);
    db.close();
  });

  it('lists chunks awaiting embedding and marks them done', async () => {
    const db = await openMigratedDb();
    const f = sample();
    const { chunkIds } = await store(db, f);
    const todo = await chunksRepo.pendingEmbedding(db, 5);
    expect(todo).toHaveLength(5);
    expect(todo[0]).toMatchObject({ id: chunkIds[0] });
    expect(typeof todo[0]!.embed_text).toBe('string');
    await chunksRepo.markEmbedded(
      db,
      todo.map((t) => t.id),
    );
    expect(await chunksRepo.pendingCount(db)).toBe(f.chunks.length - 5);
    db.close();
  });

  it('a failed insert inside a transaction leaves no half-indexed file', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await expect(
      db.tx(async (d) => {
        await filesRepo.upsert(d, f, 's', NOW);
        await chunksRepo.insertMany(d, f.path, f.chunks, { isPrivate: false, isMeta: false });
        throw new Error('crash mid-file');
      }),
    ).rejects.toThrow();
    expect(await count(db, 'SELECT COUNT(*) AS c FROM files')).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM chunks_fts')).toBe(0);
    db.close();
  });
});

describe('cardsRepo', () => {
  it('upserts cards with JSON follow-ups and flags', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await store(db, f);
    const rows = await cardsRepo.listForPath(db, f.path);
    expect(rows).toHaveLength(f.cards.length);
    const q2 = rows.find((r) => r.question.startsWith('Explain the event loop phases'))!;
    expect(JSON.parse(q2.follow_ups)).toEqual([
      'What is the difference between nextTick and setImmediate?',
    ]);
    expect(q2).toMatchObject({
      pattern: 'QH',
      active: 1,
      source: 'repo',
      is_private: 0,
      has_answer: 1,
    });
    expect((await cardsRepo.get(db, q2.id))!.question).toBe(q2.question);
    expect(await cardsRepo.countActive(db)).toBe(f.cards.length);
    db.close();
  });

  it('deactivates cards that left the file, keeps their history, and reactivates them', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await store(db, f);
    const gone = f.cards[0]!;
    await db.run(
      'INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state) VALUES (?, ?, 1, 1, 0, 1, 1, 0, 2)',
      [gone.id, NOW],
    );
    await db.run('INSERT INTO review_log(card_id, rating, reviewed_at, log) VALUES (?, 3, ?, ?)', [
      gone.id,
      NOW,
      '{}',
    ]);

    const r1 = await cardsRepo.syncForFile(db, f.path, f.cards.slice(1), false);
    expect(r1).toEqual({ added: 0, updated: f.cards.length - 1, deactivated: 1 });
    expect((await cardsRepo.get(db, gone.id))!.active).toBe(0);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM card_state')).toBe(1);
    expect(await count(db, 'SELECT COUNT(*) AS c FROM review_log')).toBe(1);

    const r2 = await cardsRepo.syncForFile(db, f.path, f.cards, false);
    expect(r2.added).toBe(0);
    expect((await cardsRepo.get(db, gone.id))!.active).toBe(1);
    db.close();
  });

  it('updates answer text when a card changes but its question stays', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await store(db, f);
    const changed = { ...f.cards[0]!, answerMd: 'rewritten answer' };
    await cardsRepo.syncForFile(db, f.path, [changed, ...f.cards.slice(1)], false);
    expect((await cardsRepo.get(db, changed.id))!.answer_md).toBe('rewritten answer');
    db.close();
  });

  it('never touches local (non-repo) cards', async () => {
    const db = await openMigratedDb();
    const f = sample();
    await store(db, f);
    await db.run(
      "INSERT INTO cards(id, path, anchor, start_line, pattern, question, answer_md, has_answer, source) VALUES ('local1', ?, '', 1, 'QH', 'mine', 'a', 1, 'local')",
      [f.path],
    );
    await cardsRepo.syncForFile(db, f.path, [], false);
    expect((await cardsRepo.get(db, 'local1'))!.active).toBe(1);
    db.close();
  });
});

describe('linksRepo', () => {
  it('replaces outgoing links and answers both directions', async () => {
    const db = await openMigratedDb();
    await linksRepo.replaceForPath(db, 'a.md', [
      { fromPath: 'a.md', toPath: 'b.md', kind: 'prereq', toAnchor: 'x' },
      { fromPath: 'a.md', toPath: 'c.md', kind: 'body' },
    ]);
    await linksRepo.replaceForPath(db, 'd.md', [
      { fromPath: 'd.md', toPath: 'b.md', kind: 'related' },
    ]);
    expect((await linksRepo.outgoing(db, 'a.md')).map((l) => l.to_path)).toEqual(['b.md', 'c.md']);
    expect((await linksRepo.incoming(db, 'b.md')).map((l) => [l.from_path, l.kind])).toEqual([
      ['a.md', 'prereq'],
      ['d.md', 'related'],
    ]);
    await linksRepo.replaceForPath(db, 'a.md', [
      { fromPath: 'a.md', toPath: 'c.md', kind: 'body' },
    ]);
    expect((await linksRepo.outgoing(db, 'a.md')).map((l) => l.to_path)).toEqual(['c.md']);
    expect((await linksRepo.incoming(db, 'b.md')).map((l) => l.from_path)).toEqual(['d.md']);
    db.close();
  });
});
