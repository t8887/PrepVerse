/**
 * T10 architecture gate — ask.tsx remaining UTF-8 encoding artifacts.
 * B23: streaming cursor ▌ (U+258C), em-dash —, right arrow → were saved as
 * Windows-1252-garbled byte sequences. This suite ensures they are correct.
 */
import fs from 'fs';
import path from 'path';

const askSrc = fs.readFileSync(
  path.resolve(__dirname, '../(tabs)/ask.tsx'),
  'utf8',
);

describe('T10 — ask.tsx remaining encoding artifacts', () => {
  it('B23: streaming cursor uses ▌ (U+258C), not garbled â–Œ', () => {
    // Garbled sequence: â (E2) + – (96 in Win-1252) + Œ (8C in Win-1252)
    expect(askSrc).not.toMatch('\u00e2\u2013\u0152');
    expect(askSrc).toMatch('\u258c'); // ▌
  });

  it('B23: JSDoc comment uses — (em-dash U+2014), not garbled â€"', () => {
    // Garbled: â (E2) + € (80) + " (94)
    expect(askSrc).not.toMatch('\u00e2\u20ac\u201c');
  });

  it('B23: inline comment uses → (U+2192), not garbled â†\'', () => {
    // Garbled: â (E2) + † (86) + ' (92)
    expect(askSrc).not.toMatch('\u00e2\u2020\u2019');
  });
});
