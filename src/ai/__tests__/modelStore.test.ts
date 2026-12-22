// ESLint import/first: imports must come first. babel-jest hoists jest.mock()
// calls above all require()s regardless of source order.
import { useModelStore } from '../modelStore';

// ---------------------------------------------------------------------------
// Mock factories
// ---------------------------------------------------------------------------

jest.mock('react-native-mmkv', () => {
  const stores: Record<string, Map<string, unknown>> = {};
  class MockMMKV {
    private store: Map<string, unknown>;
    constructor({ id = 'mmkv.default' }: { id?: string } = {}) {
      if (!stores[id]) stores[id] = new Map();
      this.store = stores[id]!;
    }
    set(k: string, v: unknown) { this.store.set(k, v); }
    getString(k: string): string | undefined {
      const v = this.store.get(k);
      return typeof v === 'string' ? v : undefined;
    }
    delete(k: string) { this.store.delete(k); }
    clearAll() { this.store.clear(); }
    contains(k: string) { return this.store.has(k); }
  }
  return { MMKV: MockMMKV };
});

// expo-file-system: __mockFiles controls which file:// URIs exist.
jest.mock('expo-file-system', () => {
  const mockFiles = new Map<string, boolean>();
  return {
    File: jest.fn().mockImplementation((uri: string) => ({
      get exists() { return mockFiles.get(uri) ?? false; },
      delete: jest.fn(),
    })),
    __mockFiles: mockFiles,
    Paths: { availableDiskSpace: 1_000_000_000 },
  };
});

jest.mock('react-native-executorch', () => ({
  download: jest.fn().mockImplementation((c: unknown) => Promise.resolve(c)),
  getResourceCachePath: jest.fn((url: string) => `/mock/${url.split('/').pop()}`),
  models: {
    textEmbeddings: {
      ALL_MINILM_L6_V2: {
        XNNPACK_INT8: { modelPath: 'https://hf.co/minilm.pte', tokenizerPath: 'https://hf.co/minilm.bin' },
      },
    },
    llm: {
      QWEN3_1_7B:  { DEFAULT: { modelPath: 'https://hf.co/q17-m.pte', tokenizerPath: 'https://hf.co/q17-t.json', tokenizerConfigPath: 'https://hf.co/q17-tc.json' } },
      QWEN3_4B:    { DEFAULT: { modelPath: 'https://hf.co/q4-m.pte',  tokenizerPath: 'https://hf.co/q4-t.json',  tokenizerConfigPath: 'https://hf.co/q4-tc.json'  } },
      LFM2_5_1_2B: { DEFAULT: { modelPath: 'https://hf.co/lf-m.pte',  tokenizerPath: 'https://hf.co/lf-t.json',  tokenizerConfigPath: 'https://hf.co/lf-tc.json'  } },
      LLAMA3_2_3B: { DEFAULT: { modelPath: 'https://hf.co/ll-m.pte',  tokenizerPath: 'https://hf.co/ll-t.json',  tokenizerConfigPath: 'https://hf.co/ll-tc.json'  } },
    },
    speechToText: {
      WHISPER: {
        EN: {
          BASE:  { XNNPACK_INT8: { encoderPath: 'https://hf.co/wb-enc.pte', decoderPath: 'https://hf.co/wb-dec.pte' } },
          SMALL: { XNNPACK_INT8: { encoderPath: 'https://hf.co/ws-enc.pte', decoderPath: 'https://hf.co/ws-dec.pte' } },
        },
      },
    },
    textToSpeech: {
      KOKORO: {
        EN_US: { XNNPACK_FP32: { modelPath: 'https://hf.co/kokoro.pte', vocabPath: 'https://hf.co/kokoro.vocab' } },
      },
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** file:// URI matching modelStore's convention: file:// + /mock/<basename> */
function fileUri(url: string): string {
  return `file:///mock/${url.split('/').pop()}`;
}

function setFileExists(url: string, exists: boolean) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-file-system') as { __mockFiles: Map<string, boolean> };
  mod.__mockFiles.set(fileUri(url), exists);
}

const ALL_IDS = ['minilm-l6', 'qwen3-1.7b', 'qwen3-4b', 'lfm2.5-1.2b', 'llama3.2-3b', 'whisper-base-en', 'whisper-small-en', 'kokoro-en-us'];

function resetStore() {
  useModelStore.setState({
    records: Object.fromEntries(
      ALL_IDS.map(id => [id, { status: 'absent' as const, progress: 0, error: null }]),
    ),
  });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { MMKV } = require('react-native-mmkv') as { MMKV: new (cfg: { id: string }) => { clearAll(): void } };
  new MMKV({ id: 'prepverse.model-store' }).clearAll();
}

beforeEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-file-system') as { __mockFiles: Map<string, boolean> };
  mod.__mockFiles.clear();
  resetStore();
});

// ---------------------------------------------------------------------------
// Basic state mutations
// ---------------------------------------------------------------------------

describe('useModelStore state mutations', () => {
  it('setReady marks a model ready and isReady returns true', () => {
    useModelStore.getState().setReady('qwen3-1.7b');
    expect(useModelStore.getState().isReady('qwen3-1.7b')).toBe(true);
    expect(useModelStore.getState().isReady('qwen3-4b')).toBe(false);
  });

  it('setAbsent resets a ready model', () => {
    useModelStore.getState().setReady('qwen3-1.7b');
    useModelStore.getState().setAbsent('qwen3-1.7b');
    expect(useModelStore.getState().isReady('qwen3-1.7b')).toBe(false);
  });

  it('setDownloading stores progress', () => {
    useModelStore.getState().setDownloading('qwen3-1.7b', 0.42);
    const rec = useModelStore.getState().records['qwen3-1.7b'];
    expect(rec?.status).toBe('downloading');
    expect(rec?.progress).toBeCloseTo(0.42);
  });

  it('setFailed stores the error message', () => {
    useModelStore.getState().setFailed('qwen3-1.7b', 'network error');
    const rec = useModelStore.getState().records['qwen3-1.7b'];
    expect(rec?.status).toBe('failed');
    expect(rec?.error).toBe('network error');
  });
});

// ---------------------------------------------------------------------------
// initialize(): file-existence checks
// ---------------------------------------------------------------------------

describe('initialize', () => {
  it('rescues a model when all its files exist on disk (record was absent)', async () => {
    setFileExists('https://hf.co/q17-m.pte', true);
    setFileExists('https://hf.co/q17-t.json', true);
    setFileExists('https://hf.co/q17-tc.json', true);
    await useModelStore.getState().initialize();
    expect(useModelStore.getState().isReady('qwen3-1.7b')).toBe(true);
  });

  it('keeps absent when only some files exist (partial download)', async () => {
    setFileExists('https://hf.co/q17-m.pte', true);
    // tokenizer and config missing
    await useModelStore.getState().initialize();
    expect(useModelStore.getState().isReady('qwen3-1.7b')).toBe(false);
  });

  it('resets a stale ready record when a file is missing', async () => {
    useModelStore.getState().setReady('qwen3-1.7b');
    // files are NOT present on disk
    await useModelStore.getState().initialize();
    expect(useModelStore.getState().isReady('qwen3-1.7b')).toBe(false);
  });

  it('leaves a downloading record unchanged (does not mark absent mid-download)', async () => {
    useModelStore.getState().setDownloading('qwen3-1.7b', 0.3);
    // files not on disk yet
    await useModelStore.getState().initialize();
    expect(useModelStore.getState().records['qwen3-1.7b']?.status).toBe('downloading');
  });

  it('rescues multiple models independently in one initialize call', async () => {
    // lfm model fully present
    setFileExists('https://hf.co/lf-m.pte', true);
    setFileExists('https://hf.co/lf-t.json', true);
    setFileExists('https://hf.co/lf-tc.json', true);
    // qwen3-4b model partially present (encoder only)
    setFileExists('https://hf.co/q4-m.pte', true);
    await useModelStore.getState().initialize();
    expect(useModelStore.getState().isReady('lfm2.5-1.2b')).toBe(true);
    expect(useModelStore.getState().isReady('qwen3-4b')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Generator / STT / TTS selection
// ---------------------------------------------------------------------------

describe('pickGeneratorId', () => {
  it('returns defaultId when it is ready', () => {
    useModelStore.getState().setReady('qwen3-1.7b');
    expect(useModelStore.getState().pickGeneratorId('qwen3-1.7b')).toBe('qwen3-1.7b');
  });

  it('falls back to first ready generator when default is not ready', () => {
    useModelStore.getState().setReady('lfm2.5-1.2b');
    expect(useModelStore.getState().pickGeneratorId('qwen3-1.7b')).toBe('lfm2.5-1.2b');
  });

  it('returns null when no generator is ready', () => {
    expect(useModelStore.getState().pickGeneratorId(null)).toBeNull();
  });
});

describe('pickSttModelId', () => {
  it('returns whisper-small-en when both are ready (prefers quality)', () => {
    useModelStore.getState().setReady('whisper-small-en');
    useModelStore.getState().setReady('whisper-base-en');
    expect(useModelStore.getState().pickSttModelId()).toBe('whisper-small-en');
  });

  it('falls back to whisper-base-en when small is not ready', () => {
    useModelStore.getState().setReady('whisper-base-en');
    expect(useModelStore.getState().pickSttModelId()).toBe('whisper-base-en');
  });

  it('returns null when no STT model is ready', () => {
    expect(useModelStore.getState().pickSttModelId()).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Architecture gate: no feature file imports isReady from modelFiles
// ---------------------------------------------------------------------------

describe('import gate', () => {
  it('ExecuTorchGenerator.native.ts does not import isReady from modelFiles', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fss = require('fs') as { readFileSync: (p: string, e: string) => string };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as { join: (...a: string[]) => string };
    const src = fss.readFileSync(path.join(__dirname, '../ExecuTorchGenerator.native.ts'), 'utf8');
    expect(src).not.toMatch(/import\s*\{[^}]*\bisReady\b[^}]*\}\s*from\s*['"][^'"]*modelFiles['"]/);
  });

  it('KokoroTts.native.ts does not import isReady from modelFiles', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fss = require('fs') as { readFileSync: (p: string, e: string) => string };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as { join: (...a: string[]) => string };
    const src = fss.readFileSync(path.join(__dirname, '../KokoroTts.native.ts'), 'utf8');
    expect(src).not.toMatch(/import\s*\{[^}]*\bisReady\b[^}]*\}\s*from\s*['"][^'"]*modelFiles['"]/);
  });
});
