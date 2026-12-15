import { parseFile } from '../parseFile';
import { excerpt, words } from './helpers';

const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('chunks: question blocks', () => {
  const text = [
    '# Doc',
    '## Sec',
    '### Q1: One',
    'Answer one here.',
    '',
    '### Q2: Two',
    'Answer two.',
    '',
    'Prose after.',
  ].join('\n');
  const f = parseFile('01-JavaScript/x.md', text);

  it('makes exactly one qa chunk per question block', () => {
    const qa = f.chunks.filter((c) => c.kind === 'qa');
    expect(qa).toHaveLength(2);
    expect(qa.map((c) => c.cardId)).toEqual(f.cards.map((c) => c.id));
    expect(qa[0]).toMatchObject({ startLine: 3, endLine: 4, headingPath: 'Doc › Sec › Q1: One' });
    expect(qa[0]!.text).toContain('One');
    expect(qa[0]!.text).toContain('Answer one here.');
  });

  it('builds the qa embedText from question and short answer or answer', () => {
    const qa = f.chunks.filter((c) => c.kind === 'qa')[0]!;
    expect(qa.embedText).toBe('Q: One\nA: Answer one here.');
  });
});

describe('chunks: text sizing', () => {
  it('packs paragraphs into 80-220 word pieces', () => {
    const paras = Array.from({ length: 10 }, (_, i) => words(40, `p${i}_`));
    const f = parseFile('01-JavaScript/x.md', '# T\n\n' + paras.join('\n\n'));
    const text = f.chunks.filter((c) => c.kind === 'text');
    expect(text.length).toBeGreaterThanOrEqual(2);
    for (const c of text) {
      expect(wc(c.text)).toBeGreaterThanOrEqual(80);
      expect(wc(c.text)).toBeLessThanOrEqual(220);
    }
    expect(text.reduce((n, c) => n + wc(c.text), 0)).toBe(400);
  });

  it('records 1-based inclusive line ranges and the nearest heading', () => {
    const f = parseFile('01-JavaScript/x.md', '# T\n\n## Sec\n\n' + words(100));
    expect(f.chunks[0]).toMatchObject({
      kind: 'text',
      startLine: 5,
      endLine: 5,
      headingPath: 'T › Sec',
      anchor: 'sec',
    });
    expect(f.chunks[0]!.embedText.startsWith('T › Sec\n')).toBe(true);
  });

  it('never splits a <details> block', () => {
    const body = [
      '<details><summary>Answer</summary>',
      '',
      words(150, 'a'),
      '',
      words(150, 'b'),
      '',
      '</details>',
    ].join('\n');
    const f = parseFile('01-JavaScript/x.md', '# T\n\n' + words(100, 'x') + '\n\n' + body);
    const holder = f.chunks.filter((c) => c.text.includes('a0'));
    expect(holder).toHaveLength(1);
    expect(holder[0]!.text).toContain('b149');
  });
});

describe('chunks: code and tables', () => {
  const long = Array.from({ length: 45 }, (_, i) => `const v${i} = ${i};`).join('\n');
  const short = Array.from({ length: 5 }, (_, i) => `let s${i} = ${i};`).join('\n');
  const bigTable = [
    '| a | b |',
    '| - | - |',
    '| 1 | 2 |',
    '| 3 | 4 |',
    '| 5 | 6 |',
    '| 7 | 8 |',
  ].join('\n');
  const smallTable = ['| x | y |', '| - | - |', '| 1 | 2 |'].join('\n');
  const text = [
    '# T',
    '## Code',
    words(90, 'c'),
    '',
    '```ts',
    long,
    '```',
    '',
    '```js',
    short,
    '```',
    '',
    '## Tables',
    words(90, 't'),
    '',
    bigTable,
    '',
    smallTable,
  ].join('\n');
  const f = parseFile('01-JavaScript/x.md', text);

  it('long fences become their own code chunk; short ones stay in text', () => {
    const code = f.chunks.filter((c) => c.kind === 'code');
    expect(code).toHaveLength(1);
    expect(code[0]!.text).toContain('const v44 = 44;');
    expect(code[0]!.embedText).toMatch(/^T › Code\nts code: const v0/);
    expect(f.chunks.some((c) => c.kind === 'text' && c.text.includes('let s4 = 4;'))).toBe(true);
  });

  it('tables with 4+ rows become table chunks joined with " · "; small ones stay', () => {
    const t = f.chunks.filter((c) => c.kind === 'table');
    expect(t).toHaveLength(1);
    expect(t[0]!.text).toContain('1 · 2');
    expect(t[0]!.embedText).toMatch(/^T › Tables\nTable: a b/);
    expect(f.chunks.some((c) => c.kind === 'text' && c.text.includes('x · y'))).toBe(true);
  });
});

describe('chunks: plain text', () => {
  it('strips markdown, keeps code tokens, drops URLs', () => {
    const f = parseFile(
      '01-JavaScript/x.md',
      '# T\n\n**Bold** and `useRef()` plus [a link](https://x.dev/page) and ![alt text](i.png) and [[wiki]].\n- item one\n> quoted',
    );
    const t = f.chunks[0]!.text;
    expect(t).toContain('Bold and useRef() plus a link and alt text and wiki.');
    expect(t).toContain('item one');
    expect(t).toContain('quoted');
    expect(t).not.toContain('https://');
    expect(t).not.toContain('**');
  });
});

describe('chunks: real excerpt', () => {
  it('Mermaid fences stay inside the file without warnings', () => {
    const f = parseFile('03-NodeJS/01-event-loop.md', excerpt('event-loop-mermaid.md'));
    expect(f.warnings).toEqual([]);
    expect(f.chunks.some((c) => c.text.includes('flowchart TD'))).toBe(true);
  });
});
