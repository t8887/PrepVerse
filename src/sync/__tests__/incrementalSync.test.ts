import { utf8Decode, utf8Encode } from '../../utils/text';
import { gitBlobSha } from '../blobSha';
import { GithubError } from '../github';
import { incrementalSync } from '../incrementalSync';
import type { SyncProgress } from '../syncService';
import { SyncError } from '../syncService';
import { FIXTURE_COMMIT, syncedWorld } from './world';

const NEW_COMMIT = 'b'.repeat(40);

function run(w: ReturnType<typeof syncedWorld>, onProgress?: (p: SyncProgress) => void) {
  return incrementalSync(
    { github: w.github, store: w.store, now: () => new Date('2026-12-15T10:00:00Z') },
    onProgress,
  );
}

describe('incrementalSync', () => {
  it('needs a full sync when nothing was synced before, without calling GitHub', async () => {
    const w = syncedWorld();
    w.state.live.delete('.manifest.json');
    await expect(run(w)).resolves.toEqual({ status: 'needs-full', reason: 'no-manifest' });
    expect(w.state.calls).toEqual([]);
  });

  it('stops after one call when the commit has not moved', async () => {
    const w = syncedWorld();
    await expect(run(w)).resolves.toEqual({ status: 'up-to-date', commit: FIXTURE_COMMIT });
    expect(w.state.calls).toEqual(['sha']);
  });

  it('downloads only changed notes, applies add, modify and remove, and writes the manifest last', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# Readme edited\n'));
    w.remote.set('03-NodeJS/new-note.md', utf8Encode('# New\n'));
    w.remote.delete('_meta/NOTES.md');
    w.remote.set('CLAUDE.md', utf8Encode('# ignored\n'));

    const result = await run(w);
    expect(result).toMatchObject({
      status: 'updated',
      commit: NEW_COMMIT,
      added: 1,
      modified: 1,
      removed: 1,
    });

    expect(w.state.calls.filter((c) => c.startsWith('raw:')).sort()).toEqual([
      'raw:03-NodeJS/new-note.md',
      'raw:README.md',
    ]);
    expect(utf8Decode(w.state.live.get('README.md')!)).toBe('# Readme edited\n');
    expect(w.state.live.has('03-NodeJS/new-note.md')).toBe(true);
    expect(w.state.live.has('_meta/NOTES.md')).toBe(false);
    expect(w.state.live.has('CLAUDE.md')).toBe(false);

    const m = w.readLiveManifest()!;
    expect(m.commit).toBe(NEW_COMMIT);
    expect(m.syncedAt).toBe('2026-12-15T10:00:00.000Z');
    expect(m.files['README.md']).toBe(gitBlobSha(utf8Encode('# Readme edited\n')));
    expect(m.files['_meta/NOTES.md']).toBeUndefined();
    expect(Object.keys(m.files)).toContain('03-NodeJS/new-note.md');
    if (result.status === 'updated') {
      expect(result.files.map((f) => f.path)).toEqual(Object.keys(m.files));
    }
  });

  it('uses two REST calls (commit and tree) plus raw downloads', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# changed\n'));
    await run(w);
    expect(w.state.calls.filter((c) => !c.startsWith('raw:'))).toEqual(['sha', 'tree']);
  });

  it('records a new commit even when no notes changed', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('CLAUDE.md', utf8Encode('# not a note\n'));
    const r = await run(w);
    expect(r).toMatchObject({ status: 'updated', added: 0, modified: 0, removed: 0 });
    expect(w.readLiveManifest()!.commit).toBe(NEW_COMMIT);
    expect(w.state.calls.some((c) => c.startsWith('raw:'))).toBe(false);
  });

  it('downloads at most 4 files at a time', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    for (let i = 0; i < 12; i++) w.remote.set(`03-NodeJS/bulk-${i}.md`, utf8Encode(`# ${i}\n`));
    await run(w);
    expect(w.state.maxInFlight).toBe(4);
  });

  it('asks for a full sync above 40 changed notes, before downloading anything', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    for (let i = 0; i < 41; i++) w.remote.set(`03-NodeJS/bulk-${i}.md`, utf8Encode(`# ${i}\n`));
    await expect(run(w)).resolves.toEqual({ status: 'needs-full', reason: 'too-many' });
    expect(w.state.calls.some((c) => c.startsWith('raw:'))).toBe(false);
  });

  it('asks for a full sync when GitHub truncates the tree', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.state.truncated = true;
    await expect(run(w)).resolves.toEqual({ status: 'needs-full', reason: 'truncated-tree' });
  });

  it('refuses bytes that do not match the tree sha and changes nothing', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# changed\n'));
    const real = w.github.getRaw;
    w.github.getRaw = async (s, p) => (p === 'README.md' ? utf8Encode('tampered') : real(s, p));
    const before = w.readLiveManifest();
    const err = await run(w).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err).toMatchObject({ code: 'bad-file' });
    expect(w.readLiveManifest()).toEqual(before);
    expect(utf8Decode(w.state.live.get('README.md')!)).not.toBe('tampered');
  });

  it('writes nothing when any download fails', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# changed\n'));
    w.remote.set('03-NodeJS/new-note.md', utf8Encode('# New\n'));
    w.state.failRaw = new GithubError('network', 'Network error');
    const before = w.readLiveManifest();
    await expect(run(w)).rejects.toMatchObject({ kind: 'network' });
    expect(w.readLiveManifest()).toEqual(before);
    expect(w.state.live.has('03-NodeJS/new-note.md')).toBe(false);
  });

  it('leaves the old manifest if applying files fails, so the next sync repairs it', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# changed\n'));
    w.remote.set('03-NodeJS/new-note.md', utf8Encode('# New\n'));
    w.state.failWriteAt = 1;
    const before = w.readLiveManifest();
    await expect(run(w)).rejects.toThrow('disk full');
    expect(w.readLiveManifest()).toEqual(before);

    w.state.failWriteAt = Infinity;
    const again = await run(w);
    expect(again).toMatchObject({ status: 'updated', added: 1, modified: 1 });
    expect(w.readLiveManifest()!.commit).toBe(NEW_COMMIT);
  });

  it('reports phases', async () => {
    const w = syncedWorld();
    w.state.remoteCommit = NEW_COMMIT;
    w.remote.set('README.md', utf8Encode('# changed\n'));
    const seen: SyncProgress[] = [];
    await run(w, (p) => seen.push(p));
    expect(seen.map((p) => p.phase).filter((p, i, a) => a.indexOf(p) === i)).toEqual([
      'checking',
      'downloading',
      'finalizing',
      'done',
    ]);
    expect(seen.find((p) => p.phase === 'downloading' && p.filesDone === 1)).toMatchObject({
      filesTotal: 1,
    });
  });
});
