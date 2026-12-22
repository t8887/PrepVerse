// Architecture gate tests for FIX-03 T04 Listen audio (react-native-audio-api).
// These tests read source files directly to confirm structural requirements.
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf-8');
}

describe('FIX-03 T04: Listen screen react-native-audio-api migration', () => {
  describe('app/listen/[...path].tsx', () => {
    it('imports AudioContext from react-native-audio-api', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/import.*AudioContext.*from 'react-native-audio-api'/);
    });

    it('no longer imports useAudioPlayer from expo-audio', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).not.toMatch(/useAudioPlayer/);
    });

    it('no longer imports float32ToWav (no WAV disk write)', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).not.toMatch(/float32ToWav/);
    });

    it('creates an AudioContext for playback', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/new AudioContext/);
    });

    it('uses createBuffer to build an audio buffer from PCM', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/createBuffer/);
    });

    it('uses copyToChannel to copy PCM data into the buffer', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/copyToChannel/);
    });

    it('uses Speech.stop for pause (Android has no suspend)', () => {
      const src = readSrc('app/listen/[...path].tsx');
      // T08: standard voice pause uses Speech.stop(); Kokoro pause aborts synthesis
      expect(src).toMatch(/Speech\.stop\(/);
    });

    it('resumes by restarting playback (Android has no seek)', () => {
      const src = readSrc('app/listen/[...path].tsx');
      // T08: resume replays from start; for standard that means Speech.speak()
      expect(src).toMatch(/Speech\.speak\(/);
    });

    it('uses context.close for cleanup', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/\.close\(/);
    });
  });

  describe('app.json', () => {
    it('lists react-native-audio-api as a plugin', () => {
      const src = readSrc('app.json');
      expect(src).toMatch(/react-native-audio-api/);
    });
  });
});
