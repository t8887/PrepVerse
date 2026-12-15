import { runBackgroundSync } from '../backgroundSync';
import type { SyncOutcome } from '../syncRunner';

const okOutcome = { ok: true, kind: 'up-to-date' } as SyncOutcome;
const offline: SyncOutcome = { ok: false, error: 'offline', message: 'Offline' };

function make(over: Partial<Parameters<typeof runBackgroundSync>[0]> = {}) {
  const run = jest.fn(async () => okOutcome);
  const deps = {
    isWifi: async () => true,
    isAutoSyncEnabled: async () => true,
    run,
    ...over,
  };
  return { deps, run };
}

describe('runBackgroundSync', () => {
  it('syncs on Wi-Fi when auto-sync is on', async () => {
    const { deps, run } = make();
    await expect(runBackgroundSync(deps)).resolves.toBe('success');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('skips on mobile data or no network, without calling the sync', async () => {
    const { deps, run } = make({ isWifi: async () => false });
    await expect(runBackgroundSync(deps)).resolves.toBe('skipped');
    expect(run).not.toHaveBeenCalled();
  });

  it('skips when auto-sync on Wi-Fi is switched off', async () => {
    const { deps, run } = make({ isAutoSyncEnabled: async () => false });
    await expect(runBackgroundSync(deps)).resolves.toBe('skipped');
    expect(run).not.toHaveBeenCalled();
  });

  it('reports failure for a failed outcome and for a thrown error, never throwing', async () => {
    await expect(runBackgroundSync(make({ run: async () => offline }).deps)).resolves.toBe(
      'failed',
    );
    await expect(
      runBackgroundSync(
        make({
          run: async () => {
            throw new Error('x');
          },
        }).deps,
      ),
    ).resolves.toBe('failed');
    await expect(
      runBackgroundSync(
        make({
          isWifi: async () => {
            throw new Error('no module');
          },
        }).deps,
      ),
    ).resolves.toBe('failed');
  });
});
