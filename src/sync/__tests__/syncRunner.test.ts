import { openMigratedDb } from '../../db/__tests__/testDb';
import type { Db } from '../../db/Db';
import { cardsRepo, filesRepo, metaRepo } from '../../db/repositories';
import { utf8Encode } from '../../utils/text';
import { GithubError } from '../github';
import { runSync, summaryMessage, type SyncOutcome, type SyncRunnerDeps } from '../syncRunner';
import { SyncError, type SyncProgress } from '../syncService';
import { FIXTURE_COMMIT, FIXTURE_NOTES, makeWorld, syncedWorld } from './world';

const NEW_COMMIT = 'c'.repeat(40);
const noYield = async () => undefined;

type World = ReturnType<typeof makeWorld>;

function deps(w: World, db: Db, extra: Partial<SyncRunnerDeps> = {}): SyncRunnerDeps {
  return {
    github: w.github,
    fs: w.fs,
    store: w.store,
    db,
    source: w.source,
    yieldToUi: noYield,
    now: () => new Date('2026-12-15T10:00:00Z'),
    ...extra,
  };
}

async function fileCount(db: Db): Promise<number> {
  return (await db.get<{ c: number }>('SELECT COUNT(*) AS c FROM files'))!.c;
}

function ok(o: SyncOutcome) {
  if (!o.ok) throw new Error(`expected success, got ${o.error}: ${o.message}`);
  return o;
}

describe('summaryMessage', () => {
  it('formats the three counts, or "Up to date"', () => {
    expect(summaryMessage(1, 2, 3)).toBe('2 updated · 1 added · 3 removed');
    expect(summaryMessage(0, 0, 0)).toBe('Up to date');
  });
});

describe('runSync', () => {
  it('does a full sync on first run, then indexes', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    const progress: SyncProgress[] = [];
    const out = ok(await runSync(deps(w, db, { onProgress: (p) => progress.push(p) })));
    expect(out).toMatchObject({
      kind: 'full',
      commit: FIXTURE_COMMIT,
      message: `Synced ${FIXTURE_NOTES.length} notes`,
    });
    expect(await fileCount(db)).toBe(FIXTURE_NOTES.length);
    expect(await metaRepo.get(db, 'synced_commit')).toBe(FIXTURE_COMMIT);
    expect(out.index.indexed).toBe(FIXTURE_NOTES.length);
    expect(progress.some((p) => p.phase === 'indexing')).toBe(true);
    expect(progress[progress.length - 1]!.phase).toBe('done');
    db.close();
  });

  it('says "Up to date" when the commit has not moved', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    await runSync(deps(w, db));
    w.state.calls.length = 0;
    const out = ok(await runSync(deps(w, db)));
    expect(out).toMatchObject({
      kind: 'up-to-date',
      message: 'Up to date',
      added: 0,
      updated: 0,
      removed: 0,
    });
    expect(out.index.skipped).toBe(FIXTURE_NOTES.length);
    expect(w.state.calls).toEqual(['sha']);
    db.close();
  });

  it('applies an edit incrementally and re-indexes just that note', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    await runSync(deps(w, db));
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# Readme\n\nzebra crossing added today\n'));
    const out = ok(await runSync(deps(w, db)));
    expect(out).toMatchObject({ kind: 'incremental', message: '1 updated · 0 added · 0 removed' });
    expect(out.index).toMatchObject({ indexed: 1, skipped: FIXTURE_NOTES.length - 1 });
    expect(await metaRepo.get(db, 'synced_commit')).toBe(NEW_COMMIT);
    const hits = await db.all('SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH \'"zebra"\'');
    expect(hits).toHaveLength(1);
    db.close();
  });

  it("adds and removes notes, keeping removed notes' cards as inactive history", async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    await runSync(deps(w, db));
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('03-NodeJS/fresh.md', utf8Encode('# Fresh\n### Q1: New question?\nanswer\n'));
    w.remote.delete('03-NodeJS/01-event-loop.md');
    const out = ok(await runSync(deps(w, db)));
    expect(out).toMatchObject({ kind: 'incremental', added: 1, updated: 0, removed: 1 });
    expect(out.message).toBe('0 updated · 1 added · 1 removed');
    expect(await filesRepo.get(db, '03-NodeJS/01-event-loop.md')).toBeNull();
    expect((await cardsRepo.listForPath(db, '03-NodeJS/fresh.md'))[0]!.active).toBe(1);
    expect(
      (await cardsRepo.listForPath(db, '03-NodeJS/01-event-loop.md')).every((c) => c.active === 0),
    ).toBe(true);
    db.close();
  });

  it('indexes even when up to date, so a crash between sync and index heals', async () => {
    const w = syncedWorld();
    const db = await openMigratedDb();
    expect(await fileCount(db)).toBe(0);
    const out = ok(await runSync(deps(w, db)));
    expect(out.kind).toBe('up-to-date');
    expect(out.index.indexed).toBe(FIXTURE_NOTES.length);
    db.close();
  });

  it('falls back to a full sync above 40 changes', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    await runSync(deps(w, db));
    w.state.remoteCommit = FIXTURE_COMMIT; // archive comment must match the tarball
    // Pretend the remote moved on by faking more than 40 added notes against a stale manifest.
    const m = w.readLiveManifest()!;
    for (let i = 0; i < 41; i++) w.remote.set(`03-NodeJS/bulk-${i}.md`, utf8Encode(`# ${i}\n`));
    await w.store.writeManifest({ ...m, commit: 'old'.padEnd(40, '0') });
    const out = ok(await runSync(deps(w, db)));
    expect(out.kind).toBe('full');
    expect(w.state.calls).toContain('tarball');
    db.close();
  });

  it('reports offline without touching GitHub when the device has no connection', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    const out = await runSync(deps(w, db, { isOnline: async () => false }));
    expect(out).toMatchObject({ ok: false, error: 'offline' });
    expect(w.state.calls).toEqual([]);
    db.close();
  });

  it('maps GitHub failures to user-facing outcomes', async () => {
    const db = await openMigratedDb();
    const fail = async (err: unknown) => {
      const w = makeWorld();
      w.github.getCommitSha = async () => {
        throw err;
      };
      return runSync(deps(w, db));
    };
    expect(await fail(new GithubError('network', 'Network error'))).toMatchObject({
      ok: false,
      error: 'offline',
    });
    const reset = new Date(2026, 11, 15, 14, 30);
    const rl = await fail(new GithubError('rate-limit', 'limit', { status: 403, resetAt: reset }));
    expect(rl).toMatchObject({
      ok: false,
      error: 'rate-limit',
      message: 'GitHub limit reached · try after 14:30',
    });
    expect(rl.ok === false && rl.retryAt).toEqual(reset);
    expect(await fail(new GithubError('not-found', 'nf', { status: 404 }))).toMatchObject({
      ok: false,
      error: 'not-found',
    });
    expect(await fail(new SyncError('bad-archive', 'x'))).toMatchObject({
      ok: false,
      error: 'failed',
    });
    expect(await fail(new Error('weird'))).toMatchObject({ ok: false, error: 'failed' });
    db.close();
  });

  it('never leaks error text into the outcome message', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    w.github.getCommitSha = async () => {
      throw new Error('contains note text: What is a closure?');
    };
    const out = await runSync(deps(w, db));
    expect(out.ok === false && out.message).not.toContain('closure');
    db.close();
  });

  it('still succeeds when one note fails to index, and says so', async () => {
    const w = makeWorld();
    const db = await openMigratedDb();
    const failing = {
      read: async (p: string) =>
        p === 'README.md' ? Promise.reject(new Error('x')) : w.source.read(p),
    };
    const out = ok(await runSync(deps(w, db, { source: failing })));
    expect(out.index.failed).toEqual(['README.md']);
    expect(await fileCount(db)).toBe(FIXTURE_NOTES.length - 1);
    db.close();
  });
});
