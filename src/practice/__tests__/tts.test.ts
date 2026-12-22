import { cardToSpeechText, markdownToSpeech, stripCodeBlocks } from '../tts';

describe('stripCodeBlocks', () => {
  it('replaces fenced code block with placeholder', () => {
    const input = 'Before\n```js\nconsole.log("hi")\n```\nAfter';
    expect(stripCodeBlocks(input)).toBe('Before\ncode block skipped\nAfter');
  });

  it('replaces multiple code blocks', () => {
    const input = '```ts\nlet x = 1\n```\nMiddle\n```py\nprint(x)\n```';
    const result = stripCodeBlocks(input);
    expect(result).toBe('code block skipped\nMiddle\ncode block skipped');
  });

  it('leaves text without code blocks unchanged', () => {
    expect(stripCodeBlocks('plain text')).toBe('plain text');
  });

  it('handles inline code blocks (backtick fences on one line)', () => {
    const input = '```const x = 1```';
    expect(stripCodeBlocks(input)).toBe('code block skipped');
  });
});

describe('markdownToSpeech', () => {
  it('removes heading markers', () => {
    expect(markdownToSpeech('## Section Title')).toBe('Section Title');
    expect(markdownToSpeech('# H1\n## H2\n### H3')).toBe('H1\nH2\nH3');
  });

  it('removes bold markers', () => {
    expect(markdownToSpeech('**bold text**')).toBe('bold text');
    expect(markdownToSpeech('*italic text*')).toBe('italic text');
  });

  it('removes inline code backticks', () => {
    expect(markdownToSpeech('Use `Array.from()` here')).toBe('Use Array.from() here');
  });

  it('extracts link text', () => {
    expect(markdownToSpeech('[click here](https://example.com)')).toBe('click here');
  });

  it('replaces code blocks before other processing', () => {
    const input = '## Header\n```js\ncode here\n```\nThen text';
    const result = markdownToSpeech(input);
    expect(result).toBe('Header\ncode block skipped\nThen text');
  });

  it('removes horizontal rules', () => {
    expect(markdownToSpeech('Above\n---\nBelow')).toBe('Above\n\nBelow');
  });

  it('collapses multiple blank lines', () => {
    expect(markdownToSpeech('a\n\n\n\nb')).toBe('a\n\nb');
  });
});

describe('cardToSpeechText', () => {
  it('formats question and answer with labels', () => {
    const result = cardToSpeechText({ question: 'What is React?', answer: 'A UI library.' });
    expect(result).toBe('Question: What is React?\n\nAnswer: A UI library.');
  });

  it('strips markdown from both question and answer', () => {
    const result = cardToSpeechText({
      question: '**What** is `React`?',
      answer: 'A **UI** library:\n```js\nimport React\n```',
    });
    expect(result).toContain('Question: What is React?');
    expect(result).toContain('code block skipped');
    expect(result).not.toContain('**');
    expect(result).not.toContain('`');
  });
});
