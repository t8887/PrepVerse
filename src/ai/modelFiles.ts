import { MMKV } from 'react-native-mmkv';
import { File as FSFile } from 'expo-file-system';
import { download, getResourceCachePath, models, type LLMModel, type DownloadOptions } from 'react-native-executorch';
import { CATALOG, type CatalogEntry } from './catalog';

/** Stored after a successful download. */
interface DownloadRecord {
  id: string;
  /** All remote URLs that were downloaded (every string URL leaf in the config). */
  urls: string[];
  completedAt: number;
  libVersion: string;
}

const LIB_VERSION = '1.0.0';
const recordsMmkv = new MMKV({ id: 'prepverse.model-files' });

// ---------------------------------------------------------------------------
// Path guard
// ---------------------------------------------------------------------------

/**
 * Verifies that a path is a plain filesystem path and not a URL.
 * Throws `PATH_GUARD` when it starts with http://, https://, or file://.
 */
export function requireLocalPath(path: string): string {
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('file://')
  ) {
    throw new Error(`PATH_GUARD: expected local path, got remote: ${path.slice(0, 60)}`);
  }
  return path;
}

// ---------------------------------------------------------------------------
// URL extraction
// ---------------------------------------------------------------------------

/** Collects all http(s):// string leaves from an arbitrarily-nested config object. */
export function collectUrls(src: unknown): string[] {
  if (typeof src === 'string') {
    return src.startsWith('http://') || src.startsWith('https://') ? [src] : [];
  }
  if (Array.isArray(src)) return src.flatMap(collectUrls);
  if (src !== null && typeof src === 'object') {
    return Object.values(src as Record<string, unknown>).flatMap(collectUrls);
  }
  return [];
}

// ---------------------------------------------------------------------------
// Catalog → config mapping
// ---------------------------------------------------------------------------

/** ExecuTorch config for a catalog entry (model + tokenizer paths as registry URLs). */
export function getExecuTorchConfig(id: string): unknown | null {
  switch (id) {
    case 'minilm-l6':     return models.textEmbeddings.ALL_MINILM_L6_V2.XNNPACK_INT8;
    case 'qwen3-1.7b':    return models.llm.QWEN3_1_7B.DEFAULT;
    case 'qwen3-4b':      return models.llm.QWEN3_4B.DEFAULT;
    case 'lfm2.5-1.2b':  return models.llm.LFM2_5_1_2B.DEFAULT;
    case 'llama3.2-3b':  return models.llm.LLAMA3_2_3B.DEFAULT;
    case 'whisper-base-en':  return models.speechToText.WHISPER.EN.BASE.XNNPACK_INT8;
    case 'whisper-small-en': return models.speechToText.WHISPER.EN.SMALL.XNNPACK_INT8;
    case 'kokoro-en-us':     return models.textToSpeech.KOKORO.EN_US.XNNPACK_FP32;
    default: return null;
  }
}

/**
 * Returns the STT config (WhisperSttModel) for a given catalog entry id.
 * Returns null for non-STT entries or entries without an ExecuTorch config.
 */
export function getSttConfig(id: string): unknown | null {
  if (id !== 'whisper-base-en' && id !== 'whisper-small-en') return null;
  return getExecuTorchConfig(id);
}

/**
 * Picks the best available STT model id: prefers small for accuracy,
 * falls back to base, returns null if neither is downloaded.
 */
export function pickSttModelId(
  readyFn: (entry: CatalogEntry) => boolean,
): string | null {
  const stts = CATALOG.filter(e => e.kind === 'stt' && e.runtime === 'executorch');
  const small = stts.find(e => e.id === 'whisper-small-en');
  if (small && readyFn(small)) return small.id;
  const base = stts.find(e => e.id === 'whisper-base-en');
  if (base && readyFn(base)) return base.id;
  return null;
}

/**
 * Returns the TTS model config for a given catalog entry id.
 * Returns null for non-TTS entries or unknown ids.
 */
export function getTtsConfig(id: string): unknown | null {
  if (id !== 'kokoro-en-us') return null;
  return getExecuTorchConfig(id);
}

/**
 * Picks the default TTS model id if it is downloaded, otherwise null.
 */
export function pickTtsModelId(
  readyFn: (entry: CatalogEntry) => boolean,
): string | null {
  const tts = CATALOG.find(e => e.kind === 'tts' && e.runtime === 'executorch' && e.isDefault);
  if (tts && readyFn(tts)) return tts.id;
  return null;
}

// ---------------------------------------------------------------------------
// Ready check
// ---------------------------------------------------------------------------

/**
 * Returns true when the entry has a download record and every cached file
 * exists on disk. Uses the persistent record written by ensureDownloaded.
 */
export function isReady(entry: CatalogEntry): boolean {
  if (entry.runtime !== 'executorch') return false;
  const raw = recordsMmkv.getString(entry.id);
  if (!raw) return false;
  let record: DownloadRecord;
  try { record = JSON.parse(raw) as DownloadRecord; } catch { return false; }
  if (!record.urls.length) return false;
  return record.urls.every(url => {
    try {
      const localPath = getResourceCachePath(url);
      const fileUri = localPath.startsWith('/') ? `file://${localPath}` : localPath;
      return new FSFile(fileUri).exists;
    } catch { return false; }
  });
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

/**
 * Downloads all files for the entry (via the library's download()), stores
 * a record of the downloaded URLs, and returns the config with local paths.
 */
export async function ensureDownloaded<T>(
  config: T,
  entry: CatalogEntry,
  opts?: DownloadOptions,
): Promise<T> {
  const urls = collectUrls(config);
  const localConfig = await download(config as Parameters<typeof download>[0], opts) as T;
  const record: DownloadRecord = {
    id: entry.id,
    urls,
    completedAt: Date.now(),
    libVersion: LIB_VERSION,
  };
  recordsMmkv.set(entry.id, JSON.stringify(record));
  return localConfig;
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/**
 * Deletes all cached files for the entry and clears its download record.
 */
export function remove(entry: CatalogEntry): void {
  const raw = recordsMmkv.getString(entry.id);
  if (raw) {
    try {
      const record = JSON.parse(raw) as DownloadRecord;
      for (const url of record.urls) {
        try {
          const localPath = getResourceCachePath(url);
          const fileUri = localPath.startsWith('/') ? `file://${localPath}` : localPath;
          const f = new FSFile(fileUri);
          if (f.exists) f.delete();
        } catch { /* ignore per-file errors */ }
      }
    } catch { /* ignore parse errors */ }
  }
  recordsMmkv.delete(entry.id);
}

// ---------------------------------------------------------------------------
// Generator selection
// ---------------------------------------------------------------------------

/**
 * Picks the best available generator ID.
 * Returns defaultId if it's ready, otherwise the first ready generator,
 * otherwise null.
 */
export function pickGeneratorId(
  readyFn: (entry: CatalogEntry) => boolean,
  defaultId: string | null,
): string | null {
  const gens = CATALOG.filter(
    e => e.kind === 'generator' && e.runtime === 'executorch',
  );

  if (defaultId) {
    const def = gens.find(e => e.id === defaultId);
    if (def && readyFn(def)) return defaultId;
  }

  for (const e of gens) {
    if (readyFn(e)) return e.id;
  }
  return null;
}

/** Returns the LLM config with local paths for the given generator entry. */
export async function getLocalLLMConfig(entry: CatalogEntry): Promise<LLMModel | null> {
  const cfg = getExecuTorchConfig(entry.id);
  if (!cfg) return null;
  return download(cfg as LLMModel) as Promise<LLMModel>;
}
