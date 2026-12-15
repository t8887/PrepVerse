import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useDbState } from '../../src/db/DbProvider';
import { chunksRepo } from '../../src/db/repositories';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import { EmbeddingJob } from '../../src/ai/embeddingJob';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';
import { log } from '../../src/utils/log';

type JobState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'running'; pending: number }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

/** Settings › Models — download and embedding progress for AI models. */
export default function ModelsScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();

  const [totalChunks, setTotalChunks] = useState<number | null>(null);
  const [jobState, setJobState] = useState<JobState>({ kind: 'idle' });
  const jobRef = useRef<EmbeddingJob | null>(null);

  // Fetch the pending count on mount and when db becomes ready.
  useEffect(() => {
    if (dbState.status !== 'ready') return;
    chunksRepo.pendingCount(dbState.db).then(setTotalChunks).catch(() => null);
  }, [dbState]);

  // AppState listener: pause/resume the running job.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') jobRef.current?.resume();
      else jobRef.current?.pause();
    });
    return () => sub.remove();
  }, []);

  // Stop job on unmount.
  useEffect(() => {
    return () => {
      jobRef.current?.cancel();
      disposeEmbedder();
    };
  }, []);

  const startEmbedding = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setJobState({ kind: 'loading' });
    try {
      const embedder = await loadEmbedder();
      const job = new EmbeddingJob(dbState.db, embedder, {
        batchSize: 32,
        onProgress: (pending) => {
          if (pending === 0) setJobState({ kind: 'done' });
          else setJobState({ kind: 'running', pending });
        },
      });
      jobRef.current = job;
      const initial = await chunksRepo.pendingCount(dbState.db);
      if (initial === 0) {
        setJobState({ kind: 'done' });
        return;
      }
      setJobState({ kind: 'running', pending: initial });
      await job.run();
      // If we get here without onProgress setting done (e.g. cancelled), set idle
      if (jobRef.current === job) {
        const remaining = await chunksRepo.pendingCount(dbState.db);
        setJobState(remaining === 0 ? { kind: 'done' } : { kind: 'idle' });
        jobRef.current = null;
      }
    } catch (e) {
      log('models.embed-failed');
      setJobState({ kind: 'error', message: e instanceof Error ? e.message : 'Unknown error' });
      jobRef.current = null;
    }
  }, [dbState]);

  const stopEmbedding = useCallback(() => {
    jobRef.current?.cancel();
    jobRef.current = null;
    disposeEmbedder();
    setJobState({ kind: 'idle' });
  }, []);

  const statusText = () => {
    switch (jobState.kind) {
      case 'loading': return 'Loading model…';
      case 'running': return `${jobState.pending} chunk${jobState.pending === 1 ? '' : 's'} remaining`;
      case 'done': return '✓ All chunks embedded';
      case 'error': return `Error: ${jobState.message}`;
      default: return totalChunks === null ? '…' : totalChunks === 0 ? '✓ All chunks embedded' : `${totalChunks} chunks pending`;
    }
  };

  const isRunning = jobState.kind === 'loading' || jobState.kind === 'running';

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
    >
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

      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <View style={styles.row}>
          <View style={styles.info}>
            <AppText variant="cardTitle">all-MiniLM-L6-v2</AppText>
            <AppText tone="muted" variant="sm">Sentence embeddings · 384 dims</AppText>
          </View>
          <AppText tone={jobState.kind === 'done' || (jobState.kind === 'idle' && totalChunks === 0) ? 'accent' : 'muted'} variant="sm">
            {jobState.kind === 'done' || (jobState.kind === 'idle' && totalChunks === 0) ? 'Ready' : 'Pending'}
          </AppText>
        </View>

        <View style={[styles.divider, { backgroundColor: roles.border }]} />

        <AppText tone="muted" variant="sm" style={styles.status}>{statusText()}</AppText>

        <Button
          label={isRunning ? 'Stop' : 'Start Embedding'}
          variant={isRunning ? 'ghost' : 'primary'}
          onPress={isRunning ? stopEmbedding : startEmbedding}
        />
      </View>
    </ScrollView>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  info: { flex: 1, gap: space[1] },
  divider: { height: StyleSheet.hairlineWidth },
  status: { minHeight: 20 },
});
