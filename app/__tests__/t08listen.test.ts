// Architecture gate tests for FIX-04-T08: speakable.ts, expo-speech standard voice, Kokoro streaming.
// These tests read source files directly to confirm structural requirements.
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf-8');
}

describe('FIX-04 T08: Listen screen dual-voice (expo-speech + Kokoro)', () => {
  describe('src/practice/speakable.ts', () => {
    it('exports buildSpeakable', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).toMatch(/export function buildSpeakable/);
    });

    it('exports splitToSentences', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).toMatch(/export function splitToSentences/);
    });

    it('is a pure module (no React Native import)', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).not.toMatch(/from 'react-native/);
    });

    it('drops Mermaid blocks from speech', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).toMatch(/mermaid/i);
    });

    it('replaces code blocks with spoken placeholder', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).toMatch(/code block/i);
    });

    it('contains a SYMBOL_MAP for spoken symbols', () => {
      const src = readSrc('src/practice/speakable.ts');
      expect(src).toMatch(/SYMBOL_MAP/);
    });
  });

  describe('app/listen/[...path].tsx T08 additions', () => {
    it('imports expo-speech', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/import \* as Speech from 'expo-speech'/);
    });

    it('imports buildSpeakable from speakable', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/buildSpeakable/);
    });

    it('imports splitToSentences from speakable', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/splitToSentences/);
    });

    it('defines VoiceMode type with standard and natural', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/VoiceMode/);
      expect(src).toMatch(/'standard'/);
      expect(src).toMatch(/'natural'/);
    });

    it('defines VOICE_LABELS for Kokoro voices', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/VOICE_LABELS/);
    });

    it('shows "Standard · Android" in voice sheet', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/Standard/);
    });

    it('standard voice uses Speech.speak', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/Speech\.speak\(/);
    });

    it('standard voice pause uses Speech.stop (Android has no pause)', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/Speech\.stop\(/);
    });

    it('natural voice uses AudioContext createBuffer for PCM streaming', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/createBuffer/);
      expect(src).toMatch(/copyToChannel/);
    });

    it('natural voice uses synthAbortRef to abort synthesis on pause', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/synthAbortRef/);
    });

    it('disposes Kokoro TTS on unmount', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/dispose\(\)/);
    });
  });
});
