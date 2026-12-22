/**
 * Architecture gate tests for FIX-03 T05 (Quiz/Drill end-to-end).
 *
 * These tests verify structural properties of the drill screen's audio
 * pipeline by reading source text directly — they catch regressions without
 * needing a device or the native audio stack.
 */

import * as fs from 'fs';
import * as path from 'path';

const drillSrc = fs.readFileSync(
  path.join(__dirname, '../drill/[cardId].tsx'),
  'utf8',
);

describe('Drill screen — audio pipeline (T05)', () => {
  it('imports AudioStreamBuffer from expo-audio', () => {
    expect(drillSrc).toMatch(/import.*AudioStreamBuffer.*from 'expo-audio'/);
  });

  it('types the onBuffer callback as AudioStreamBuffer, not a narrow inline type', () => {
    expect(drillSrc).toMatch(/onBuffer.*AudioStreamBuffer/);
  });

  it('does NOT type onBuffer as `{ data: ArrayBuffer }`', () => {
    // The old narrow type must be replaced
    expect(drillSrc).not.toMatch(/onBuffer.*\(\s*buf\s*:\s*\{\s*data\s*:\s*ArrayBuffer\s*\}/);
  });

  it('applies downsampling when sampleRate differs from 16000', () => {
    expect(drillSrc).toMatch(/buf\.sampleRate/);
    expect(drillSrc).toMatch(/16000/);
  });

  it('passes preventLoad option to useSpeechToText', () => {
    expect(drillSrc).toMatch(/preventLoad/);
  });

  it('preventLoad is tied to !hasModel so download is blocked when no STT model is on disk', () => {
    expect(drillSrc).toMatch(/preventLoad.*!hasModel|!hasModel.*preventLoad/);
  });

  it('useSpeechToText call passes options as second argument', () => {
    // Expect useSpeechToText(whisperConfig, { preventLoad: !hasModel })
    expect(drillSrc).toMatch(/useSpeechToText\(\s*whisperConfig\s*,\s*\{/);
  });
});
