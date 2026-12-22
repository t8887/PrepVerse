/**
 * Gamification feedback: sounds + haptics.
 * Native module — do not import in pure-module tests.
 *
 * Sounds are decoded once and played via a shared AudioContext.
 * Haptics use expo-haptics (pre-approved T13).
 */
import { AudioContext, decodeAudioData } from 'react-native-audio-api';
import * as Haptics from 'expo-haptics';
import { Asset } from 'expo-asset';

/** Sound events that the game module can trigger. */
export type SoundEvent = 'tap' | 'correct' | 'wrong' | 'xp' | 'streak' | 'complete' | 'levelup';

/** Shared audio context (created on first play). */
let ctx: AudioContext | null = null;

/** Decoded buffers keyed by SoundEvent. */
const buffers = new Map<SoundEvent, ArrayBuffer>();

/** Whether sounds are enabled (set by settings). */
let soundsEnabled = false;
/** Whether haptics are enabled (set by settings). */
let hapticsEnabled = true;

/** Set the feedback preferences from settings. */
export function configureFeedback(opts: { sounds: boolean; haptics: boolean }) {
  soundsEnabled = opts.sounds;
  hapticsEnabled = opts.haptics;
}

/** Asset module map (resolved at build time). */
const ASSET_MODULES: Record<SoundEvent, number> = {
  tap:      require('../../assets/sounds/tap.wav'),
  correct:  require('../../assets/sounds/correct.wav'),
  wrong:    require('../../assets/sounds/wrong.wav'),
  xp:       require('../../assets/sounds/xp.wav'),
  streak:   require('../../assets/sounds/streak.wav'),
  complete: require('../../assets/sounds/complete.wav'),
  levelup:  require('../../assets/sounds/levelup.wav'),
};

function getContext(): AudioContext {
  if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' });
  return ctx;
}

/** Pre-decode all sound files. Call once at app start (or on first use). */
export async function preloadSounds(): Promise<void> {
  await Promise.all(
    (Object.entries(ASSET_MODULES) as [SoundEvent, number][]).map(async ([event, mod]) => {
      try {
        const [asset] = await Asset.loadAsync(mod);
        if (!asset.localUri) return;
        const res = await fetch(asset.localUri);
        const arrayBuffer = await res.arrayBuffer();
        buffers.set(event, arrayBuffer);
      } catch {
        // Non-fatal: sound just won't play
      }
    }),
  );
}

/** Play a sound (fire-and-forget; silently ignores errors). */
export async function playSound(event: SoundEvent): Promise<void> {
  if (!soundsEnabled) return;
  const raw = buffers.get(event);
  if (!raw) return;
  try {
    const context = getContext();
    const decoded = await decodeAudioData(raw.slice(0));
    const src = context.createBufferSource();
    src.buffer = decoded;
    const gain = context.createGain();
    gain.gain.value = 0.6;
    src.connect(gain);
    gain.connect(context.destination);
    src.start();
  } catch {
    // Silently ignore
  }
}

/** Trigger haptic feedback for a game event. */
export async function vibrate(event: SoundEvent): Promise<void> {
  if (!hapticsEnabled) return;
  try {
    switch (event) {
      case 'tap':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'correct':
      case 'xp':
      case 'streak':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'complete':
      case 'levelup':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'wrong':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
    }
  } catch {
    // Silently ignore
  }
}

/** Combined: play sound and vibrate. */
export async function feedback(event: SoundEvent): Promise<void> {
  await Promise.all([playSound(event), vibrate(event)]);
}
