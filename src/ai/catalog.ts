import { MMKV } from 'react-native-mmkv';

/** One entry in the on-device AI model catalogue (§10.2). */
export interface CatalogEntry {
  /** Stable identifier used in settings and benchmarks. */
  id: string;
  /** Human-readable display name. */
  label: string;
  /** Functional category of the model. */
  kind: 'embedder' | 'generator' | 'stt' | 'tts';
  /** Inference runtime that runs this model. */
  runtime: 'executorch' | 'litertlm' | 'mlkit';
  /** Download size in megabytes. */
  sizeMB: number;
  /** SPDX identifier or short licence name. */
  license: string;
  /** Optional row note (e.g. pending task). */
  note?: string;
  /** True for the entry that is on by default for its kind. */
  isDefault?: boolean;
  /** Where to obtain the model files. */
  source: {
    /** Constant-name path in react-native-executorch's models registry (D-070). */
    executorch?: string;
    /** Remote URL for non-ExecuTorch models. */
    url?: string;
  };
}

/** Full catalogue of supported on-device AI models (§10.2). */
export const CATALOG: CatalogEntry[] = [
  {
    id: 'minilm-l6',
    label: 'all-MiniLM-L6-v2 · search',
    kind: 'embedder',
    runtime: 'executorch',
    sizeMB: 22,
    license: 'Apache-2.0',
    isDefault: true,
    source: { executorch: 'ALL_MINILM_L6_V2.XNNPACK_INT8' },
  },
  {
    id: 'qwen3-1.7b',
    label: 'Qwen3 1.7B · balanced',
    kind: 'generator',
    runtime: 'executorch',
    sizeMB: 900,
    license: 'Apache-2.0',
    isDefault: true,
    source: { executorch: 'QWEN3_1_7B.DEFAULT' },
  },
  {
    id: 'qwen3-4b',
    label: 'Qwen3 4B · quality',
    kind: 'generator',
    runtime: 'executorch',
    sizeMB: 2000,
    license: 'Apache-2.0',
    source: { executorch: 'QWEN3_4B.DEFAULT' },
  },
  {
    id: 'lfm2.5-1.2b',
    label: 'LFM2.5 1.2B · fast',
    kind: 'generator',
    runtime: 'executorch',
    sizeMB: 650,
    license: 'LFM Open License 1.0',
    source: { executorch: 'LFM2_5_1_2B.DEFAULT' },
  },
  {
    id: 'llama3.2-3b',
    label: 'Llama 3.2 3B',
    kind: 'generator',
    runtime: 'executorch',
    sizeMB: 1800,
    license: 'Llama 3.2 Community License',
    source: { executorch: 'LLAMA3_2_3B.DEFAULT' },
  },
  {
    id: 'gemma4-e2b',
    label: 'Gemma 4 E2B · GPU',
    kind: 'generator',
    runtime: 'litertlm',
    sizeMB: 2583,
    license: 'Apache-2.0',
    note: 'needs modules/native-llm (P2-T09)',
    source: { url: 'https://huggingface.co/lm-kit-community/gemma-4-e2b-litertlm' },
  },
  {
    id: 'gemini-nano',
    label: 'Gemini Nano · system',
    kind: 'generator',
    runtime: 'mlkit',
    sizeMB: 0,
    license: 'ML Kit GenAI terms',
    note: 'supported phones only (P2-T10)',
    source: {},
  },
  {
    id: 'whisper-base-en',
    label: 'Whisper Base EN · fast STT',
    kind: 'stt',
    runtime: 'executorch',
    sizeMB: 145,
    license: 'MIT',
    isDefault: true,
    source: { executorch: 'speechToText.WHISPER.EN.BASE.XNNPACK_INT8' },
  },
  {
    id: 'whisper-small-en',
    label: 'Whisper Small EN · accurate STT',
    kind: 'stt',
    runtime: 'executorch',
    sizeMB: 490,
    license: 'MIT',
    source: { executorch: 'speechToText.WHISPER.EN.SMALL.XNNPACK_INT8' },
  },
  {
    id: 'kokoro-en-us',
    label: 'Kokoro EN-US · text-to-speech',
    kind: 'tts',
    runtime: 'executorch',
    sizeMB: 90,
    license: 'Apache-2.0',
    isDefault: true,
    source: { executorch: 'textToSpeech.KOKORO.EN_US.XNNPACK_FP32' },
  },
];

/** Benchmark result for one model, stored in MMKV. */
export interface BenchmarkResult {
  /** Wall-clock time to load the model in milliseconds. */
  loadMs: number;
  /** Wall-clock time from generate call to first token, in milliseconds. */
  ttftMs: number;
  /** Decoded tokens per second (median of 3 real runs). */
  tokPerSec: number;
  /** Unix timestamp when the benchmark ran. */
  timestamp: number;
}

/**
 * Fixed ~300-word benchmark note about the JavaScript event loop.
 * Used as the note block in the benchmark prompt (§10.8).
 */
export const BENCH_NOTE =
  'The JavaScript runtime uses a single-threaded event loop to handle concurrency. ' +
  'When code runs, it executes on the call stack. Synchronous operations run to ' +
  'completion before anything else can execute. Asynchronous operations like ' +
  'setTimeout, fetch, and I/O are handed off to the host environment (browser or ' +
  'Node.js), which manages them separately from the main thread.\n\n' +
  'When an async operation completes, its callback is placed in a queue. The event ' +
  'loop continuously monitors the call stack. When the stack becomes empty, it picks ' +
  'the next item from the queue and executes it. This is why JavaScript can remain ' +
  'responsive despite being single-threaded: it never blocks waiting for I/O.\n\n' +
  'There are two main queues: the macrotask queue and the microtask queue. Macrotasks ' +
  'include setTimeout, setInterval, and I/O callbacks. Microtasks include Promise ' +
  'callbacks and queueMicrotask calls. After each macrotask completes, all pending ' +
  'microtasks are flushed before the next macrotask runs. This means Promise .then ' +
  'callbacks always run before the next setTimeout callback, even with zero delay.\n\n' +
  'Node.js extends this model with six phases: timers, pending callbacks, idle and ' +
  'prepare, poll, check, and close callbacks. The poll phase handles new I/O events ' +
  'and blocks if no I/O is pending and no timers are ready. The check phase runs ' +
  'setImmediate callbacks after the current poll phase completes, before any due timers.\n\n' +
  'Understanding the event loop matters for avoiding race conditions, debugging async ' +
  'bugs, and reasoning about execution order. Web Workers allow offloading CPU-intensive ' +
  'work to separate threads without blocking the event loop, enabling true parallelism ' +
  'for computation-heavy tasks.';

/** Fixed benchmark question paired with BENCH_NOTE. */
export const BENCH_QUESTION =
  'What is the JavaScript event loop and how does it handle async operations?';

const benchMmkv = new MMKV({ id: 'prepverse.benchmarks' });

/** Retrieves the stored benchmark result for a catalogue entry, or null. */
export function getBenchmark(id: string): BenchmarkResult | null {
  const raw = benchMmkv.getString(id);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BenchmarkResult;
  } catch {
    return null;
  }
}

/** Stores a benchmark result for a catalogue entry. */
export function setBenchmark(id: string, result: BenchmarkResult): void {
  benchMmkv.set(id, JSON.stringify(result));
}
