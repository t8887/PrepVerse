import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  type AppStateStatus,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  createLLMChatSession,
  defaultWorkletRuntime,
  type LLMChatSession,
} from 'react-native-executorch';
import { Paths as FSPaths } from 'expo-file-system';
import * as Network from 'expo-network';
import { useDbState } from '../../src/db/DbProvider';
import { chunksRepo } from '../../src/db/repositories';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import { disposeGenerator } from '../../src/ai/ExecuTorchGenerator';
import { EmbeddingJob } from '../../src/ai/embeddingJob';
import {
  CATALOG,
  type CatalogEntry,
  type BenchmarkResult,
  getBenchmark,
  setBenchmark,
} from '../../src/ai/catalog';
import {
  ensureDownloaded,
  remove as removeModel,
  getExecuTorchConfig,
  getLocalLLMConfig,
} from '../../src/ai/modelFiles';
import { useModelStore } from '../../src/ai/modelStore';
import { runBenchmark, type BenchSession } from '../../src/ai/benchmark';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';
import { log } from '../../src/utils/log';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ModelStatus = 'checking' | 'idle' | 'downloading' | 'ready' | 'benchmarking' | 'unsupported';

interface RowState {
  status: ModelStatus;
  /** Download progress 0–1. */
  progress: number;
  benchmark: BenchmarkResult | null;
}

type EmbedJobState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'running'; pending: number }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

// ---------------------------------------------------------------------------
// BenchSession adapter
// ---------------------------------------------------------------------------

/** Adapts a native LLMChatSession to the pure BenchSession interface. */
function toBenchSession(session: LLMChatSession): BenchSession {
  return {
    reset: () => session.reset(),
    dispose: () => session.dispose(),
    sendMessage: async (text, onToken, config) => {
      const r = await session.sendMessage(text, onToken, {
        maxNewTokens: config.maxNewTokens,
        temperature: config.temperature,
        enableThinking: config.enableThinking,
      });
      return { stats: r.stats.map(s => ({ numTokens: s.numTokens })) };
    },
  };
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

/** Settings › Models — download, benchmark and manage on-device AI models. */
export default function ModelsScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const defaultGenerator = useSettings(s => s.defaultGenerator);

  // Per-row download state
  const [rowStates, setRowStates] = useState<Record<string, RowState>>(() => {
    const init: Record<string, RowState> = {};
    for (const e of CATALOG) {
      init[e.id] = { status: 'checking', progress: 0, benchmark: getBenchmark(e.id) };
    }
    return init;
  });

  // AbortController refs for active downloads
  const abortRefs = useRef<Record<string, AbortController>>({});

  // Embedding job state (for the embedder section)
  const [totalChunks, setTotalChunks] = useState<number | null>(null);
  const [embedState, setEmbedState] = useState<EmbedJobState>({ kind: 'idle' });
  const jobRef = useRef<EmbeddingJob | null>(null);

  // ---------------------------------------------------------------------------
  // Helpers: state updaters
  // ---------------------------------------------------------------------------

  const patchRow = useCallback((id: string, patch: Partial<RowState>) => {
    setRowStates(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }, []);

  // Live status from model store (replaces per-mount isReady() check — FIX-03 B01)
  const modelRecords = useModelStore(s => s.records);

  // ---------------------------------------------------------------------------
  // On mount: fetch pending embed count
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    chunksRepo.pendingCount(dbState.db).then(setTotalChunks).catch(() => null);
  }, [dbState]);

  // ---------------------------------------------------------------------------
  // AppState: pause/resume embedding job
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') jobRef.current?.resume();
      else jobRef.current?.pause();
    });
    return () => sub.remove();
  }, []);

  // Dispose embedder on unmount; cancel any active downloads
  useEffect(() => {
    return () => {
      jobRef.current?.cancel();
      disposeEmbedder();
      for (const ac of Object.values(abortRefs.current)) ac.abort();
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Wi-Fi / space guards
  // ---------------------------------------------------------------------------

  async function wifiOk(entry: CatalogEntry): Promise<boolean> {
    const netState = await Network.getNetworkStateAsync();
    if (netState.type === Network.NetworkStateType.WIFI) return true;
    if (useSettings.getState().allowMobileDataDownloads) return true;
    return new Promise(resolve => {
      Alert.alert(
        'Download on mobile data?',
        `${entry.label} is ${entry.sizeMB} MB. You are on mobile data.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Download', onPress: () => resolve(true) },
        ],
      );
    });
  }

  function spaceOk(entry: CatalogEntry): boolean {
    const freeBytes = FSPaths.availableDiskSpace;
    const neededBytes = entry.sizeMB * 1024 * 1024 * 1.2;
    if (freeBytes >= neededBytes) return true;
    const freeMB = Math.round(freeBytes / (1024 * 1024));
    Alert.alert(
      'Not enough space',
      `Need ${Math.round(neededBytes / (1024 * 1024))} MB, only ${freeMB} MB free.`,
    );
    return false;
  }

  // ---------------------------------------------------------------------------
  // Download
  // ---------------------------------------------------------------------------

  const handleDownload = useCallback(async (entry: CatalogEntry) => {
    if (!(await wifiOk(entry))) return;
    if (!spaceOk(entry)) return;

    const cfg = getExecuTorchConfig(entry.id);
    if (!cfg) return;

    const ac = new AbortController();
    abortRefs.current[entry.id] = ac;
    patchRow(entry.id, { status: 'downloading', progress: 0 });

    try {
      await ensureDownloaded(cfg, entry, {
        onProgress: p => {
          patchRow(entry.id, { progress: p });
          useModelStore.getState().setDownloading(entry.id, p);
        },
        signal: ac.signal,
      });
      patchRow(entry.id, { status: 'ready', progress: 1 });
      useModelStore.getState().setReady(entry.id);
    } catch (e) {
      if (ac.signal.aborted) {
        patchRow(entry.id, { status: 'idle', progress: 0 });
        useModelStore.getState().setAbsent(entry.id);
      } else {
        log('models.download-failed');
        patchRow(entry.id, { status: 'idle', progress: 0 });
        useModelStore.getState().setFailed(entry.id, e instanceof Error ? e.message : 'Unknown error');
        Alert.alert('Download failed', e instanceof Error ? e.message : 'Unknown error');
      }
    } finally {
      delete abortRefs.current[entry.id];
    }
  }, [patchRow]);

  // ---------------------------------------------------------------------------
  // Cancel download
  // ---------------------------------------------------------------------------

  const handleCancel = useCallback((id: string) => {
    abortRefs.current[id]?.abort();
  }, []);

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------

  const handleDelete = useCallback((entry: CatalogEntry) => {
    Alert.alert(
      'Delete model?',
      `Remove ${entry.label} from device storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            try {
              removeModel(entry);
              patchRow(entry.id, { status: 'idle', progress: 0 });
              useModelStore.getState().setAbsent(entry.id);
            } catch {
              log('models.delete-failed');
            }
          },
        },
      ],
    );
  }, [patchRow]);

  // ---------------------------------------------------------------------------
  // Set default generator
  // ---------------------------------------------------------------------------

  const handleSetDefault = useCallback((id: string) => {
    updateSettings({ defaultGenerator: id });
  }, []);

  // ---------------------------------------------------------------------------
  // Benchmark
  // ---------------------------------------------------------------------------

  const handleBenchmark = useCallback((entry: CatalogEntry) => {
    if (entry.kind !== 'generator' || entry.runtime !== 'executorch') return;
    Alert.alert(
      'Run benchmark?',
      'This will temporarily unload the current Ask model.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Benchmark',
          onPress: async () => {
            patchRow(entry.id, { status: 'benchmarking' });
            disposeGenerator();
            try {
              const localCfg = await getLocalLLMConfig(entry);
              if (!localCfg) { patchRow(entry.id, { status: 'ready' }); return; }
              const loadStart = Date.now();
              const session = await createLLMChatSession(
                localCfg,
                { generationConfig: { enableThinking: false } },
                defaultWorkletRuntime,
              );
              const loadMs = Date.now() - loadStart;
              const result = await runBenchmark(toBenchSession(session), loadMs);
              session.dispose();
              const br: BenchmarkResult = { ...result, timestamp: Date.now() };
              setBenchmark(entry.id, br);
              patchRow(entry.id, { status: 'ready', benchmark: br });
            } catch {
              log('models.benchmark-failed');
              patchRow(entry.id, { status: 'ready' });
            }
          },
        },
      ],
    );
  }, [patchRow]);

  // ---------------------------------------------------------------------------
  // Embedding job
  // ---------------------------------------------------------------------------

  const startEmbedding = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setEmbedState({ kind: 'loading' });
    try {
      const embedder = await loadEmbedder();
      const job = new EmbeddingJob(dbState.db, embedder, {
        batchSize: 32,
        onProgress: (pending) => {
          if (pending === 0) setEmbedState({ kind: 'done' });
          else setEmbedState({ kind: 'running', pending });
        },
      });
      jobRef.current = job;
      const initial = await chunksRepo.pendingCount(dbState.db);
      if (initial === 0) { setEmbedState({ kind: 'done' }); return; }
      setEmbedState({ kind: 'running', pending: initial });
      await job.run();
      if (jobRef.current === job) {
        const remaining = await chunksRepo.pendingCount(dbState.db);
        setEmbedState(remaining === 0 ? { kind: 'done' } : { kind: 'idle' });
        jobRef.current = null;
      }
    } catch (e) {
      log('models.embed-failed');
      setEmbedState({ kind: 'error', message: e instanceof Error ? e.message : 'Unknown error' });
      jobRef.current = null;
    }
  }, [dbState]);

  const stopEmbedding = useCallback(() => {
    jobRef.current?.cancel();
    jobRef.current = null;
    disposeEmbedder();
    setEmbedState({ kind: 'idle' });
  }, []);

  const embedStatusText = (): string => {
    switch (embedState.kind) {
      case 'loading': return 'Loading model…';
      case 'running': return `${embedState.pending} chunk${embedState.pending === 1 ? '' : 's'} remaining`;
      case 'done': return 'All chunks embedded';
      case 'error': return `Error: ${embedState.message}`;
      default:
        return totalChunks === null ? '…'
          : totalChunks === 0 ? 'All chunks embedded'
          : `${totalChunks} chunks pending`;
    }
  };

  const isEmbedRunning = embedState.kind === 'loading' || embedState.kind === 'running';

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  function statusLabel(state: RowState): string {
    switch (state.status) {
      case 'checking': return 'Checking…';
      case 'idle': return 'Not downloaded';
      case 'downloading': return `Downloading ${Math.round(state.progress * 100)}%`;
      case 'ready': return 'Ready';
      case 'benchmarking': return 'Benchmarking…';
      case 'unsupported': return 'Not supported';
    }
  }

  function statusTone(state: RowState): 'accent' | 'muted' | 'text' {
    if (state.status === 'ready') return 'accent';
    if (state.status === 'unsupported') return 'muted';
    return 'text';
  }

  /** Derives the effective display status from the store and local benchmarking state. */
  function effectiveStatus(entry: CatalogEntry): ModelStatus {
    if (entry.runtime !== 'executorch' || !getExecuTorchConfig(entry.id)) return 'unsupported';
    const local = rowStates[entry.id]?.status;
    if (local === 'benchmarking' || local === 'downloading') return local;
    const st = modelRecords[entry.id]?.status;
    if (st === 'ready') return 'ready';
    if (st === 'downloading') return 'downloading';
    return 'idle';
  }

  const renderEntry = ({ item: entry }: { item: CatalogEntry }) => {
    const state = rowStates[entry.id] ?? { status: 'idle', progress: 0, benchmark: null };
    const status = effectiveStatus(entry);
    const derivedState: RowState = { ...state, status };
    const isDefault = defaultGenerator === entry.id;
    const canDownload = status === 'idle' && entry.runtime === 'executorch';
    const canDelete = status === 'ready' && entry.runtime === 'executorch';
    const canSetDefault = status === 'ready' && entry.kind === 'generator' && !isDefault;
    const canBenchmark = status === 'ready' && entry.kind === 'generator' && entry.runtime === 'executorch';
    const isDownloading = status === 'downloading';
    const isBusy = status === 'benchmarking' || isDownloading;

    return (
      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        {/* Header row */}
        <View style={styles.cardHeader}>
          <View style={styles.cardInfo}>
            <View style={styles.labelRow}>
              <AppText variant="cardTitle">{entry.label}</AppText>
              {isDefault && (
                <View style={[styles.defaultBadge, { backgroundColor: roles.accentTint, borderColor: roles.accent }]}>
                  <AppText tone="accent" variant="sm">default</AppText>
                </View>
              )}
            </View>
            <AppText tone="muted" variant="sm">
              {entry.sizeMB > 0 ? `${entry.sizeMB} MB · ` : ''}{entry.license}
            </AppText>
            {!!entry.note && (
              <AppText tone="muted" variant="sm">{entry.note}</AppText>
            )}
          </View>
          <AppText tone={statusTone(derivedState)} variant="sm">{statusLabel(derivedState)}</AppText>
        </View>

        {/* Progress bar */}
        {isDownloading && (
          <View style={[styles.progressTrack, { backgroundColor: roles.border }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: roles.accent, width: `${Math.round(state.progress * 100)}%` },
              ]}
            />
          </View>
        )}

        {/* Benchmark result */}
        {state.benchmark && (
          <AppText tone="muted" variant="sm">
            {`Load ${state.benchmark.loadMs} ms · TTFT ${state.benchmark.ttftMs} ms · ${state.benchmark.tokPerSec} tok/s`}
          </AppText>
        )}

        {/* Actions */}
        {!isBusy && (
          <View style={styles.actions}>
            {canDownload && (
              <Button label="Download" variant="primary" onPress={() => handleDownload(entry)} />
            )}
            {canDelete && (
              <Button label="Delete" variant="ghost" onPress={() => handleDelete(entry)} />
            )}
            {canSetDefault && (
              <Button label="Set default" variant="ghost" onPress={() => handleSetDefault(entry.id)} />
            )}
            {canBenchmark && (
              <Button label="Benchmark" variant="ghost" onPress={() => handleBenchmark(entry)} />
            )}
          </View>
        )}
        {isDownloading && (
          <Button label="Cancel" variant="ghost" onPress={() => handleCancel(entry.id)} />
        )}
      </View>
    );
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const footer = (
    <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
      <AppText variant="cardTitle">Embedding job</AppText>
      <AppText tone="muted" variant="sm">{embedStatusText()}</AppText>
      <Button
        label={isEmbedRunning ? 'Stop' : 'Start Embedding'}
        variant={isEmbedRunning ? 'ghost' : 'primary'}
        onPress={isEmbedRunning ? stopEmbedding : startEmbedding}
      />
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
      data={CATALOG}
      keyExtractor={e => e.id}
      renderItem={renderEntry}
      ListHeaderComponent={(
        <>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.backBtn}
          >
            <AppText tone="accent">← Back</AppText>
          </Pressable>
          <AppText variant="title" style={styles.heading}>Models</AppText>
        </>
      )}
      ListFooterComponent={footer}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[4], paddingBottom: space[12] },
  backBtn: { marginBottom: space[2] },
  heading: { marginBottom: space[2] },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[3],
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  cardInfo: { flex: 1, gap: space[1] },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  progressTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  defaultBadge: {
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
