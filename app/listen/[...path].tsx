/* eslint-disable react-hooks/set-state-in-effect -- async loadSection calls setState only after awaits */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File as FsFile, Paths } from 'expo-file-system';
import { chunksRepo } from '../../src/db/repositories/chunks';
import { useDbState } from '../../src/db/DbProvider';
import { loadTts } from '../../src/ai/KokoroTts';
import type { TtsHandle } from '../../src/ai/KokoroTts';
import { markdownToSpeech } from '../../src/practice/tts';
import { float32ToWav } from '../../src/audio/wav';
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
  | 'ready'
  | 'synthesizing'
  | 'playing'
  | 'error';

const VOICES = ['af_heart', 'af_river', 'af_sarah', 'am_adam', 'am_michael', 'am_santa'] as const;
type Voice = (typeof VOICES)[number];
const DEFAULT_VOICE: Voice = 'af_heart';

const SPEEDS = [0.8, 1.0, 1.2, 1.5] as const;
type Speed = (typeof SPEEDS)[number];

// ─── helpers ─────────────────────────────────────────────────────────────────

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

/** Listen screen: Kokoro TTS reads a note section aloud with play/pause/speed controls. */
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
  const [sectionText, setSectionText] = useState('');
  const [voice, setVoice] = useState<Voice>(DEFAULT_VOICE);
  const [speed, setSpeed] = useState<Speed>(1.0);
  const [wavReady, setWavReady] = useState(false);

  const ttsRef = useRef<TtsHandle | null>(null);
  const synthAbortRef = useRef<boolean>(false);
  const wavPathRef = useRef<string>(Paths.cache.uri + 'prepverse_tts.wav');

  const player = useAudioPlayer(null);

  // ── load section text ───────────────────────────────────────────────────────

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;
    setPhase('loading');
    setWavReady(false);

    (async () => {
      try {
        const raw = await chunksRepo.textForSection(db, path, anchor);
        if (cancelled) return;
        setSectionText(markdownToSpeech(raw));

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
      player.pause();
      ttsRef.current?.dispose();
      ttsRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, anchor, dbState.status]);

  // ── listen for playback end ─────────────────────────────────────────────────

  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        setPhase('ready');
      }
    });
    return () => sub.remove();
  }, [player]);

  // ── synthesize and play ─────────────────────────────────────────────────────

  const handlePlay = useCallback(async () => {
    if (!ttsRef.current || !sectionText) return;
    setPhase('synthesizing');
    synthAbortRef.current = false;

    try {
      const gen = ttsRef.current.synthesize(sectionText, voice, speed);
      const pcm = await collectChunks(gen);
      if (synthAbortRef.current) return;

      const wavBuffer = float32ToWav(pcm, 24000);
      const file = new FsFile(wavPathRef.current);
      await file.write(new Uint8Array(wavBuffer));
      if (synthAbortRef.current) return;

      setWavReady(true);
      player.replace(wavPathRef.current);
      player.play();
      setPhase('playing');
    } catch (e) {
      if (!synthAbortRef.current) {
        setErrorMsg(e instanceof Error ? e.message : String(e));
        setPhase('error');
      }
    }
  }, [player, sectionText, speed, voice]);

  const handlePause = useCallback(() => {
    if (phase === 'playing') {
      player.pause();
      setPhase('ready');
    } else if (phase === 'synthesizing') {
      synthAbortRef.current = true;
      ttsRef.current?.stop();
      setPhase('ready');
    }
  }, [player, phase]);

  const handleResume = useCallback(() => {
    if (wavReady) {
      player.play();
      setPhase('playing');
    } else {
      void handlePlay();
    }
  }, [player, wavReady, handlePlay]);

  const cycleSpeed = useCallback(() => {
    const idx = SPEEDS.indexOf(speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length] as Speed;
    setSpeed(next);
    // Invalidate cached WAV so the next play re-synthesises at the new speed.
    setWavReady(false);
    player.pause();
    if (phase === 'playing') setPhase('ready');
  }, [speed, player, phase]);

  const cycleVoice = useCallback(() => {
    const idx = VOICES.indexOf(voice);
    const next = VOICES[(idx + 1) % VOICES.length] as Voice;
    setVoice(next);
    setWavReady(false);
    player.pause();
    if (phase === 'playing') setPhase('ready');
  }, [voice, player, phase]);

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
  const isSynth = phase === 'synthesizing';
  const isPlaying = phase === 'playing';

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: roles.bg, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: roles.border }]}>
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={roles.text} />
        </IconButton>
        <AppText variant="label" style={[styles.headerTitle, { color: roles.text }]} numberOfLines={1}>
          {heading}
        </AppText>
        <View style={styles.headerEnd} />
      </View>

      {/* Section preview */}
      <View style={[styles.preview, { backgroundColor: roles.surface }]}>
        <AppText variant="body" tone="soft" numberOfLines={6}>
          {isLoading ? 'Loading section…' : sectionText}
        </AppText>
      </View>

      {/* No TTS notice */}
      {phase === 'no-tts' && (
        <View style={[styles.noTtsBox, { backgroundColor: roles.surface }]}>
          <AppText variant="body" tone="soft" style={styles.noTtsText}>
            Kokoro EN-US TTS model not downloaded.{'\n'}
            Download it in Settings › Models to use Listen mode.
          </AppText>
          <Button
            label="Go to Settings"
            variant="ghost"
            onPress={() => router.push('/settings/models' as Parameters<typeof router.push>[0])}
          />
        </View>
      )}

      {/* Controls */}
      {(phase === 'ready' || isSynth || isPlaying) && (
        <View style={styles.controls}>
          {/* Play / Pause */}
          <View style={styles.playRow}>
            {isPlaying || isSynth ? (
              <IconButton onPress={handlePause} accessibilityLabel="Pause">
                <Ionicons name="pause-circle" size={56} color={roles.accent} />
              </IconButton>
            ) : (
              <IconButton
                onPress={wavReady ? handleResume : handlePlay}
                accessibilityLabel={wavReady ? 'Resume' : 'Play'}
              >
                <Ionicons
                  name="play-circle"
                  size={56}
                  color={isLoading ? roles.textSoft : roles.accent}
                />
              </IconButton>
            )}
          </View>

          {isSynth && (
            <AppText variant="label" tone="soft" style={styles.synthLabel}>
              Synthesising…
            </AppText>
          )}

          {/* Speed and voice */}
          <View style={styles.settingsRow}>
            <Button label={`${speed}×`} variant="ghost" onPress={cycleSpeed} />
            <Button label={voice} variant="ghost" onPress={cycleVoice} />
          </View>
        </View>
      )}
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
  preview: {
    flex: 1,
    margin: space[5],
    padding: space[4],
    borderRadius: radius.md,
  },
  noTtsBox: {
    margin: space[5],
    padding: space[4],
    borderRadius: radius.md,
    alignItems: 'center',
    gap: space[3],
  },
  noTtsText: {
    textAlign: 'center',
    fontSize: fontSize.sm,
  },
  controls: { paddingHorizontal: space[5], paddingBottom: space[5], gap: space[3] },
  playRow: { alignItems: 'center' },
  synthLabel: { textAlign: 'center', fontSize: fontSize.label },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[3],
  },
});
