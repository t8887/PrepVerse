import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useDbState } from '../src/db/DbProvider';
import { createDeviceSyncDeps } from '../src/sync/syncRuntime';
import type { SyncPhase } from '../src/sync/syncService';
import { runSync } from '../src/sync/syncRunner';
import { fontSize, radius, space } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { AppText, Button } from '../src/ui';

// ─── phase labels ─────────────────────────────────────────────────────────────

const PHASE_LABELS: Record<SyncPhase, string> = {
  checking: 'Checking…',
  downloading: 'Downloading…',
  unpacking: 'Unpacking…',
  finalizing: 'Finalizing…',
  indexing: 'Indexing…',
  done: 'Done',
};

const PHASES_IN_ORDER: SyncPhase[] = [
  'checking', 'downloading', 'unpacking', 'finalizing', 'indexing', 'done',
];

function phaseIndex(p: SyncPhase): number {
  return PHASES_IN_ORDER.indexOf(p);
}

// ─── progress bar ─────────────────────────────────────────────────────────────

function ProgressBar({ phase, filesDone, filesTotal }: {
  phase: SyncPhase; filesDone?: number; filesTotal?: number;
}) {
  const { roles } = useTheme();
  const idx = phaseIndex(phase);
  const fraction = idx / (PHASES_IN_ORDER.length - 1);
  const label =
    phase === 'indexing' && filesTotal
      ? `Indexing ${filesDone ?? 0} / ${filesTotal}`
      : PHASE_LABELS[phase];

  return (
    <View style={styles.progressSection}>
      <AppText tone="muted" style={styles.phaseLabel}>{label}</AppText>
      <View style={[styles.track, { backgroundColor: roles.border }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: roles.accent, width: `${Math.round(fraction * 100)}%` },
          ]}
        />
      </View>
      {PHASES_IN_ORDER.map((p) => (
        <View key={p} style={styles.stepRow}>
          <View
            style={[
              styles.dot,
              {
                backgroundColor:
                  phaseIndex(p) <= idx ? roles.accent : roles.border,
              },
            ]}
          />
          <AppText
            tone={phaseIndex(p) <= idx ? 'text' : 'muted'}
            style={styles.stepLabel}
          >
            {PHASE_LABELS[p]}
          </AppText>
        </View>
      ))}
    </View>
  );
}

// ─── main screen ──────────────────────────────────────────────────────────────

type State =
  | { status: 'idle' }
  | { status: 'syncing'; phase: SyncPhase; filesDone?: number; filesTotal?: number; bytes?: number }
  | { status: 'done' }
  | { status: 'error'; message: string };

/** First-run screen: download notes and kick off the full sync. */
export default function OnboardingScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const [state, setState] = useState<State>({ status: 'idle' });
  const cancelled = useRef(false);

  async function handleDownload() {
    if (dbState.status !== 'ready') return;
    cancelled.current = false;
    setState({ status: 'syncing', phase: 'checking' });

    const outcome = await runSync({
      ...createDeviceSyncDeps(dbState.db),
      onProgress(p) {
        if (cancelled.current) return;
        setState({
          status: 'syncing',
          phase: p.phase,
          filesDone: p.filesDone,
          filesTotal: p.filesTotal,
          bytes: p.bytes,
        });
      },
    });

    if (cancelled.current) return;

    if (outcome.ok) {
      setState({ status: 'done' });
    } else {
      setState({ status: 'error', message: outcome.message });
    }
  }

  function handleOpen() {
    router.replace('/(tabs)');
  }

  return (
    <View style={[styles.screen, { backgroundColor: roles.bg }]}>
      <View style={styles.card}>
        {/* Header */}
        <AppText variant="title" style={styles.heading}>PrepVerse</AppText>
        <AppText tone="muted" style={styles.sub}>
          Your offline study companion. Download your notes to get started.
        </AppText>

        {/* Repo info */}
        <View style={[styles.repoBox, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted" style={styles.repoLabel}>Repository</AppText>
          <AppText style={styles.repoValue}>t8887 / interview-practice</AppText>
          <AppText tone="muted" style={styles.repoLabel}>Branch</AppText>
          <AppText style={styles.repoValue}>master</AppText>
        </View>

        {/* Progress */}
        {state.status === 'syncing' && (
          <ProgressBar
            phase={state.phase}
            filesDone={state.filesDone}
            filesTotal={state.filesTotal}
          />
        )}

        {/* Byte count */}
        {state.status === 'syncing' && state.bytes != null && state.bytes > 0 && (
          <AppText tone="muted" style={styles.bytes}>
            {(state.bytes / 1024).toFixed(0)} KB received
          </AppText>
        )}

        {/* Error */}
        {state.status === 'error' && (
          <View style={[styles.errorBox, { backgroundColor: roles.surface, borderColor: roles.borderStrong }]}>
            <AppText tone="muted">{state.message}</AppText>
          </View>
        )}

        {/* Actions */}
        <View style={styles.actions}>
          {state.status === 'done' ? (
            <Button label="Open PrepVerse" onPress={handleOpen} />
          ) : state.status === 'syncing' ? (
            <ActivityIndicator color={roles.accent} />
          ) : (
            <Button
              label={state.status === 'error' ? 'Retry' : 'Download notes'}
              onPress={() => void handleDownload()}
              disabled={dbState.status !== 'ready'}
            />
          )}
        </View>

        {state.status === 'idle' && dbState.status === 'error' && (
          <AppText tone="muted" style={styles.dbError}>{dbState.message}</AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: space[4] },
  card: { gap: space[4] },
  heading: { textAlign: 'center' },
  sub: { textAlign: 'center' },
  repoBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[3],
    gap: space[1],
  },
  repoLabel: { fontSize: fontSize.tag },
  repoValue: {},
  progressSection: { gap: space[2] },
  phaseLabel: { textAlign: 'center' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stepLabel: {},
  bytes: { textAlign: 'center' },
  errorBox: { borderRadius: radius.md, borderWidth: 1, padding: space[3] },
  actions: { alignItems: 'center', paddingTop: space[2] },
  dbError: { textAlign: 'center' },
});
