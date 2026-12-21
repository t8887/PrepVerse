import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { MMKV } from 'react-native-mmkv';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { missionRepo } from '../../src/db/repositories/mission';
import { progressRepo } from '../../src/db/repositories/progress';
import { buildMissionPath, type MissionStep } from '../../src/graph/mission';
import { pathFromParams } from '../../src/reader/readerUtils';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, ErrorState, IconButton } from '../../src/ui';

// ─── skip persistence ──────────────────────────────────────────────────────────

const skipStorage = new MMKV({ id: 'prepverse.mission_skips' });

function loadSkips(): Set<string> {
  const raw = skipStorage.getString('skips');
  if (!raw) return new Set<string>();
  try { return new Set(JSON.parse(raw) as string[]); } catch { return new Set<string>(); }
}

function saveSkips(s: Set<string>): void {
  skipStorage.set('skips', JSON.stringify([...s]));
}

// ─── step row ─────────────────────────────────────────────────────────────────

function StepRow({
  step,
  index,
  total,
  readPct,
  skipped,
  isTarget,
  onOpen,
  onToggleSkip,
}: {
  step: MissionStep;
  index: number;
  total: number;
  readPct: number;
  skipped: boolean;
  isTarget: boolean;
  onOpen: () => void;
  onToggleSkip: () => void;
}) {
  const { roles } = useTheme();

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Open ${step.title}`}
      style={[
        styles.row,
        {
          borderColor: roles.border,
          backgroundColor: skipped ? roles.surfaceRaised : roles.surface,
          opacity: skipped ? 0.6 : 1,
        },
      ]}
    >
      {/* Step number badge */}
      <View style={[styles.badge, { backgroundColor: isTarget ? roles.accent : roles.border }]}>
        <AppText
          variant="sm"
          style={{ color: isTarget ? roles.onAccent : roles.text, fontVariant: ['tabular-nums'] }}
        >
          {index + 1}/{total}
        </AppText>
      </View>

      {/* Title + path + progress */}
      <View style={styles.textCol}>
        <AppText
          numberOfLines={1}
          style={skipped ? { textDecorationLine: 'line-through' } : {}}
        >
          {step.title}
        </AppText>
        <AppText variant="sm" tone="muted" numberOfLines={1}>{step.path}</AppText>
        {readPct > 0 ? (
          <View style={[styles.progressTrack, { backgroundColor: roles.border }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${readPct}%` as `${number}%`, backgroundColor: roles.accent },
              ]}
            />
          </View>
        ) : null}
      </View>

      {/* Action button */}
      {isTarget ? (
        <Ionicons name="arrow-forward" size={18} color={String(roles.accent)} />
      ) : (
        <Pressable
          onPress={(e) => { e.stopPropagation(); onToggleSkip(); }}
          hitSlop={8}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: skipped }}
          accessibilityLabel={skipped ? 'Unskip' : 'I know this, skip'}
          style={[styles.skipBtn, { borderColor: skipped ? roles.accent : roles.border }]}
        >
          <AppText variant="sm" style={{ color: skipped ? roles.accent : roles.textSoft }}>
            {skipped ? '✓' : 'skip'}
          </AppText>
        </Pressable>
      )}
    </Pressable>
  );
}

// ─── main screen ──────────────────────────────────────────────────────────────

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; steps: MissionStep[]; targetTitle: string };

/** Mission path: target note's prerequisites in topological order with skip tracking. */
export default function MissionScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ path: string | string[] }>();
  const targetPath = pathFromParams(params.path);
  const dbState = useDbState();

  const [loadState, setLoadState] = useState<LoadState>({ kind: 'loading' });
  const [readPcts, setReadPcts] = useState<Map<string, number>>(new Map());
  const [skips, setSkips] = useState<Set<string>>(loadSkips);

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;

    void (async () => {
      try {
        // 1. Load all prereq edges.
        const edges = await missionRepo.prereqEdges(db);

        // 2. Build the ordered path (empty title map on first pass to get paths).
        const draft = buildMissionPath(targetPath, edges, new Map());
        if (draft === null) {
          if (!cancelled) {
            setLoadState({
              kind: 'error',
              message: 'The prerequisite graph for this note contains a cycle and cannot be ordered.',
            });
          }
          return;
        }

        const paths = draft.map((s) => s.path);

        // 3. Fetch real file titles and read progress in parallel.
        const [fileRows, progressRows] = await Promise.all([
          missionRepo.filesByPaths(db, paths),
          Promise.all(paths.map((p) => progressRepo.get(db, p))),
        ]);

        if (cancelled) return;

        // Build title map.
        const titleMap = new Map<string, string>();
        for (const row of fileRows) titleMap.set(row.path, row.title);

        // Build progress map.
        const pcts = new Map<string, number>();
        progressRows.forEach((row, i) => {
          if (row && row.read_pct > 0) pcts.set(paths[i]!, row.read_pct);
        });

        // Final steps with real titles.
        const steps = draft.map((s) => ({
          path: s.path,
          title: titleMap.get(s.path) ?? s.title,
        }));

        const targetTitle =
          titleMap.get(targetPath) ??
          targetPath.split('/').pop()?.replace(/\.md$/, '') ??
          targetPath;

        setLoadState({ kind: 'ready', steps, targetTitle });
        setReadPcts(pcts);
      } catch {
        if (!cancelled) setLoadState({ kind: 'error', message: 'Could not load mission path.' });
      }
    })();

    return () => { cancelled = true; };
  }, [dbState, targetPath]);

  function toggleSkip(path: string): void {
    setSkips((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      saveSkips(next);
      return next;
    });
  }

  function openNote(path: string): void {
    router.push({
      pathname: '/note/[...path]',
      params: { path: path.split('/') },
    } as Parameters<typeof router.push>[0]);
  }

  const headerBar = (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + space[2], borderBottomColor: roles.border, backgroundColor: roles.bg },
      ]}
    >
      <IconButton onPress={() => router.back()} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={22} color={String(roles.text)} />
      </IconButton>
      <View style={styles.headerText}>
        {loadState.kind === 'ready' ? (
          <>
            <AppText variant="sm" tone="muted">Mission path for</AppText>
            <AppText variant="title" numberOfLines={1}>{loadState.targetTitle}</AppText>
          </>
        ) : (
          <AppText variant="title">Mission Path</AppText>
        )}
      </View>
    </View>
  );

  if (loadState.kind === 'loading') {
    return (
      <View style={[styles.root, { backgroundColor: roles.bg }]}>
        {headerBar}
        <View style={styles.center}>
          <AppText tone="muted">Building path…</AppText>
        </View>
      </View>
    );
  }

  if (loadState.kind === 'error') {
    return (
      <View style={[styles.root, { backgroundColor: roles.bg }]}>
        {headerBar}
        <ErrorState
          title="Cannot build mission path"
          message={loadState.message}
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const { steps } = loadState;
  const skippedCount = steps.filter((s, i) => i < steps.length - 1 && skips.has(s.path)).length;

  return (
    <View style={[styles.root, { backgroundColor: roles.bg }]}>
      {headerBar}

      <View style={[styles.summary, { borderBottomColor: roles.border }]}>
        <AppText variant="sm" tone="muted">
          {steps.length} {steps.length === 1 ? 'step' : 'steps'}
          {skippedCount > 0 ? ` · ${skippedCount} skipped` : ''}
        </AppText>
        {skippedCount > 0 ? (
          <Pressable
            onPress={() => { setSkips(new Set()); saveSkips(new Set()); }}
            accessibilityRole="button"
            hitSlop={8}
          >
            <AppText variant="sm" tone="accent">Clear skips</AppText>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={steps}
        keyExtractor={(item) => item.path}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <StepRow
            step={item}
            index={index}
            total={steps.length}
            readPct={readPcts.get(item.path) ?? 0}
            skipped={index < steps.length - 1 && skips.has(item.path)}
            isTarget={index === steps.length - 1}
            onOpen={() => openNote(item.path)}
            onToggleSkip={() => toggleSkip(item.path)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    borderBottomWidth: 1,
    gap: space[3],
  },
  headerText: { flex: 1 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderBottomWidth: 1,
  },
  list: { padding: space[3], gap: space[2] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
  },
  badge: {
    minWidth: 40,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  textCol: { flex: 1, gap: space[1] },
  progressTrack: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: space[1] },
  progressFill: { height: 3 },
  skipBtn: {
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
