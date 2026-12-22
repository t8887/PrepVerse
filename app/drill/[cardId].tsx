/* eslint-disable react-hooks/set-state-in-effect -- async loadCard calls setState only after awaits */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAudioStream, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import type { AudioStreamBuffer } from 'expo-audio';
import { useSpeechToText, models } from 'react-native-executorch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardsRepo } from '../../src/db/repositories/cards';
import type { CardRow } from '../../src/db/repositories/cards';
import { activityRepo } from '../../src/db/repositories/activity';
import { gapsRepo } from '../../src/db/repositories/gaps';
import { useDbState } from '../../src/db/DbProvider';
import { useModelStore } from '../../src/ai/modelStore';
import { loadGenerator } from '../../src/ai/ExecuTorchGenerator';
import type { Generator } from '../../src/ai/ExecuTorchGenerator';
import type { NoteForPrompt } from '../../src/ai/retrieval';
import { extractKeyPoints } from '../../src/practice/keypoints';
import type { KeyPoint } from '../../src/practice/keypoints';
import { scoreDrill } from '../../src/practice/drill';
import type { DrillScore } from '../../src/practice/drill';
import {
  buildProbePrompt,
  buildSummaryPrompt,
  parseSummaryResult,
} from '../../src/practice/probe';
import type { SummaryResult } from '../../src/practice/probe';
import { xpForDrill } from '../../src/review/xp';
import { toISTDate } from '../../src/review/streak';
import { fontFamily, fontSize, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';
import Ionicons from '@expo/vector-icons/Ionicons';

// ─── constants ───────────────────────────────────────────────────────────────

const MAX_DURATION_S = 90;
const FALLBACK_PROBE = 'Why is this concept important in a real-world interview?';

// ─── Whisper model config selection ──────────────────────────────────────────

function pickWhisperConfig() {
  const id = useModelStore.getState().pickSttModelId();
  if (id === 'whisper-small-en') return models.speechToText.WHISPER.EN.SMALL.XNNPACK_INT8;
  return models.speechToText.WHISPER.EN.BASE.XNNPACK_INT8;
}

// ─── types ───────────────────────────────────────────────────────────────────

type Phase =
  | 'loading'
  | 'no-model'
  | 'ready'
  | 'recording'
  | 'transcribing'
  | 'results'
  | 'probe-loading'
  | 'probe-ready'
  | 'probe-answered'
  | 'probe-summarising'
  | 'probe-done';

// ─── Drill screen ─────────────────────────────────────────────────────────────

/** Explain-drill + second-why probe screen per SPEC §12. */
export default function DrillScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();

  // Determine Whisper model config once
  const whisperConfig = useMemo(() => pickWhisperConfig(), []);
  const hasModel = useModelStore(s => s.pickSttModelId() !== null);

  // Speech-to-text hook
  const { isReady: sttReady, transcribe, downloadProgress } = useSpeechToText(whisperConfig, { preventLoad: !hasModel });

  // Audio stream (16 kHz mono float32)
  const buffersRef = useRef<Float32Array[]>([]);
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: useCallback((buf: AudioStreamBuffer) => {
      const samples = new Float32Array(buf.data);
      if (buf.sampleRate === 16000) {
        buffersRef.current.push(samples);
        return;
      }
      // Downsample to 16 kHz with linear interpolation so Whisper gets correctly-paced audio.
      // Android may deliver 44100 or 48000 Hz even when 16000 is requested.
      const ratio = buf.sampleRate / 16000;
      const outLen = Math.floor(samples.length / ratio);
      const out = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const src = i * ratio;
        const lo = Math.floor(src);
        const frac = src - lo;
        out[i] = samples[lo]! * (1 - frac) + (samples[Math.min(lo + 1, samples.length - 1)]! * frac);
      }
      buffersRef.current.push(out);
    }, []),
  });

  // ─── drill state ───────────────────────────────────────────────────────────

  const [phase, setPhase] = useState<Phase>('loading');
  const [card, setCard] = useState<CardRow | null>(null);
  const [keyPoints, setKeyPoints] = useState<KeyPoint[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [drillScore, setDrillScore] = useState<DrillScore | null>(null);
  const [transcript, setTranscript] = useState('');
  const [xpAwarded, setXpAwarded] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Flag set by the timer when 90s is reached so the effect can stop recording
  const hitMaxRef = useRef(false);

  // ─── probe state ───────────────────────────────────────────────────────────

  // Which flow the current recording/transcription belongs to
  const recordingForRef = useRef<'drill' | 'probe'>('drill');
  const [probeQuestion, setProbeQuestion] = useState<string | null>(null);
  const [probeAnswer, setProbeAnswer] = useState('');
  // 0 = not yet answered; 1 = one attempt done; 2 = repeated once (no more retries)
  const [probeAttempt, setProbeAttempt] = useState(0);
  const [probeUseText, setProbeUseText] = useState(false);
  const [probeTyped, setProbeTyped] = useState('');
  const [probeSummary, setProbeSummary] = useState<SummaryResult | null>(null);

  // ─── load card ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!cardId || dbState.status !== 'ready') return;
    void (async () => {
      const row = await cardsRepo.get(dbState.db, cardId);
      if (!row) { router.back(); return; }
      setCard(row);
      setKeyPoints(extractKeyPoints(row.answer_md, row.short_answer_md));
      setPhase(hasModel ? 'ready' : 'no-model');
    })();
  }, [cardId, dbState, hasModel, router]);

  // ─── recording timer ───────────────────────────────────────────────────────

  useEffect(() => {
    if (phase !== 'recording') {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      return;
    }
    hitMaxRef.current = false;
    setElapsed(0);
    timerRef.current = setInterval(() => {
      setElapsed(e => {
        const next = e + 1;
        if (next >= MAX_DURATION_S && !hitMaxRef.current) {
          hitMaxRef.current = true;
        }
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
  }, [phase]);

  // Stop recording when the timer hits the max (checked via ref to avoid calling inside setState)
  useEffect(() => {
    if (phase !== 'recording') return;
    if (elapsed >= MAX_DURATION_S) {
      void stopRecording();
    }
  // stopRecording is a stable function reference in this component
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, phase]);

  // ─── drill actions ─────────────────────────────────────────────────────────

  async function startRecording() {
    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) { setPermissionDenied(true); return; }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, interruptionMode: 'doNotMix' });
    buffersRef.current = [];
    await stream.start();
    setPhase('recording');
  }

  async function stopRecording() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    stream.stop();
    setPhase('transcribing');
    await runTranscription();
  }

  async function runTranscription() {
    if (!transcribe) {
      setPhase(recordingForRef.current === 'probe' ? 'probe-ready' : 'ready');
      return;
    }

    // Concatenate collected PCM buffers
    const chunks = buffersRef.current;
    const total = chunks.reduce((s, b) => s + b.length, 0);
    const audio = new Float32Array(total);
    let off = 0;
    for (const b of chunks) { audio.set(b, off); off += b.length; }

    try {
      const text = await transcribe(audio, { language: 'en' });

      if (recordingForRef.current === 'probe') {
        setProbeAnswer(text);
        setProbeAttempt(a => a + 1);
        setPhase('probe-answered');
        return;
      }

      // Drill scoring
      setTranscript(text);
      const result = await scoreDrill(text, keyPoints);
      setDrillScore(result);
      setPhase('results');

      // Award +5 XP once per drill session
      if (!xpAwarded && dbState.status === 'ready') {
        const day = toISTDate(new Date());
        await activityRepo.record(dbState.db, day, xpForDrill());
        setXpAwarded(true);
      }
    } catch {
      setPhase(recordingForRef.current === 'probe' ? 'probe-ready' : 'ready');
    }
  }

  // ─── probe actions ─────────────────────────────────────────────────────────

  async function startProbe() {
    if (!card) return;

    // Reset probe state
    setProbeAnswer('');
    setProbeAttempt(0);
    setProbeUseText(false);
    setProbeTyped('');
    setProbeSummary(null);

    // Use the card's first follow-up if available
    let followUps: string[] = [];
    try { followUps = JSON.parse(card.follow_ups); } catch { /* invalid JSON → empty */ }

    if (followUps.length > 0) {
      setProbeQuestion(followUps[0]);
      setPhase('probe-ready');
      return;
    }

    // No follow-ups: generate a why question
    setPhase('probe-loading');
    try {
      const gen: Generator = await loadGenerator();
      let generated = '';
      await gen.generate(buildProbePrompt(card.answer_md), (t) => { generated += t; });
      setProbeQuestion(generated.trim() || FALLBACK_PROBE);
    } catch {
      setProbeQuestion(FALLBACK_PROBE);
    }
    setPhase('probe-ready');
  }

  function submitTextAnswer() {
    setProbeAnswer(probeTyped);
    setProbeAttempt(a => a + 1);
    setPhase('probe-answered');
  }

  function retryProbe() {
    setProbeAnswer('');
    setProbeTyped('');
    setProbeUseText(false);
    setPhase('probe-ready');
  }

  async function startSummary() {
    if (!card || !probeQuestion) return;
    setPhase('probe-summarising');

    // Collect all follow-ups for the summary (or just the generated probe)
    let allFollowUps: string[] = [];
    try { allFollowUps = JSON.parse(card.follow_ups); } catch { /* ignore */ }
    if (allFollowUps.length === 0) allFollowUps = [probeQuestion];

    // Use the card's answer as the single note for the summary
    const notes: NoteForPrompt[] = [{
      index: 1,
      label: `${card.path.replace(/\//g, ' › ')} › ${card.question.slice(0, 60)}`,
      path: card.path,
      anchor: card.anchor,
      line: card.start_line,
      text: card.answer_md,
    }];

    let summary: SummaryResult = { covered: [], gaps: allFollowUps };
    try {
      const gen: Generator = await loadGenerator();
      let text = '';
      await gen.generate(buildSummaryPrompt(allFollowUps, notes), (t) => { text += t; });
      summary = parseSummaryResult(text, allFollowUps);
    } catch { /* generator unavailable: treat all as gaps */ }

    // Add uncovered follow-ups to the gap list
    if (dbState.status === 'ready') {
      for (const q of summary.gaps) {
        await gapsRepo.add(dbState.db, q);
      }
    }

    setProbeSummary(summary);
    setPhase('probe-done');
  }

  // ─── derived ───────────────────────────────────────────────────────────────

  const inProbeFlow =
    phase === 'probe-loading' ||
    phase === 'probe-ready' ||
    (phase === 'recording' && recordingForRef.current === 'probe') ||
    (phase === 'transcribing' && recordingForRef.current === 'probe') ||
    phase === 'probe-answered' ||
    phase === 'probe-summarising' ||
    phase === 'probe-done';

  // ─── render ────────────────────────────────────────────────────────────────

  const padTop = insets.top + space[3];
  const padBot = insets.bottom + space[6];

  if (phase === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: roles.bg, paddingTop: padTop }]}>
        <AppText tone="muted">Loading…</AppText>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: padTop, paddingBottom: padBot }]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={roles.text} />
        </IconButton>
        <AppText variant="lead" style={styles.headerTitle}>Explain Drill</AppText>
      </View>

      {/* Question card (always visible) */}
      {card && !inProbeFlow ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="label" tone="muted">Question</AppText>
          <AppText variant="cardTitle">{card.question}</AppText>
        </View>
      ) : null}

      {/* No model state */}
      {phase === 'no-model' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead">Whisper not downloaded</AppText>
          <AppText tone="muted">
            Go to Settings › Models and download Whisper Base EN or Whisper Small EN to use this drill.
          </AppText>
          <Button
            label="Go to Models"
            variant="ghost"
            onPress={() => router.push('/settings/models')}
            style={styles.mt3}
          />
        </View>
      ) : null}

      {/* Model loading progress */}
      {phase === 'ready' && !sttReady && hasModel ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Loading Whisper… {Math.round(downloadProgress)}%</AppText>
        </View>
      ) : null}

      {/* Permission denied */}
      {permissionDenied ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Microphone permission denied. Enable it in device settings.</AppText>
        </View>
      ) : null}

      {/* Ready: record button */}
      {phase === 'ready' ? (
        <Button
          label="Record Answer"
          variant="primary"
          onPress={() => { recordingForRef.current = 'drill'; void startRecording(); }}
          style={styles.mt2}
          disabled={!sttReady}
        />
      ) : null}

      {/* Recording */}
      {phase === 'recording' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead" tone="accent">
            Recording — {MAX_DURATION_S - elapsed}s left
          </AppText>
          <AppText tone="muted">Speak your answer aloud.</AppText>
          <Button label="Stop" variant="ghost" onPress={() => void stopRecording()} style={styles.mt3} />
        </View>
      ) : null}

      {/* Transcribing */}
      {phase === 'transcribing' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Transcribing…</AppText>
        </View>
      ) : null}

      {/* ── Drill results ─────────────────────────────────────────────────── */}

      {phase === 'results' && drillScore ? (
        <>
          {/* Score banner */}
          <View style={[styles.scoreBanner, { backgroundColor: roles.accentTint, borderColor: roles.accent }]}>
            <AppText variant="display" tone="accent">{drillScore.score}%</AppText>
            <AppText tone="soft">
              {drillScore.covered.length} / {keyPoints.length} key points covered · +5 XP
            </AppText>
          </View>

          {/* Transcript */}
          {transcript ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">Transcript</AppText>
              <AppText tone="soft">{transcript}</AppText>
            </View>
          ) : null}

          {/* Covered */}
          {drillScore.covered.length > 0 ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">Covered</AppText>
              {drillScore.covered.map((kp, i) => (
                <View key={i} style={styles.pointRow}>
                  <AppText tone="accent" style={styles.bullet}>✓</AppText>
                  <AppText style={styles.pointText}>{kp.text}</AppText>
                </View>
              ))}
            </View>
          ) : null}

          {/* Missed */}
          {drillScore.missed.length > 0 ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">Missed</AppText>
              {drillScore.missed.map((kp, i) => (
                <View key={i} style={styles.pointRow}>
                  <AppText tone="muted" style={styles.bullet}>–</AppText>
                  <AppText tone="muted" style={styles.pointText}>{kp.text}</AppText>
                </View>
              ))}
            </View>
          ) : null}

          <Button
            label="Second Why?"
            variant="primary"
            onPress={() => void startProbe()}
            style={styles.mt2}
          />
          <Button
            label="Try Again"
            variant="ghost"
            onPress={() => { setDrillScore(null); setTranscript(''); setXpAwarded(false); setPhase('ready'); }}
            style={styles.mt2}
          />
        </>
      ) : null}

      {/* ── Probe flow ────────────────────────────────────────────────────── */}

      {/* Probe: generating question */}
      {phase === 'probe-loading' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Generating follow-up question…</AppText>
        </View>
      ) : null}

      {/* Probe question card — visible throughout the probe flow */}
      {inProbeFlow && probeQuestion ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="label" tone="muted">Follow-up</AppText>
          <AppText variant="cardTitle">{probeQuestion}</AppText>
        </View>
      ) : null}

      {/* Probe: answer options */}
      {phase === 'probe-ready' ? (
        <>
          {!probeUseText ? (
            <View style={styles.row}>
              <Button
                label="Record Answer"
                variant="primary"
                onPress={() => { recordingForRef.current = 'probe'; void startRecording(); }}
                disabled={!sttReady}
                style={styles.flex1}
              />
              <Button
                label="Type Instead"
                variant="ghost"
                onPress={() => setProbeUseText(true)}
                style={styles.flex1}
              />
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <TextInput
                value={probeTyped}
                onChangeText={setProbeTyped}
                placeholder="Type your answer…"
                placeholderTextColor={roles.textMuted}
                multiline
                style={[styles.textInput, { color: roles.text }]}
                accessibilityLabel="Type your probe answer"
              />
              <View style={styles.row}>
                <Button
                  label="Submit"
                  variant="primary"
                  onPress={submitTextAnswer}
                  disabled={!probeTyped.trim()}
                  style={styles.flex1}
                />
                <Button
                  label="Record Instead"
                  variant="ghost"
                  onPress={() => setProbeUseText(false)}
                  style={styles.flex1}
                />
              </View>
            </View>
          )}
        </>
      ) : null}

      {/* Probe: answered — show answer + retry/summary options */}
      {phase === 'probe-answered' ? (
        <>
          <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
            <AppText variant="label" tone="muted">Your Answer</AppText>
            <AppText tone="soft">{probeAnswer}</AppText>
          </View>

          <View style={styles.row}>
            {probeAttempt < 2 ? (
              <Button
                label="Retry"
                variant="ghost"
                onPress={retryProbe}
                style={styles.flex1}
              />
            ) : null}
            <Button
              label="See Summary"
              variant="primary"
              onPress={() => void startSummary()}
              style={styles.flex1}
            />
          </View>
        </>
      ) : null}

      {/* Probe: summarising */}
      {phase === 'probe-summarising' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Checking your notes for follow-ups…</AppText>
        </View>
      ) : null}

      {/* Probe: done — show covered + gap list */}
      {phase === 'probe-done' && probeSummary ? (
        <>
          {probeSummary.covered.length > 0 ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">In Your Notes</AppText>
              {probeSummary.covered.map((item, i) => (
                <View key={i} style={styles.coveredItem}>
                  <AppText variant="label" style={styles.coveredQ}>{item.question}</AppText>
                  <AppText tone="soft" style={styles.coveredA}>{item.answer}</AppText>
                </View>
              ))}
            </View>
          ) : null}

          {probeSummary.gaps.length > 0 ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">Gap List</AppText>
              {probeSummary.gaps.map((q, i) => (
                <View key={i} style={styles.pointRow}>
                  <AppText tone="muted" style={styles.bullet}>–</AppText>
                  <AppText tone="muted" style={styles.pointText}>{q}</AppText>
                </View>
              ))}
              <AppText tone="muted" style={styles.gapHint}>
                Added to Ask › Gaps for future study.
              </AppText>
            </View>
          ) : null}

          {probeSummary.covered.length === 0 && probeSummary.gaps.length === 0 ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText tone="muted">No follow-up questions to summarise.</AppText>
            </View>
          ) : null}

          <Button
            label="Done"
            variant="ghost"
            onPress={() => router.back()}
            style={styles.mt2}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: space[4], gap: space[4] },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headerTitle: { flex: 1, fontFamily: fontFamily.bodySemibold },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[3],
  },
  scoreBanner: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    alignItems: 'center',
    gap: space[2],
  },
  pointRow: { flexDirection: 'row', gap: space[2], alignItems: 'flex-start' },
  bullet: { width: 16, fontFamily: fontFamily.bodyMedium },
  pointText: { flex: 1 },
  row: { flexDirection: 'row', gap: space[3] },
  flex1: { flex: 1 },
  coveredItem: { gap: space[1] },
  coveredQ: { fontFamily: fontFamily.bodySemibold },
  coveredA: { flex: 1 },
  textInput: {
    minHeight: 80,
    fontFamily: fontFamily.body,
    textAlignVertical: 'top',
  },
  gapHint: { fontSize: fontSize.label },
  mt2: { marginTop: space[2] },
  mt3: { marginTop: space[3] },
});
