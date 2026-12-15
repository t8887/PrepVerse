import { createSyncController } from '../syncController';
import type { SyncOutcome } from '../syncRunner';
import type { SyncProgress } from '../syncService';

const okOutcome: SyncOutcome = {
  ok: true,
  kind: 'up-to-date',
  commit: 'abc',
  added: 0,
  updated: 0,
  removed: 0,
  message: 'Up to date',
  index: {
    total: 0,
    indexed: 0,
    skipped: 0,
    removed: 0,
    failed: [],
    rendered: 0,
    renderFailed: [],
    sections: 0,
    chunks: 0,
    links: 0,
    warnings: 0,
    cards: { added: 0, updated: 0, deactivated: 0 },
    parseMs: 0,
    dbMs: 0,
    totalMs: 0,
    slowest: null,
  },
};

const limited = (at: Date): SyncOutcome => ({
  ok: false,
  error: 'rate-limit',
  message: 'GitHub limit reached',
  retryAt: at,
});

function fakeTimers() {
  const timers: { id: number; fn: () => void; ms: number; cleared: boolean }[] = [];
  return {
    timers,
    setTimer: (fn: () => void, ms: number) => {
      const t = { id: timers.length + 1, fn, ms, cleared: false };
      timers.push(t);
      return t.id;
    },
    clearTimer: (id: unknown) => {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    fire: (i: number) => timers[i]!.fn(),
  };
}

const NOW = new Date('2026-12-15T10:00:00Z');

describe('createSyncController', () => {
  it('runs one sync at a time and shares the result with concurrent callers', async () => {
    let runs = 0;
    let release!: (o: SyncOutcome) => void;
    const c = createSyncController(
      () => {
        runs++;
        return new Promise<SyncOutcome>((r) => (release = r));
      },
      { now: () => NOW },
    );
    const a = c.sync();
    const b = c.sync();
    expect(c.getState().status).toBe('syncing');
    release(okOutcome);
    expect(await a).toBe(okOutcome);
    expect(await b).toBe(okOutcome);
    expect(runs).toBe(1);
    expect(c.getState()).toMatchObject({ status: 'idle', last: okOutcome });
  });

  it('publishes progress and state changes to subscribers, and can unsubscribe', async () => {
    const seen: string[] = [];
    const c = createSyncController(
      async (onProgress) => {
        onProgress({ phase: 'downloading', bytes: 5 } as SyncProgress);
        return okOutcome;
      },
      { now: () => NOW },
    );
    const off = c.subscribe((s) => seen.push(`${s.status}:${s.progress?.phase ?? '-'}`));
    await c.sync();
    off();
    await c.sync();
    expect(seen).toEqual(['syncing:-', 'syncing:downloading', 'idle:-']);
  });

  it('turns a thrown error into a failed outcome instead of rejecting', async () => {
    const c = createSyncController(
      async () => {
        throw new Error('boom');
      },
      { now: () => NOW },
    );
    await expect(c.sync()).resolves.toMatchObject({ ok: false, error: 'failed' });
    expect(c.getState().status).toBe('idle');
  });

  it('schedules exactly one automatic retry after a rate limit', async () => {
    const t = fakeTimers();
    const retryAt = new Date(NOW.getTime() + 60_000);
    let runs = 0;
    const c = createSyncController(async () => (++runs < 10 ? limited(retryAt) : okOutcome), {
      now: () => NOW,
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
      retryPaddingMs: 5000,
    });
    await c.sync();
    expect(t.timers).toHaveLength(1);
    expect(t.timers[0]!.ms).toBe(65_000);
    expect(c.getState().retryAt).toEqual(retryAt);

    t.fire(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2);
    expect(t.timers).toHaveLength(1);
    expect(c.getState().retryAt).toBeNull();
  });

  it('cancels a pending retry when the user syncs by hand, and when a sync succeeds', async () => {
    const t = fakeTimers();
    const retryAt = new Date(NOW.getTime() + 60_000);
    const outcomes = [limited(retryAt), okOutcome];
    const c = createSyncController(async () => outcomes.shift()!, {
      now: () => NOW,
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    });
    await c.sync();
    expect(t.timers[0]!.cleared).toBe(false);
    await c.sync();
    expect(t.timers[0]!.cleared).toBe(true);
    expect(c.getState().retryAt).toBeNull();
  });
});
