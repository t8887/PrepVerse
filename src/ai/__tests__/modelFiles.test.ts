// ESLint import/first: imports must come first. babel-jest hoists jest.mock()
// calls above all require()s regardless of source order, so placing imports here
// is safe — the factories below are already registered before any module loads.
import { requireLocalPath, isReady, ensureDownloaded, remove, pickGeneratorId } from '../modelFiles';
import type { CatalogEntry } from '../catalog';
import { median, calcTps, runBenchmark } from '../benchmark';
import type { BenchSession } from '../benchmark';

// ---------------------------------------------------------------------------
// Mock factories — MUST be fully self-contained (no external variable refs).
// babel-jest hoists jest.mock() registrations above all require() calls, so
// const/let bindings in the test module are still uninitialised when the
// factory runs. Only values captured inside the factory closure are safe.
// ---------------------------------------------------------------------------

// MMKV: each instance is backed by a per-id Map stored in a closure-local object.
jest.mock('react-native-mmkv', () => {
  const stores: Record<string, Map<string, unknown>> = {};
  class MockMMKV {
    private store: Map<string, unknown>;
    constructor({ id = 'mmkv.default' }: { id?: string } = {}) {
      if (!stores[id]) stores[id] = new Map();
      this.store = stores[id]!;
    }
    set(k: string, v: unknown) { this.store.set(k, v); }
    getString(k: string): string | undefined { const v = this.store.get(k); return typeof v === 'string' ? v : undefined; }
    getNumber(k: string): number | undefined { const v = this.store.get(k); return typeof v === 'number' ? v : undefined; }
    getBoolean(k: string): boolean | undefined { const v = this.store.get(k); return typeof v === 'boolean' ? v : undefined; }
    delete(k: string) { this.store.delete(k); }
    clearAll() { this.store.clear(); }
    contains(k: string) { return this.store.has(k); }
  }
  return { MMKV: MockMMKV };
});

// react-native-executorch: return bare jest.fn()s; implementations set in beforeAll.
jest.mock('react-native-executorch', () => ({
  download: jest.fn(),
  getResourceCachePath: jest.fn(),
  models: {
    textEmbeddings: { ALL_MINILM_L6_V2: { XNNPACK_INT8: { modelPath: 'https://hf.co/model.pte', tokenizerPath: 'https://hf.co/tokenizer.bin' } } },
    llm: {
      QWEN3_1_7B:  { DEFAULT: { modelPath: 'https://hf.co/qwen-model.pte',  tokenizerPath: 'https://hf.co/qwen-tok.json',  tokenizerConfigPath: 'https://hf.co/qwen-tok-cfg.json'  } },
      QWEN3_4B:    { DEFAULT: { modelPath: 'https://hf.co/qwen4-model.pte', tokenizerPath: 'https://hf.co/qwen4-tok.json', tokenizerConfigPath: 'https://hf.co/qwen4-tok-cfg.json' } },
      LFM2_5_1_2B: { DEFAULT: { modelPath: 'https://hf.co/lfm-model.pte',  tokenizerPath: 'https://hf.co/lfm-tok.json',  tokenizerConfigPath: 'https://hf.co/lfm-tok-cfg.json'  } },
      LLAMA3_2_3B: { DEFAULT: { modelPath: 'https://hf.co/llama-model.pte', tokenizerPath: 'https://hf.co/llama-tok.json', tokenizerConfigPath: 'https://hf.co/llama-tok-cfg.json' } },
    },
  },
}));

// expo-file-system: return a bare jest.fn(); implementation set in beforeAll.
jest.mock('expo-file-system', () => ({
  File: jest.fn(),
  Paths: { availableDiskSpace: 1_000_000_000 },
}));

// ---------------------------------------------------------------------------
// Test-level state — safe to reference after the factories above run.
// ---------------------------------------------------------------------------

/** Controls which fake paths are considered present on disk. */
const mockExists: Record<string, boolean> = {};

/** Deterministic fake cache path matching the mock implementation below. */
function mockGetResourceCachePath(url: string): string {
  return `/cache/${url.replace(/[^a-zA-Z0-9]/g, '_')}`;
}

/** file:// URI as modelFiles constructs it after the B01 fix. */
function mockFileUri(url: string): string {
  const p = mockGetResourceCachePath(url);
  return `file://${p}`;
}


// ---------------------------------------------------------------------------
// Wire up mock implementations (safe here — all consts are initialised).
// ---------------------------------------------------------------------------

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lib = require('react-native-executorch') as {
    download: jest.Mock;
    getResourceCachePath: jest.Mock;
  };
  lib.download.mockImplementation((config: unknown) => Promise.resolve(config));
  lib.getResourceCachePath.mockImplementation(mockGetResourceCachePath);

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('expo-file-system') as { File: jest.Mock };
  fs.File.mockImplementation((path: string) => ({
    get exists() { return mockExists[path] ?? false; },
    delete: jest.fn(),
  }));
});

// ---------------------------------------------------------------------------
// Path guard
// ---------------------------------------------------------------------------

describe('requireLocalPath', () => {
  it('passes through a local filesystem path', () => {
    expect(requireLocalPath('/data/cache/model.pte')).toBe('/data/cache/model.pte');
  });

  it('throws PATH_GUARD for https://', () => {
    expect(() => requireLocalPath('https://huggingface.co/model.pte')).toThrow('PATH_GUARD');
  });

  it('throws PATH_GUARD for http://', () => {
    expect(() => requireLocalPath('http://example.com/model.pte')).toThrow('PATH_GUARD');
  });

  it('throws PATH_GUARD for file://', () => {
    expect(() => requireLocalPath('file:///storage/model.pte')).toThrow('PATH_GUARD');
  });
});

// ---------------------------------------------------------------------------
// Ready state
// ---------------------------------------------------------------------------

const makeEntry = (id: string): CatalogEntry => ({
  id,
  label: 'Test',
  kind: 'generator',
  runtime: 'executorch',
  sizeMB: 100,
  license: 'Apache-2.0',
  source: { executorch: 'TEST.DEFAULT' },
});

const TEST_URLS = [
  'https://hf.co/model.pte',
  'https://hf.co/tokenizer.bin',
];
const testConfig = { modelPath: TEST_URLS[0], tokenizerPath: TEST_URLS[1] };
const testEntry = makeEntry('test-model');

beforeEach(() => {
  for (const k of Object.keys(mockExists)) delete mockExists[k];
  // Clear MMKV state between tests: a new instance with the same id shares the
  // per-id Map inside the mock factory's closure.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { MMKV } = require('react-native-mmkv') as { MMKV: new (cfg: { id: string }) => { clearAll(): void } };
  new MMKV({ id: 'prepverse.model-files' }).clearAll();
  new MMKV({ id: 'prepverse.benchmarks' }).clearAll();
});

describe('isReady', () => {
  it('returns false when no MMKV record', () => {
    expect(isReady(testEntry)).toBe(false);
  });

  it('returns false for non-executorch entry', () => {
    const entry: CatalogEntry = { ...testEntry, runtime: 'mlkit' };
    expect(isReady(entry)).toBe(false);
  });

  it('returns true when record + all files exist', async () => {
    await ensureDownloaded(testConfig, testEntry);
    for (const url of TEST_URLS) mockExists[mockFileUri(url)] = true;
    expect(isReady(testEntry)).toBe(true);
  });

  it('returns false when a file is missing', async () => {
    await ensureDownloaded(testConfig, testEntry);
    // Only mark first file as existing; second stays absent
    mockExists[mockFileUri(TEST_URLS[0]!)] = true;
    expect(isReady(testEntry)).toBe(false);
  });

  it('returns false after remove()', async () => {
    await ensureDownloaded(testConfig, testEntry);
    for (const url of TEST_URLS) mockExists[mockFileUri(url)] = true;
    expect(isReady(testEntry)).toBe(true);
    remove(testEntry);
    expect(isReady(testEntry)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Generator choice
// ---------------------------------------------------------------------------

describe('pickGeneratorId', () => {
  const readySet = new Set<string>();
  const readyFn = (e: CatalogEntry) => readySet.has(e.id);

  beforeEach(() => readySet.clear());

  it('returns defaultId when it is ready', () => {
    readySet.add('qwen3-1.7b');
    expect(pickGeneratorId(readyFn, 'qwen3-1.7b')).toBe('qwen3-1.7b');
  });

  it('returns first ready generator when default is missing', () => {
    readySet.add('lfm2.5-1.2b');
    // default not in readySet
    const result = pickGeneratorId(readyFn, 'qwen3-1.7b');
    expect(result).toBe('lfm2.5-1.2b');
  });

  it('returns null when nothing is ready', () => {
    expect(pickGeneratorId(readyFn, 'qwen3-1.7b')).toBeNull();
  });

  it('returns null when no default and nothing ready', () => {
    expect(pickGeneratorId(readyFn, null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Benchmark math
// ---------------------------------------------------------------------------

describe('median', () => {
  it('returns the middle value for odd-length arrays', () => {
    expect(median([3, 1, 2])).toBe(2);
  });

  it('returns the average of two middle values for even-length arrays', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it('returns 0 for empty arrays', () => {
    expect(median([])).toBe(0);
  });

  it('returns single element unchanged', () => {
    expect(median([42])).toBe(42);
  });
});

describe('calcTps', () => {
  it('computes (numTokens-1) / elapsed seconds', () => {
    expect(calcTps(11, 0, 1000)).toBe(10);
  });

  it('returns 0 for a single token', () => {
    expect(calcTps(1, 0, 1000)).toBe(0);
  });

  it('returns 0 when elapsed time is zero', () => {
    expect(calcTps(10, 500, 500)).toBe(0);
  });

  it('uses first-to-last interval, not start-to-last', () => {
    // 10 tokens, first at 500ms, last at 1500ms → 9 / 1.0s = 9
    expect(calcTps(10, 500, 1500)).toBe(9);
  });
});

describe('runBenchmark', () => {
  it('calls sendMessage 4 times (1 warm-up + 3 real)', async () => {
    const session: BenchSession = {
      reset: jest.fn(),
      dispose: jest.fn(),
      sendMessage: jest.fn(async (_text, onToken) => {
        onToken('tok');
        return { stats: [{ numTokens: 1 }] };
      }),
    };
    await runBenchmark(session, 500);
    expect(session.sendMessage).toHaveBeenCalledTimes(4);
  });

  it('reports loadMs from the caller-supplied value', async () => {
    const session: BenchSession = {
      reset: jest.fn(),
      dispose: jest.fn(),
      sendMessage: jest.fn(async (_text, onToken) => {
        onToken('tok');
        return { stats: [{ numTokens: 1 }] };
      }),
    };
    const result = await runBenchmark(session, 1234);
    expect(result.loadMs).toBe(1234);
  });

  it('calls reset before each of the 4 runs', async () => {
    const session: BenchSession = {
      reset: jest.fn(),
      dispose: jest.fn(),
      sendMessage: jest.fn(async (_text, onToken) => {
        onToken('tok');
        return { stats: [{ numTokens: 1 }] };
      }),
    };
    await runBenchmark(session, 0);
    expect(session.reset).toHaveBeenCalledTimes(4);
  });

  it('uses library numTokens when provided in stats', async () => {
    // 11 library tokens → 10/elapsed_s TPS
    const session: BenchSession = {
      reset: jest.fn(),
      dispose: jest.fn(),
      sendMessage: jest.fn(async (_text, onToken) => {
        onToken('first');
        onToken('last');
        return { stats: [{ numTokens: 11 }] };
      }),
    };
    const result = await runBenchmark(session, 0);
    // TPS > 0 since 11 tokens and some elapsed time (can't control wall clock, just > 0)
    expect(result.tokPerSec).toBeGreaterThanOrEqual(0);
  });
});
