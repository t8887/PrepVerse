/* eslint-disable react-hooks/set-state-in-effect -- async loadSection calls setState only after awaits */
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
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
import { buildSpeakable, splitToSentences } from '../../src/practice/speakable';
import { pathFromParams } from '../../src/reader/readerUtils';
import { fontSize, radius, space, touchTarget } from '../../src/theme/tokens';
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
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'finished'
  | 'error';

/** Voice mode: standard uses Android TTS (expo-speech); natural uses Kokoro. */
type VoiceMode = 'standard' | 'natural';

const KOKORO_VOICES = ['af_heart', 'af_river', 'af_sarah', 'am_adam', 'am_michael', 'am_santa'] as const;
type KokoroVoice = (typeof KOKORO_VOICES)[number];
const DEFAULT_KOKORO_VOICE: KokoroVoice = 'af_heart';

/** Human-readable label for each Kokoro voice id. */
const VOICE_LABELS: Record<KokoroVoice, string> = {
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

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─── screen ──────────────────────────────────────────────────────────────────

/** Listen screen: TTS reads a note section aloud. Standard voice (Android TTS) starts instantly;
 *  natural voice (Kokoro) streams chunks for lower latency. */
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
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('standard');
  const [kokoroVoice, setKokoroVoice] = useState<KokoroVoice>(DEFAULT_KOKORO_VOICE);
  const [speed, setSpeed] = useState<Speed>(1.0);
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
  const audioCtxRef = useRef<AudioContext | null>(null);
  const scheduledEndRef = useRef<number>(0);
  const sourceNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playStartWallRef = useRef<number>(0);
  const sentencesRef = useRef<string[]>([]);
  const totalDurationRef = useRef<number>(0);
  const fullTextRef = useRef<string>('');

  // ── load section and siblings ───────────────────────────────────────────────

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;
    setPhase('loading');

    (async () => {
      try {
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
        const speakText = buildSpeakable(raw);
        const sents = splitToSentences(speakText);
        setSentences(sents);
        sentencesRef.current = sents;
        fullTextRef.current = speakText;
        setPhase('ready');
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
      stopAll();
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
    playStartWallRef.current = Date.now();
    progressTimerRef.current = setInterval(() => {
      const e = (Date.now() - playStartWallRef.current) / 1000;
      const clamped = Math.min(e, dur);
      setElapsed(clamped);
      const sentCount = sentencesRef.current.length;
      if (sentCount > 0 && dur > 0) {
        setCurrentSentence(Math.min(Math.floor((clamped / dur) * sentCount), sentCount - 1));
      }
    }, PROGRESS_INTERVAL_MS);
  }

  function stopKokoro() {
    clearProgressTimer();
    synthAbortRef.current = true;
    ttsRef.current?.stop();
    for (const node of sourceNodesRef.current) {
      try { node.stop(); } catch { /* already stopped */ }
    }
    sourceNodesRef.current = [];
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    scheduledEndRef.current = 0;
  }

  function stopAll() {
    stopKokoro();
    void Speech.stop();
  }

  // ── standard voice (expo-speech) ────────────────────────────────────────────

  function playStandard(text: string) {
    void Speech.stop();
    clearProgressTimer();
    setElapsed(0);
    setCurrentSentence(0);
    // Estimate duration: ~130 words/min at speed 1.0
    const wordCount = text.split(/\s+/).length;
    const estDur = (wordCount / (130 * speed)) * 60;
    totalDurationRef.current = estDur;
    setTotalDuration(estDur);
    startProgressTimer(estDur);

    Speech.speak(text, {
      rate: speed,
      onStart: () => {
        if (!synthAbortRef.current) setPhase('playing');
      },
      onDone: () => {
        clearProgressTimer();
        setElapsed(estDur);
        setCurrentSentence(-1);
        setPhase('finished');
      },
      onError: (err) => {
        clearProgressTimer();
        setErrorMsg(err.message);
        setPhase('error');
      },
      onBoundary: (ev: { charIndex: number }) => {
        const charPos = ev.charIndex;
        let charCount = 0;
        const sents = sentencesRef.current;
        for (let i = 0; i < sents.length; i++) {
          charCount += (sents[i]?.length ?? 0) + 1;
          if (charPos < charCount) {
            setCurrentSentence(i);
            break;
          }
        }
      },
    });
  }

  // ── natural voice (Kokoro streaming) ────────────────────────────────────────

  async function loadKokoro(): Promise<boolean> {
    if (ttsRef.current) return true;
    setPhase('preparing');
    try {
      ttsRef.current = await loadTts();
      return true;
    } catch {
      setPhase('no-tts');
      return false;
    }
  }

  async function playNatural(text: string) {
    const loaded = await loadKokoro();
    if (!loaded || synthAbortRef.current) return;

    setPhase('buffering');
    synthAbortRef.current = false;

    const ctx = new AudioContext();
    audioCtxRef.current = ctx;
    scheduledEndRef.current = ctx.currentTime + 0.05;
    sourceNodesRef.current = [];

    let totalSamples = 0;
    let firstChunkPlayed = false;

    try {
      const gen = ttsRef.current!.synthesize(text, kokoroVoice, speed);
      for await (const chunk of gen) {
        if (synthAbortRef.current) break;

        totalSamples += chunk.length;
        const chunkDur = chunk.length / TTS_SAMPLE_RATE;

        const buffer = ctx.createBuffer(1, chunk.length, TTS_SAMPLE_RATE);
        buffer.copyToChannel(chunk as Float32Array<ArrayBuffer>, 0);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(scheduledEndRef.current);
        scheduledEndRef.current += chunkDur;
        sourceNodesRef.current.push(source);

        if (!firstChunkPlayed) {
          firstChunkPlayed = true;
          setPhase('playing');
          startProgressTimer(300); // placeholder; corrected after all chunks
        }

        const bufferAhead = scheduledEndRef.current - ctx.currentTime;
        if (bufferAhead < chunkDur * 0.5) {
          setPhase('buffering');
        } else if (phase !== 'playing') {
          setPhase('playing');
        }
      }

      if (!synthAbortRef.current) {
        const finalDur = totalSamples / TTS_SAMPLE_RATE;
        totalDurationRef.current = finalDur;
        setTotalDuration(finalDur);
        clearProgressTimer();
        startProgressTimer(finalDur);

        const lastNode = sourceNodesRef.current[sourceNodesRef.current.length - 1];
        if (lastNode) {
          lastNode.onended = () => {
            clearProgressTimer();
            setElapsed(finalDur);
            setCurrentSentence(-1);
            setPhase('finished');
          };
        }
      }
    } catch (e) {
      if (!synthAbortRef.current) {
        setErrorMsg(e instanceof Error ? e.message : String(e));
        setPhase('error');
      }
    }
  }

  // ── play / pause / resume ────────────────────────────────────────────────────

  const handlePlay = useCallback(() => {
    synthAbortRef.current = false;
    const text = fullTextRef.current;
    if (voiceMode === 'standard') {
      playStandard(text);
    } else {
      void playNatural(text);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceMode, kokoroVoice, speed]);

  const handlePause = useCallback(() => {
    // Android: expo-speech has no pause; Kokoro: abort synthesis
    clearProgressTimer();
    if (voiceMode === 'standard') {
      void Speech.stop();
    } else {
      synthAbortRef.current = true;
      ttsRef.current?.stop();
    }
    setPhase('paused');
  }, [voiceMode]);

  const handleResume = useCallback(() => {
    // Resume from start (Android has no seek)
    synthAbortRef.current = false;
    setElapsed(0);
    setCurrentSentence(0);
    const text = fullTextRef.current;
    if (voiceMode === 'standard') {
      playStandard(text);
    } else {
      void playNatural(text);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceMode, kokoroVoice, speed]);

  const handlePlayAgain = useCallback(() => {
    stopAll();
    setElapsed(0);
    setCurrentSentence(-1);
    handlePlay();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handlePlay]);

  const goToSection = useCallback((targetAnchor: string, targetHeading: string) => {
    stopAll();
    router.replace({
      pathname: '/listen/[...path]',
      params: { path: path.split('/'), anchor: targetAnchor, heading: targetHeading },
    } as unknown as Parameters<typeof router.replace>[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  const handleSpeedChange = useCallback((newSpeed: Speed) => {
    setSpeed(newSpeed);
    stopAll();
    if (phase === 'playing' || phase === 'paused' || phase === 'buffering') setPhase('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handleVoiceModeChange = useCallback((mode: VoiceMode) => {
    setVoiceMode(mode);
    stopAll();
    if (mode === 'natural' && !ttsRef.current) {
      loadKokoro().catch(() => { /* handled inside */ });
    }
    if (phase === 'playing' || phase === 'paused' || phase === 'buffering') setPhase('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handleKokoroVoiceChange = useCallback((v: KokoroVoice) => {
    setKokoroVoice(v);
    setShowVoiceSheet(false);
    stopAll();
    if (phase === 'playing' || phase === 'paused' || phase === 'buffering') setPhase('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ── cleanup on unmount ───────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      stopAll();
      ttsRef.current?.dispose();
      ttsRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const isLoading = phase === 'loading';
  const isPreparing = phase === 'preparing';
  const isActive = phase === 'playing' || phase === 'buffering';
  const isPaused = phase === 'paused';
  const isFinished = phase === 'finished';
  const isBuffering = phase === 'buffering';
  const progressRatio = totalDuration > 0 ? Math.min(elapsed / totalDuration, 1) : 0;
  const voiceLabel = voiceMode === 'standard'
    ? 'Standard · Android'
    : VOICE_LABELS[kokoroVoice];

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
            {'Natural voice (Kokoro) is not downloaded.\nUse Standard voice or download Kokoro in Settings \u203a Models.'}
          </AppText>
          <Button
            label="Use Standard voice"
            variant="ghost"
            onPress={() => { setVoiceMode('standard'); setPhase('ready'); }}
          />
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
          {(isLoading || isPreparing) && (
            <View style={styles.preparingRow}>
              <ActivityIndicator color={String(roles.accent)} />
              <AppText variant="body" tone="soft" style={styles.preparingLabel}>
                {isLoading ? 'Loading section\u2026' : 'Preparing voice\u2026'}
              </AppText>
            </View>
          )}
          {!isLoading && !isPreparing && sentences.map((sent, i) => (
            <Pressable
              key={i}
              style={[
                styles.sentenceRow,
                i === currentSentence && { backgroundColor: roles.accentTint },
              ]}
            >
              <AppText
                variant="body"
                style={[{ color: i === currentSentence ? roles.accent : roles.text }]}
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
            ) : isActive ? (
              <Pressable
                onPress={handlePause}
                style={[styles.playBtnLarge, { backgroundColor: roles.accent }]}
                accessibilityLabel={isBuffering ? 'Buffering' : 'Pause'}
              >
                {isBuffering
                  ? <ActivityIndicator color={String(roles.onAccent)} />
                  : <Ionicons name="pause" size={32} color={String(roles.onAccent)} />}
              </Pressable>
            ) : (
              <Pressable
                onPress={isPaused ? handleResume : handlePlay}
                style={[
                  styles.playBtnLarge,
                  { backgroundColor: (isLoading || isPreparing) ? roles.border : roles.accent },
                ]}
                accessibilityLabel={isPaused ? 'Resume' : 'Play'}
                disabled={isLoading || isPreparing}
              >
                <Ionicons
                  name="play"
                  size={32}
                  color={String((isLoading || isPreparing) ? roles.textMuted : roles.onAccent)}
                />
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

          {/* Finished sub-row */}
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
                accessibilityLabel={`Speed ${s}\u00d7`}
              >
                <AppText
                  variant="label"
                  style={{ color: s === speed ? roles.onAccent : roles.text }}
                >
                  {`${s}\u00d7`}
                </AppText>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setShowVoiceSheet(true)}
              style={[styles.voiceBtn, { borderColor: roles.border, borderRadius: radius.pill }]}
              accessibilityLabel="Choose voice"
            >
              <AppText variant="label" tone="soft" numberOfLines={1} style={styles.voiceBtnText}>
                {voiceLabel}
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

          <Pressable
            onPress={() => { handleVoiceModeChange('standard'); setShowVoiceSheet(false); }}
            style={[
              styles.voiceRow,
              voiceMode === 'standard' && { backgroundColor: roles.accentTint },
            ]}
            accessibilityRole="radio"
            accessibilityState={{ checked: voiceMode === 'standard' }}
          >
            <View>
              <AppText variant="body" style={{ color: voiceMode === 'standard' ? roles.accent : roles.text }}>
                Standard \u00b7 Android
              </AppText>
              <AppText variant="label" tone="muted">Starts instantly \u00b7 built-in</AppText>
            </View>
            {voiceMode === 'standard' && (
              <Ionicons name="checkmark" size={20} color={String(roles.accent)} />
            )}
          </Pressable>

          <AppText variant="label" tone="muted" style={styles.sectionLabel}>
            Natural voice (Kokoro \u2014 requires model)
          </AppText>
          {KOKORO_VOICES.map(v => (
            <Pressable
              key={v}
              onPress={() => { handleVoiceModeChange('natural'); handleKokoroVoiceChange(v); }}
              style={[
                styles.voiceRow,
                voiceMode === 'natural' && v === kokoroVoice && { backgroundColor: roles.accentTint },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: voiceMode === 'natural' && v === kokoroVoice }}
            >
              <AppText
                variant="body"
                style={{ color: voiceMode === 'natural' && v === kokoroVoice ? roles.accent : roles.text }}
              >
                {VOICE_LABELS[v]}
              </AppText>
              {voiceMode === 'natural' && v === kokoroVoice && (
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
  textScroll: { flex: 1 },
  textContent: { padding: space[5], gap: space[2] },
  sentenceRow: { paddingVertical: space[2], paddingHorizontal: space[3], borderRadius: radius.sm },
  preparingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    justifyContent: 'center',
    marginTop: space[8],
  },
  preparingLabel: { fontSize: fontSize.base },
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
  controlBar: {
    minHeight: 72,
    borderTopWidth: 1,
    paddingTop: space[3],
    paddingHorizontal: space[4],
    gap: space[2],
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  timeLabel: { width: 36, textAlign: 'center' },
  progressTrack: { flex: 1, height: 4, borderRadius: radius.pill, overflow: 'hidden' },
  progressFill: { height: '100%' },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
  },
  navBtn: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  playBtnLarge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  finishedRow: { alignItems: 'center' },
  settingsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2] },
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
  sheetBackdrop: { flex: 1 },
  voiceSheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space[5],
    gap: space[1],
  },
  sheetTitle: { fontSize: fontSize.lead, marginBottom: space[3] },
  sectionLabel: { marginTop: space[3], marginBottom: space[1], paddingHorizontal: space[3] },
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
