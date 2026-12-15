import { EmbeddingJob, type Embedder } from '../embeddingJob';
import { chunksRepo } from '../../db/repositories';
import { openMigratedDb } from '../../db/__tests__/testDb';
import type { Db } from '../../db/Db';

const EMBED_DIM = 384;

/** Inserts n minimal chunks (embedded=0) and returns their ids. */
async function seedChunks(db: Db, n: number): Promise<number[]> {
  // files row required by FK on chunks.path
  await db.run(
    `INSERT OR IGNORE INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta, word_count, indexed_at)
     VALUES ('test.md', 'sha0', '00-Test', 0, 'test', 'Test', 0, 0, 10, '2026-01-01T00:00:00.000Z')`,
  );
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = await db.run(
      `INSERT INTO chunks(path, kind, heading_path, anchor, start_line, end_line, text, embed_text)
       VALUES ('test.md', 'text', '', 'h1', 1, 2, ?, ?)`,
      [`text ${i}`, `embed ${i}`],
    );
    ids.push(r.lastInsertRowId);
  }
  return ids;
}

function countVec(db: Db): Promise<number> {
  return db.get<{ c: number }>('SELECT COUNT(*) AS c FROM chunk_vec').then((r) => r?.c ?? 0);
}

function makeEmbedder(opts: { delay?: number; onEmbed?: (text: string) => void } = {}): Embedder {
  return {
    async embed(text) {
      opts.onEmbed?.(text);
      if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
      return new Float32Array(EMBED_DIM).fill(0.1);
    },
  };
}

describe('EmbeddingJob', () => {
  it('embeds all pending chunks and writes to chunk_vec', async () => {
    const db = await openMigratedDb();
    await seedChunks(db, 5);
    const job = new EmbeddingJob(db, makeEmbedder());
    await job.run();
    expect(await chunksRepo.pendingCount(db)).toBe(0);
    expect(await countVec(db)).toBe(5);
    db.close();
  });

  it('marks chunks as embedded after each batch', async () => {
    const db = await openMigratedDb();
    const ids = await seedChunks(db, 4);
    const job = new EmbeddingJob(db, makeEmbedder(), { batchSize: 2 });
    await job.run();
    // All should now be embedded=1
    for (const id of ids) {
      const row = await db.get<{ embedded: number }>('SELECT embedded FROM chunks WHERE id = ?', [id]);
      expect(row?.embedded).toBe(1);
    }
    db.close();
  });

  it('reports progress after each batch via onProgress', async () => {
    const db = await openMigratedDb();
    await seedChunks(db, 6);
    const counts: number[] = [];
    const job = new EmbeddingJob(db, makeEmbedder(), {
      batchSize: 2,
      onProgress: (n) => counts.push(n),
    });
    await job.run();
    expect(counts).toEqual([4, 2, 0]);
    db.close();
  });

  it('no-ops when there are no pending chunks', async () => {
    const db = await openMigratedDb();
    let calls = 0;
    const job = new EmbeddingJob(db, { embed: async () => { calls++; return new Float32Array(EMBED_DIM); } });
    await job.run();
    expect(calls).toBe(0);
    db.close();
  });

  it('cancel stops the job and already-embedded chunks are persisted', async () => {
    const db = await openMigratedDb();
    await seedChunks(db, 10);
    let callCount = 0;
    const job = new EmbeddingJob(db, {
      embed: async (text) => {
        callCount++;
        if (callCount === 3) job.cancel(); // cancel mid-batch
        return new Float32Array(EMBED_DIM).fill(0.2);
      },
    }, { batchSize: 10 });
    await job.run();
    // At least the already-embedded ones (before cancel) are marked
    const pending = await chunksRepo.pendingCount(db);
    expect(pending).toBeLessThan(10);
  });

  it('pause suspends between batches and resume continues to completion', async () => {
    const db = await openMigratedDb();
    await seedChunks(db, 4);
    const job = new EmbeddingJob(db, makeEmbedder(), { batchSize: 2 });

    // Pause before the job starts (it will wait on first iteration)
    job.pause();

    const runPromise = job.run();
    // Job is paused; pending should still be 4
    expect(await chunksRepo.pendingCount(db)).toBe(4);

    // Resume and let it finish
    job.resume();
    await runPromise;
    expect(await chunksRepo.pendingCount(db)).toBe(0);
    db.close();
  });
});
