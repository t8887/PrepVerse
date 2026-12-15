import { parseSnippet } from '../snippet';

const S = '\u0002'; // start highlight
const E = '\u0003'; // end highlight

describe('parseSnippet', () => {
  it('plain text with no markers returns one non-highlighted part', () => {
    const parts = parseSnippet('hello world');
    expect(parts).toEqual([{ text: 'hello world', highlight: false }]);
  });

  it('single highlighted span', () => {
    const parts = parseSnippet(`before ${S}match${E} after`);
    expect(parts).toEqual([
      { text: 'before ', highlight: false },
      { text: 'match', highlight: true },
      { text: ' after', highlight: false },
    ]);
  });

  it('two highlighted spans', () => {
    const parts = parseSnippet(`${S}foo${E} gap ${S}bar${E}`);
    expect(parts).toEqual([
      { text: 'foo', highlight: true },
      { text: ' gap ', highlight: false },
      { text: 'bar', highlight: true },
    ]);
  });

  it('starts with highlighted text', () => {
    const parts = parseSnippet(`${S}hello${E} world`);
    expect(parts[0]).toEqual({ text: 'hello', highlight: true });
    expect(parts[1]).toEqual({ text: ' world', highlight: false });
  });

  it('ends with highlighted text', () => {
    const parts = parseSnippet(`before ${S}end${E}`);
    expect(parts).toEqual([
      { text: 'before ', highlight: false },
      { text: 'end', highlight: true },
    ]);
  });

  it('empty string returns empty array', () => {
    expect(parseSnippet('')).toEqual([]);
  });

  it('filters out empty-text parts', () => {
    // Adjacent markers with no content between
    const parts = parseSnippet(`${S}foo${E}${S}bar${E}`);
    expect(parts.every((p) => p.text.length > 0)).toBe(true);
  });

  it('ellipsis from FTS snippet is preserved', () => {
    const parts = parseSnippet(`…before ${S}match${E} after…`);
    const full = parts.map((p) => p.text).join('');
    expect(full).toContain('…');
  });

  it('three highlights in a row work correctly', () => {
    const raw = `a ${S}b${E} c ${S}d${E} e ${S}f${E}`;
    const parts = parseSnippet(raw);
    const highlights = parts.filter((p) => p.highlight).map((p) => p.text);
    expect(highlights).toEqual(['b', 'd', 'f']);
  });
});
