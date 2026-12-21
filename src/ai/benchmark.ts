import { BENCH_NOTE, BENCH_QUESTION } from './catalog';

/** Fixed prompt for LLM benchmarks (§10.8): note block + question. */
export const BENCH_PROMPT =
  `Notes:\n[1] The JavaScript event loop\n${BENCH_NOTE}\n\nQuestion: ${BENCH_QUESTION} /no_think`;

/** Median of a non-empty array of numbers. */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : ((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Tokens per second: (numTokens − 1) ÷ elapsed seconds from first to last token.
 * Returns 0 when fewer than 2 tokens or zero elapsed time.
 */
export function calcTps(
  numTokens: number,
  firstTokenMs: number,
  lastTokenMs: number,
): number {
  if (numTokens <= 1 || lastTokenMs <= firstTokenMs) return 0;
  return (numTokens - 1) / ((lastTokenMs - firstTokenMs) / 1000);
}

/** Abstract LLM session interface for benchmarking. */
export interface BenchSession {
  reset(): void;
  sendMessage(
    text: string,
    onToken: (token: string) => void,
    config: { maxNewTokens: number; temperature: number; enableThinking: boolean },
  ): Promise<{ stats: { numTokens: number }[] }>;
  dispose(): void;
}

/** Per-run timing stats. */
export interface RunResult {
  ttftMs: number;
  tokPerSec: number;
}

/** Aggregated benchmark result. */
export interface BenchmarkResult {
  loadMs: number;
  ttftMs: number;
  tokPerSec: number;
}

/**
 * Runs 1 warm-up + 3 measured runs; returns median TTFT and TPS of the 3 real runs.
 * @param session An already-loaded LLM chat session.
 * @param loadMs Time taken to load the model, measured by the caller.
 */
export async function runBenchmark(
  session: BenchSession,
  loadMs: number,
): Promise<BenchmarkResult> {
  const realRuns: RunResult[] = [];

  for (let i = 0; i <= 3; i++) { // i = 0: warm-up; i = 1, 2, 3: real runs
    session.reset();

    let firstTokenMs = 0;
    let lastTokenMs = 0;
    let callbackCount = 0;
    const startMs = Date.now();

    const result = await session.sendMessage(
      BENCH_PROMPT,
      (token) => {
        const elapsed = Date.now() - startMs;
        if (callbackCount === 0) firstTokenMs = elapsed;
        lastTokenMs = elapsed;
        callbackCount++;
        // Suppress unused token warning.
        void token;
      },
      { maxNewTokens: 128, temperature: 0.2, enableThinking: false },
    );

    if (i > 0) { // exclude warm-up (i = 0)
      const libStats = result.stats[0];
      const numTokens = libStats?.numTokens ?? callbackCount;
      realRuns.push({
        ttftMs: firstTokenMs,
        tokPerSec: calcTps(numTokens, firstTokenMs, lastTokenMs),
      });
    }
  }

  return {
    loadMs: Math.round(loadMs),
    ttftMs: Math.round(median(realRuns.map(r => r.ttftMs))),
    tokPerSec: Math.round(median(realRuns.map(r => r.tokPerSec))),
  };
}
