import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  type AppStateStatus,
  Pressable,
  SectionList,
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
  remove as removeModel,
  getExecuTorchConfig,
  getLocalLLMConfig,
} from '../../src/ai/modelFiles';
import { useModelStore } from '../../src/ai/modelStore';
import {
  startDownload,
  cancelDownload as cancelModelDownload,
} from '../../src/ai/downloadManager';
import { runBenchmark, type BenchSession } from '../../src/ai/benchmark';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';
import { log } from '../../src/utils/log';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ModelStatus = 'idle' | 'downloading' | 'ready' | 'benchmarking' | 'unsupported';

type EmbedJobState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'running'; pending: number }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

interface Section {
  title: string;
  data: CatalogEntry[];
}

// ---------------------------------------------------------------------------
// Sections definition
// ---------------------------------------------------------------------------

const SECTIONS: Section[] = [
  { title: 'Answers', data: CATALOG.filter(e => e.kind === 'generator') },
  { title: 'Search by meaning', data: CATALOG.filter(e => e.kind === 'embedder') },
  { title: 'Listen', data: CATALOG.filter(e => e.kind === 'tts') },
  { title: 'Explain drill', data: CATALOG.filter(e => e.kind === 'stt') },
];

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

/** Settings > Models — download, benchmark and manage on-device AI models. */
export default function ModelsScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const defaultGenerator = useSettings(s => s.defaultGenerator);

  // Benchmarks stored per model id; benchmarkingIds tracks in-progress runs
  const [benchmarks, setBenchmarksMap] = useState<Record<string, BenchmarkResult | null>>(() => {
    const init: Record<string, BenchmarkResult | null> = {};
    for (const e of CATALOG) init[e.id] = getBenchmark(e.id);
    return init;
  });
  const [benchmarkingIds, setBenchmarkingIds] = useState<ReadonlySet<string>>(new Set());

  // Live status and progress from model store — single source of truth (B06)
  const modelRecords = useModelStore(s => s.records);
  const prevRecordsRef = useRef(modelRecords);

  // Embedding job state
  const [totalChunks, setTotalChunks] = useState<number | null>(null);
  const [embedState, setEmbedState] = useState<EmbedJobState>({ kind: 'idle' });
  const jobRef = useRef<EmbeddingJob | null>(null);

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

  // Dispose embedder on unmount
  useEffect(() => {
    return () => {
      jobRef.current?.cancel();
      disposeEmbedder();
    };
  }, []);

  // Show an alert when a model transitions into the 'failed' state
  useEffect(() => {
    for (const [id, record] of Object.entries(modelRecords)) {
      const prev = prevRecordsRef.current[id];
      if (prev?.status !== 'failed' && record.status === 'failed' && record.error) {
        Alert.alert('Download failed', record.error);
        break;
      }
    }
    prevRecordsRef.current = modelRecords;
  }, [modelRecords]);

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
    startDownload(entry);
  }, []);

  // ---------------------------------------------------------------------------
  // Cancel download
  // ---------------------------------------------------------------------------

  const handleCancel = useCallback((id: string) => {
    cancelModelDownload(id);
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
              useModelStore.getState().setAbsent(entry.id);
            } catch {
              log('models.delete-failed');
            }
          },
        },
      ],
    );
  }, []);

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
            setBenchmarkingIds(prev => new Set([...prev, entry.id]));
            disposeGenerator();
            try {
              const localCfg = await getLocalLLMConfig(entry);
              if (!localCfg) {
                setBenchmarkingIds(prev => { const s = new Set(prev); s.delete(entry.id); return s; });
                return;
              }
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
              setBenchmarksMap(prev => ({ ...prev, [entry.id]: br }));
            } catch {
              log('models.benchmark-failed');
            } finally {
              setBenchmarkingIds(prev => { const s = new Set(prev); s.delete(entry.id); return s; });
            }
          },
        },
      ],
    );
  }, []);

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

  const handleRebuildEmbedding = useCallback(() => {
    Alert.alert(
      'Rebuild embeddings?',
      'This re-indexes all notes from scratch. It may take several minutes.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Rebuild',
          style: 'destructive',
          onPress: () => {
            setTotalChunks(null);
            setEmbedState({ kind: 'idle' });
            startEmbedding();
          },
        },
      ],
    );
  }, [startEmbedding]);

  const embedStatusText = (): string => {
    switch (embedState.kind) {
      case 'loading': return 'Loading model...';
      case 'running': return `${embedState.pending} chunk${embedState.pending === 1 ? '' : 's'} remaining`;
      case 'done': return 'All chunks embedded';
      case 'error': return `Error: ${embedState.message}`;
      default:
        return totalChunks === null ? '...'
          : totalChunks === 0 ? 'All chunks embedded'
          : `${totalChunks} chunks pending`;
    }
  };

  const isEmbedRunning = embedState.kind === 'loading' || embedState.kind === 'running';
  const nothingToEmbed =
    embedState.kind === 'done' || (totalChunks !== null && totalChunks === 0);

  // ---------------------------------------------------------------------------
  // Status helpers — read exclusively from modelRecords + benchmarkingIds (B06)
  // ---------------------------------------------------------------------------

  function effectiveStatus(entry: CatalogEntry): ModelStatus {
    if (entry.runtime !== 'executorch' || !getExecuTorchConfig(entry.id)) return 'unsupported';
    if (benchmarkingIds.has(entry.id)) return 'benchmarking';
    const st = modelRecords[entry.id]?.status;
    if (st === 'ready') return 'ready';
    if (st === 'downloading') return 'downloading';
    return 'idle';
  }

  function statusLabel(entry: CatalogEntry): string {
    const status = effectiveStatus(entry);
    switch (status) {
      case 'idle': return 'Not downloaded';
      case 'downloading': {
        const p = modelRecords[entry.id]?.progress ?? 0;
        const pct = Math.round(p * 100);
        const doneMB = Math.round(p * entry.sizeMB);
        return `Downloading ${pct}% · ${doneMB} of ${entry.sizeMB} MB`;
      }
      case 'ready': return 'Ready';
      case 'benchmarking': return 'Benchmarking...';
      case 'unsupported': return 'Not available on this phone';
    }
  }

  function statusTone(status: ModelStatus): 'accent' | 'muted' | 'text' {
    if (status === 'ready') return 'accent';
    if (status === 'unsupported') return 'muted';
    return 'text';
  }

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const renderSectionHeader = ({ section }: { section: Section }) => (
    <View style={[styles.sectionHeader, { backgroundColor: roles.bg }]}>
      <AppText variant="label" tone="muted">{section.title.toUpperCase()}</AppText>
    </View>
  );

  const renderEntry = ({ item: entry }: { item: CatalogEntry }) => {
    const status = effectiveStatus(entry);
    const benchmark = benchmarks[entry.id] ?? null;

    // Unsupported runtime — collapsed "not available" row (B07)
    if (status === 'unsupported') {
      return (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <View style={styles.cardHeader}>
            <View style={styles.cardInfo}>
              <AppText variant="cardTitle" tone="muted">{entry.label}</AppText>
              <AppText tone="muted" variant="sm">{entry.license}</AppText>
            </View>
            <AppText tone="muted" variant="sm">Not available</AppText>
          </View>
          <AppText tone="muted" variant="sm">
            This model requires a runtime not yet supported on this device.
          </AppText>
        </View>
      );
    }

    const isDefault = defaultGenerator === entry.id;
    const canDownload = status === 'idle';
    const canDelete = status === 'ready';
    const canSetDefault = status === 'ready' && entry.kind === 'generator' && !isDefault;
    const canBenchmark = status === 'ready' && entry.kind === 'generator';
    const isDownloading = status === 'downloading';
    const isBusy = status === 'benchmarking' || isDownloading;
    const progress = modelRecords[entry.id]?.progress ?? 0;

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
          </View>
          <AppText tone={statusTone(status)} variant="sm">{statusLabel(entry)}</AppText>
        </View>

        {/* Progress bar — reads from model store (B06) */}
        {isDownloading && (
          <View style={[styles.progressTrack, { backgroundColor: roles.border }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: roles.accent,
                  width: `${Math.round(progress * 100)}%`,
                },
              ]}
            />
          </View>
        )}

        {/* Benchmark result */}
        {benchmark && (
          <AppText tone="muted" variant="sm">
            {`Load ${benchmark.loadMs} ms · TTFT ${benchmark.ttftMs} ms · ${benchmark.tokPerSec} tok/s`}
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
  // Embedding footer card (B07)
  // ---------------------------------------------------------------------------

  const embedFooter = (
    <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
      <AppText variant="cardTitle">Embedding job</AppText>
      <AppText tone="muted" variant="sm">{embedStatusText()}</AppText>
      <View style={styles.actions}>
        {isEmbedRunning && (
          <Button label="Stop" variant="ghost" onPress={stopEmbedding} />
        )}
        {!isEmbedRunning && !nothingToEmbed && (
          <Button label="Start Embedding" variant="primary" onPress={startEmbedding} />
        )}
        {!isEmbedRunning && nothingToEmbed && (
          <Button label="Rebuild" variant="ghost" onPress={handleRebuildEmbedding} />
        )}
      </View>
    </View>
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <SectionList
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
      sections={SECTIONS}
      keyExtractor={e => e.id}
      renderItem={renderEntry}
      renderSectionHeader={renderSectionHeader}
      stickySectionHeadersEnabled={false}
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
      ListFooterComponent={embedFooter}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[2], paddingBottom: space[12] },
  backBtn: { marginBottom: space[2] },
  heading: { marginBottom: space[4] },
  sectionHeader: { paddingVertical: space[2], paddingTop: space[4] },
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
