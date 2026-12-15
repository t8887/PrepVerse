import { excerpt } from '../../content/__tests__/helpers';
import { openMigratedDb } from '../../db/__tests__/testDb';
import { filesRepo } from '../../db/repositories';
import { indexFiles, type ContentSource, type IndexInput, type RenderPort } from '../indexer';

const NODE = '03-NodeJS/06-mnc-frequently-asked.md';
const NET = '07-System-Design/in-depth/01-networking-basics.md';

const files = (): Record<string, string> => ({
  [NODE]: excerpt('nodejs-faq.md'),
  [NET]: excerpt('networking-qb.md'),
});
const inputs = (f: Record<string, string>, shas: Record<string, string> = {}): IndexInput[] =>
  Object.keys(f).map((path) => ({ path, blobSha: shas[path] ?? `sha-${path}` }));
const noYield = async () => undefined;

function makeSource(f: Record<string, string>) {
  const reads: string[] = [];
  const source: ContentSource = {
    read: async (p) => {
      reads.push(p);
      return f[p]!;
    },
  };
  return { source, reads };
}

function makeRender() {
  const rendered: { path: string; blobSha: string; known: number }[] = [];
  const removed: string[] = [];
  let fail: string | null = null;
  const port: RenderPort = {
    render: async ({ path, blobSha, knownPaths, text }) => {
      if (fail === path) throw new Error('render exploded');
      expect(typeof text).toBe('string');
      rendered.push({ path, blobSha, known: knownPaths.size });
      return `render/${blobSha}.html`;
    },
    remove: async (p) => {
      removed.push(p);
    },
  };
  return { port, rendered, removed, failOn: (p: string | null) => (fail = p) };
}

describe('indexFiles with a render port', () => {
  it('renders every indexed note and stores its render path', async () => {
    const db = await openMigratedDb();
    const r = makeRender();
    const s = await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(s).toMatchObject({ indexed: 2, rendered: 2, renderFailed: [] });
    expect(r.rendered.map((x) => x.path).sort()).toEqual([NET, NODE].sort());
    expect(r.rendered[0]!.known).toBe(2);
    expect((await filesRepo.get(db, NODE))!.render_path).toBe(`render/sha-${NODE}.html`);
    db.close();
  });

  it('does nothing for unchanged notes that already have a render', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: makeRender().port,
    });
    const r = makeRender();
    const src = makeSource(files());
    const s = await indexFiles(db, src.source, inputs(files()), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(s).toMatchObject({ indexed: 0, skipped: 2, rendered: 0 });
    expect(src.reads).toEqual([]);
    expect(r.rendered).toEqual([]);
    db.close();
  });

  it('renders (without re-indexing) an unchanged note whose render is missing', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: makeRender().port,
    });
    await filesRepo.setRenderPath(db, NET, null);
    const r = makeRender();
    const src = makeSource(files());
    const s = await indexFiles(db, src.source, inputs(files()), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(s).toMatchObject({ indexed: 0, skipped: 2, rendered: 1 });
    expect(src.reads).toEqual([NET]);
    expect((await filesRepo.get(db, NET))!.render_path).toBe(`render/sha-${NET}.html`);
    db.close();
  });

  it('removes the old render when a note changes, and when a note disappears', async () => {
    const db = await openMigratedDb();
    await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: makeRender().port,
    });
    const r = makeRender();
    const changed = { ...files(), [NET]: excerpt('networking-qb.md') + '\nextra line\n' };
    await indexFiles(db, makeSource(changed).source, inputs(changed, { [NET]: 'v2' }), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(r.removed).toEqual([`render/sha-${NET}.html`]);
    expect((await filesRepo.get(db, NET))!.render_path).toBe('render/v2.html');

    const smaller = { [NODE]: files()[NODE]! };
    await indexFiles(db, makeSource(smaller).source, inputs(smaller), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(r.removed).toContain('render/v2.html');
    db.close();
  });

  it('a failing render never fails indexing; the note is listed and can be re-rendered later', async () => {
    const db = await openMigratedDb();
    const r = makeRender();
    r.failOn(NODE);
    const s = await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(s).toMatchObject({ indexed: 2, failed: [], rendered: 1, renderFailed: [NODE] });
    expect((await filesRepo.get(db, NODE))!.render_path).toBeNull();

    r.failOn(null);
    const again = await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
      render: r.port,
    });
    expect(again).toMatchObject({ indexed: 0, rendered: 1 });
    expect((await filesRepo.get(db, NODE))!.render_path).toBe(`render/sha-${NODE}.html`);
    db.close();
  });

  it('works without a render port, as before', async () => {
    const db = await openMigratedDb();
    const s = await indexFiles(db, makeSource(files()).source, inputs(files()), {
      yieldToUi: noYield,
    });
    expect(s).toMatchObject({ indexed: 2, rendered: 0, renderFailed: [] });
    expect((await filesRepo.get(db, NODE))!.render_path).toBeNull();
    db.close();
  });
});
