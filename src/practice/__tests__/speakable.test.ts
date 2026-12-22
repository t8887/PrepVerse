import { buildSpeakable, splitToSentences } from '../speakable';

describe('buildSpeakable', () => {
  it('replaces fenced code block with placeholder', () => {
    const md = 'Here is code:\n```js\nconst x = 1;\n```\nDone.';
    expect(buildSpeakable(md)).toContain('Code example skipped');
    expect(buildSpeakable(md)).not.toContain('const x');
  });

  it('drops Mermaid diagram block entirely', () => {
    const md = 'Intro.\n```mermaid\ngraph TD\nA-->B\n```\nOutro.';
    const result = buildSpeakable(md);
    expect(result).not.toContain('mermaid');
    expect(result).not.toContain('graph TD');
    expect(result).toContain('Intro');
    expect(result).toContain('Outro');
  });

  it('replaces table with placeholder', () => {
    const md = 'Info:\n| A | B |\n| --- | --- |\n| 1 | 2 |\nDone.';
    expect(buildSpeakable(md)).toContain('Code example skipped');
    expect(buildSpeakable(md)).not.toContain('| A |');
  });

  it('drops image markdown', () => {
    const md = 'See this: ![diagram](path/to/img.png) and more text.';
    expect(buildSpeakable(md)).not.toContain('![');
    expect(buildSpeakable(md)).not.toContain('img.png');
    expect(buildSpeakable(md)).toContain('more text');
  });

  it('drops emoji', () => {
    const md = 'Great job! 🎉 Keep going 🚀 and learn.';
    const result = buildSpeakable(md);
    expect(result).not.toContain('🎉');
    expect(result).not.toContain('🚀');
    expect(result).toContain('Great job');
  });

  it('speaks arrow symbol as "then"', () => {
    const md = 'Press A → B to navigate.';
    expect(buildSpeakable(md)).toContain('then');
    expect(buildSpeakable(md)).not.toContain('→');
  });

  it('removes heading markers', () => {
    const md = '## Overview\nThis is the overview section.';
    const result = buildSpeakable(md);
    expect(result).not.toContain('##');
    expect(result).toContain('Overview');
  });

  it('removes bold markers', () => {
    const md = 'This is **important** text.';
    const result = buildSpeakable(md);
    expect(result).not.toContain('**');
    expect(result).toContain('important');
  });

  it('replaces code-looking inline code spans with empty', () => {
    const md = 'Call `useState(0)` for state.';
    const result = buildSpeakable(md);
    expect(result).not.toContain('useState(0)');
  });

  it('keeps non-code inline code content', () => {
    const md = 'Use the `fetch` function.';
    const result = buildSpeakable(md);
    expect(result).toContain('fetch');
  });

  it('handles nested lists', () => {
    const md = '- First item\n  - Nested\n- Second item';
    const result = buildSpeakable(md);
    expect(result).toContain('First item');
    expect(result).toContain('Second item');
  });

  it('handles <details> answer blocks', () => {
    const md = '<details>\n<summary>Answer</summary>\nHidden text here.\n</details>';
    const result = buildSpeakable(md);
    expect(result).toContain('Hidden text here');
    expect(result).not.toContain('<details>');
  });
});

describe('splitToSentences', () => {
  it('splits on sentence-ending punctuation', () => {
    const text = 'First sentence. Second one. Third.';
    const parts = splitToSentences(text);
    expect(parts.length).toBe(3);
    expect(parts[0]).toBe('First sentence.');
  });

  it('splits on paragraph breaks', () => {
    const text = 'Paragraph one.\n\nParagraph two.';
    const parts = splitToSentences(text);
    expect(parts.length).toBe(2);
  });

  it('returns single item for plain string without punctuation', () => {
    const text = 'Hello there';
    expect(splitToSentences(text)).toEqual(['Hello there']);
  });

  it('filters empty strings', () => {
    const text = '  \n\n  ';
    expect(splitToSentences(text)).toEqual([]);
  });

  it('handles question marks', () => {
    const text = 'What is Node.js? It is a runtime.';
    const parts = splitToSentences(text);
    expect(parts.length).toBe(2);
  });
});
