/* eslint-disable react-hooks/set-state-in-effect -- async loadCard calls setState only after awaits */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAudioStream, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { useSpeechToText, models } from 'react-native-executorch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardsRepo } from '../../src/db/repositories/cards';
import type { CardRow } from '../../src/db/repositories/cards';
import { activityRepo } from '../../src/db/repositories/activity';
import { useDbState } from '../../src/db/DbProvider';
import { isReady, pickSttModelId } from '../../src/ai/modelFiles';
import { extractKeyPoints } from '../../src/practice/keypoints';
import type { KeyPoint } from '../../src/practice/keypoints';
import { scoreDrill } from '../../src/practice/drill';
import type { DrillScore } from '../../src/practice/drill';
import { xpForDrill } from '../../src/review/xp';
import { toISTDate } from '../../src/review/streak';
import { fontFamily, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';
import Ionicons from '@expo/vector-icons/Ionicons';

// ─── constants ───────────────────────────────────────────────────────────────

const MAX_DURATION_S = 90;

// ─── Whisper model config selection ──────────────────────────────────────────

function pickWhisperConfig() {
  const id = pickSttModelId((entry) => isReady(entry));
  if (id === 'whisper-small-en') return models.speechToText.WHISPER.EN.SMALL.XNNPACK_INT8;
  return models.speechToText.WHISPER.EN.BASE.XNNPACK_INT8;
}

// ─── types ───────────────────────────────────────────────────────────────────

type Phase = 'loading' | 'no-model' | 'ready' | 'recording' | 'transcribing' | 'results';

// ─── Drill screen ─────────────────────────────────────────────────────────────

/** Explain-drill screen per SPEC §12: record → Whisper → score key points. */
export default function DrillScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();

  // Determine Whisper model config once
  const whisperConfig = useMemo(() => pickWhisperConfig(), []);
  const hasModel = useMemo(() => pickSttModelId((e) => isReady(e)) !== null, []);

  // Speech-to-text hook
  const { isReady: sttReady, transcribe, downloadProgress } = useSpeechToText(whisperConfig);

  // Audio stream (16 kHz mono float32)
  const buffersRef = useRef<Float32Array[]>([]);
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: useCallback((buf: { data: ArrayBuffer }) => {
      buffersRef.current.push(new Float32Array(buf.data));
    }, []),
  });

  // State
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

  // ─── actions ───────────────────────────────────────────────────────────────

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
    if (!transcribe) { setPhase('ready'); return; }

    // Concatenate collected PCM buffers
    const chunks = buffersRef.current;
    const total = chunks.reduce((s, b) => s + b.length, 0);
    const audio = new Float32Array(total);
    let off = 0;
    for (const b of chunks) { audio.set(b, off); off += b.length; }

    try {
      const text = await transcribe(audio, { language: 'en' });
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
      setPhase('ready');
    }
  }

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

      {/* Question card */}
      {card ? (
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
          onPress={() => void startRecording()}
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

      {/* Results */}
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
            label="Try Again"
            variant="ghost"
            onPress={() => { setDrillScore(null); setTranscript(''); setXpAwarded(false); setPhase('ready'); }}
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
  mt2: { marginTop: space[2] },
  mt3: { marginTop: space[3] },
});
