import type { SyncOutcome } from './syncRunner';
import type { SyncProgress } from './syncService';

/** What the UI shows about syncing. */
export interface SyncState {
  status: 'idle' | 'syncing';
  progress: SyncProgress | null;
  last: SyncOutcome | null;
  /** When the one automatic retry after a rate limit will run. */
  retryAt: Date | null;
}

/** Runs syncs one at a time and tells subscribers what is happening. */
export interface SyncController {
  getState(): SyncState;
  subscribe(listener: (state: SyncState) => void): () => void;
  /** Starts a sync, or joins the one in flight. Never rejects. */
  sync(): Promise<SyncOutcome>;
}

/** Timer and clock hooks, replaceable in tests. */
export interface ControllerOptions {
  now?: () => Date;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Extra wait after a rate limit's reset time before retrying; default 5 s. */
  retryPaddingMs?: number;
}

/**
 * Wraps `run` so only one sync is active, progress is observable, and a rate-limited sync
 * is retried once automatically after the limit lifts (foreground only; a manual sync or a
 * success cancels the pending retry).
 */
export function createSyncController(
  run: (onProgress: (p: SyncProgress) => void) => Promise<SyncOutcome>,
  options: ControllerOptions = {},
): SyncController {
  const now = options.now ?? (() => new Date());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const padding = options.retryPaddingMs ?? 5000;

  let state: SyncState = { status: 'idle', progress: null, last: null, retryAt: null };
  let inFlight: Promise<SyncOutcome> | null = null;
  let timer: unknown = null;
  const listeners = new Set<(s: SyncState) => void>();

  const set = (next: Partial<SyncState>): void => {
    state = { ...state, ...next };
    for (const l of listeners) l(state);
  };

  const cancelRetry = (): void => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const start = (isRetry: boolean): Promise<SyncOutcome> => {
    if (inFlight) return inFlight;
    cancelRetry();
    set({ status: 'syncing', progress: null, retryAt: null });
    const p = (async (): Promise<SyncOutcome> => {
      let outcome: SyncOutcome;
      try {
        outcome = await run((progress) => set({ progress }));
      } catch {
        outcome = { ok: false, error: 'failed', message: 'Sync failed (unexpected)' };
      }
      let retryAt: Date | null = null;
      if (!outcome.ok && outcome.error === 'rate-limit' && outcome.retryAt && !isRetry) {
        retryAt = outcome.retryAt;
        const wait = Math.max(0, outcome.retryAt.getTime() - now().getTime()) + padding;
        timer = setTimer(() => {
          timer = null;
          void start(true);
        }, wait);
      }
      inFlight = null;
      set({ status: 'idle', progress: null, last: outcome, retryAt });
      return outcome;
    })();
    inFlight = p;
    return p;
  };

  return {
    getState: () => state,
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    sync: () => start(false),
  };
}
