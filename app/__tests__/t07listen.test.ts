/**
 * Architecture gate tests for FIX-04-T07: Listen screen layout (B05).
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');
const src = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('T07 Listen screen layout', () => {
  const code = src('app/listen/[...path].tsx');

  it('no numberOfLines={6} on the text area', () => {
    expect(code).not.toMatch(/numberOfLines=\{6\}/);
  });

  it('text content is in a ScrollView (full scrollable text)', () => {
    expect(code).toMatch(/ScrollView/);
  });

  it('bottom control bar is at least 72 dp tall (minHeight)', () => {
    expect(code).toMatch(/minHeight.*72|72.*minHeight/);
  });

  it('progress bar row exists (elapsed and total time)', () => {
    // Checks for elapsed/total time display
    expect(code).toMatch(/elapsed|formatTime|progressRatio/);
  });

  it('prev/next section navigation buttons exist', () => {
    expect(code).toMatch(/play-skip-back|play-skip-forward/);
  });

  it('play/pause button is 64 dp', () => {
    expect(code).toMatch(/width: 64|playBtnLarge/);
  });

  it('speed chips (not a single cycle button)', () => {
    // Should have multiple speed values rendered, not just a single cycleSpeed button
    expect(code).toMatch(/SPEEDS\.map|speeds\.map|0\.8.*1\.|1\.25.*1\.5|speedChip/i);
  });

  it('Voice button opens a bottom sheet (voiceSheet or modal)', () => {
    expect(code).toMatch(/voiceSheet|VoiceSheet|showVoiceSheet|voiceModal/);
  });

  it('readable voice names are defined (not raw ids)', () => {
    expect(code).toMatch(/VOICE_LABELS|voiceLabels|US female|US male/);
  });

  it('"Preparing voice" state text', () => {
    expect(code).toMatch(/Preparing voice/);
  });

  it('"Play again" finished state', () => {
    expect(code).toMatch(/Play again/);
  });

  it('sentence list is rendered (not raw string)', () => {
    expect(code).toMatch(/sentences\.map|sentence\.map|SENTENCE_RE|splitSentences/i);
  });
});
