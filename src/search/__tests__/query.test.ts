import { looksLikeCode, toFtsQuery, toTrigramQuery } from '../query';

describe('toFtsQuery', () => {
  it('returns null for empty input', () => {
    expect(toFtsQuery('')).toBeNull();
    expect(toFtsQuery('   ')).toBeNull();
  });

  it('returns null when all tokens trim to empty', () => {
    expect(toFtsQuery('!!! ???')).toBeNull();
  });

  it('lowercases tokens', () => {
    const r = toFtsQuery('Hello World')!;
    expect(r.terms).toEqual(['hello', 'world']);
  });

  it('wraps each token in double quotes', () => {
    const r = toFtsQuery('closure scope')!;
    expect(r.and).toContain('"closure"');
    expect(r.and).toContain('"scope"');
  });

  it('adds * to last token when 2+ chars (prefix matching)', () => {
    const r = toFtsQuery('event loo')!;
    expect(r.and).toMatch(/"loo"\*/);
  });

  it('does not add * to 1-char last token', () => {
    const r = toFtsQuery('a')!;
    expect(r.and).not.toContain('*');
  });

  it('single token still gets prefix *', () => {
    const r = toFtsQuery('closure')!;
    expect(r.and).toMatch(/"closure"\*/);
  });

  it('AND query joins tokens with space', () => {
    const r = toFtsQuery('hello world')!;
    expect(r.and).toBe('"hello" "world"*');
  });

  it('OR query joins tokens with OR', () => {
    const r = toFtsQuery('hello world')!;
    expect(r.or).toBe('"hello" OR "world"*');
  });

  it('trims special chars from token edges', () => {
    const r = toFtsQuery('"*closure*"')!;
    expect(r.terms).toEqual(['closure']);
  });

  it('trims all spec chars from edges', () => {
    const specChars = `"*^:(){}[]+-~,.;!?<>/\\'`;
    for (const ch of specChars) {
      const r = toFtsQuery(`${ch}word${ch}`);
      if (r) {
        expect(r.terms[0]).toBe('word');
      }
    }
  });

  it('fuzzed: special chars alone produce null (not FTS syntax)', () => {
    const specChars = `"*^:(){}[]+-~,.;!?<>/\\'`;
    for (const ch of specChars) {
      const r = toFtsQuery(ch);
      expect(r).toBeNull();
    }
  });

  it('mixed tokens — only last gets prefix', () => {
    const r = toFtsQuery('event loop ho')!;
    expect(r.and).toBe('"event" "loop" "ho"*');
    expect(r.and).not.toMatch(/"event"\*/);
  });

  it('exposes terms as lowercased array (internal dots preserved)', () => {
    const r = toFtsQuery('  Node.js  ')!;
    expect(r.terms).toEqual(['node.js']); // only edge chars are trimmed
  });
});

describe('looksLikeCode', () => {
  it('detects dot notation', () => {
    expect(looksLikeCode('Array.from')).toBe(true);
  });

  it('detects open paren', () => {
    expect(looksLikeCode('setTimeout(')).toBe(true);
  });

  it('detects underscore', () => {
    expect(looksLikeCode('snake_case')).toBe(true);
  });

  it('detects dollar sign', () => {
    expect(looksLikeCode('$scope')).toBe(true);
  });

  it('detects less-than / greater-than', () => {
    expect(looksLikeCode('Array<string>')).toBe(true);
  });

  it('detects equals sign', () => {
    expect(looksLikeCode('x=5')).toBe(true);
  });

  it('detects camelCase', () => {
    expect(looksLikeCode('useEffect')).toBe(true);
    expect(looksLikeCode('handleClick')).toBe(true);
  });

  it('returns false for plain words', () => {
    expect(looksLikeCode('closure')).toBe(false);
    expect(looksLikeCode('event loop')).toBe(false);
  });

  it('returns false for all-uppercase', () => {
    expect(looksLikeCode('SQL')).toBe(false);
  });
});

describe('toTrigramQuery', () => {
  it('returns null for strings shorter than 3 chars', () => {
    expect(toTrigramQuery('')).toBeNull();
    expect(toTrigramQuery('ab')).toBeNull();
  });

  it('wraps 3+ char input in quotes', () => {
    const r = toTrigramQuery('abc');
    expect(r).toBe('"abc"');
  });

  it('trims surrounding whitespace', () => {
    const r = toTrigramQuery('  hello  ');
    expect(r).toBe('"hello"');
  });

  it('doubles internal double-quotes', () => {
    const r = toTrigramQuery('say "hi"');
    expect(r).toBe('"say ""hi"""');
  });

  it('handles typical code snippet', () => {
    const r = toTrigramQuery('Array.from');
    expect(r).toBe('"Array.from"');
  });
});
