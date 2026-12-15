import type { AppRuntime } from './runtime.types';

const unavailable = (): never => {
  throw new Error('This needs the Android app');
};

/** Fallback runtime for the web preview and type-checking; Android uses `runtime.native.ts`. */
export const runtime: AppRuntime = {
  available: false,
  openDb: async () => unavailable(),
  createSyncDeps: () => unavailable(),
  ensureWebAssets: async () => unavailable(),
  renderFileUri: () => null,
  rerenderNote: async () => unavailable(),
};
