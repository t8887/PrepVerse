import { CONTENT } from '../config/content';
import { mapPool } from '../utils/pool';
import { utf8Encode } from '../utils/text';
import { gitBlobSha } from './blobSha';
import { diffTrees, INCREMENTAL_LIMIT } from './diff';
import type { GithubClient } from './github';
import type { IndexInput } from './indexer';
import type { Manifest } from './manifest';
import { SyncError, type SyncProgress } from './syncService';

/** The live `content/` folder: individual notes plus the manifest. */
export interface ContentStore {
  readManifest(): Promise<Manifest | null>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  removeFile(path: string): Promise<void>;
  writeManifest(manifest: Manifest): Promise<void>;
}

/** What an incremental sync needs. */
export interface IncrementalDeps {
  github: GithubClient;
  store: ContentStore;
  include?: readonly RegExp[];
  exclude?: readonly RegExp[];
  now?: () => Date;
  /** Parallel raw downloads; default 4. */
  concurrency?: number;
  /** Added + modified notes above which a full sync is used; default 40. */
  limit?: number;
}

/** Result of an incremental sync attempt. */
export type IncrementalResult =
  | { status: 'up-to-date'; commit: string }
  | {
      status: 'updated';
      commit: string;
      added: number;
      modified: number;
      removed: number;
      /** Every note now in `content/`, for indexing. */
      files: IndexInput[];
    }
  | { status: 'needs-full'; reason: 'no-manifest' | 'too-many' | 'truncated-tree' };

/**
 * Incremental sync (SPEC §6.3): commit check → tree diff → download changed notes (4 at a
 * time, each checked against its tree SHA) → apply → manifest last. Nothing is written until
 * every download succeeded, and a crash while applying leaves the old manifest, so the next
 * sync sees the differences again and repairs them.
 */
export async function incrementalSync(
  deps: IncrementalDeps,
  onProgress: (p: SyncProgress) => void = () => undefined,
): Promise<IncrementalResult> {
  const { github, store } = deps;
  const include = deps.include ?? CONTENT.include;
  const exclude = deps.exclude ?? CONTENT.exclude;
  const now = deps.now ?? (() => new Date());

  const manifest = await store.readManifest();
  if (!manifest) return { status: 'needs-full', reason: 'no-manifest' };

  onProgress({ phase: 'checking' });
  const commit = await github.getCommitSha();
  if (commit === manifest.commit) return { status: 'up-to-date', commit };

  const tree = await github.getTree(commit);
  if (tree.truncated) return { status: 'needs-full', reason: 'truncated-tree' };

  const diff = diffTrees(
    new Map(Object.entries(manifest.files)),
    tree.entries,
    include,
    exclude,
    deps.limit ?? INCREMENTAL_LIMIT,
  );
  if (diff.needsFull) return { status: 'needs-full', reason: 'too-many' };

  const treeShas = new Map(tree.entries.map((e) => [e.path, e.sha]));
  const changed = [...diff.added, ...diff.modified];
  let done = 0;
  onProgress({ phase: 'downloading', filesDone: 0, filesTotal: changed.length });
  const downloaded = await mapPool(changed, deps.concurrency ?? 4, async (path) => {
    const bytes = await github.getRaw(commit, path);
    if (gitBlobSha(bytes) !== treeShas.get(path)) {
      throw new SyncError('bad-file', 'A downloaded note did not match its checksum');
    }
    onProgress({ phase: 'downloading', filesDone: ++done, filesTotal: changed.length });
    return { path, bytes };
  });

  onProgress({ phase: 'finalizing' });
  for (const f of downloaded) await store.writeFile(f.path, f.bytes);
  for (const p of diff.removed) await store.removeFile(p);

  const files: Record<string, string> = { ...manifest.files };
  for (const p of diff.removed) delete files[p];
  for (const p of changed) files[p] = treeShas.get(p)!;
  await store.writeManifest({ version: 1, commit, syncedAt: now().toISOString(), files });

  onProgress({ phase: 'done' });
  return {
    status: 'updated',
    commit,
    added: diff.added.length,
    modified: diff.modified.length,
    removed: diff.removed.length,
    files: Object.entries(files).map(([path, blobSha]) => ({ path, blobSha })),
  };
}

/** Bytes of a manifest as written to disk. */
export function manifestBytes(manifest: Manifest): Uint8Array {
  return utf8Encode(JSON.stringify(manifest));
}
