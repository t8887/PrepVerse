import fs from 'fs';
import path from 'path';
import { ungzip } from 'pako';
import { utf8Decode, utf8Encode } from '../../utils/text';
import { gitBlobSha } from '../blobSha';
import type { GithubClient, RepoTree } from '../github';
import { parseManifest, type Manifest } from '../manifest';
import type { ContentSource } from '../indexer';
import { archivePath, type ContentFs } from '../syncService';
import { untar } from '../tar';
import type { ContentStore } from '../incrementalSync';

const FIXTURE = new Uint8Array(
  fs.readFileSync(path.join(__dirname, '../../../test/fixtures/git-archive.tar.gz')),
);

/** Commit recorded in the fixture archive's PAX header. */
export const FIXTURE_COMMIT = '66d5f3668dd1c97883a13b443c37f5c28654746e';

/** Notes in the fixture archive that pass the include rules. */
export const FIXTURE_NOTES = [
  '01-JavaScript/' + 'a'.repeat(60) + '/' + 'b'.repeat(60) + '/prefix-split.md',
  '03-NodeJS/01-event-loop.md',
  '03-NodeJS/multi-block.md',
  '03-NodeJS/unicode-é.md',
  '12-Company/acme.md',
  'README.md',
  '_meta/NOTES.md',
];

/** Contents of every file in the fixture archive, keyed by repo path. */
export function fixtureFiles(): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const e of untar(ungzip(FIXTURE))) {
    const p = archivePath(e.path);
    if (p) out.set(p, e.bytes);
  }
  return out;
}

/**
 * An in-memory GitHub plus device: `remote` is the repo at `remoteCommit`; `live` is the
 * `content/` folder. Implements the sync ports so whole flows can run in Node.
 */
export function makeWorld(initialCommit = FIXTURE_COMMIT) {
  const remote = fixtureFiles();
  const state = {
    remoteCommit: initialCommit,
    live: new Map<string, Uint8Array>(),
    tmp: new Map<string, Uint8Array>(),
    calls: [] as string[],
    failRaw: null as Error | null,
    failWriteAt: Infinity,
    writes: 0,
    maxInFlight: 0,
    inFlight: 0,
    truncated: false,
  };

  const tree = (): RepoTree => ({
    sha: state.remoteCommit,
    truncated: state.truncated,
    entries: [...remote.entries()].map(([p, b]) => ({ path: p, sha: gitBlobSha(b) })),
  });

  const github: GithubClient = {
    getCommitSha: async () => {
      state.calls.push('sha');
      return state.remoteCommit;
    },
    getTree: async () => {
      state.calls.push('tree');
      return tree();
    },
    getRaw: async (_sha, p) => {
      state.calls.push(`raw:${p}`);
      state.inFlight++;
      state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
      await new Promise((r) => setTimeout(r, 1));
      state.inFlight--;
      if (state.failRaw) throw state.failRaw;
      const b = remote.get(p);
      if (!b) throw new Error('404');
      return b;
    },
    downloadTarball: async () => {
      state.calls.push('tarball');
    },
  };

  const readLiveManifest = (): Manifest | null => {
    const raw = state.live.get('.manifest.json');
    return raw ? parseManifest(JSON.parse(utf8Decode(raw))) : null;
  };

  const store: ContentStore = {
    readManifest: async () => readLiveManifest(),
    writeFile: async (p, bytes) => {
      if (++state.writes > state.failWriteAt) throw new Error('disk full');
      state.live.set(p, bytes);
    },
    removeFile: async (p) => {
      state.live.delete(p);
    },
    writeManifest: async (m) => {
      state.live.set('.manifest.json', utf8Encode(JSON.stringify(m)));
    },
  };

  const fsPort: ContentFs = {
    tarballUri: 'mem://tarball',
    readBytes: async () => FIXTURE,
    removeTarball: async () => undefined,
    resetTmp: async () => state.tmp.clear(),
    writeTmp: async (p, b) => {
      state.tmp.set(p, b);
    },
    commitTmp: async () => {
      state.live = new Map(state.tmp);
    },
    discardTmp: async () => state.tmp.clear(),
  };

  const source: ContentSource = {
    read: async (p) => {
      const b = state.live.get(p);
      if (!b) throw new Error('no such note');
      return utf8Decode(b);
    },
  };

  return { remote, state, github, store, fs: fsPort, source, readLiveManifest };
}

/** The world as it is right after a first sync of the fixture archive. */
export function syncedWorld() {
  const w = makeWorld();
  for (const p of FIXTURE_NOTES) w.state.live.set(p, w.remote.get(p)!);
  const files = Object.fromEntries(FIXTURE_NOTES.map((p) => [p, gitBlobSha(w.remote.get(p)!)]));
  w.state.live.set(
    '.manifest.json',
    utf8Encode(
      JSON.stringify({
        version: 1,
        commit: FIXTURE_COMMIT,
        syncedAt: '2026-12-14T00:00:00.000Z',
        files,
      }),
    ),
  );
  return w;
}
