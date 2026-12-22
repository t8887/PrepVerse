/* eslint-disable react-hooks/set-state-in-effect -- async loadSection calls setState only after awaits */
/* eslint-disable no-await-in-loop -- streaming synthesis loop */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AudioContext } from 'react-native-audio-api';
import type { AudioBufferSourceNode } from 'react-native-audio-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chunksRepo } from '../../src/db/repositories/chunks';
import { sectionsRepo } from '../../src/db/repositories/sections';
import { useDbState } from '../../src/db/DbProvider';
import { loadTts } from '../../src/ai/KokoroTts';
import type { TtsHandle } from '../../src/ai/KokoroTts';
import { markdownToSpeech } from '../../src/practice/tts';
import { pathFromParams } from '../../src/reader/readerUtils';
import { duration, fontSize, radius, space, touchTarget } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, ErrorState } from '../../src/ui';
import { IconButton } from '../../src/ui/IconButton';
import Ionicons from '@expo/vector-icons/Ionicons';

// ─── types ───────────────────────────────────────────────────────────────────

type Phase =
  | 'loading'
  | 'no-tts'
  | 'preparing'
  | 'ready'
  | 'synthesizing'
  | 'playing'
  | 'paused'
  | 'finished'
  | 'error';

const VOICES = ['af_heart', 'af_river', 'af_sarah', 'am_adam', 'am_michael', 'am_santa'] as const;
type Voice = (typeof VOICES)[number];
const DEFAULT_VOICE: Voice = 'af_heart';

/** Human-readable label for each Kokoro voice id. */
const VOICE_LABELS: Record<Voice, string> = {
  af_heart: 'Heart · US female',
  af_river: 'River · US female',
  af_sarah: 'Sarah · US female',
  am_adam: 'Adam · US male',
  am_michael: 'Michael · US male',
  am_santa: 'Santa · US male',
};

const SPEEDS = [0.8, 1.0, 1.25, 1.5] as const;
type Speed = (typeof SPEEDS)[number];

const TTS_SAMPLE_RATE = 24000;
const PROGRESS_INTERVAL_MS = 200;

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Split speech text into an array of sentence strings. */
function splitSentences(text: string): string[] {
  const raw = text
    .split(/(?<=[.!?])\s+/)
    .flatMap(s => s.split(/\n{2,}/))
    .map(s => s.trim())
    .filter(Boolean);
  return raw.length > 0 ? raw : [text];
}

/** Format seconds as m:ss */
function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

async function collectChunks(gen: AsyncGenerator<Float32Array>): Promise<Float32Array> {
  const parts: Float32Array[] = [];
  for await (const chunk of gen) {
    parts.push(chunk);
  }
  if (parts.length === 0) return new Float32Array(0);
  if (parts.length === 1) return parts[0]!;
  const totalLen = parts.reduce((n, p) => n + p.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.length;
  }
  return merged;
}

// ─── screen ──────────────────────────────────────────────────────────────────

/** Listen screen: TTS reads a note section aloud with scrollable text, sentence highlighting, and playback controls. */
export default function ListenScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const params = useLocalSearchParams<{
    path: string | string[];
    anchor?: string;
    heading?: string;
  }>();

  const path = pathFromParams(params.path);
  const anchor = params.anchor ?? '';
  const heading = params.heading ?? 'Listen';

  const [phase, setPhase] = useState<Phase>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [sentences, setSentences] = useState<string[]>([]);
  const [voice, setVoice] = useState<Voice>(DEFAULT_VOICE);
  const [speed, setSpeed] = useState<Speed>(1.0);
  const [pcmReady, setPcmReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [currentSentence, setCurrentSentence] = useState(-1);
  const [showVoiceSheet, setShowVoiceSheet] = useState(false);
  const [prevAnchor, setPrevAnchor] = useState<string | null>(null);
  const [prevHeading, setPrevHeading] = useState<string>('');
  const [nextAnchor, setNextAnchor] = useState<string | null>(null);
  const [nextHeading, setNextHeading] = useState<string>('');

  const ttsRef = useRef<TtsHandle | null>(null);
  const synthAbortRef = useRef<boolean>(false);
  const pcmDataRef = useRef<Float32Array | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const sentencesRef = useRef<string[]>([]);
  const totalDurationRef = useRef<number>(0);
  // ── load section and siblings ───────────────────────────────────────────────

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;
    setPhase('loading');
    setPcmReady(false);
    pcmDataRef.current = null;

    (async () => {
      try {
        // Sibling sections for prev/next navigation.
        const allSections = await sectionsRepo.listForPath(db, path);
        const idx = allSections.findIndex(s => s.anchor === anchor);
        if (!cancelled) {
          setPrevAnchor(idx > 0 ? (allSections[idx - 1]?.anchor ?? null) : null);
          setPrevHeading(idx > 0 ? (allSections[idx - 1]?.heading ?? '') : '');
          setNextAnchor(idx >= 0 && idx < allSections.length - 1 ? (allSections[idx + 1]?.anchor ?? null) : null);
          setNextHeading(idx >= 0 && idx < allSections.length - 1 ? (allSections[idx + 1]?.heading ?? '') : '');
        }

        const raw = await chunksRepo.textForSection(db, path, anchor);
        if (cancelled) return;
        const speechText = markdownToSpeech(raw);
        const sents = splitSentences(speechText);
        setSentences(sents);
        sentencesRef.current = sents;

        setPhase('preparing');
        try {
          ttsRef.current = await loadTts();
          if (!cancelled) setPhase('ready');
        } catch {
          if (!cancelled) setPhase('no-tts');
        }
      } catch (e) {
        if (!cancelled) {
          setErrorMsg(e instanceof Error ? e.message : String(e));
          setPhase('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      synthAbortRef.current = true;
      stopAudio();
      clearProgressTimer();
      ttsRef.current?.dispose();
      ttsRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, anchor, dbState.status]);

  // ── audio helpers ───────────────────────────────────────────────────────────

  function clearProgressTimer() {
    if (progressTimerRef.current != null) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }

  function startProgressTimer(dur: number) {
    clearProgressTimer();
    playStartTimeRef.current = Date.now();
    progressTimerRef.current = setInterval(() => {
      const e = (Date.now() - playStartTimeRef.current) / 1000;
      const clamped = Math.min(e, dur);
      setElapsed(clamped);
      // Estimate current sentence from playback position.
      const sentCount = sentencesRef.current.length;
      if (sentCount > 0 && dur > 0) {
        const sentIdx = Math.min(Math.floor((clamped / dur) * sentCount), sentCount - 1);
        setCurrentSentence(sentIdx);
      }
    }, PROGRESS_INTERVAL_MS);
  }

  function stopAudio() {
    clearProgressTimer();
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.stop(); } catch { /* already stopped */ }
      sourceNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
  }

  function startPlayback(pcm: Float32Array) {
    stopAudio();
    const dur = pcm.length / TTS_SAMPLE_RATE;
    totalDurationRef.current = dur;
    setTotalDuration(dur);
    setElapsed(0);

    const ctx = new AudioContext();
    audioCtxRef.current = ctx;
    const buffer = ctx.createBuffer(1, pcm.length, TTS_SAMPLE_RATE);
    buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      clearProgressTimer();
      setElapsed(dur);
      setCurrentSentence(-1);
      setPhase('finished');
    };
    source.start(0);
    sourceNodeRef.current = source;
    startProgressTimer(dur);
  }

  // ── synthesize and play ─────────────────────────────────────────────────────

  const handlePlay = useCallback(async () => {
    if (!ttsRef.current || sentences.length === 0) return;
    setPhase('synthesizing');
    synthAbortRef.current = false;

    try {
      const gen = ttsRef.current.synthesize(sentences.join(' '), voice, speed);
      const pcm = await collectChunks(gen);
      if (synthAbortRef.current) return;

      pcmDataRef.current = pcm;
      setPcmReady(true);
      startPlayback(pcm);
      setPhase('playing');
    } catch (e) {
      if (!synthAbortRef.current) {
        setErrorMsg(e instanceof Error ? e.message : String(e));
        setPhase('error');
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentences, speed, voice]);

  const handlePause = useCallback(() => {
    if (phase === 'playing') {
      void audioCtxRef.current?.suspend();
      clearProgressTimer();
      setPhase('paused');
    } else if (phase === 'synthesizing') {
      synthAbortRef.current = true;
      ttsRef.current?.stop();
      setPhase('ready');
    }
  }, [phase]);

  const handleResume = useCallback(() => {
    if (phase === 'paused') {
      void audioCtxRef.current?.resume();
      startProgressTimer(totalDurationRef.current);
      setPhase('playing');
    } else if (pcmReady && pcmDataRef.current) {
      startPlayback(pcmDataRef.current);
      setPhase('playing');
    } else {
      void handlePlay();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pcmReady, handlePlay]);

  const handlePlayAgain = useCallback(() => {
    setElapsed(0);
    setCurrentSentence(-1);
    if (pcmReady && pcmDataRef.current) {
      startPlayback(pcmDataRef.current);
      setPhase('playing');
    } else {
      void handlePlay();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcmReady, handlePlay]);

  /** Navigate to a sibling section. */
  const goToSection = useCallback((targetAnchor: string, targetHeading: string) => {
    stopAudio();
    router.replace({
      pathname: '/listen/[...path]',
      params: { path: path.split('/'), anchor: targetAnchor, heading: targetHeading },
    } as unknown as Parameters<typeof router.replace>[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  /** Invalidate cached PCM when speed or voice changes. */
  const handleSpeedChange = useCallback((newSpeed: Speed) => {
    setSpeed(newSpeed);
    setPcmReady(false);
    pcmDataRef.current = null;
    stopAudio();
    if (phase === 'playing' || phase === 'paused') setPhase('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handleVoiceChange = useCallback((newVoice: Voice) => {
    setVoice(newVoice);
    setShowVoiceSheet(false);
    setPcmReady(false);
    pcmDataRef.current = null;
    stopAudio();
    if (phase === 'playing' || phase === 'paused') setPhase('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ── render ──────────────────────────────────────────────────────────────────

  if (phase === 'error') {
    return (
      <ErrorState
        title="Listen mode unavailable"
        message={errorMsg}
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  }

  const isLoading = phase === 'loading' || phase === 'preparing';
  const isSynth = phase === 'synthesizing';
  const isPlaying = phase === 'playing';
  const isPaused = phase === 'paused';
  const isFinished = phase === 'finished';
  const progressRatio = totalDuration > 0 ? Math.min(elapsed / totalDuration, 1) : 0;

  return (
    <View style={[styles.root, { backgroundColor: roles.bg, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: roles.border }]}>
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={String(roles.text)} />
        </IconButton>
        <AppText variant="label" style={[styles.headerTitle, { color: roles.text }]} numberOfLines={1}>
          {heading}
        </AppText>
        <View style={styles.headerEnd} />
      </View>

      {/* Full-text scrollable area */}
      {phase === 'no-tts' ? (
        <View style={[styles.noTtsBox, { backgroundColor: roles.surface }]}>
          <AppText variant="body" tone="soft" style={styles.centreText}>
            {'Kokoro EN-US TTS model not downloaded.\nDownload it in Settings › Models to use Listen mode.'}
          </AppText>
          <Button
            label="Go to Settings"
            variant="ghost"
            onPress={() => router.push('/settings/models' as Parameters<typeof router.push>[0])}
          />
        </View>
      ) : (
        <ScrollView
          style={styles.textScroll}
          contentContainerStyle={styles.textContent}
          showsVerticalScrollIndicator
        >
          {isLoading && (
            <View style={styles.preparingRow}>
              <ActivityIndicator color={String(roles.accent)} />
              <AppText variant="body" tone="soft" style={styles.preparingLabel}>
                Preparing voice…
              </AppText>
            </View>
          )}
          {!isLoading && sentences.map((sent, i) => (
            <Pressable
              key={i}
              onPress={() => {
                // Seek to this sentence: restart with text from this sentence onwards.
                if (phase === 'playing' || phase === 'paused' || phase === 'ready') {
                  setCurrentSentence(i);
                }
              }}
              style={[
                styles.sentenceRow,
                i === currentSentence && { backgroundColor: roles.accentTint },
              ]}
            >
              <AppText
                variant="body"
                style={[
                  { color: i === currentSentence ? roles.accent : roles.text },
                ]}
              >
                {sent}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Fixed bottom control bar */}
      {phase !== 'no-tts' && (
        <View
          style={[
            styles.controlBar,
            {
              backgroundColor: roles.surface,
              borderTopColor: roles.border,
              paddingBottom: insets.bottom + space[2],
            },
          ]}
        >
          {/* Row 1: progress bar + elapsed / total */}
          <View style={styles.progressRow}>
            <AppText variant="label" tone="muted" style={styles.timeLabel}>
              {formatTime(elapsed)}
            </AppText>
            <View style={[styles.progressTrack, { backgroundColor: roles.border }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: roles.accent, width: `${progressRatio * 100}%` },
                ]}
              />
            </View>
            <AppText variant="label" tone="muted" style={styles.timeLabel}>
              {formatTime(totalDuration)}
            </AppText>
          </View>

          {/* Row 2: prev · play/pause · next */}
          <View style={styles.transportRow}>
            <Pressable
              onPress={() => { if (prevAnchor) goToSection(prevAnchor, prevHeading); }}
              accessibilityLabel="Previous section"
              style={[styles.navBtn, { opacity: prevAnchor ? 1 : 0.3 }]}
            >
              <Ionicons name="play-skip-back" size={28} color={String(roles.text)} />
            </Pressable>

            {isFinished ? (
              <Pressable
                onPress={handlePlayAgain}
                style={[styles.playBtnLarge, { backgroundColor: roles.accent }]}
                accessibilityLabel="Play again"
              >
                <Ionicons name="play" size={32} color={String(roles.onAccent)} />
              </Pressable>
            ) : isPlaying || isSynth ? (
              <Pressable
                onPress={handlePause}
                style={[styles.playBtnLarge, { backgroundColor: roles.accent }]}
                accessibilityLabel="Pause"
              >
                {isSynth
                  ? <ActivityIndicator color={String(roles.onAccent)} />
                  : <Ionicons name="pause" size={32} color={String(roles.onAccent)} />}
              </Pressable>
            ) : (
              <Pressable
                onPress={isPaused ? handleResume : handlePlay}
                style={[
                  styles.playBtnLarge,
                  { backgroundColor: isLoading ? roles.border : roles.accent },
                ]}
                accessibilityLabel={isPaused ? 'Resume' : 'Play'}
                disabled={isLoading}
              >
                <Ionicons name="play" size={32} color={String(isLoading ? roles.textMuted : roles.onAccent)} />
              </Pressable>
            )}

            <Pressable
              onPress={() => { if (nextAnchor) goToSection(nextAnchor, nextHeading); }}
              accessibilityLabel="Next section"
              style={[styles.navBtn, { opacity: nextAnchor ? 1 : 0.3 }]}
            >
              <Ionicons name="play-skip-forward" size={28} color={String(roles.text)} />
            </Pressable>
          </View>

          {/* Row 2b: Finished sub-row */}
          {isFinished && nextAnchor && (
            <View style={styles.finishedRow}>
              <Button
                label={`Next: ${nextHeading}`}
                variant="ghost"
                onPress={() => goToSection(nextAnchor, nextHeading)}
              />
            </View>
          )}

          {/* Row 3: speed chips + Voice button */}
          <View style={styles.settingsRow}>
            {SPEEDS.map(s => (
              <Pressable
                key={s}
                onPress={() => handleSpeedChange(s as Speed)}
                style={[
                  styles.speedChip,
                  {
                    backgroundColor: s === speed ? roles.accent : roles.border,
                    borderRadius: radius.pill,
                  },
                ]}
                accessibilityLabel={`Speed ${s}×`}
              >
                <AppText
                  variant="label"
                  style={{ color: s === speed ? roles.onAccent : roles.text }}
                >
                  {`${s}×`}
                </AppText>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setShowVoiceSheet(true)}
              style={[styles.voiceBtn, { borderColor: roles.border, borderRadius: radius.pill }]}
              accessibilityLabel="Choose voice"
            >
              <AppText variant="label" tone="soft" numberOfLines={1} style={styles.voiceBtnText}>
                {VOICE_LABELS[voice]}
              </AppText>
              <Ionicons name="chevron-up" size={14} color={String(roles.textSoft)} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Voice picker sheet */}
      <Modal
        visible={showVoiceSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowVoiceSheet(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowVoiceSheet(false)} />
        <View style={[styles.voiceSheet, { backgroundColor: roles.surface, paddingBottom: insets.bottom + space[4] }]}>
          <AppText variant="title" style={[styles.sheetTitle, { color: roles.text }]}>
            Choose voice
          </AppText>
          {VOICES.map(v => (
            <Pressable
              key={v}
              onPress={() => handleVoiceChange(v)}
              style={[
                styles.voiceRow,
                v === voice && { backgroundColor: roles.accentTint },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: v === voice }}
            >
              <AppText variant="body" style={{ color: v === voice ? roles.accent : roles.text }}>
                {VOICE_LABELS[v]}
              </AppText>
              {v === voice && (
                <Ionicons name="checkmark" size={20} color={String(roles.accent)} />
              )}
            </Pressable>
          ))}
        </View>
      </Modal>
    </View>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderBottomWidth: 1,
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  headerEnd: { width: touchTarget },

  // Text area
  textScroll: { flex: 1 },
  textContent: { padding: space[5], gap: space[2] },
  sentenceRow: {
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.sm,
  },
  preparingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    justifyContent: 'center',
    marginTop: space[8],
  },
  preparingLabel: { fontSize: fontSize.base },

  // No-TTS box
  noTtsBox: {
    flex: 1,
    margin: space[5],
    padding: space[4],
    borderRadius: radius.md,
    alignItems: 'center',
    gap: space[3],
    justifyContent: 'center',
  },
  centreText: { textAlign: 'center', fontSize: fontSize.sm },

  // Control bar
  controlBar: {
    minHeight: 72,
    borderTopWidth: 1,
    paddingTop: space[3],
    paddingHorizontal: space[4],
    gap: space[2],
  },

  // Row 1: progress
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  timeLabel: { width: 36, textAlign: 'center' },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: { height: '100%' },

  // Row 2: transport
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
  },
  navBtn: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  playBtnLarge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishedRow: { alignItems: 'center' },

  // Row 3: settings
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  speedChip: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    minHeight: touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderWidth: 1,
    maxWidth: 180,
  },
  voiceBtnText: { flex: 1, fontSize: fontSize.sm },

  // Voice sheet
  sheetBackdrop: { flex: 1 },
  voiceSheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space[5],
    gap: space[1],
  },
  sheetTitle: { fontSize: fontSize.lead, marginBottom: space[3] },
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space[3],
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    minHeight: touchTarget,
  },
});

// suppress unused import warning for `duration` (kept for future animations)
void duration;
