import fs from 'fs';
import path from 'path';
import { gzip } from 'pako';
import { utf8Decode } from '../../utils/text';
import type { GithubClient, RepoTree } from '../github';
import { SyncError, firstSync, type ContentFs, type SyncProgress } from '../syncService';
import { buildTar, paxRecord } from './tarBuilder';

const FIXTURE = new Uint8Array(
  fs.readFileSync(path.join(__dirname, '../../../test/fixtures/git-archive.tar.gz')),
);
const COMMIT = '66d5f3668dd1c97883a13b443c37f5c28654746e';
const PREFIX_PATH = '01-JavaScript/' + 'a'.repeat(60) + '/' + 'b'.repeat(60) + '/prefix-split.md';

const INCLUDED = [
  PREFIX_PATH,
  '03-NodeJS/01-event-loop.md',
  '03-NodeJS/multi-block.md',
  '03-NodeJS/unicode-é.md',
  '12-Company/acme.md',
  'README.md',
  '_meta/NOTES.md',
];

const GIT_BLOBS: Record<string, string> = {
  [PREFIX_PATH]: '52b05c14978ea608b5c0b898080c875cdf5c8e2f',
  '03-NodeJS/01-event-loop.md': '75c5f2ff2e8c62312a182c6cf8997b6a8e48307b',
  '03-NodeJS/multi-block.md': '09a7c012bc75c11de6c6bdb92805491d289cb74c',
  '03-NodeJS/unicode-é.md': '9bfce1989cdf2cb2425a24bced845e2cdefaf13d',
  '12-Company/acme.md': '8a073c4593597eb2388187bd5721b803efd1626c',
  'README.md': 'f3954314c1026028e77ea3a765aadefa67b45195',
  '_meta/NOTES.md': '7121dd36799fff8cc7fab5a397d6eeba05d1894b',
};

function makeFs(tarball: Uint8Array = FIXTURE, failWriteAt = Infinity) {
  const log: string[] = [];
  const tmp = new Map<string, Uint8Array>();
  let live: Map<string, Uint8Array> | null = new Map([['old.md', new Uint8Array([1])]]);
  let writes = 0;
  const port: ContentFs = {
    tarballUri: 'file:///cache/repo.tar.gz',
    readBytes: async (uri) => {
      log.push(`read ${uri}`);
      return tarball;
    },
    removeTarball: async () => {
      log.push('removeTarball');
    },
    resetTmp: async () => {
      log.push('resetTmp');
      tmp.clear();
    },
    writeTmp: async (rel, bytes) => {
      if (++writes > failWriteAt) throw new Error('disk full');
      tmp.set(rel, bytes);
    },
    commitTmp: async () => {
      log.push('commitTmp');
      live = new Map(tmp);
    },
    discardTmp: async () => {
      log.push('discardTmp');
      tmp.clear();
    },
  };
  return { port, log, tmp, live: () => live };
}

function makeGithub(opts: { tree?: RepoTree | Error; sha?: string; downloadError?: Error } = {}) {
  const calls: string[] = [];
  const github: GithubClient = {
    getCommitSha: async () => {
      calls.push('sha');
      return opts.sha ?? COMMIT;
    },
    getTree: async () => {
      calls.push('tree');
      if (opts.tree instanceof Error) throw opts.tree;
      return (
        opts.tree ?? {
          sha: COMMIT,
          truncated: false,
          entries: INCLUDED.map((p) => ({ path: p, sha: GIT_BLOBS[p]! })),
        }
      );
    },
    getRaw: async () => {
      throw new Error('not used');
    },
    downloadTarball: async (_sha, _dest, onProgress) => {
      calls.push('download');
      if (opts.downloadError) throw opts.downloadError;
      onProgress?.(500, 2000);
      onProgress?.(2000, 2000);
    },
  };
  return { github, calls };
}

describe('firstSync', () => {
  it('writes only included files, swaps once, and returns blob shas', async () => {
    const f = makeFs();
    const { github } = makeGithub();
    const result = await firstSync({ github, fs: f.port });

    expect(result.commit).toBe(COMMIT);
    expect(result.files.map((x) => x.path).sort()).toEqual([...INCLUDED].sort());
    for (const file of result.files) expect(file.blobSha).toBe(GIT_BLOBS[file.path]);
    expect([...f.tmp.keys()].filter((k) => !k.startsWith('.')).sort()).toEqual(
      [...INCLUDED].sort(),
    );
    expect(utf8Decode(f.tmp.get('03-NodeJS/unicode-é.md')!)).toBe('# Héllo ✓\n');
    expect(f.log.filter((l) => l === 'commitTmp')).toHaveLength(1);
    expect(f.log).not.toContain('discardTmp');
    expect(f.log).toContain('removeTarball');
    expect(f.live()!.has('README.md')).toBe(true);
    expect(f.live()!.has('old.md')).toBe(false);
  });

  it('excludes .claude, CLAUDE.md and non-markdown files', async () => {
    const f = makeFs();
    const { github } = makeGithub();
    await firstSync({ github, fs: f.port });
    const keys = [...f.tmp.keys()];
    expect(keys.some((k) => k.includes('.claude'))).toBe(false);
    expect(keys).not.toContain('CLAUDE.md');
    expect(keys.some((k) => k.endsWith('.js'))).toBe(false);
  });

  it('writes a manifest with the commit and blob shas into the staged content', async () => {
    const f = makeFs();
    const { github } = makeGithub();
    await firstSync({ github, fs: f.port, now: () => new Date('2026-12-15T10:00:00Z') });
    const manifest = JSON.parse(utf8Decode(f.tmp.get('.manifest.json')!)) as {
      version: number;
      commit: string;
      syncedAt: string;
      files: Record<string, string>;
    };
    expect(manifest).toMatchObject({
      version: 1,
      commit: COMMIT,
      syncedAt: '2026-12-15T10:00:00.000Z',
    });
    expect(manifest.files).toEqual(GIT_BLOBS);
  });

  it('asks GitHub in order: sha, download, tree (3 calls)', async () => {
    const f = makeFs();
    const { github, calls } = makeGithub();
    await firstSync({ github, fs: f.port });
    expect(calls).toEqual(['sha', 'download', 'tree']);
  });

  it('reports phases in order with download bytes and file counts', async () => {
    const f = makeFs();
    const { github } = makeGithub();
    const seen: SyncProgress[] = [];
    await firstSync({ github, fs: f.port }, (p) => seen.push(p));
    const phases = seen.map((p) => p.phase).filter((p, i, a) => a.indexOf(p) === i);
    expect(phases).toEqual(['checking', 'downloading', 'unpacking', 'finalizing', 'done']);
    expect(seen.find((p) => p.phase === 'downloading' && p.bytes === 2000)).toMatchObject({
      totalBytes: 2000,
    });
    const last = [...seen].reverse().find((p) => p.phase === 'unpacking')!;
    expect(last).toMatchObject({ filesDone: INCLUDED.length, filesTotal: INCLUDED.length });
  });

  it('computes blob shas locally when the tree is truncated', async () => {
    const f = makeFs();
    const { github } = makeGithub({ tree: { sha: COMMIT, truncated: true, entries: [] } });
    const result = await firstSync({ github, fs: f.port });
    expect(result.truncatedTree).toBe(true);
    for (const file of result.files) expect(file.blobSha).toBe(GIT_BLOBS[file.path]);
  });

  it('computes a blob sha locally for a file the tree does not list', async () => {
    const f = makeFs();
    const entries = INCLUDED.filter((p) => p !== 'README.md').map((p) => ({
      path: p,
      sha: GIT_BLOBS[p]!,
    }));
    const { github } = makeGithub({ tree: { sha: COMMIT, truncated: false, entries } });
    const result = await firstSync({ github, fs: f.port });
    expect(result.files.find((x) => x.path === 'README.md')!.blobSha).toBe(GIT_BLOBS['README.md']);
  });
});

describe('firstSync: failure leaves the previous content live', () => {
  it('discards the staging folder when a write fails', async () => {
    const f = makeFs(FIXTURE, 3);
    const { github } = makeGithub();
    await expect(firstSync({ github, fs: f.port })).rejects.toThrow('disk full');
    expect(f.log).toContain('discardTmp');
    expect(f.log).not.toContain('commitTmp');
    expect(f.live()!.has('old.md')).toBe(true);
  });

  it('does not touch anything when the download fails', async () => {
    const f = makeFs();
    const { github } = makeGithub({ downloadError: new Error('net') });
    await expect(firstSync({ github, fs: f.port })).rejects.toThrow('net');
    expect(f.log).not.toContain('resetTmp');
    expect(f.log).not.toContain('commitTmp');
    expect(f.live()!.has('old.md')).toBe(true);
  });

  it('does not swap when the tree call fails', async () => {
    const f = makeFs();
    const { github } = makeGithub({ tree: new Error('rate limited') });
    await expect(firstSync({ github, fs: f.port })).rejects.toThrow('rate limited');
    expect(f.log).not.toContain('commitTmp');
    expect(f.live()!.has('old.md')).toBe(true);
  });

  it('refuses an archive with no included files', async () => {
    const tar = buildTar([{ name: 'top/other.txt', data: 'x' }]);
    const f = makeFs(gzip(tar));
    const { github } = makeGithub();
    await expect(firstSync({ github, fs: f.port })).rejects.toMatchObject({
      code: 'empty-archive',
    });
    expect(f.log).not.toContain('commitTmp');
    expect(f.live()!.has('old.md')).toBe(true);
  });

  it('rejects data that is not gzip', async () => {
    const f = makeFs(new Uint8Array([1, 2, 3, 4]));
    const { github } = makeGithub();
    const err = await firstSync({ github, fs: f.port }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err).toMatchObject({ code: 'bad-archive' });
    expect(f.log).not.toContain('commitTmp');
  });

  it('rejects an archive built from a different commit', async () => {
    const f = makeFs();
    const { github } = makeGithub({ sha: 'a'.repeat(40) });
    await expect(firstSync({ github, fs: f.port })).rejects.toMatchObject({ code: 'bad-archive' });
    expect(f.log).not.toContain('commitTmp');
  });
});

describe('firstSync: path safety', () => {
  it('skips traversal, absolute and backslash paths', async () => {
    const tar = buildTar([
      { name: 'pax_global_header', type: 'g', data: paxRecord('comment', COMMIT) },
      { name: 'top/03-NodeJS/ok.md', data: '# ok' },
      { name: 'top/03-NodeJS/../../escape.md', data: 'bad' },
      { name: 'top/03-NodeJS/..\\..\\win.md', data: 'bad' },
      { name: 'top//03-NodeJS/double.md', data: 'bad?' },
      { name: '/03-NodeJS/abs.md', data: 'bad' },
      { name: 'top/03-NodeJS/./dot.md', data: 'bad' },
    ]);
    const f = makeFs(gzip(tar));
    const { github } = makeGithub({
      tree: { sha: COMMIT, truncated: false, entries: [] },
    });
    const result = await firstSync({ github, fs: f.port });
    expect(result.files.map((x) => x.path)).toEqual(['03-NodeJS/ok.md']);
    expect(result.skipped).toBeGreaterThanOrEqual(4);
  });

  it('accepts an archive with no global comment', async () => {
    const tar = buildTar([{ name: 'top/03-NodeJS/ok.md', data: '# ok' }]);
    const f = makeFs(gzip(tar));
    const { github } = makeGithub({ tree: { sha: COMMIT, truncated: false, entries: [] } });
    const result = await firstSync({ github, fs: f.port });
    expect(result.files).toHaveLength(1);
  });
});
