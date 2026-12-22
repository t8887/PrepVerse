import type { CatalogEntry } from './catalog';
import { getExecuTorchConfig, ensureDownloaded } from './modelFiles';
import { useModelStore } from './modelStore';
import { log } from '../utils/log';

interface ActiveDownload {
  ac: AbortController;
}

/** Module-level registry of running downloads, keyed by catalog entry id. */
const _downloads = new Map<string, ActiveDownload>();

/**
 * Starts a background download for the given catalog entry.
 * If a download for this entry is already in progress, does nothing.
 * On completion, sets the model store to ready; on failure, sets failed or absent.
 */
export function startDownload(entry: CatalogEntry): void {
  if (_downloads.has(entry.id)) return;
  const cfg = getExecuTorchConfig(entry.id);
  if (!cfg) return;

  const ac = new AbortController();
  _downloads.set(entry.id, { ac });
  useModelStore.getState().setDownloading(entry.id, 0);

  ensureDownloaded(cfg, entry, {
    onProgress: p => useModelStore.getState().setDownloading(entry.id, p),
    signal: ac.signal,
  })
    .then(() => {
      _downloads.delete(entry.id);
      useModelStore.getState().setReady(entry.id);
    })
    .catch((e: unknown) => {
      _downloads.delete(entry.id);
      if (ac.signal.aborted) {
        useModelStore.getState().setAbsent(entry.id);
      } else {
        log('downloadManager.failed');
        useModelStore.getState().setFailed(
          entry.id,
          e instanceof Error ? e.message : 'Unknown error',
        );
      }
    });
}

/**
 * Cancels a running download for the given entry id.
 * If the entry is not currently downloading, does nothing.
 */
export function cancelDownload(entryId: string): void {
  const dl = _downloads.get(entryId);
  if (!dl) return;
  _downloads.delete(entryId);
  dl.ac.abort();
}

/** Returns true if a download is currently in progress for the given entry id. */
export function isDownloading(entryId: string): boolean {
  return _downloads.has(entryId);
}

/** Exposed for tests only — aborts all active downloads and clears the registry. */
export function _resetForTests(): void {
  for (const dl of _downloads.values()) dl.ac.abort();
  _downloads.clear();
}
