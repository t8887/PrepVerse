import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { migrate } from '../db/migrate';
import { openExpoDb } from '../db/expoDb';
import { log } from '../utils/log';
import { runBackgroundSync } from './backgroundSync';
import { runSync } from './syncRunner';
import { createDeviceSyncDeps, isOnWifi } from './syncRuntime';

/** Name of the daily sync task. */
export const BACKGROUND_SYNC_TASK = 'prepverse-daily-sync';

/** Minimum minutes between runs (the system may wait longer). */
const DAILY_MINUTES = 24 * 60;

/**
 * Defines the task. Call it once at the top level of the root module (not inside a
 * component): when Android starts the app in the background no components are mounted.
 * `isAutoSyncEnabled` reads the "Auto-sync on Wi-Fi" setting.
 */
export function defineBackgroundSyncTask(isAutoSyncEnabled: () => Promise<boolean>): void {
  TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
    const db = await openExpoDb();
    try {
      await migrate(db);
      const result = await runBackgroundSync({
        isWifi: isOnWifi,
        isAutoSyncEnabled,
        run: () => runSync(createDeviceSyncDeps(db)),
      });
      log('sync.background', { success: result === 'success', skipped: result === 'skipped' });
      return result === 'failed'
        ? BackgroundTask.BackgroundTaskResult.Failed
        : BackgroundTask.BackgroundTaskResult.Success;
    } finally {
      await db.close();
    }
  });
}

/** Schedules the daily task (idempotent). */
export async function registerBackgroundSync(): Promise<void> {
  await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, { minimumInterval: DAILY_MINUTES });
}

/** Stops the daily task. */
export async function unregisterBackgroundSync(): Promise<void> {
  await BackgroundTask.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
}
