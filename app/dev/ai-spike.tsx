/**
 * P0-T04: On-device AI spike — benchmarks MiniLM embedder and three LLMs.
 * Dev-only screen; never linked from production navigation.
 */
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  models,
  useLLMChatSession,
  useTextEmbedder,
} from 'react-native-executorch';
import { AppText } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { useTheme } from '../../src/theme/useTheme';
import { radius, space } from '../../src/theme/tokens';

// 100 short strings representative of note chunks
const EMBED_SAMPLES: string[] = Array.from({ length: 100 }, (_, i) =>
  `Sample note chunk number ${i + 1}: explains a technical concept in a few words.`,
);

const BENCH_PROMPT =
  'Explain the difference between a process and a thread in two sentences.';

interface EmbedResult {
  totalMs: number;
  msPerChunk: number;
  dims: number;
}

interface LlmResult {
  model: string;
  ttftMs: number;
  tokensPerSecond: number;
  error?: string;
}

type Phase =
  | 'idle'
  | 'embed-downloading'
  | 'embed-running'
  | 'llm-downloading'
  | 'llm-running'
  | 'done';

const LLM_CONFIGS = [
  { key: 'qwen3-1.7b', label: 'Qwen3 1.7B', model: models.llm.QWEN3_1_7B.DEFAULT },
  { key: 'qwen3-4b', label: 'Qwen3 4B', model: models.llm.QWEN3_4B.DEFAULT },
  { key: 'lfm2-1.2b', label: 'LFM2.5 1.2B', model: models.llm.LFM2_5_1_2B.DEFAULT },
] as const;

export default function AiSpikeScreen() {
  const { roles } = useTheme();
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [embedResult, setEmbedResult] = useState<EmbedResult | null>(null);
  const [llmResults, setLlmResults] = useState<LlmResult[]>([]);
  const [currentLlmIdx, setCurrentLlmIdx] = useState(0);
  const runningRef = useRef(false);

  // ── Embedder ────────────────────────────────────────────────────────────────
  const embedder = useTextEmbedder(models.textEmbeddings.ALL_MINILM_L6_V2.DEFAULT);

  const runEmbedBenchmark = useCallback(async () => {
    setPhase('embed-downloading');
    setStatus('Downloading MiniLM model…');
    // wait for model ready (isReady becomes true once downloaded + loaded)
    await new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (embedder.isReady) { clearInterval(check); resolve(); }
      }, 500);
    });
    setPhase('embed-running');
    setStatus('Embedding 100 chunks…');
    if (!embedder.embed) throw new Error('embedder.embed not available');
    const embedFn = embedder.embed;
    const t0 = Date.now();
    for (const text of EMBED_SAMPLES) {
      await embedFn(text);
    }
    const totalMs = Date.now() - t0;
    setEmbedResult({
      totalMs,
      msPerChunk: Math.round(totalMs / EMBED_SAMPLES.length),
      dims: 384,
    });
    setStatus('Embed done.');
  }, [embedder]);

  // ── LLM benchmarks ──────────────────────────────────────────────────────────
  const llmGenConfig = { generationConfig: { temperature: 0.2, maxNewTokens: 256 } };
  const session0 = useLLMChatSession(LLM_CONFIGS[0].model, llmGenConfig);
  const session1 = useLLMChatSession(LLM_CONFIGS[1].model, llmGenConfig);
  const session2 = useLLMChatSession(LLM_CONFIGS[2].model, llmGenConfig);

  const runLlmBenchmark = useCallback(async () => {
    const sessionsArr = [session0, session1, session2];
    const results: LlmResult[] = [];
    for (let i = 0; i < LLM_CONFIGS.length; i++) {
      const cfg = LLM_CONFIGS[i];
      const session = sessionsArr[i];
      setCurrentLlmIdx(i);
      setPhase('llm-downloading');
      setStatus(`Downloading ${cfg.label}…`);
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          if (session.isReady) { clearInterval(check); resolve(); }
        }, 500);
      });
      setPhase('llm-running');
      setStatus(`Running ${cfg.label}…`);
      try {
        if (!session.sendMessage) throw new Error('sendMessage not available');
        const sendFn = session.sendMessage;
        const turn = await sendFn(BENCH_PROMPT, () => {});
        const stat = turn.stats[0];
        results.push({
          model: cfg.label,
          ttftMs: Math.round(stat.prefill.durationMs),
          tokensPerSecond: Math.round(stat.tokensPerSecond),
        });
      } catch (e) {
        results.push({
          model: cfg.label,
          ttftMs: 0,
          tokensPerSecond: 0,
          error: e instanceof Error ? e.message : String(e),
        });
      }
      setLlmResults([...results]);
    }
  }, [session0, session1, session2]);

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setLlmResults([]);
    setEmbedResult(null);
    try {
      await runEmbedBenchmark();
      await runLlmBenchmark();
      setPhase('done');
      setStatus('Benchmark complete.');
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
      setPhase('idle');
    } finally {
      runningRef.current = false;
    }
  }, [runEmbedBenchmark, runLlmBenchmark]);

  const busy = phase !== 'idle' && phase !== 'done';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: roles.bg }}
      contentContainerStyle={styles.container}
    >
      <AppText variant="title" style={styles.heading}>AI Spike — P0-T04</AppText>
      <AppText tone="muted" style={styles.sub}>
        Benchmarks MiniLM embedder + Qwen3/LFM2.5 LLMs on-device.
        Models download on first run (~GB each).
      </AppText>

      <Button label={busy ? 'Running…' : 'Run benchmark'} disabled={busy} onPress={() => { void run(); }} />

      {status !== '' && (
        <AppText tone="accent" style={styles.status}>{status}</AppText>
      )}

      {/* ── Embed results ── */}
      {embedResult && (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="cardTitle" style={styles.cardTitle}>MiniLM Embedder</AppText>
          <Row label="Dims" value={String(embedResult.dims)} />
          <Row label="Total (100 chunks)" value={`${embedResult.totalMs} ms`} />
          <Row label="Per chunk" value={`${embedResult.msPerChunk} ms`} />
        </View>
      )}

      {/* ── LLM results ── */}
      {llmResults.map((r) => (
        <View key={r.model} style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="cardTitle" style={styles.cardTitle}>{r.model}</AppText>
          {r.error ? (
            <AppText tone="muted">{r.error}</AppText>
          ) : (
            <>
              <Row label="TTFT (prefill)" value={`${r.ttftMs} ms`} />
              <Row label="Tokens/s" value={String(r.tokensPerSecond)} />
            </>
          )}
        </View>
      ))}

      {/* downloading progress for current LLM */}
      {phase === 'llm-downloading' && (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="cardTitle" style={styles.cardTitle}>{LLM_CONFIGS[currentLlmIdx].label}</AppText>
          <AppText tone="muted">Downloading… check logcat for progress</AppText>
        </View>
      )}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { roles } = useTheme();
  return (
    <View style={styles.row}>
      <AppText tone="muted" variant="sm">{label}</AppText>
      <AppText variant="sm" style={{ color: roles.text }}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: space[4], gap: space[4] },
  heading: { marginBottom: space[1] },
  sub: { marginBottom: space[2] },
  status: { marginTop: space[2] },
  card: {
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: space[2],
  },
  cardTitle: { marginBottom: space[1] },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
