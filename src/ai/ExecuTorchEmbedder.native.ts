import { createTextEmbedder, download, models } from 'react-native-executorch';
import type { Embedder } from './embeddingJob';

export type { Embedder };

let sharedEmbedder: Awaited<ReturnType<typeof createTextEmbedder>> | null = null;

/**
 * Lazily loads the shared all-MiniLM-L6-v2 embedder.
 * Calls download() first to resolve all URLs to local filesystem paths before
 * passing to createTextEmbedder — the native loader requires local paths (D-083).
 */
export async function loadEmbedder(): Promise<Embedder> {
  if (!sharedEmbedder) {
    // XNNPACK_INT8 avoids the Vulkan fp16 AccessFailed on POCO F7 (D-079).
    // download() resolves all remote URLs to local cache paths before loading.
    const localConfig = await download(
      models.textEmbeddings.ALL_MINILM_L6_V2.XNNPACK_INT8,
    );
    sharedEmbedder = await createTextEmbedder(localConfig);
  }
  return { embed: (text) => sharedEmbedder!.embed(text) };
}

/** Releases the native embedder. Call when the app moves to the background. */
export function disposeEmbedder(): void {
  sharedEmbedder?.dispose();
  sharedEmbedder = null;
}
