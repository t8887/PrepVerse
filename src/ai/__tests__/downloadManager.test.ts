// ESLint import/first: imports must come first. babel-jest hoists jest.mock()
// calls above all require()s regardless of source order, so placing imports here
// is safe — the factories below are already registered before any module loads.
import {
  startDownload,
  cancelDownload,
  isDownloading,
  _resetForTests,
} from '../downloadManager';
import { useModelStore } from '../modelStore';
import { getExecuTorchConfig, ensureDownloaded } from '../modelFiles';
import type { CatalogEntry } from '../catalog';

// ---------------------------------------------------------------------------
// Mock factories — MUST be fully self-contained (no external variable refs).
// ---------------------------------------------------------------------------

jest.mock('../modelStore', () => ({
  useModelStore: { getState: jest.fn() },
}));

jest.mock('../modelFiles', () => ({
  getExecuTorchConfig: jest.fn(),
  ensureDownloaded: jest.fn(),
}));

jest.mock('../../utils/log', () => ({ log: jest.fn() }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mockGetConfig = getExecuTorchConfig as jest.Mock;
const mockEnsureDownloaded = ensureDownloaded as jest.Mock;

const mockSetDownloading = jest.fn();
const mockSetReady = jest.fn();
const mockSetFailed = jest.fn();
const mockSetAbsent = jest.fn();

function bindMockStore() {
  (useModelStore.getState as jest.Mock).mockReturnValue({
    setDownloading: mockSetDownloading,
    setReady: mockSetReady,
    setFailed: mockSetFailed,
    setAbsent: mockSetAbsent,
  });
}

const BASE_ENTRY: CatalogEntry = {
  id: 'test-gen',
  label: 'Test Generator',
  kind: 'generator',
  runtime: 'executorch',
  sizeMB: 100,
  license: 'MIT',
  source: {},
};

function makeEntry(id: string): CatalogEntry {
  return { ...BASE_ENTRY, id };
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
  _resetForTests();
  bindMockStore();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('startDownload', () => {
  it('calls setDownloading(id, 0) immediately on start', () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockReturnValue(new Promise(() => {})); // never resolves

    startDownload(makeEntry('dm-a'));

    expect(mockSetDownloading).toHaveBeenCalledWith('dm-a', 0);
    expect(isDownloading('dm-a')).toBe(true);
  });

  it('forwards onProgress callbacks to setDownloading', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    let captureProgress: ((p: number) => void) | undefined;
    mockEnsureDownloaded.mockImplementation(
      (_cfg: unknown, _entry: unknown, opts: { onProgress?: (p: number) => void }) => {
        captureProgress = opts?.onProgress;
        return Promise.resolve({});
      },
    );

    startDownload(makeEntry('dm-b'));
    captureProgress?.(0.42);

    expect(mockSetDownloading).toHaveBeenCalledWith('dm-b', 0.42);
  });

  it('calls setReady and removes entry from active downloads on success', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockResolvedValue({});

    startDownload(makeEntry('dm-c'));
    await Promise.resolve(); // flush microtask queue

    expect(mockSetReady).toHaveBeenCalledWith('dm-c');
    expect(isDownloading('dm-c')).toBe(false);
  });

  it('is a no-op if the entry is already downloading', () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockReturnValue(new Promise(() => {}));

    startDownload(makeEntry('dm-d'));
    startDownload(makeEntry('dm-d')); // duplicate

    expect(mockEnsureDownloaded).toHaveBeenCalledTimes(1);
    expect(mockSetDownloading).toHaveBeenCalledTimes(1);
  });

  it('is a no-op when getExecuTorchConfig returns null', () => {
    mockGetConfig.mockReturnValue(null);

    startDownload(makeEntry('dm-e'));

    expect(mockEnsureDownloaded).not.toHaveBeenCalled();
    expect(mockSetDownloading).not.toHaveBeenCalled();
    expect(isDownloading('dm-e')).toBe(false);
  });

  it('calls setFailed on a non-abort error', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockRejectedValue(new Error('Network timeout'));

    startDownload(makeEntry('dm-f'));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(mockSetFailed).toHaveBeenCalledWith('dm-f', 'Network timeout');
    expect(isDownloading('dm-f')).toBe(false);
  });

  it('calls setFailed with unknown error string for non-Error throws', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockRejectedValue('string error');

    startDownload(makeEntry('dm-g'));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(mockSetFailed).toHaveBeenCalledWith('dm-g', 'Unknown error');
  });
});

describe('cancelDownload', () => {
  it('aborts the signal and calls setAbsent', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    let captureSignal: AbortSignal | undefined;
    mockEnsureDownloaded.mockImplementation(
      (_cfg: unknown, _entry: unknown, opts: { signal?: AbortSignal }) => {
        captureSignal = opts?.signal;
        return new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
          );
        });
      },
    );

    startDownload(makeEntry('dm-h'));
    expect(isDownloading('dm-h')).toBe(true);

    cancelDownload('dm-h');

    expect(captureSignal?.aborted).toBe(true);
    expect(isDownloading('dm-h')).toBe(false);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(mockSetAbsent).toHaveBeenCalledWith('dm-h');
  });

  it('is a no-op when the entry is not downloading', () => {
    cancelDownload('not-downloading');
    expect(mockSetAbsent).not.toHaveBeenCalled();
  });
});

describe('isDownloading', () => {
  it('returns false for an entry that was never started', () => {
    expect(isDownloading('never-started')).toBe(false);
  });

  it('returns true while downloading and false after completion', async () => {
    mockGetConfig.mockReturnValue({ modelPath: 'https://hf.co/m.pte' });
    mockEnsureDownloaded.mockResolvedValue({});

    startDownload(makeEntry('dm-i'));
    expect(isDownloading('dm-i')).toBe(true);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(isDownloading('dm-i')).toBe(false);
  });
});
