/** Handle for a loaded Kokoro TTS session. */
export interface TtsHandle {
  /** Synthesize text, yielding Float32Array PCM audio chunks at 24 kHz. */
  synthesize(text: string, voice: string, speed: number): AsyncGenerator<Float32Array>;
  /** Abort the current synthesis pass. */
  stop(): void;
  /** Release native model resources. */
  dispose(): void;
}

/** Not supported outside the Android dev build. */
export function loadTts(): Promise<never> {
  return Promise.reject(new Error('KokoroTts requires the Android dev build'));
}
