import { ungzip } from 'pako';
import { CONTENT } from '../config/content';
import { utf8Encode } from '../utils/text';
import { gitBlobSha } from './blobSha';
import type { GithubClient } from './github';
import { untar } from './tar';

/** Where a sync went wrong beyond the network. */
export class SyncError extends Error {
  readonly code: 'bad-archive' | 'empty-archive' | 'bad-file';

  constructor(code: 'bad-archive' | 'empty-archive' | 'bad-file', message: string) {
    super(message);
    this.name = 'SyncError';
    this.code = code;
  }
}

/** File-system operations the sync needs (implemented with expo-file-system on the device). */
export interface ContentFs {
  /** Where the tarball is downloaded. */
  tarballUri: string;
  readBytes(uri: string): Promise<Uint8Array>;
  removeTarball(): Promise<void>;
  /** Empties and recreates the staging folder `content.tmp`. */
  resetTmp(): Promise<void>;
  /** Writes `relPath` under the staging folder, creating parents. */
  writeTmp(relPath: string, bytes: Uint8Array): Promise<void>;
  /** Replaces `content/` with the staging folder. */
  commitTmp(): Promise<void>;
  discardTmp(): Promise<void>;
}

/** What the first sync needs from the platform. */
export interface FirstSyncDeps {
  github: GithubClient;
  fs: ContentFs;
  include?: readonly RegExp[];
  exclude?: readonly RegExp[];
  now?: () => Date;
}

/** Stages of a sync, in order. */
export type SyncPhase =
  'checking' | 'downloading' | 'unpacking' | 'finalizing' | 'indexing' | 'done';

/** One progress update for the UI. */
export interface SyncProgress {
  phase: SyncPhase;
  bytes?: number;
  totalBytes?: number;
  filesDone?: number;
  filesTotal?: number;
}

/** A markdown file written by the sync. */
export interface SyncedFile {
  path: string;
  blobSha: string;
  size: number;
}

/** Outcome of a first sync. */
export interface SyncResult {
  commit: string;
  files: SyncedFile[];
  /** File entries in the archive that were not written (excluded or unsafe). */
  skipped: number;
  /** True when GitHub truncated the tree and blob SHAs were computed locally. */
  truncatedTree: boolean;
}

/** Name of the manifest written next to the notes (commit and blob SHAs). */
export const MANIFEST_FILE = '.manifest.json';

/** Drops the archive's top folder; returns null for empty, absolute or traversal paths. */
export function archivePath(raw: string): string | null {
  if (raw.startsWith('/') || raw.includes('\\') || raw.includes('\0')) return null;
  const segments = raw.split('/');
  if (segments.length < 2) return null;
  const rest = segments.slice(1);
  if (rest.some((s) => s === '' || s === '.' || s === '..')) return null;
  return rest.join('/');
}

/** True when `path` passes the include list and no exclude pattern matches. */
export function isIncluded(
  path: string,
  include: readonly RegExp[],
  exclude: readonly RegExp[],
): boolean {
  return include.some((re) => re.test(path)) && !exclude.some((re) => re.test(path));
}

/**
 * First sync (SPEC §6.2): latest commit → tarball → gunzip → untar → filter → stage in
 * `content.tmp` → swap. The tree call happens before anything is staged, so a failure at any
 * point leaves the previous `content/` untouched. Indexing and rendering are separate tasks.
 */
export async function firstSync(
  deps: FirstSyncDeps,
  onProgress: (p: SyncProgress) => void = () => undefined,
): Promise<SyncResult> {
  const { github, fs } = deps;
  const include = deps.include ?? CONTENT.include;
  const exclude = deps.exclude ?? CONTENT.exclude;
  const now = deps.now ?? (() => new Date());

  onProgress({ phase: 'checking' });
  const commit = await github.getCommitSha();

  onProgress({ phase: 'downloading', bytes: 0 });
  await github.downloadTarball(commit, fs.tarballUri, (bytes, totalBytes) =>
    onProgress({ phase: 'downloading', bytes, totalBytes }),
  );

  onProgress({ phase: 'unpacking', filesDone: 0 });
  const tree = await github.getTree(commit);
  const treeShas = new Map<string, string>();
  if (!tree.truncated) for (const e of tree.entries) treeShas.set(e.path, e.sha);

  let comment: string | undefined;
  const picked: { path: string; bytes: Uint8Array }[] = [];
  let skipped = 0;
  try {
    const tar = ungzip(await fs.readBytes(fs.tarballUri));
    for (const entry of untar(tar, (g) => {
      if (g.comment !== undefined) comment = g.comment;
    })) {
      const path = archivePath(entry.path);
      if (path !== null && isIncluded(path, include, exclude)) {
        picked.push({ path, bytes: entry.bytes });
      } else skipped++;
    }
  } catch (e) {
    throw new SyncError('bad-archive', e instanceof Error ? e.message : 'Unreadable archive');
  }
  if (comment !== undefined && comment.toLowerCase() !== commit.toLowerCase()) {
    throw new SyncError('bad-archive', 'Archive was built from a different commit');
  }
  if (picked.length === 0) {
    throw new SyncError('empty-archive', 'The archive contains no notes to index');
  }

  const files: SyncedFile[] = picked.map((f) => ({
    path: f.path,
    blobSha: treeShas.get(f.path) ?? gitBlobSha(f.bytes),
    size: f.bytes.length,
  }));

  await fs.resetTmp();
  try {
    for (let i = 0; i < picked.length; i++) {
      await fs.writeTmp(picked[i]!.path, picked[i]!.bytes);
      onProgress({ phase: 'unpacking', filesDone: i + 1, filesTotal: picked.length });
    }
    onProgress({ phase: 'finalizing' });
    const manifest = {
      version: 1,
      commit,
      syncedAt: now().toISOString(),
      files: Object.fromEntries(files.map((f) => [f.path, f.blobSha])),
    };
    await fs.writeTmp(MANIFEST_FILE, utf8Encode(JSON.stringify(manifest)));
    await fs.commitTmp();
  } catch (e) {
    await fs.discardTmp().catch(() => undefined);
    throw e;
  }
  await fs.removeTarball().catch(() => undefined);
  onProgress({ phase: 'done' });
  return { commit, files, skipped, truncatedTree: tree.truncated };
}
