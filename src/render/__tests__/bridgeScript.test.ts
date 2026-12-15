import fs from 'fs';
import { JSDOM } from 'jsdom';
import path from 'path';
import { oliveDark, paper } from '../../theme/tokens';
import { renderNote } from '../template';

const BRIDGE = fs.readFileSync(path.join(__dirname, '../../../assets/web/bridge.webjs'), 'utf8');
const KNOWN = new Set(['03-NodeJS/a.md', '03-NodeJS/b.md']);

type Msg = Record<string, unknown>;

interface Harness {
  dom: JSDOM;
  win: JSDOM['window'];
  posted: Msg[];
  scrolled: { el: Element; opts: unknown }[];
  timers: { fn: () => void; ms: number }[];
  setNow(ms: number): void;
  send(msg: Msg): void;
  click(el: Element): boolean;
}

const settle = () => new Promise<void>((r) => setTimeout(r, 15));

interface MermaidStub {
  initialize: jest.Mock;
  run: jest.Mock;
}

function mermaidStub(): MermaidStub {
  return { initialize: jest.fn(), run: jest.fn(async () => undefined) };
}

async function load(
  md: string,
  opts: { mermaid?: MermaidStub; noBridgeHost?: boolean } = {},
): Promise<Harness> {
  const html = renderNote('03-NodeJS/a.md', md, KNOWN);
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
  const win = dom.window;
  const posted: Msg[] = [];
  const scrolled: { el: Element; opts: unknown }[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  let now = 1_000_000;

  win.Element.prototype.scrollIntoView = function (this: Element, o?: unknown) {
    scrolled.push({ el: this, opts: o });
  };
  win.Date.now = () => now;
  (win as unknown as { setTimeout: unknown }).setTimeout = (fn: () => void, ms: number) => {
    timers.push({ fn, ms });
    return timers.length;
  };
  (win.document as unknown as { execCommand: unknown }).execCommand = jest.fn(() => true);
  if (!opts.noBridgeHost) {
    (win as unknown as { ReactNativeWebView: unknown }).ReactNativeWebView = {
      postMessage: (s: string) => posted.push(JSON.parse(s) as Msg),
    };
  }
  if (opts.mermaid) (win as unknown as { mermaid: unknown }).mermaid = opts.mermaid;

  win.eval(BRIDGE);
  await settle();

  return {
    dom,
    win,
    posted,
    scrolled,
    timers,
    setNow: (ms) => {
      now = ms;
    },
    send: (msg) =>
      (win as unknown as { __pvReceive(s: string): void }).__pvReceive(JSON.stringify(msg)),
    click: (el) =>
      el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })),
  };
}

const DOC = [
  '# T', // 1
  '',
  '## Alpha', // 3
  '',
  'para one alpha', // 5
  '',
  'para two', // 7
  '',
  '## Beta', // 9
  '',
  'beta text', // 11
  '',
  'beta more words', // 13
].join('\n');

describe('bridge.js: ready', () => {
  it('posts the headings once the page is ready', async () => {
    const h = await load(DOC);
    const ready = h.posted.filter((m) => m.type === 'ready');
    expect(ready).toHaveLength(1);
    expect(ready[0]!.headings).toEqual([
      { level: 1, text: 'T', anchor: 't' },
      { level: 2, text: 'Alpha', anchor: 'alpha' },
      { level: 2, text: 'Beta', anchor: 'beta' },
    ]);
  });

  it('does nothing and does not throw outside a WebView', async () => {
    await expect(load(DOC, { noBridgeHost: true })).resolves.toBeDefined();
  });

  it('ignores malformed and unknown messages', async () => {
    const h = await load(DOC);
    expect(() =>
      (h.win as unknown as { __pvReceive(s: string): void }).__pvReceive('not json'),
    ).not.toThrow();
    expect(() => h.send({ type: 'who-knows' })).not.toThrow();
    expect(() => h.send({ type: 'find', query: 'x' })).not.toThrow();
  });
});

describe('bridge.js: clicks', () => {
  const md = [
    '[note](./b.md#part) [missing](./nope.md) [ext](https://example.com/x) [here](#alpha)',
    '',
    '[![Watch: Talk](https://img.youtube.com/vi/a/0.jpg)](https://www.youtube.com/watch?v=a)',
    '',
    '![Diagram](https://example.com/d.png)',
    '',
    '```js',
    'const answer = 42;',
    '```',
    '',
    '## Alpha',
  ].join('\n');

  it('opens a linked note through the bridge instead of navigating', async () => {
    const h = await load(md);
    const a = h.win.document.querySelector('a[data-note]')!;
    expect(h.click(a)).toBe(false);
    expect(h.posted).toContainEqual({ type: 'openNote', path: '03-NodeJS/b.md', anchor: 'part' });
  });

  it('sends external links and Watch cards out of the app', async () => {
    const h = await load(md);
    h.click(h.win.document.querySelector('a[data-external]:not(.watch-card)')!);
    h.click(h.win.document.querySelector('a.watch-card')!);
    expect(h.posted).toContainEqual({ type: 'openExternal', url: 'https://example.com/x' });
    expect(h.posted).toContainEqual({
      type: 'openExternal',
      url: 'https://www.youtube.com/watch?v=a',
    });
  });

  it('swallows clicks on missing notes without sending anything', async () => {
    const h = await load(md);
    const before = h.posted.length;
    expect(h.click(h.win.document.querySelector('a[data-missing]')!)).toBe(false);
    expect(h.posted).toHaveLength(before);
  });

  it('lets in-page anchors work natively', async () => {
    const h = await load(md);
    const before = h.posted.length;
    expect(h.click(h.win.document.querySelector('a[href="#alpha"]')!)).toBe(true);
    expect(h.posted).toHaveLength(before);
  });

  it('opens an image placeholder in the browser only after a tap', async () => {
    const h = await load(md);
    expect(h.win.document.querySelector('img')).toBeNull();
    h.click(h.win.document.querySelector('.img-placeholder')!);
    expect(h.posted).toContainEqual({ type: 'openExternal', url: 'https://example.com/d.png' });
  });

  it('copies code with the Copy button and shows Copied briefly', async () => {
    const h = await load(md);
    const btn = h.win.document.querySelector('button.copy') as HTMLButtonElement;
    h.click(btn);
    const exec = (h.win.document as unknown as { execCommand: jest.Mock }).execCommand;
    expect(exec).toHaveBeenCalledWith('copy');
    expect(btn.textContent).toBe('Copied');
    expect(btn.hasAttribute('data-done')).toBe(true);
    h.timers[h.timers.length - 1]!.fn();
    expect(btn.textContent).toBe('Copy');
    expect(btn.hasAttribute('data-done')).toBe(false);
  });
});

describe('bridge.js: reveal', () => {
  it('scrolls to the block at or before the line inside the section and flashes it', async () => {
    const h = await load(DOC);
    h.send({ type: 'reveal', anchor: 'beta', line: 12, terms: [] });
    const target = h.win.document.querySelector('p[data-line="11"]')!;
    expect(h.scrolled[h.scrolled.length - 1]!.el).toBe(target);
    expect(target.classList.contains('flash')).toBe(true);
  });

  it('marks every term in the section and centres the first one near the target', async () => {
    const h = await load(DOC);
    h.send({ type: 'reveal', anchor: 'beta', line: 12, terms: ['more', 'words'] });
    const marks = [...h.win.document.querySelectorAll('mark.hit')].map((m) => m.textContent);
    expect(marks).toEqual(['more', 'words']);
    const last = h.scrolled[h.scrolled.length - 1]!;
    expect(last.el.textContent).toBe('more');
    expect(last.opts).toMatchObject({ block: 'center' });
  });

  it('prefers a match inside the target block over earlier matches', async () => {
    const h = await load(DOC);
    h.send({ type: 'reveal', anchor: 'alpha', line: 7, terms: ['para'] });
    expect(h.win.document.querySelectorAll('mark.hit')).toHaveLength(2);
    const last = h.scrolled[h.scrolled.length - 1]!;
    expect(last.el.closest('p')!.getAttribute('data-line')).toBe('7');
  });

  it('clears the previous highlights on the next reveal', async () => {
    const h = await load(DOC);
    h.send({ type: 'reveal', anchor: 'alpha', line: 5, terms: ['para'] });
    h.send({ type: 'reveal', anchor: 'beta', line: 11, terms: ['text'] });
    expect([...h.win.document.querySelectorAll('mark.hit')].map((m) => m.textContent)).toEqual([
      'text',
    ]);
    expect(h.win.document.querySelector('p[data-line="5"]')!.textContent).toBe('para one alpha');
  });

  it('matches case-insensitively without treating terms as regular expressions', async () => {
    const h = await load('# T\n\n## S\n\nCost is $5 (approx) and a.b matches\n');
    h.send({ type: 'reveal', anchor: 's', terms: ['COST', '$5', '(approx', 'a.b'] });
    expect([...h.win.document.querySelectorAll('mark.hit')].map((m) => m.textContent)).toEqual([
      'Cost',
      '$5',
      '(approx',
      'a.b',
    ]);
  });

  it('works with only an anchor, only a line, and unknown anchors', async () => {
    const h = await load(DOC);
    h.send({ type: 'reveal', anchor: 'beta', terms: [] });
    expect(h.scrolled[h.scrolled.length - 1]!.el.id).toBe('beta');
    h.send({ type: 'reveal', line: 7, terms: [] });
    expect(h.scrolled[h.scrolled.length - 1]!.el.getAttribute('data-line')).toBe('7');
    const n = h.scrolled.length;
    h.send({ type: 'reveal', anchor: 'does-not-exist', terms: [] });
    expect(h.scrolled).toHaveLength(n);
  });

  it('does not highlight inside code buttons or scripts', async () => {
    const h = await load('# T\n\n## S\n\n```js\nconst copy = 1;\n```\n\ncopy text\n');
    h.send({ type: 'reveal', anchor: 's', terms: ['copy'] });
    expect(h.win.document.querySelector('button.copy')!.textContent).toBe('Copy');
  });

  it('scrollToAnchor jumps to a heading', async () => {
    const h = await load(DOC);
    h.send({ type: 'scrollToAnchor', anchor: 'beta' });
    expect(h.scrolled[h.scrolled.length - 1]!.el.id).toBe('beta');
  });
});

describe('bridge.js: theme and Mermaid', () => {
  const withDiagram = '# T\n\n```mermaid\nflowchart TD\n  A --> B\n```\n';

  it('switches the scheme and applies CSS variable overrides', async () => {
    const h = await load(DOC);
    h.send({ type: 'setTheme', scheme: 'light', vars: { '--accent': 'rebeccapurple' } });
    const root = h.win.document.documentElement;
    expect(root.getAttribute('data-scheme')).toBe('light');
    expect(root.style.getPropertyValue('--accent')).toBe('rebeccapurple');
  });

  it('renders diagrams with the current theme and waits for them before ready', async () => {
    const m = mermaidStub();
    const h = await load(withDiagram, { mermaid: m });
    expect(m.initialize).toHaveBeenCalledTimes(1);
    const cfg = m.initialize.mock.calls[0]![0] as {
      startOnLoad: boolean;
      theme: string;
      themeVariables: { background: string };
    };
    expect(cfg).toMatchObject({ startOnLoad: false, theme: 'base' });
    expect(cfg.themeVariables.background).toBe(oliveDark.bg);
    expect(m.run).toHaveBeenCalledTimes(1);
    expect(h.posted.some((x) => x.type === 'ready')).toBe(true);
  });

  it('re-renders diagrams from their source when the theme changes', async () => {
    const m = mermaidStub();
    const h = await load(withDiagram, { mermaid: m });
    const pre = h.win.document.querySelector('pre.mermaid')!;
    pre.textContent = '<svg>rendered</svg>';
    pre.setAttribute('data-processed', 'true');
    h.send({ type: 'setTheme', scheme: 'light', vars: {} });
    await settle();
    expect(m.initialize).toHaveBeenCalledTimes(2);
    expect(
      (m.initialize.mock.calls[1]![0] as { themeVariables: { background: string } }).themeVariables
        .background,
    ).toBe(paper.bg);
    expect(m.run).toHaveBeenCalledTimes(2);
    expect(pre.textContent).toBe('flowchart TD\n  A --> B\n');
    expect(pre.hasAttribute('data-processed')).toBe(false);
  });

  it('still becomes ready when Mermaid fails or is missing', async () => {
    const failing = mermaidStub();
    failing.run.mockRejectedValue(new Error('parse error'));
    const a = await load(withDiagram, { mermaid: failing });
    expect(a.posted.some((x) => x.type === 'ready')).toBe(true);
    const b = await load(withDiagram);
    expect(b.posted.some((x) => x.type === 'ready')).toBe(true);
  });
});

describe('bridge.js: progress', () => {
  function layout(h: Harness, scrollY: number, total = 2000, view = 800) {
    const w = h.win as unknown as Record<string, unknown>;
    Object.defineProperty(w, 'scrollY', { value: scrollY, configurable: true });
    Object.defineProperty(w, 'innerHeight', { value: view, configurable: true });
    Object.defineProperty(h.win.document.documentElement, 'scrollHeight', {
      value: total,
      configurable: true,
    });
    const tops: Record<string, number> = { t: -600, alpha: -100, beta: 700 };
    h.win.Element.prototype.getBoundingClientRect = function (this: Element) {
      const top = tops[this.id] ?? 0;
      return {
        top,
        bottom: top + 20,
        left: 0,
        right: 0,
        width: 0,
        height: 20,
        x: 0,
        y: top,
        toJSON: () => ({}),
      };
    };
  }
  const scroll = (h: Harness) => h.win.dispatchEvent(new h.win.Event('scroll'));
  const progress = (h: Harness) => h.posted.filter((m) => m.type === 'progress');

  it('reports percent and the nearest heading above the viewport top', async () => {
    const h = await load(DOC);
    layout(h, 600);
    scroll(h);
    expect(progress(h)).toEqual([{ type: 'progress', pct: 50, anchor: 'alpha' }]);
  });

  it('sends at most one update a second, with the latest position last', async () => {
    const h = await load(DOC);
    layout(h, 300);
    scroll(h);
    h.setNow(1_000_300);
    layout(h, 600);
    scroll(h);
    layout(h, 900);
    scroll(h);
    expect(progress(h)).toHaveLength(1);
    const pending = h.timers[h.timers.length - 1]!;
    expect(pending.ms).toBeGreaterThan(0);
    expect(pending.ms).toBeLessThanOrEqual(1000);
    h.setNow(1_001_000);
    pending.fn();
    expect(progress(h)).toHaveLength(2);
    expect(progress(h)[1]!.pct).toBe(75);
  });

  it('reports 100% for a note shorter than the screen', async () => {
    const h = await load(DOC);
    layout(h, 0, 700, 800);
    scroll(h);
    expect(progress(h)[0]!.pct).toBe(100);
  });
});

describe('bundled Mermaid', () => {
  it('loads as a classic script and exposes initialize and run', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../../assets/web/mermaid.min.webjs'),
      'utf8',
    );
    const dom = new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'dangerously' });
    const script = dom.window.document.createElement('script');
    script.textContent = src;
    dom.window.document.body.appendChild(script);
    const m = (dom.window as unknown as { mermaid?: { initialize?: unknown; run?: unknown } })
      .mermaid;
    expect(typeof m?.initialize).toBe('function');
    expect(typeof m?.run).toBe('function');
  });
});
