import { excerpt } from '../../content/__tests__/helpers';
import { parseFile } from '../../content/parseFile';
import { renderMarkdown } from '../markdownIt';

const PATH = '01-JavaScript/a.md';

function body(md: string, path = PATH, known?: string[]): string {
  return renderMarkdown(md, { path, ...(known ? { knownPaths: new Set(known) } : {}) }).html;
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('data-line (source line of every block)', () => {
  const md = [
    '# Title', // 1
    '',
    'Paragraph text', // 3
    '',
    '- item one', // 5
    '- item two', // 6
    '',
    '> quote', // 8
    '',
    '| a | b |', // 10
    '| - | - |',
    '| 1 | 2 |',
    '',
    '```js', // 14
    'const x = 1;',
    '```',
    '',
    '<details>', // 18
    '<summary>S</summary>',
    '',
    'inside',
    '',
    '</details>',
  ].join('\n');
  const html = body(md);

  it.each([
    ['heading', /<h1 id="title" data-line="1">/],
    ['paragraph', /<p data-line="3">Paragraph text<\/p>/],
    ['first list item', /<li data-line="5">item one<\/li>/],
    ['second list item', /<li data-line="6">item two<\/li>/],
    ['blockquote', /<blockquote data-line="8">/],
    ['table', /<table data-line="10">/],
    ['fence', /data-line="14"/],
    ['html block', /<details data-line="18">/],
  ])('marks the %s', (_n, re) => {
    expect(html).toMatch(re);
  });

  it('counts frontmatter lines, so numbers match the file', () => {
    const out = body('---\ntopic: X\nstatus: draft\n---\n# Heading\n\ntext\n');
    expect(out).toContain('<h1 id="heading" data-line="5">');
    expect(out).toContain('<p data-line="7">');
    expect(out).not.toContain('topic: X');
  });
});

describe('heading ids equal the parser anchors', () => {
  const docs: Record<string, string> = {
    duplicates: '# Title\n## Same\n### Same\n## Same\n#### Same\n## Same\n',
    emoji: '# 🚀 Launch\n## ✍️ Solution\n## Q1 🔴 Walk me through it\n',
    inlineMarkup: '# The `useRef` **hook**\n## [Link text](x.md) here\n## A_b_c and *em*\n',
    punctuation: '## What is "this"?\n## C++ & C#\n## 1. Numbered\n## Pick<T, K>\n',
    deepLevels: '# A\n##### Five\n###### Six\n## B\n',
    inFence: '# A\n```md\n## not a heading\n```\n## B\n',
    trailingHashes: '## Closed heading ##\n## Another\n',
    frontmatter: '---\ntopic: T\n---\n# H\n## H\n',
  };
  for (const [name, f] of [
    ['nodejs-faq.md', '03-NodeJS/06-mnc-frequently-asked.md'],
    ['managerial-ln.md', '10-Interview-Prep/02-managerial-technical-round-prep.md'],
    ['networking-qb.md', '07-System-Design/in-depth/01-networking-basics.md'],
    ['redux-hq.md', '05-Redux/01-redux-toolkit-fundamentals.md'],
    ['js-links.md', '01-JavaScript/02-advanced-senior-level.md'],
    ['event-loop-mermaid.md', '03-NodeJS/01-event-loop.md'],
  ] as const) {
    it(`fixture ${name}`, () => {
      const text = excerpt(name);
      const parsed = parseFile(f, text).sections.map((s) => s.anchor);
      const rendered = renderMarkdown(text, { path: f }).headings.filter((h) => h.level <= 4);
      expect(rendered.map((h) => h.anchor)).toEqual(parsed);
    });
  }
  for (const [name, text] of Object.entries(docs)) {
    it(`synthetic ${name}`, () => {
      const parsed = parseFile(PATH, text).sections.map((s) => s.anchor);
      const rendered = renderMarkdown(text, { path: PATH }).headings.filter((h) => h.level <= 4);
      expect(rendered.map((h) => h.anchor)).toEqual(parsed);
    });
  }

  it('puts the id on the heading element and lists headings for the contents sheet', () => {
    const r = renderMarkdown('# One\n## Two words\n', { path: PATH });
    expect(r.html).toContain('<h2 id="two-words"');
    expect(r.headings).toEqual([
      { level: 1, text: 'One', anchor: 'one' },
      { level: 2, text: 'Two words', anchor: 'two-words' },
    ]);
  });
});

describe('sections and tables', () => {
  it('wraps each top-level H2 and its content in <section class="sec">', () => {
    const html = body('# T\n\nintro\n\n## A\n\ntext\n\n### A1\n\nmore\n\n## B\n\ntext\n');
    expect(count(html, '<section class="sec" data-anchor="')).toBe(2);
    expect(count(html, '<section')).toBe(count(html, '</section>'));
    expect(html).toContain('<section class="sec" data-anchor="a">');
    expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('<section'));
    const a = html.slice(html.indexOf('data-anchor="a"'), html.indexOf('data-anchor="b"'));
    expect(a).toContain('id="a1"');
  });

  it('leaves documents without H2 unwrapped, and H2s inside blockquotes alone', () => {
    expect(body('# T\n\ntext\n')).not.toContain('<section');
    expect(body('> ## quoted\n')).not.toContain('<section');
  });

  it('closes a section before the next H1', () => {
    const html = body('## A\n\nx\n\n# New top\n\n## B\n\ny\n');
    expect(count(html, '<section')).toBe(2);
    expect(count(html, '</section>')).toBe(2);
    expect(html.indexOf('</section>')).toBeLessThan(html.indexOf('<h1'));
  });

  it('wraps tables for sideways scrolling', () => {
    const html = body('| a | b |\n| - | - |\n| 1 | 2 |\n');
    expect(html).toContain('<div class="table-wrap"><table data-line="1">');
    expect(html).toContain('</table></div>');
  });
});

describe('code fences', () => {
  it('highlights known languages, with a copy button and the source line', () => {
    const html = body('```js\nconst x = 1;\n```\n');
    expect(html).toContain('<span class="hljs-keyword">const</span>');
    expect(html).toContain('class="code-block"');
    expect(html).toContain('data-line="1"');
    expect(html).toContain(
      '<button class="copy" type="button" aria-label="Copy code">Copy</button>',
    );
    expect(html).toContain('language-javascript');
  });

  it.each([
    'ts',
    'tsx',
    'jsx',
    'sh',
    'shell',
    'yml',
    'typescript',
    'sql',
    'json',
    'bash',
    'yaml',
    'python',
    'java',
    'xml',
    'dockerfile',
  ])('knows the language %s', (lang) => {
    expect(body('```' + lang + '\nx\n```\n')).toContain('hljs');
  });

  it('escapes unknown languages and plain fences without highlighting', () => {
    const html = body('```foo\n<b>x</b> && y\n```\n```\n<i>z</i>\n```\n');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp;&amp; y');
    expect(html).toContain('&lt;i&gt;z&lt;/i&gt;');
    expect(html).not.toContain('<b>x');
  });

  it('keeps Mermaid fences as pre.mermaid with escaped source and reports them', () => {
    const r = renderMarkdown('```mermaid\nflowchart TD\n  A --> B\n```\n', { path: PATH });
    expect(r.hasMermaid).toBe(true);
    expect(r.html).toContain(
      '<pre class="mermaid" data-line="1">flowchart TD\n  A --&gt; B\n</pre>',
    );
    expect(r.html).not.toContain('copy');
    expect(renderMarkdown('```js\nx\n```', { path: PATH }).hasMermaid).toBe(false);
  });

  it('never lets code content become markup', () => {
    const html = body('```html\n<script>alert(1)</script>\n```\n');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;');
  });
});

describe('links', () => {
  const known = [
    '01-JavaScript/a.md',
    '01-JavaScript/b.md',
    '02-TypeScript/c.md',
    '01-JavaScript/Closures.md',
  ];

  it('rewrites relative note links with the resolved path and anchor', () => {
    const html = body('[b](./b.md#sec) and [c](../02-TypeScript/c.md)', PATH, known);
    expect(html).toContain('<a href="#" data-note="01-JavaScript/b.md" data-anchor="sec">b</a>');
    expect(html).toContain('<a href="#" data-note="02-TypeScript/c.md">c</a>');
  });

  it('marks links to missing notes and non-note files', () => {
    const html = body('[x](./nope.md) [d](../16-DSA-Practice/design/) [j](./f.js)', PATH, known);
    expect(count(html, 'data-missing="1"')).toBe(3);
    expect(html).not.toContain('data-note');
    expect(html).not.toContain('href="./');
  });

  it('keeps in-page anchors and marks external links', () => {
    const html = body(
      '[here](#section) [ext](https://example.com/x) [mail](mailto:a@b.co)',
      PATH,
      known,
    );
    expect(html).toContain('<a href="#section">here</a>');
    expect(html).toContain('<a href="https://example.com/x" data-external>ext</a>');
    expect(html).toContain('data-external>mail</a>');
  });

  it('turns bare URLs into external links', () => {
    expect(body('see https://example.com/page now')).toContain(
      '<a href="https://example.com/page" data-external>',
    );
  });

  it('refuses javascript: links', () => {
    const html = body('[x](javascript:alert(1))');
    expect(html).not.toContain('<a');
    expect(html).not.toContain('href');
  });

  it('resolves [[wikilinks]] by file name, case-insensitively, with optional alias', () => {
    const html = body('[[closures]] and [[Closures|my text]] and [[unknown]]', PATH, known);
    expect(html).toContain(
      '<a href="#" data-note="01-JavaScript/Closures.md" class="wikilink">closures</a>',
    );
    expect(html).toContain('>my text</a>');
    expect(html).toContain('unknown');
    expect(count(html, 'data-note=')).toBe(2);
  });

  it('without a file index every .md link is accepted', () => {
    expect(body('[b](./b.md)')).toContain('data-note="01-JavaScript/b.md"');
  });
});

describe('images and YouTube', () => {
  it('turns a YouTube thumbnail link into a Watch card with no image request', () => {
    const html = body(
      '[![Watch: Event loop explained](https://img.youtube.com/vi/abc/0.jpg)](https://www.youtube.com/watch?v=abc)',
    );
    expect(html).toContain(
      '<a class="watch-card" href="https://www.youtube.com/watch?v=abc" data-external>',
    );
    expect(html).toContain('<span class="watch-title">Event loop explained</span>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('img.youtube.com');
  });

  it('shows other images as tap-to-load placeholders without a src attribute', () => {
    const html = body('![Diagram of X](https://example.com/d.png)');
    expect(html).toContain(
      '<span class="img-placeholder" role="img" aria-label="Diagram of X" data-src="https://example.com/d.png">Image · tap to load</span>',
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain(' src=');
  });

  it('escapes hostile alt text and URLs', () => {
    const html = body('![x" onerror="alert(1)](https://e.com/a"b.png)');
    expect(html).not.toMatch(/onerror="alert/);
  });
});

describe('raw HTML in notes', () => {
  it('keeps <details>/<summary> across html blocks and balances them', () => {
    const html = body('<details><summary>Answer</summary>\n\nBody **bold**\n\n</details>\n');
    expect(html).toContain('<details data-line="1"><summary>Answer</summary>');
    expect(html).toContain('<strong>bold</strong>');
    expect(count(html, '<details')).toBe(1);
    expect(count(html, '</details>')).toBe(1);
  });

  it('sanitises block and inline HTML', () => {
    const html = body(
      '<script>alert(1)</script>\n\ntext <b onclick="x">bold</b> <img src=x onerror=alert(1)> end\n\n<div onmouseover="x">d</div>\n',
    );
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<[a-z][^>]*\son[a-z]+=/i);
    expect(html).toContain('<b>bold</b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('drops HTML comments', () => {
    expect(body('a <!-- secret --> b\n\n<!-- block -->\n')).not.toContain('secret');
  });
});

describe('real excerpts', () => {
  it.each([
    ['nodejs-faq.md', '03-NodeJS/06-mnc-frequently-asked.md'],
    ['managerial-ln.md', '10-Interview-Prep/02-managerial-technical-round-prep.md'],
    ['networking-qb.md', '07-System-Design/in-depth/01-networking-basics.md'],
    ['redux-hq.md', '05-Redux/01-redux-toolkit-fundamentals.md'],
    ['js-links.md', '01-JavaScript/02-advanced-senior-level.md'],
    ['event-loop-mermaid.md', '03-NodeJS/01-event-loop.md'],
  ])('renders %s without scripts or handlers', (name, path) => {
    const html = body(excerpt(name), path);
    expect(html.length).toBeGreaterThan(100);
    expect(html).not.toMatch(/<script|<[a-z][^>]*\son[a-z]+=|href="javascript:/i);
  });

  it('renders the Node.js FAQ question headings with the parser anchor', () => {
    const html = body(excerpt('nodejs-faq.md'), '03-NodeJS/06-mnc-frequently-asked.md');
    expect(html).toContain('<h3 id="q1-is-nodejs-single-threaded-explain"');
  });

  it('finds the Mermaid diagram in the event-loop excerpt', () => {
    const r = renderMarkdown(excerpt('event-loop-mermaid.md'), {
      path: '03-NodeJS/01-event-loop.md',
    });
    expect(r.hasMermaid).toBe(true);
    expect(r.html).toContain('<pre class="mermaid"');
  });
});
