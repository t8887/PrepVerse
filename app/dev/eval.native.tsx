import { Ionicons } from '@expo/vector-icons';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useDbState } from '../../src/db/DbProvider';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import { loadGenerator, type Generator } from '../../src/ai/ExecuTorchGenerator';
import { retrieve } from '../../src/ai/retrieval';
import { buildPrompt } from '../../src/ai/prompt';
import { parseCitations, isNotInNotes } from '../../src/ai/citations';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';
import { log } from '../../src/utils/log';
import EVAL_ITEMS from '../../eval/ask-eval.json';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EvalItem {
  id: string;
  q: string;
  expectPath?: string;
  expectQuestion?: string;
  expect?: string;
}

type ItemStatus = 'pending' | 'running' | 'done' | 'error';

interface ItemResult {
  id: string;
  status: ItemStatus;
  error?: string;
  top5Paths: string[];
  fileHit: boolean | null;
  answer: string;
  notInNotes: boolean | null;
  validCitations: number;
  hasInvalidCitation: boolean;
  ttftMs: number | null;
  totalMs: number | null;
}

const items = EVAL_ITEMS as EvalItem[];

function makeInitial(): ItemResult[] {
  return items.map((item) => ({
    id: item.id,
    status: 'pending',
    top5Paths: [],
    fileHit: null,
    answer: '',
    notInNotes: null,
    validCitations: 0,
    hasInvalidCitation: false,
    ttftMs: null,
    totalMs: null,
  }));
}

/** Checks whether any citation index > numNotes appears in raw answer text. */
function detectInvalidCitations(text: string, numNotes: number): boolean {
  const matches = text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g);
  for (const match of matches) {
    const nums = match[1].split(',').map((s) => parseInt(s.trim(), 10));
    if (nums.some((n) => n < 1 || n > numNotes)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

/** Dev eval screen: runs the 20+2 Gate 2 questions through the full pipeline. */
export default function EvalScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();

  const [results, setResults] = useState<ItemResult[]>(makeInitial);
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const patchResult = useCallback((id: string, patch: Partial<ItemResult>) => {
    setResults((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
  }, []);

  // ---------------------------------------------------------------------------
  // Run all items serially
  // ---------------------------------------------------------------------------

  const runAll = useCallback(async () => {
    if (dbState.status !== 'ready') {
      Alert.alert('DB not ready', 'Wait for the database to load.');
      return;
    }
    setRunning(true);
    setResults(makeInitial());
    const ac = new AbortController();
    abortRef.current = ac;

    let embedder = null;
    try {
      embedder = await loadEmbedder();
    } catch {
      log('eval.embedder-load-failed');
    }

    let generator: Generator | null = null;
    try {
      generator = await loadGenerator() as unknown as Generator;
    } catch {
      Alert.alert('Generator unavailable', 'Download a generator model first.');
      disposeEmbedder();
      setRunning(false);
      return;
    }

    for (const item of items) {
      if (ac.signal.aborted) break;

      patchResult(item.id, { status: 'running' });
      const isNegative = item.expect === 'NOT_IN_NOTES';

      try {
        // --- Retrieval ---
        const retrieval = await retrieve(dbState.db, item.q, embedder, {
          showPrivate: false,
        });
        const top5Paths = [...new Set(retrieval.notes.map((n) => n.path))].slice(0, 5);
        const fileHit = isNegative
          ? null
          : top5Paths.some((p) => item.expectPath && p.endsWith(item.expectPath));

        // --- Generation ---
        const req = buildPrompt(item.q, retrieval.notes);
        let ttftMs: number | null = null;
        const result = await generator.generate(
          req,
          (_t: string) => { /* stream tokens — not displayed in eval */ },
          ac.signal,
        );
        ttftMs = result.firstTokenMs;

        // --- Citation check ---
        const numNotes = retrieval.notes.length;
        const notInNotes = isNotInNotes(result.text);
        const validCitations = notInNotes ? 0 : parseCitations(result.text, numNotes).length;
        const hasInvalidCitation = notInNotes
          ? false
          : detectInvalidCitations(result.text, numNotes);

        patchResult(item.id, {
          status: 'done',
          top5Paths,
          fileHit,
          answer: result.text,
          notInNotes,
          validCitations,
          hasInvalidCitation,
          ttftMs,
          totalMs: result.ms,
        });
      } catch (e) {
        if (ac.signal.aborted) {
          patchResult(item.id, { status: 'pending' });
          break;
        }
        log('eval.item-failed');
        patchResult(item.id, {
          status: 'error',
          error: e instanceof Error ? e.message : 'Unknown error',
        });
      }
    }

    disposeEmbedder();
    abortRef.current = null;
    setRunning(false);
  }, [dbState, patchResult]);

  const stopAll = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // ---------------------------------------------------------------------------
  // Share results
  // ---------------------------------------------------------------------------

  const shareResults = useCallback(async () => {
    const done = results.filter((r) => r.status === 'done' || r.status === 'error');
    if (done.length === 0) {
      Alert.alert('No results yet', 'Run the eval first.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    const payload = {
      date,
      items: results.map((r, i) => ({
        id: r.id,
        q: items[i]?.q,
        status: r.status,
        fileHit: r.fileHit,
        notInNotes: r.notInNotes,
        validCitations: r.validCitations,
        hasInvalidCitation: r.hasInvalidCitation,
        ttftMs: r.ttftMs,
        totalMs: r.totalMs,
        top5Paths: r.top5Paths,
        answer: r.answer,
        error: r.error,
      })),
    };
    await Share.share({
      message: JSON.stringify(payload, null, 2),
      title: `eval-results-${date}.json`,
    });
  }, [results]);

  // ---------------------------------------------------------------------------
  // Gate 2 summary
  // ---------------------------------------------------------------------------

  const doneItems = results.filter((r) => r.status === 'done');
  const positives = doneItems.filter((r, i) => items[i]?.expect !== 'NOT_IN_NOTES');
  const negatives = doneItems.filter((r, i) => items[i]?.expect === 'NOT_IN_NOTES');
  const fileHits = positives.filter((r) => r.fileHit === true).length;
  const citationOk = doneItems.filter(
    (r) => r.notInNotes ? true : r.validCitations >= 1 && !r.hasInvalidCitation,
  ).length;
  const negativeOk = negatives.filter((r) => r.notInNotes === true).length;

  const gate2Pass =
    fileHits >= 18 &&
    citationOk === doneItems.length &&
    negativeOk === 2;

  // ---------------------------------------------------------------------------
  // Row render
  // ---------------------------------------------------------------------------

  const renderRow = ({ item: r, index }: { item: ItemResult; index: number }) => {
    const evalItem = items[index];
    const isNeg = evalItem?.expect === 'NOT_IN_NOTES';
    const statusColor =
      r.status === 'done' ? roles.accent
        : r.status === 'error' ? roles.border
        : r.status === 'running' ? roles.accentTint
        : roles.border;

    const fileOk = isNeg ? null : r.fileHit;
    const negOk = isNeg ? r.notInNotes : null;
    const citOk = r.status === 'done'
      ? (r.notInNotes ? true : r.validCitations >= 1 && !r.hasInvalidCitation)
      : null;

    return (
      <View style={[styles.row, { borderColor: statusColor }]}>
        <View style={styles.rowLeft}>
          <AppText variant="cardTitle">{r.id}</AppText>
          <AppText tone="muted" variant="sm" numberOfLines={2}>{evalItem?.q ?? ''}</AppText>
          {r.status === 'done' && (
            <View style={styles.tags}>
              {!isNeg && fileOk !== null && (
                <AppText
                  tone={fileOk ? 'accent' : 'muted'}
                  variant="sm"
                >{fileOk ? '✓ file' : '✗ file'}</AppText>
              )}
              {isNeg && negOk !== null && (
                <AppText
                  tone={negOk ? 'accent' : 'muted'}
                  variant="sm"
                >{negOk ? '✓ NOT_IN_NOTES' : '✗ NOT_IN_NOTES'}</AppText>
              )}
              {citOk !== null && (
                <AppText
                  tone={citOk ? 'accent' : 'muted'}
                  variant="sm"
                >{citOk ? `✓ ${r.validCitations} cit` : '✗ cit'}</AppText>
              )}
              {r.ttftMs !== null && (
                <AppText tone="muted" variant="sm">{`TTFT ${r.ttftMs} ms`}</AppText>
              )}
              {r.totalMs !== null && (
                <AppText tone="muted" variant="sm">{`${r.totalMs} ms`}</AppText>
              )}
            </View>
          )}
          {r.status === 'running' && (
            <AppText tone="muted" variant="sm">Running…</AppText>
          )}
          {r.status === 'error' && (
            <AppText tone="muted" variant="sm">{`Error: ${r.error ?? ''}`}</AppText>
          )}
        </View>
      </View>
    );
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <FlatList
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
      data={results}
      keyExtractor={(r) => r.id}
      renderItem={renderRow}
      ListHeaderComponent={(
        <>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.navBack}
          >
            <Ionicons name="arrow-back" size={24} color={String(roles.accent)} />
          </Pressable>
          <AppText variant="title" style={styles.heading}>Ask Eval</AppText>
          <View style={styles.actions}>
            {running
              ? <Button label="Stop" variant="ghost" onPress={stopAll} />
              : <Button label="Run All" variant="primary" onPress={runAll} />}
            <Button label="Share Results" variant="ghost" onPress={shareResults} />
          </View>
          {doneItems.length > 0 && (
            <View style={[styles.summary, { backgroundColor: roles.surface, borderColor: gate2Pass ? roles.accent : roles.border }]}>
              <AppText variant="cardTitle">
                {gate2Pass ? '✓ Gate 2 pass' : '✗ Gate 2 pending'}
              </AppText>
              <AppText tone="muted" variant="sm">
                {`File hits: ${fileHits}/20  ·  Citation OK: ${citationOk}/${doneItems.length}  ·  Negatives: ${negativeOk}/2`}
              </AppText>
            </View>
          )}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[2], paddingBottom: space[12] },
  navBack: { marginBottom: space[2] },
  heading: { marginBottom: space[2] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[3] },
  summary: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[3],
    gap: space[1],
    marginBottom: space[2],
  },
  row: {
    borderRadius: radius.md,
    borderWidth: 2,
    padding: space[3],
  },
  rowLeft: { gap: space[1] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[1] },
});
