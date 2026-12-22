import { parseInlineParts, parseMarkdown, isPointerAnswer } from '../inlineMarkdown';

// ---------------------------------------------------------------------------
// parseInlineParts
// ---------------------------------------------------------------------------

describe('parseInlineParts', () => {
  it('returns plain text unchanged', () => {
    expect(parseInlineParts('hello world')).toEqual([{ type: 'text', text: 'hello world' }]);
  });

  it('parses inline code', () => {
    const parts = parseInlineParts('Use `process.nextTick()` for deferred calls.');
    expect(parts).toContainEqual({ type: 'code', text: 'process.nextTick()' });
    expect(parts[0]).toEqual({ type: 'text', text: 'Use ' });
  });

  it('parses **bold**', () => {
    const parts = parseInlineParts('This is **important** text.');
    expect(parts).toContainEqual({ type: 'bold', text: 'important' });
  });

  it('parses _italic_', () => {
    const parts = parseInlineParts('This is _platform_ specific.');
    expect(parts).toContainEqual({ type: 'italic', text: 'platform' });
  });

  it('parses *italic*', () => {
    const parts = parseInlineParts('Use *async* carefully.');
    expect(parts).toContainEqual({ type: 'italic', text: 'async' });
  });

  it('parses __bold__', () => {
    const parts = parseInlineParts('__Never__ mix these.');
    expect(parts).toContainEqual({ type: 'bold', text: 'Never' });
  });

  it('handles mixed inline markers', () => {
    const parts = parseInlineParts('Use `fetch` for **async** calls and _always_ handle errors.');
    const types = parts.map((p) => p.type);
    expect(types).toContain('code');
    expect(types).toContain('bold');
    expect(types).toContain('italic');
  });

  it('leaves unclosed markers as plain text', () => {
    const parts = parseInlineParts('no match `here');
    expect(parts).toHaveLength(1);
    expect(parts[0]!.type).toBe('text');
  });

  it('handles empty string', () => {
    expect(parseInlineParts('')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// parseMarkdown – blocks
// ---------------------------------------------------------------------------

describe('parseMarkdown', () => {
  it('returns a paragraph block for plain text', () => {
    const blocks = parseMarkdown('Hello world.');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.type).toBe('paragraph');
  });

  it('returns a list block for bullet items', () => {
    const md = '- First item\n- Second item\n- Third item';
    const blocks = parseMarkdown(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.type).toBe('list');
    if (blocks[0]!.type === 'list') {
      expect(blocks[0]!.items).toHaveLength(3);
    }
  });

  it('returns a codeblock for fenced code', () => {
    const md = '```\nconst x = 1;\n```';
    const blocks = parseMarkdown(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.type).toBe('codeblock');
    if (blocks[0]!.type === 'codeblock') {
      expect(blocks[0]!.text).toContain('const x = 1');
    }
  });

  it('handles mixed content: paragraph + list', () => {
    const md = 'Answer:\n\n- item one\n- item two';
    const blocks = parseMarkdown(md);
    expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'list']);
  });

  it('strips blockquote markers', () => {
    const md = '> **A:** Use callbacks.';
    const blocks = parseMarkdown(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.type).toBe('paragraph');
  });

  it('handles empty input', () => {
    expect(parseMarkdown('')).toEqual([]);
  });

  it('renders inline code inside paragraph', () => {
    const md = 'Use `process.nextTick()` for microtasks.';
    const blocks = parseMarkdown(md);
    expect(blocks[0]!.type).toBe('paragraph');
    if (blocks[0]!.type === 'paragraph') {
      expect(blocks[0]!.parts).toContainEqual({ type: 'code', text: 'process.nextTick()' });
    }
  });
});

// ---------------------------------------------------------------------------
// isPointerAnswer
// ---------------------------------------------------------------------------

describe('isPointerAnswer', () => {
  it('detects "See §22"', () => {
    expect(isPointerAnswer('See §22 verbatim — that\'s this exact question.')).toBe(true);
  });

  it('detects "see above"', () => {
    expect(isPointerAnswer('see above')).toBe(true);
  });

  it('detects anchor-only link', () => {
    expect(isPointerAnswer('[Answer](#section-name)')).toBe(true);
  });

  it('returns false for a normal long answer', () => {
    expect(isPointerAnswer(
      'The event loop in Node.js processes callbacks in multiple phases: timers, pending, idle, poll, check, close.'
    )).toBe(false);
  });

  it('returns false for a short normal answer', () => {
    expect(isPointerAnswer('Use callbacks for async operations.')).toBe(false);
  });
});
