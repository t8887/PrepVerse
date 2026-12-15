import type { SyncOutcome } from './syncRunner';

/** What the background task needs from the platform and settings. */
export interface BackgroundSyncDeps {
  isWifi(): Promise<boolean>;
  /** The "Auto-sync on Wi-Fi" setting (default on). */
  isAutoSyncEnabled(): Promise<boolean>;
  run(): Promise<SyncOutcome>;
}

/** `skipped` is not a failure: conditions simply were not right. */
export type BackgroundResult = 'success' | 'failed' | 'skipped';

/**
 * The body of the daily task (SPEC §6.6): sync only on Wi-Fi and only when auto-sync is on.
 * Embeddings are never computed here. Never throws.
 */
export async function runBackgroundSync(deps: BackgroundSyncDeps): Promise<BackgroundResult> {
  try {
    if (!(await deps.isAutoSyncEnabled())) return 'skipped';
    if (!(await deps.isWifi())) return 'skipped';
    const outcome = await deps.run();
    return outcome.ok ? 'success' : 'failed';
  } catch {
    return 'failed';
  }
}
