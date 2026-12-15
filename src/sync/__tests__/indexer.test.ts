import { excerpt } from '../../content/__tests__/helpers';
import { openMigratedDb } from '../../db/__tests__/testDb';
import type { Db } from '../../db/Db';
import { cardsRepo, filesRepo, linksRepo, metaRepo, sectionsRepo } from '../../db/repositories';
import { INDEX_VERSION, indexFiles, type ContentSource, type IndexInput } from '../indexer';

const NODE = '03-NodeJS/06-mnc-frequently-asked.md';
const NET = '07-System-Design/in-depth/01-networking-basics.md';
const REDUX = '05-Redux/01-redux-toolkit-fundamentals.md';
const PRIV = '12-Company/acme.md';

function makeSource(files: Record<string, string>) {
  const reads: string[] = [];
  const source: ContentSource = {
    read: async (p) => {
      reads.push(p);
      const t = files[p];
      if (t === undefined) throw new Error('missing file');
      return t;
    },
  };
  return { source, reads, files };
}

function inputs(files: Record<string, string>, shas: Record<string, string> = {}): IndexInput[] {
  return Object.keys(files).map((path) => ({ path, blobSha: shas[path] ?? `sha-${path}` }));
}

const base = (): Record<string, string> => ({
  [NODE]: excerpt('nodejs-faq.md'),
  [NET]: excerpt('networking-qb.md'),
  [REDUX]: excerpt('redux-hq.md'),
});

async function count(db: Db, table: string, where = '1=1'): Promise<number> {
  return (await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table} WHERE ${where}`))!.c;
}

const noYield = async () => undefined;

describe('indexFiles: full index', () => {
  it('writes files, sections, chunks, index rows, cards and meta', async () => {
    const db = await openMigratedDb();
    const { source } = makeSource(base());
    const progress: [number, number][] = [];
    const summary = await indexFiles(db, source, inputs(base()), {
      commit: 'c0ffee',
      yieldToUi: noYield,
      now: () => new Date('2026-12-15T10:00:00Z'),
      onProgress: (p) => progress.push([p.done, p.total]),
    });

    expect(summary).toMatchObject({ total: 3, indexed: 3, skipped: 0, removed: 0, failed: [] });
    expect(await count(db, 'files')).toBe(3);
    expect(await count(db, 'sections')).toBe(summary.sections);
    expect(await count(db, 'chunks')).toBe(summary.chunks);
    expect(await count(db, 'chunks_fts')).toBe(summary.chunks);
    expect(await count(db, 'chunks_tri')).toBe(summary.chunks);
    expect(await count(db, 'cards')).toBe(summary.cards.added);
    expect(summary.cards.added).toBeGreaterThanOrEqual(7 + 3 + 1);
    expect(await metaRepo.get(db, 'synced_commit')).toBe('c0ffee');
    expect(await metaRepo.get(db, 'index_version')).toBe(String(INDEX_VERSION));
    expect(await metaRepo.get(db, 'synced_at')).toBe('2026-12-15T10:00:00.000Z');
    expect(progress[progress.length - 1]).toEqual([3, 3]);
    expect(progress).toHaveLength(3);
    expect((await filesRepo.get(db, NODE))!.indexed_at).toBe('2026-12-15T10:00:00.000Z');
    db.close();
  });

  it('links each chunk to the section that contains it', async () => {
    const db = await openMigratedDb();
    const { source } = makeSource(base());
    await indexFiles(db, source, inputs(base()), { yieldToUi: noYield });
    const rows = await db.all<{ anchor: string; sec_anchor: string | null; kind: string }>(
      `SELECT c.anchor, s.anchor AS sec_anchor, c.kind FROM chunks c
       LEFT JOIN sections s ON s.id = c.section_id WHERE c.path = ?`,
      [NODE],
    );
    const qa = rows.filter((r) => r.kind === 'qa');
    expect(qa.length).toBeGreaterThan(3);
    for (const r of qa) expect(r.sec_anchor).toBe(r.anchor);
    db.close();
  });

  it('carries private and meta flags to chunks and cards', async () => {
    const db = await openMigratedDb();
    const files = {
      [PRIV]: '# Acme\n### Q1: Secret question?\nsecret answer\n',
      '_meta/NOTES.md': '# Meta\n\nsome meta words here\n',
      '03-NodeJS/a.md': '# A\n\nplain words here\n',
    };
    const { source } = makeSource(files);
    await indexFiles(db, source, inputs(files), { yieldToUi: noYield });
    expect(
      await count(db, 'chunks', "path = '12-Company/acme.md' AND is_private = 1"),
    ).toBeGreaterThan(0);
    expect(await count(db, 'chunks', "path = '_meta/NOTES.md' AND is_meta = 1")).toBeGreaterThan(0);
    expect(
      await count(db, 'chunks', "path = '03-NodeJS/a.md' AND is_private = 0 AND is_meta = 0"),
    ).toBeGreaterThan(0);
    expect((await cardsRepo.listForPath(db, PRIV))[0]!.is_private).toBe(1);
    db.close();
  });

  it('resolves links across files and stores unresolved-link warnings', async () => {
    const db = await openMigratedDb();
    const files = {
      '01-JavaScript/a.md': '# A\n\n## Prerequisites\n[b](./b.md) and [gone](./gone.md)\n',
      '01-JavaScript/b.md': '# B\n',
    };
    const { source } = makeSource(files);
    await indexFiles(db, source, inputs(files), { yieldToUi: noYield });
    const out = await linksRepo.outgoing(db, '01-JavaScript/a.md');
    expect(out.map((l) => [l.to_path, l.kind])).toEqual([['01-JavaScript/b.md', 'prereq']]);
    const warnings = JSON.parse((await filesRepo.get(db, '01-JavaScript/a.md'))!.warnings!) as {
      code: string;
    }[];
    expect(warnings.map((w) => w.code)).toEqual(['unresolved-link']);
    expect((await linksRepo.incoming(db, '01-JavaScript/b.md')).map((l) => l.from_path)).toEqual([
      '01-JavaScript/a.md',
    ]);
    db.close();
  });

  it('yields to the UI between files', async () => {
    const db = await openMigratedDb();
    const { source } = makeSource(base());
    let yields = 0;
    await indexFiles(db, source, inputs(base()), {
      yieldToUi: async () => {
        yields++;
      },
    });
    expect(yields).toBe(3);
    db.close();
  });

  it('reports timings and the slowest file', async () => {
    const db = await openMigratedDb();
    const { source } = makeSource(base());
    const s = await indexFiles(db, source, inputs(base()), { yieldToUi: noYield });
    expect(s.parseMs).toBeGreaterThan(0);
    expect(s.totalMs).toBeGreaterThanOrEqual(s.parseMs);
    expect(s.slowest!.words).toBeGreaterThan(0);
    expect(base()[s.slowest!.path]).toBeDefined();
    db.close();
  });
});

describe('indexFiles: re-indexing', () => {
  it('skips files whose blob sha is unchanged and does not read them', async () => {
    const db = await openMigratedDb();
    const a = makeSource(base());
    await indexFiles(db, a.source, inputs(base()), { yieldToUi: noYield });
    const chunkIdsBefore = (await db.all<{ id: number }>('SELECT id FROM chunks ORDER BY id')).map(
      (r) => r.id,
    );

    const b = makeSource(base());
    const s = await indexFiles(db, b.source, inputs(base()), { yieldToUi: noYield });
    expect(s).toMatchObject({ indexed: 0, skipped: 3 });
    expect(b.reads).toEqual([]);
    expect(
      (await db.all<{ id: number }>('SELECT id FROM chunks ORDER BY id')).map((r) => r.id),
    ).toEqual(chunkIdsBefore);
    db.close();
  });

  it('re-indexes only the changed file: old text leaves the indexes, new text enters', async () => {
    const db = await openMigratedDb();
    const files = base();
    await indexFiles(db, makeSource(files).source, inputs(files), { yieldToUi: noYield });
    const otherChunks = (
      await db.all<{ id: number }>('SELECT id FROM chunks WHERE path != ? ORDER BY id', [NET])
    ).map((r) => r.id);
    expect(await count(db, 'chunks_fts', 'chunks_fts MATCH \'"location"\'')).toBeGreaterThan(0);

    const changed = {
      ...files,
      [NET]:
        '### Common\n\n**Q: What is a zebra crossing?**\nA: A place to cross the road safely.\n',
    };
    const r = makeSource(changed);
    const s = await indexFiles(db, r.source, inputs(changed, { [NET]: 'sha-new' }), {
      yieldToUi: noYield,
    });
    expect(s).toMatchObject({ indexed: 1, skipped: 2 });
    expect(r.reads).toEqual([NET]);
    expect(await count(db, 'chunks_fts', 'chunks_fts MATCH \'"location"\'')).toBe(0);
    expect(await count(db, 'chunks_fts', 'chunks_fts MATCH \'"zebra"\'')).toBe(1);
    expect(await count(db, 'chunks_tri', 'chunks_tri MATCH \'"ebra cro"\'')).toBe(1);
    expect((await filesRepo.get(db, NET))!.blob_sha).toBe('sha-new');
    expect(
      (
        await db.all<{ id: number }>('SELECT id FROM chunks WHERE path != ? ORDER BY id', [NET])
      ).map((x) => x.id),
    ).toEqual(otherChunks);
    expect(await count(db, 'chunks_fts')).toBe(await count(db, 'chunks'));
    db.close();
  });

  it('deactivates cards that left a changed file and keeps their history', async () => {
    const db = await openMigratedDb();
    const files = base();
    await indexFiles(db, makeSource(files).source, inputs(files), { yieldToUi: noYield });
    const before = await cardsRepo.listForPath(db, NET);
    expect(before).toHaveLength(3);
    await db.run(
      'INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state) VALUES (?, ?, 1, 1, 0, 1, 1, 0, 2)',
      [before[0]!.id, '2026-12-16T00:00:00Z'],
    );
    const changed = { ...files, [NET]: '**Q: Only one left?**\nA: yes\n' };
    await indexFiles(db, makeSource(changed).source, inputs(changed, { [NET]: 'sha-2' }), {
      yieldToUi: noYield,
    });
    const after = await cardsRepo.listForPath(db, NET);
    expect(after.filter((c) => c.active === 1)).toHaveLength(1);
    expect(after.filter((c) => c.active === 0)).toHaveLength(3);
    expect(await count(db, 'card_state')).toBe(1);
    db.close();
  });

  it('rebuilds sections without leaving stale rows', async () => {
    const db = await openMigratedDb();
    const files = { '01-JavaScript/a.md': '# One\n## Two\n## Three\n' };
    await indexFiles(db, makeSource(files).source, inputs(files), { yieldToUi: noYield });
    expect(
      (await sectionsRepo.listForPath(db, '01-JavaScript/a.md')).map((s) => s.heading),
    ).toEqual(['One', 'Two', 'Three']);
    const next = { '01-JavaScript/a.md': '# Only\n' };
    await indexFiles(db, makeSource(next).source, inputs(next, { '01-JavaScript/a.md': 'v2' }), {
      yieldToUi: noYield,
    });
    expect(
      (await sectionsRepo.listForPath(db, '01-JavaScript/a.md')).map((s) => s.heading),
    ).toEqual(['Only']);
    db.close();
  });

  it('force re-indexes every file even when blob shas match', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(base()).source, inputs(base()), { yieldToUi: noYield });
    const r = makeSource(base());
    const s = await indexFiles(db, r.source, inputs(base()), { yieldToUi: noYield, force: true });
    expect(s).toMatchObject({ indexed: 3, skipped: 0 });
    expect(r.reads.sort()).toEqual(Object.keys(base()).sort());
    expect(await count(db, 'chunks_fts')).toBe(await count(db, 'chunks'));
    db.close();
  });

  it('re-indexes everything when the stored index version is older', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(base()).source, inputs(base()), { yieldToUi: noYield });
    await metaRepo.set(db, 'index_version', String(INDEX_VERSION - 1));
    const s = await indexFiles(db, makeSource(base()).source, inputs(base()), {
      yieldToUi: noYield,
    });
    expect(s).toMatchObject({ indexed: 3, skipped: 0 });
    expect(await metaRepo.get(db, 'index_version')).toBe(String(INDEX_VERSION));
    db.close();
  });

  it('removes files that left the list; their cards stay as inactive history', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(base()).source, inputs(base()), { yieldToUi: noYield });
    const smaller = { [NODE]: base()[NODE]!, [REDUX]: base()[REDUX]! };
    const s = await indexFiles(db, makeSource(smaller).source, inputs(smaller), {
      yieldToUi: noYield,
    });
    expect(s.removed).toBe(1);
    expect(await filesRepo.get(db, NET)).toBeNull();
    expect(await count(db, 'chunks', `path = '${NET}'`)).toBe(0);
    expect(await count(db, 'chunks_fts')).toBe(await count(db, 'chunks'));
    expect(await count(db, 'cards', `path = '${NET}' AND active = 0`)).toBe(3);
    db.close();
  });
});

describe('indexFiles: failures never block', () => {
  it('records an unreadable file, indexes the rest, and leaves no partial rows', async () => {
    const db = await openMigratedDb();
    const files = base();
    const { source } = makeSource(files);
    const list = [...inputs(files), { path: '03-NodeJS/missing.md', blobSha: 'x' }];
    const s = await indexFiles(db, source, list, { yieldToUi: noYield });
    expect(s.failed).toEqual(['03-NodeJS/missing.md']);
    expect(s.indexed).toBe(3);
    expect(await filesRepo.get(db, '03-NodeJS/missing.md')).toBeNull();
    db.close();
  });

  it('a database failure rolls back only that file', async () => {
    const db = await openMigratedDb();
    const files = base();
    const { source } = makeSource(files);
    let calls = 0;
    const flaky: Db = {
      ...db,
      tx: (fn) => {
        calls++;
        if (calls === 2) return Promise.reject(new Error('disk full'));
        return db.tx(fn);
      },
    };
    const s = await indexFiles(flaky, source, inputs(files), { yieldToUi: noYield });
    expect(s.failed).toHaveLength(1);
    expect(s.indexed).toBe(2);
    expect(await count(db, 'files')).toBe(2);
    expect(await count(db, 'chunks_fts')).toBe(await count(db, 'chunks'));
    db.close();
  });
});
