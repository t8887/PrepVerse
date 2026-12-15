import {
  ProgressSaver,
  buildRevealMessage,
  contentsItems,
  numberParam,
  pathFromParams,
  termsFromQuery,
} from '../readerUtils';

describe('pathFromParams', () => {
  it('joins catch-all segments', () => {
    expect(pathFromParams(['03-NodeJS', '06-mnc-frequently-asked.md'])).toBe(
      '03-NodeJS/06-mnc-frequently-asked.md',
    );
    expect(pathFromParams('README.md')).toBe('README.md');
    expect(pathFromParams(undefined)).toBe('');
  });

  it('decodes percent-encoding and ignores empty segments', () => {
    expect(pathFromParams(['03-NodeJS', 'unicode-%C3%A9.md'])).toBe('03-NodeJS/unicode-é.md');
    expect(pathFromParams(['a', '', 'b.md'])).toBe('a/b.md');
    expect(pathFromParams(['bad%ZZ.md'])).toBe('bad%ZZ.md');
  });
});

describe('numberParam', () => {
  it.each([
    ['17', 17],
    [['17'], 17],
    ['0', undefined],
    ['-3', undefined],
    ['x', undefined],
    [undefined, undefined],
    ['2.5', undefined],
  ])('%j -> %s', (v, out) => {
    expect(numberParam(v as string | string[] | undefined)).toBe(out);
  });
});

describe('termsFromQuery', () => {
  it('splits, trims punctuation, lower-cases, dedupes, drops short terms and caps the count', () => {
    expect(termsFromQuery('Event  loop, "Loop" a')).toEqual(['event', 'loop']);
    expect(termsFromQuery(undefined)).toEqual([]);
    expect(termsFromQuery('a b c')).toEqual([]);
    expect(termsFromQuery(Array.from({ length: 20 }, (_, i) => `term${i}`).join(' '))).toHaveLength(
      8,
    );
  });
});

describe('buildRevealMessage', () => {
  it('builds a reveal from navigation params', () => {
    expect(buildRevealMessage({ anchor: 'q2', line: '17', q: 'event loop' })).toEqual({
      type: 'reveal',
      anchor: 'q2',
      line: 17,
      terms: ['event', 'loop'],
    });
  });

  it('returns null when there is nothing to reveal', () => {
    expect(buildRevealMessage({})).toBeNull();
    expect(buildRevealMessage({ q: 'only terms' })).toBeNull();
  });

  it('accepts an anchor or a line alone', () => {
    expect(buildRevealMessage({ anchor: 'a' })).toEqual({ type: 'reveal', anchor: 'a', terms: [] });
    expect(buildRevealMessage({ line: '5' })).toEqual({ type: 'reveal', line: 5, terms: [] });
  });
});

describe('contentsItems', () => {
  it('keeps H1-H4 with an indent by level and skips untitled headings', () => {
    const items = contentsItems([
      { level: 1, text: 'Title', anchor: 't' },
      { level: 2, text: 'Part', anchor: 'p' },
      { level: 4, text: 'Deep', anchor: 'd' },
      { level: 5, text: 'Too deep', anchor: 'x' },
      { level: 2, text: '', anchor: 'e' },
      { level: 2, text: 'No anchor', anchor: '' },
    ]);
    expect(items).toEqual([
      { text: 'Title', anchor: 't', indent: 0 },
      { text: 'Part', anchor: 'p', indent: 1 },
      { text: 'Deep', anchor: 'd', indent: 3 },
    ]);
  });
});

describe('ProgressSaver', () => {
  it('saves at most once a second and only when something changed', () => {
    const s = new ProgressSaver();
    expect(s.consider(10, 'a', 0)).toEqual({ pct: 10, anchor: 'a' });
    expect(s.consider(40, 'a', 500)).toBeNull(); // too soon
    expect(s.consider(10.4, 'a', 2000)).toBeNull(); // moved less than one point
    expect(s.consider(40, 'a', 2100)).toEqual({ pct: 40, anchor: 'a' });
    expect(s.consider(40, 'b', 2200)).toBeNull(); // new heading, but too soon
    expect(s.consider(40, 'b', 3200)).toEqual({ pct: 40, anchor: 'b' });
    expect(s.consider(40, 'b', 9000)).toBeNull(); // nothing changed
  });

  it('flush returns the latest unsaved position once', () => {
    const s = new ProgressSaver();
    s.consider(5, 'a', 0);
    s.consider(50, 'z', 100);
    expect(s.flush()).toEqual({ pct: 50, anchor: 'z' });
    expect(s.flush()).toBeNull();
  });

  it('nothing to flush before any progress', () => {
    expect(new ProgressSaver().flush()).toBeNull();
  });
});
