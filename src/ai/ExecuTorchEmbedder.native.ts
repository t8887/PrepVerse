import { createTextEmbedder, models } from 'react-native-executorch';
import type { Embedder } from './embeddingJob';

export type { Embedder };

let sharedEmbedder: Awaited<ReturnType<typeof createTextEmbedder>> | null = null;

/** Lazily loads the shared all-MiniLM-L6-v2 embedder. Stays loaded while the app is foregrounded. */
export async function loadEmbedder(): Promise<Embedder> {
  if (!sharedEmbedder) {
    // DEFAULT resolves to VULKAN_FP16 on Android (backend order: qnn > vulkan > xnnpack)
    // but Vulkan fp16 fails on the POCO F7 (Error::AccessFailed). Use XNNPACK_INT8
    // which runs on the CPU and is universally supported. See D-079.
    sharedEmbedder = await createTextEmbedder(
      models.textEmbeddings.ALL_MINILM_L6_V2.XNNPACK_INT8,
    );
  }
  return { embed: (text) => sharedEmbedder!.embed(text) };
}

/** Releases the native embedder. Call when the app moves to the background. */
export function disposeEmbedder(): void {
  sharedEmbedder?.dispose();
  sharedEmbedder = null;
}
