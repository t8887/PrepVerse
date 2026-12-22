import { AppState, type AppStateStatus } from 'react-native';
import { createKokoroTextToSpeech, download, models } from 'react-native-executorch';
import type { KokoroTextToSpeech } from 'react-native-executorch';
import { useModelStore } from './modelStore';
import { CATALOG } from './catalog';
export type { TtsHandle } from './KokoroTts';

type EnVoice = 'af_heart' | 'af_river' | 'af_sarah' | 'am_adam' | 'am_michael' | 'am_santa';

let instance: KokoroTextToSpeech<EnVoice> | null = null;

async function ensureInstance(): Promise<KokoroTextToSpeech<EnVoice>> {
  if (instance) return instance;
  const entry = CATALOG.find(e => e.id === 'kokoro-en-us');
  if (!entry || !useModelStore.getState().isReady(entry.id)) {
    throw new Error('Kokoro TTS not downloaded. Download it in Settings › Models.');
  }
  const rawConfig = models.textToSpeech.KOKORO.EN_US.XNNPACK_FP32;
  const localConfig = await download(rawConfig as Parameters<typeof download>[0]);
  instance = await createKokoroTextToSpeech(
    localConfig as Parameters<typeof createKokoroTextToSpeech>[0],
  ) as KokoroTextToSpeech<EnVoice>;
  return instance;
}

function unload(): void {
  instance?.dispose();
  instance = null;
}

// Release when the app moves to background (§10.3).
AppState.addEventListener('change', (state: AppStateStatus) => {
  if (state !== 'active') unload();
});

/** Loads the Kokoro TTS engine. Throws if the model is not downloaded. */
export async function loadTts(): Promise<import('./KokoroTts').TtsHandle> {
  const tts = await ensureInstance();
  return {
    async *synthesize(text: string, voice: string, speed: number) {
      for await (const chunk of tts.synthesize(text, {
        voice: voice as EnVoice,
        speed,
      })) {
        yield chunk.audio;
      }
    },
    stop() { instance?.synthesizeStop(); },
    dispose() { unload(); },
  };
}
