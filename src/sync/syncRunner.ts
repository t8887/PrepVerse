import type { Db } from '../db/Db';
import { GithubError, rateLimitMessage, type GithubClient } from './github';
import { incrementalSync, type ContentStore } from './incrementalSync';
import { indexFiles, type ContentSource, type IndexSummary, type RenderPort } from './indexer';
import { firstSync, SyncError, type ContentFs, type SyncProgress } from './syncService';

/** Everything one sync run needs. */
export interface SyncRunnerDeps {
  github: GithubClient;
  fs: ContentFs;
  store: ContentStore;
  db: Db;
  source: ContentSource;
  /** Renders notes to cached HTML while indexing (omit to skip rendering). */
  render?: RenderPort;
  /** Quick connectivity check so offline fails fast instead of after the retry backoff. */
  isOnline?: () => Promise<boolean>;
  onProgress?: (p: SyncProgress) => void;
  yieldToUi?: () => Promise<void>;
  now?: () => Date;
}

/** How a sync run ended. Messages are short and never contain note text. */
export type SyncOutcome =
  | {
      ok: true;
      kind: 'up-to-date' | 'incremental' | 'full';
      commit: string;
      added: number;
      updated: number;
      removed: number;
      message: string;
      index: IndexSummary;
    }
  | {
      ok: false;
      error: 'offline' | 'rate-limit' | 'not-found' | 'failed';
      message: string;
      /** When a rate limit lifts. */
      retryAt?: Date;
    };

/** "2 updated · 1 added · 3 removed", or "Up to date" when all three are zero. */
export function summaryMessage(added: number, updated: number, removed: number): string {
  if (added + updated + removed === 0) return 'Up to date';
  return `${updated} updated · ${added} added · ${removed} removed`;
}

function failure(err: unknown): SyncOutcome {
  if (err instanceof GithubError) {
    if (err.kind === 'network') {
      return { ok: false, error: 'offline', message: 'Offline · showing your last sync' };
    }
    if (err.kind === 'rate-limit') {
      return {
        ok: false,
        error: 'rate-limit',
        message: rateLimitMessage(err.resetAt),
        ...(err.resetAt ? { retryAt: err.resetAt } : {}),
      };
    }
    if (err.kind === 'not-found') {
      return {
        ok: false,
        error: 'not-found',
        message: 'Repository not found · check Settings › Sync',
      };
    }
  }
  const detail = err instanceof SyncError ? err.code : 'unexpected';
  return { ok: false, error: 'failed', message: `Sync failed (${detail})` };
}

/**
 * One sync: fast offline check, then incremental when a manifest exists (full when it is
 * missing, the change is large or the tree is truncated), then an index pass. Indexing runs
 * even when up to date, so a crash between sync and index heals itself. Never throws.
 */
export async function runSync(deps: SyncRunnerDeps): Promise<SyncOutcome> {
  const report = deps.onProgress ?? (() => undefined);
  try {
    if (deps.isOnline && !(await deps.isOnline())) {
      return { ok: false, error: 'offline', message: 'Offline · showing your last sync' };
    }

    const inc = await incrementalSync(
      { github: deps.github, store: deps.store, ...(deps.now ? { now: deps.now } : {}) },
      report,
    );

    let kind: 'up-to-date' | 'incremental' | 'full';
    let added = 0;
    let updated = 0;
    let removed = 0;
    if (inc.status === 'needs-full') {
      await firstSync(
        { github: deps.github, fs: deps.fs, ...(deps.now ? { now: deps.now } : {}) },
        report,
      );
      kind = 'full';
    } else if (inc.status === 'updated') {
      kind = 'incremental';
      added = inc.added;
      updated = inc.modified;
      removed = inc.removed;
    } else {
      kind = 'up-to-date';
    }

    const manifest = await deps.store.readManifest();
    if (!manifest) throw new SyncError('bad-archive', 'Manifest missing after sync');
    const files = Object.entries(manifest.files).map(([path, blobSha]) => ({ path, blobSha }));
    if (kind === 'full') added = files.length;

    const index = await indexFiles(deps.db, deps.source, files, {
      commit: manifest.commit,
      ...(deps.render ? { render: deps.render } : {}),
      ...(deps.yieldToUi ? { yieldToUi: deps.yieldToUi } : {}),
      ...(deps.now ? { now: deps.now } : {}),
      onProgress: (p) => report({ phase: 'indexing', filesDone: p.done, filesTotal: p.total }),
    });
    report({ phase: 'done' });

    return {
      ok: true,
      kind,
      commit: manifest.commit,
      added,
      updated,
      removed,
      message:
        kind === 'full' ? `Synced ${files.length} notes` : summaryMessage(added, updated, removed),
      index,
    };
  } catch (err) {
    return failure(err);
  }
}
