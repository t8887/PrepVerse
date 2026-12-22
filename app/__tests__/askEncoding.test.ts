/**
 * Architecture gate tests for FIX-03 T06 (Ask screen encoding artifacts).
 *
 * Verifies that garbled UTF-8 sequences (â€º, Â·) in ask.tsx were replaced
 * with the correct Unicode characters (›, ·).
 */

import * as fs from 'fs';
import * as path from 'path';

const askSrc = fs.readFileSync(
  path.join(__dirname, '../(tabs)/ask.tsx'),
  'utf8',
);

describe('Ask screen — encoding artifacts (T06)', () => {
  it('citation chip splits on › not on â€º', () => {
    expect(askSrc).not.toMatch("' â€º '");
    expect(askSrc).toMatch("' › '");
  });

  it('download hint text uses › not â€º', () => {
    expect(askSrc).not.toMatch('â€º');
    expect(askSrc).toMatch('›');
  });

  it('model speed line uses · not Â· (now in buildSpeedLabel)', () => {
    // The · was moved to src/ai/guardrails.ts (buildSpeedLabel) in T11.
    // Verify ask.tsx has no mojibake and that guardrails.ts has the real character.
    expect(askSrc).not.toMatch('Â·');
    const guardSrc = fs.readFileSync(
      path.join(__dirname, '../../src/ai/guardrails.ts'),
      'utf8',
    );
    expect(guardSrc).not.toMatch('Â·');
    expect(guardSrc).toMatch('·');
  });
});
