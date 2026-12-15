import { chunksRepo } from '../db/repositories';
import type { Db } from '../db/Db';

/** Minimal interface the job needs from the embedding model. */
export interface Embedder {
  /** Embed a single string and return a 384-dimension Float32Array. */
  embed(text: string): Promise<Float32Array>;
}

/** Options for EmbeddingJob. */
export interface EmbeddingJobOptions {
  /** How many chunks to embed per batch (default 32). */
  batchSize?: number;
  /** Called after each batch with the number of chunks still pending. */
  onProgress?: (pending: number) => void;
}

/**
 * Embeds every `embedded = 0` chunk into `chunk_vec` in batches.
 * Call `pause()` / `resume()` to suspend between batches (e.g. on AppState change).
 * Call `cancel()` to abort. The job is single-use; create a new instance to restart.
 */
export class EmbeddingJob {
  private _paused = false;
  private _cancelled = false;
  private _resumeCallback: (() => void) | null = null;

  constructor(
    private readonly db: Db,
    private readonly embedder: Embedder,
    private readonly options: EmbeddingJobOptions = {},
  ) {}

  /** Suspend after the current item finishes; has no effect once cancelled. */
  pause(): void {
    if (this._cancelled) return;
    this._paused = true;
  }

  /** Resume a paused job; has no effect once cancelled. */
  resume(): void {
    if (this._cancelled) return;
    this._paused = false;
    if (this._resumeCallback) {
      const cb = this._resumeCallback;
      this._resumeCallback = null;
      cb();
    }
  }

  /** Stop the job immediately (after the current embed() awaits). */
  cancel(): void {
    this._cancelled = true;
    this._paused = false;
    if (this._resumeCallback) {
      const cb = this._resumeCallback;
      this._resumeCallback = null;
      cb();
    }
  }

  private waitForResume(): Promise<void> {
    if (!this._paused || this._cancelled) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this._resumeCallback = resolve;
    });
  }

  /** Runs the embedding loop. Resolves when all chunks are embedded or the job is cancelled. */
  async run(): Promise<void> {
    const batchSize = this.options.batchSize ?? 32;
    const { onProgress } = this.options;

    while (!this._cancelled) {
      await this.waitForResume();
      if (this._cancelled) break;

      const batch = await chunksRepo.pendingEmbedding(this.db, batchSize);
      if (batch.length === 0) break;

      const embeddedIds: number[] = [];
      for (const chunk of batch) {
        if (this._cancelled) break;
        const vec = await this.embedder.embed(chunk.embed_text);
        await chunksRepo.saveEmbedding(this.db, chunk.id, new Uint8Array(vec.buffer));
        embeddedIds.push(chunk.id);
      }

      if (embeddedIds.length > 0) {
        await chunksRepo.markEmbedded(this.db, embeddedIds);
        const pending = await chunksRepo.pendingCount(this.db);
        onProgress?.(pending);
      }
    }
  }
}
