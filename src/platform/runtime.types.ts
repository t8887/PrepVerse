import type { Db } from '../db/Db';
import type { SyncRunnerDeps } from '../sync/syncRunner';

/** Everything that needs the phone (database, files, assets), behind one interface. */
export interface AppRuntime {
  /** False where the native pieces do not exist (the web preview). */
  available: boolean;
  /** Recovers an interrupted content swap, opens the database and runs migrations. */
  openDb(): Promise<Db>;
  /** Dependencies for `runSync`, wired to the device. */
  createSyncDeps(db: Db): SyncRunnerDeps;
  /** Copies the reader's scripts and fonts to `document/web/` when they are missing or outdated. */
  ensureWebAssets(): Promise<void>;
  /** `file://` URI of a cached render, or null when the file is missing. */
  renderFileUri(renderPath: string): string | null;
  /** Renders one note again and stores its render path. */
  rerenderNote(db: Db, path: string): Promise<void>;
}
