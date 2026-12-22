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

    it('uses context.suspend for pause', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/\.suspend\(/);
    });

    it('uses context.resume for resuming playback', () => {
      const src = readSrc('app/listen/[...path].tsx');
      expect(src).toMatch(/\.resume\(/);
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
