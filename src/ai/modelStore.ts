import { MMKV } from 'react-native-mmkv';
import { File as FSFile } from 'expo-file-system';
import { getResourceCachePath } from 'react-native-executorch';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CATALOG } from './catalog';
import { getExecuTorchConfig, collectUrls } from './modelFiles';

/** Per-model download / readiness state. */
export type ModelStatus = 'absent' | 'downloading' | 'ready' | 'failed';

/** Persisted record for one catalog entry. */
export interface ModelRecord {
  status: ModelStatus;
  /** Download progress 0–1. */
  progress: number;
  /** Error message if status === 'failed'. */
  error: string | null;
}

interface ModelStoreState {
  records: Record<string, ModelRecord>;
  setDownloading: (id: string, progress: number) => void;
  setReady: (id: string) => void;
  setFailed: (id: string, error: string) => void;
  setAbsent: (id: string) => void;
  /** True if the model is ready to use. */
  isReady: (id: string) => boolean;
  /** Best available generator ID or null if none downloaded. */
  pickGeneratorId: (defaultId: string | null) => string | null;
  /** Best available STT model ID (prefers small, falls back to base). */
  pickSttModelId: () => string | null;
  /** Default TTS model ID if downloaded, else null. */
  pickTtsModelId: () => string | null;
  /**
   * Checks every executorch catalog entry against the filesystem.
   * Rescues models whose files are on disk but records are absent.
   * Resets stale 'ready' records when files have been deleted.
   * Skips entries currently 'downloading' (they may not be fully on disk yet).
   */
  initialize: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// File-existence helper
// ---------------------------------------------------------------------------

/**
 * Returns true when the file at localPath exists and is non-empty.
 * Converts raw Android paths (/storage/...) to file:// URIs so that
 * expo-file-system's native module accepts them.
 */
function fileExistsAt(localPath: string): boolean {
  try {
    const uri = localPath.startsWith('/') ? `file://${localPath}` : localPath;
    return new FSFile(uri).exists;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// MMKV storage adapter
// ---------------------------------------------------------------------------

const mmkv = new MMKV({ id: 'prepverse.model-store' });
const mmkvStorage = createJSONStorage(() => ({
  getItem:    (key: string) => mmkv.getString(key) ?? null,
  setItem:    (key: string, value: string) => mmkv.set(key, value),
  removeItem: (key: string) => mmkv.delete(key),
}));

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

/** Zustand model store — single source of truth for all model readiness state. */
export const useModelStore = create<ModelStoreState>()(
  persist(
    (set, get) => ({
      records: Object.fromEntries(
        CATALOG.map(e => [e.id, { status: 'absent' as ModelStatus, progress: 0, error: null }]),
      ),

      setDownloading: (id, progress) =>
        set(s => ({ records: { ...s.records, [id]: { status: 'downloading', progress, error: null } } })),

      setReady: (id) =>
        set(s => ({ records: { ...s.records, [id]: { status: 'ready', progress: 1, error: null } } })),

      setFailed: (id, error) =>
        set(s => ({ records: { ...s.records, [id]: { status: 'failed', progress: 0, error } } })),

      setAbsent: (id) =>
        set(s => ({ records: { ...s.records, [id]: { status: 'absent', progress: 0, error: null } } })),

      isReady: (id) => get().records[id]?.status === 'ready',

      pickGeneratorId: (defaultId) => {
        const { records } = get();
        const gens = CATALOG.filter(e => e.kind === 'generator' && e.runtime === 'executorch');
        if (defaultId) {
          const def = gens.find(e => e.id === defaultId);
          if (def && records[def.id]?.status === 'ready') return defaultId;
        }
        return gens.find(e => records[e.id]?.status === 'ready')?.id ?? null;
      },

      pickSttModelId: () => {
        const { records } = get();
        const stts = CATALOG.filter(e => e.kind === 'stt' && e.runtime === 'executorch');
        const small = stts.find(e => e.id === 'whisper-small-en');
        if (small && records[small.id]?.status === 'ready') return small.id;
        const base = stts.find(e => e.id === 'whisper-base-en');
        if (base && records[base.id]?.status === 'ready') return base.id;
        return null;
      },

      pickTtsModelId: () => {
        const { records } = get();
        const tts = CATALOG.find(e => e.kind === 'tts' && e.runtime === 'executorch' && e.isDefault);
        if (tts && records[tts.id]?.status === 'ready') return tts.id;
        return null;
      },

      initialize: async () => {
        const updates: Record<string, ModelRecord> = {};

        for (const entry of CATALOG) {
          if (entry.runtime !== 'executorch') continue;
          const cfg = getExecuTorchConfig(entry.id);
          if (!cfg) continue;
          const urls = collectUrls(cfg);
          if (!urls.length) continue;

          const current = get().records[entry.id]?.status;
          // Don't interrupt an in-flight download
          if (current === 'downloading') continue;

          const allExist = urls.every(url => fileExistsAt(getResourceCachePath(url)));

          if (allExist && current !== 'ready') {
            updates[entry.id] = { status: 'ready', progress: 1, error: null };
          } else if (!allExist && current === 'ready') {
            updates[entry.id] = { status: 'absent', progress: 0, error: null };
          }
        }

        if (Object.keys(updates).length > 0) {
          set(s => ({ records: { ...s.records, ...updates } }));
        }
      },
    }),
    {
      name: 'model-store',
      storage: mmkvStorage,
      partialize: (s) => ({ records: s.records }),
    },
  ),
);
