import { openMigratedDb } from '../../db/__tests__/testDb';
import { filesRepo } from '../../db/repositories';
import type { RenderPort } from '../indexer';
import { runSync } from '../syncRunner';
import { FIXTURE_NOTES, makeWorld } from './world';

describe('runSync with rendering', () => {
  it('renders every synced note as part of the index pass', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    const seen: string[] = [];
    const render: RenderPort = {
      render: async ({ path, blobSha }) => {
        seen.push(path);
        return `render/${blobSha}.html`;
      },
      remove: async () => undefined,
    };
    const out = await runSync({
      github: w.github,
      fs: w.fs,
      store: w.store,
      db,
      source: w.source,
      render,
      yieldToUi: async () => undefined,
    });
    expect(out.ok).toBe(true);
    expect(seen.sort()).toEqual([...FIXTURE_NOTES].sort());
    expect((await filesRepo.get(db, 'README.md'))!.render_path).toMatch(
      /^render\/[0-9a-f]{40}\.html$/,
    );
    db.close();
  });
});
