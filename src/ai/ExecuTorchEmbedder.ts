export type { Embedder } from './embeddingJob';

/** Not supported outside the Android build. */
export function loadEmbedder(): Promise<never> {
  return Promise.reject(new Error('ExecuTorchEmbedder requires the Android build'));
}

/** No-op on web. */
export function disposeEmbedder(): void {}
