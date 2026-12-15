import { encodeToWeb, isAllowedExternalUrl, parseFromWeb, type ToWeb } from '../bridge';

const json = (o: unknown) => JSON.stringify(o);

describe('parseFromWeb: valid messages', () => {
  it('ready with headings', () => {
    const m = parseFromWeb(
      json({ type: 'ready', headings: [{ level: 2, text: 'Streams', anchor: 'streams' }] }),
    );
    expect(m).toEqual({
      type: 'ready',
      headings: [{ level: 2, text: 'Streams', anchor: 'streams' }],
    });
  });

  it('openNote with and without an anchor', () => {
    expect(parseFromWeb(json({ type: 'openNote', path: '03-NodeJS/a.md', anchor: 'x' }))).toEqual({
      type: 'openNote',
      path: '03-NodeJS/a.md',
      anchor: 'x',
    });
    expect(parseFromWeb(json({ type: 'openNote', path: 'README.md' }))).toEqual({
      type: 'openNote',
      path: 'README.md',
    });
  });

  it('openExternal, progress, findResult and selection', () => {
    expect(parseFromWeb(json({ type: 'openExternal', url: 'https://example.com/x' }))).toEqual({
      type: 'openExternal',
      url: 'https://example.com/x',
    });
    expect(parseFromWeb(json({ type: 'progress', pct: 42.5, anchor: 'a' }))).toEqual({
      type: 'progress',
      pct: 42.5,
      anchor: 'a',
    });
    expect(parseFromWeb(json({ type: 'findResult', count: 12, index: 3 }))).toEqual({
      type: 'findResult',
      count: 12,
      index: 3,
    });
    expect(parseFromWeb(json({ type: 'selection', anchor: 'a', line: 7, quote: 'text' }))).toEqual({
      type: 'selection',
      anchor: 'a',
      line: 7,
      quote: 'text',
    });
  });

  it('drops unknown extra fields', () => {
    expect(parseFromWeb(json({ type: 'progress', pct: 1, anchor: '', evil: '<script>' }))).toEqual({
      type: 'progress',
      pct: 1,
      anchor: '',
    });
  });
});

describe('parseFromWeb: rejects bad input', () => {
  it.each([
    ['not json', 'nope'],
    ['empty', ''],
    ['an array', '[]'],
    ['null', 'null'],
    ['unknown type', json({ type: 'format-disk' })],
    ['missing type', json({ pct: 1 })],
    ['ready without headings', json({ type: 'ready' })],
    ['heading level 0', json({ type: 'ready', headings: [{ level: 0, text: 'x', anchor: 'x' }] })],
    ['heading level 7', json({ type: 'ready', headings: [{ level: 7, text: 'x', anchor: 'x' }] })],
    ['openNote traversal', json({ type: 'openNote', path: '../etc/passwd.md' })],
    ['openNote absolute', json({ type: 'openNote', path: '/03-NodeJS/a.md' })],
    ['openNote not markdown', json({ type: 'openNote', path: '03-NodeJS/a.js' })],
    ['openNote backslash', json({ type: 'openNote', path: '03-NodeJS\\a.md' })],
    ['progress negative', json({ type: 'progress', pct: -1, anchor: '' })],
    ['progress over 100', json({ type: 'progress', pct: 101, anchor: '' })],
    ['progress NaN-ish string', json({ type: 'progress', pct: 'half', anchor: '' })],
    ['selection line 0', json({ type: 'selection', anchor: '', line: 0, quote: 'x' })],
    ['openExternal not a string', json({ type: 'openExternal', url: 5 })],
  ])('%s', (_name, raw) => {
    expect(parseFromWeb(raw)).toBeNull();
  });

  it('refuses oversized messages', () => {
    const big = json({ type: 'selection', anchor: '', line: 1, quote: 'x'.repeat(2_000_000) });
    expect(parseFromWeb(big)).toBeNull();
  });
});

describe('isAllowedExternalUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abc', true],
    ['http://example.com', true],
    ['mailto:a@b.co', true],
    ['javascript:alert(1)', false],
    ['file:///data/x', false],
    ['intent://scan#Intent;end', false],
    ['data:text/html,<b>', false],
    ['//example.com', false],
    ['', false],
    ['HTTPS://EXAMPLE.COM', true],
  ])('%s -> %s', (url, ok) => {
    expect(isAllowedExternalUrl(url)).toBe(ok);
  });
});

describe('encodeToWeb', () => {
  /** Runs the generated script with a fake window and returns what the bridge received. */
  function roundTrip(msg: ToWeb): unknown {
    let received: string | undefined;
    const fakeWindow = { __pvReceive: (s: string) => (received = s) };
    new Function('window', encodeToWeb(msg))(fakeWindow);
    return JSON.parse(received!);
  }

  it('delivers the message exactly, whatever it contains', () => {
    const msgs: ToWeb[] = [
      { type: 'setTheme', scheme: 'dark', vars: { '--bg': 'black' } },
      {
        type: 'reveal',
        anchor: 'a"b',
        line: 3,
        terms: ["it's", '</script><script>alert(1)</script>', 'line\nbreak', '  '],
      },
      { type: 'scrollToAnchor', anchor: '\\\\ backslashes ${x} `tick`' },
      { type: 'findClear' },
    ];
    for (const m of msgs) expect(roundTrip(m)).toEqual(m);
  });

  it('ends with `true;` so injectJavaScript does not warn, and has no raw line terminators', () => {
    const code = encodeToWeb({ type: 'reveal', terms: [' '] });
    expect(code.endsWith('true;')).toBe(true);
    expect(code.includes(String.fromCharCode(0x2028))).toBe(false);
    expect(code.includes(String.fromCharCode(0x2029))).toBe(false);
  });
});
