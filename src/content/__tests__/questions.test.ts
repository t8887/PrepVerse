import { parseFile } from '../parseFile';
import { detectQuestion } from '../questions';
import { excerpt, lineOf } from './helpers';

describe('detectQuestion', () => {
  const cases: [string, string, number, string, string?, string?][] = [
    [
      '### Q1: Is Node.js single-threaded? Explain.',
      'QH',
      3,
      'Is Node.js single-threaded? Explain.',
    ],
    [
      '#### Q: Walk me through the UTEC architecture.',
      'QH',
      4,
      'Walk me through the UTEC architecture.',
    ],
    [
      "### Q1b: What's the difference between V8 and Node.js?",
      'QH',
      3,
      "What's the difference between V8 and Node.js?",
    ],
    ['## Q7) Why?', 'QH', 2, 'Why?'],
    [
      '### Q1 — Explain the JS event loop. `Medium`',
      'QD',
      3,
      'Explain the JS event loop.',
      'Medium',
    ],
    ['### Q2 – Another one `Very Hard`', 'QD', 3, 'Another one', 'Very Hard'],
    [
      '### F1 · Explain your hands-on experience.',
      'LN',
      3,
      'Explain your hands-on experience.',
      undefined,
      'F',
    ],
    ['### B4 — Tell me about a conflict', 'LN', 3, 'Tell me about a conflict', undefined, 'B'],
    ['### M3: Why this role?', 'LN', 3, 'Why this role?', undefined, 'M'],
    ['**Q1: Explain your Kubernetes knowledge.**', 'QB', 0, 'Explain your Kubernetes knowledge.'],
    [
      "**Q: What's the difference between 401 and 403?**",
      'QB',
      0,
      "What's the difference between 401 and 403?",
    ],
    ['### What is middleware?', 'HQ', 3, 'What is middleware?'],
    ['#### What is a closure? `Easy`', 'HQ', 4, 'What is a closure?', 'Easy'],
  ];
  it.each(cases.map((c) => [c[0], c] as const))('%s', (_name, c) => {
    const [line, pattern, level, question, difficulty, series] = c;
    const m = detectQuestion(line);
    expect(m).not.toBeNull();
    expect(m).toMatchObject({ pattern, level, question });
    expect(m?.difficulty).toBe(difficulty);
    expect(m?.series).toBe(series);
  });

  it.each([
    '## Event Loop & Async',
    '### What is this',
    'Q1: not a heading',
    '##### Q1: too deep',
    '# Q1: too shallow',
    '**Not a question**',
    '### Why does it matter',
  ])('rejects %s', (line) => {
    expect(detectQuestion(line)).toBeNull();
  });
});

describe('real excerpt: blockquote answers (QH)', () => {
  const text = excerpt('nodejs-faq.md');
  const file = parseFile('03-NodeJS/06-mnc-frequently-asked.md', text);
  const byQ = (s: string) => file.cards.find((c) => c.question.startsWith(s));

  it('finds every question including Q1b', () => {
    expect(file.cards.every((c) => c.pattern === 'QH')).toBe(true);
    expect(byQ("What's the difference between V8")).toBeDefined();
    expect(file.cards.length).toBeGreaterThanOrEqual(7);
  });

  it('records line, a 16-hex id, and the heading anchor', () => {
    const c = byQ('Is Node.js single-threaded')!;
    expect(c.startLine).toBe(lineOf(text, '### Q1:'));
    expect(c.id).toMatch(/^[0-9a-f]{16}$/);
    expect(c.anchor).toBe('q1-is-nodejs-single-threaded-explain');
  });

  it('strips the A: label and pulls out Where asked', () => {
    const c = byQ('Is Node.js single-threaded')!;
    expect(c.answerMd).toContain('libuv thread pool');
    expect(c.answerMd).not.toContain('**A:**');
    expect(c.answerMd).not.toContain('Where asked');
    expect(c.whereAsked).toBe('Literally every Node.js interview.');
    expect(c.hasAnswer).toBe(true);
  });

  it('keeps an inline Follow-up as a follow-up and the rest as answer', () => {
    const c = byQ('Explain the event loop phases')!;
    expect(c.followUps).toEqual(['What is the difference between nextTick and setImmediate?']);
    expect(c.answerMd).toContain('timers → pending callbacks');
  });

  it('keeps fenced code that precedes a quoted answer', () => {
    const c = byQ('What is the output')!;
    expect(c.answerMd).toContain("setImmediate(() => console.log('B'))");
    expect(c.answerMd).toContain('`C`, `D`, `A`, `B`');
    expect(c.whereAsked).toBe('Flipkart, Razorpay, Amazon');
  });

  it('gives an answer-only blockquote (no A: label) has_answer', () => {
    const c = byQ('What are the 4 types of streams')!;
    expect(c.hasAnswer).toBe(true);
    expect(c.answerMd).toContain('Readable');
  });
});

describe('real excerpt: managerial LN cards', () => {
  const file = parseFile(
    '10-Interview-Prep/02-managerial-technical-round-prep.md',
    excerpt('managerial-ln.md'),
  );
  it('reads series, keyword flow, follow-up traps, and the quoted answer', () => {
    const f1 = file.cards[0]!;
    expect(f1.pattern).toBe('LN');
    expect(f1.series).toBe('F');
    expect(f1.keywordFlow).toBe('Node → REST → AWS → DB → Redis/OpenSearch → Production');
    expect(f1.followUps).toHaveLength(3);
    expect(f1.followUps[0]).toContain('optimised');
    expect(f1.answerMd).toContain('I have around 5 years');
    expect(f1.answerMd).not.toContain('Keyword flow');
    expect(f1.hasAnswer).toBe(true);
  });
});

describe('real excerpt: QB without a number, plain A:', () => {
  const file = parseFile(
    '07-System-Design/in-depth/01-networking-basics.md',
    excerpt('networking-qb.md'),
  );
  it('parses three cards with the A: prefix stripped', () => {
    expect(file.cards).toHaveLength(3);
    expect(file.cards.every((c) => c.pattern === 'QB')).toBe(true);
    expect(file.cards[0]!.question).toBe(
      'Why return 201 with Location header instead of just 200?',
    );
    expect(file.cards[0]!.answerMd.startsWith('The client gets the resource')).toBe(true);
  });
});

describe('real excerpt: HQ', () => {
  const file = parseFile('05-Redux/01-redux-toolkit-fundamentals.md', excerpt('redux-hq.md'));
  it('ends the block at the next heading of the same or higher level', () => {
    expect(file.cards).toHaveLength(1);
    const c = file.cards[0]!;
    expect(c.pattern).toBe('HQ');
    expect(c.question).toBe('What is middleware?');
    expect(c.answerMd).toContain('dispatch(action) → middleware1');
    expect(c.answerMd).not.toContain('redux-thunk');
  });
});

describe('synthetic: QD with <details>', () => {
  const text = [
    '## Section',
    '### Q1 — Explain the JS event loop and microtask queue. `Medium`',
    '**Where asked:** Swiggy',
    '<details><summary>Answer</summary>',
    '',
    'The loop runs tasks.',
    '',
    '```js',
    'const x = 1;',
    '```',
    '</details>',
    '',
    '### Q2 — Second one',
    '<details>',
    '<summary>Full answer</summary>',
    '',
    'Body two.',
    '</details>',
    '',
  ].join('\n');
  const file = parseFile('01-JavaScript/x.md', text);

  it('takes the label from the summary and the body from inside', () => {
    const [q1, q2] = file.cards;
    expect(q1).toMatchObject({
      pattern: 'QD',
      difficulty: 'Medium',
      answerLabel: 'Answer',
      whereAsked: 'Swiggy',
    });
    expect(q1!.question).toBe('Explain the JS event loop and microtask queue.');
    expect(q1!.answerMd).toContain('The loop runs tasks.');
    expect(q1!.answerMd).toContain('const x = 1;');
    expect(q1!.answerMd).not.toContain('<details');
    expect(q1!.answerMd).not.toContain('<summary');
    expect(q2).toMatchObject({ answerLabel: 'Full answer' });
    expect(q2!.answerMd).toBe('Body two.');
  });

  it('counts both cards and raises no warnings', () => {
    expect(file.cards).toHaveLength(2);
    expect(file.warnings).toEqual([]);
  });
});

describe('synthetic: structured answer lists', () => {
  const text = [
    '**Q: Walk me through IAM policy evaluation. Who wins?**',
    '<details><summary>Answer</summary>',
    '',
    '- **30-sec answer:** Everything starts as an implicit deny.',
    '- **Deep dive:** The layers, in order.',
    '- **Likely follow-ups:**',
    '  - *"What is a permission boundary?"* — Delegation.',
    '  - *"Does an SCP grant permissions?"* — No.',
    '- **Trap / red flag:** Saying allow overrides deny.',
    '- **My hook:** Per-Lambda roles.',
    '',
    '</details>',
    '',
    '#### Q: Next with a tip',
    '**Interview tip:** Say the order out loud.',
    '**Why asked:** Tests depth.',
    'Plain body line.',
  ].join('\n');
  const file = parseFile('12-Company/x.md', text);
  it('extracts short answer, follow-ups, trap, and keeps the rest', () => {
    const c = file.cards[0]!;
    expect(c.shortAnswerMd).toBe('Everything starts as an implicit deny.');
    expect(c.followUps).toHaveLength(2);
    expect(c.followUps[0]).toContain('permission boundary');
    expect(c.trap).toBe('Saying allow overrides deny.');
    expect(c.answerMd).toContain('Deep dive');
    expect(c.answerMd).toContain('My hook');
    expect(c.answerMd).not.toContain('30-sec');
    expect(c.answerMd).not.toContain('Trap');
  });
  it('reads Interview tip and Why asked on a #### Q: card', () => {
    const c = file.cards[1]!;
    expect(c).toMatchObject({
      pattern: 'QH',
      tip: 'Say the order out loud.',
      whyAsked: 'Tests depth.',
    });
    expect(c.answerMd).toBe('Plain body line.');
  });
  it('marks private folders', () => {
    expect(file.isPrivate).toBe(true);
    expect(file.cards.length).toBe(2);
  });
});

describe('synthetic: short-version answer paragraph', () => {
  it('stores the first A (Short version) paragraph as short answer', () => {
    const text = [
      '### Q1: Tell me about UTEC',
      '**A (Short version — use this first):** "UTEC is a platform."',
      '',
      '**A (Full):** The long story.',
    ].join('\n');
    const c = parseFile('10-Interview-Prep/x.md', text).cards[0]!;
    expect(c.shortAnswerMd).toBe('"UTEC is a platform."');
    expect(c.answerMd).toContain('The long story.');
  });
});

describe('synthetic: fences hide question lines', () => {
  it('ignores question-looking lines inside fences, list-item fences and quote fences', () => {
    const text = [
      '### Q1: Real question',
      'Answer text.',
      '```md',
      '### Q2: fake in fence',
      '```',
      '- item',
      '  ```',
      '  ### Q3: fake in list fence',
      '  ```',
      '> ```js',
      '> ### Q4: fake in quote fence',
      '> ```',
      '### Q5: Another real one',
      'More.',
    ].join('\n');
    const f = parseFile('01-JavaScript/x.md', text);
    expect(f.cards.map((c) => c.question)).toEqual(['Real question', 'Another real one']);
    expect(f.cards[0]!.answerMd).toContain('fake in list fence');
    expect(f.warnings).toEqual([]);
  });
});

describe('synthetic: block end rules', () => {
  it('H3 question survives an H4 but not an H2; next question ends it', () => {
    const text = [
      '### Q1: One',
      'a',
      '#### Approach',
      'b',
      '### Q2: Two',
      'c',
      '## Next section',
      'not part of Q2',
    ].join('\n');
    const [q1, q2] = parseFile('01-JavaScript/x.md', text).cards;
    expect(q1!.answerMd).toContain('Approach');
    expect(q1!.answerMd).toContain('b');
    expect(q1!.answerMd).not.toContain('Two');
    expect(q2!.answerMd).toBe('c');
  });

  it('bold-style question ends at a heading of level <= 4 but not at level 5', () => {
    const text = ['## S', '**Q: First?**', 'x', '##### Deep', 'y', '#### Sub', 'z'].join('\n');
    const c = parseFile('01-JavaScript/x.md', text).cards[0]!;
    expect(c.answerMd).toContain('Deep');
    expect(c.answerMd).toContain('y');
    expect(c.answerMd).not.toContain('Sub');
    expect(c.anchor).toBe('s');
  });
});

describe('synthetic: empty answers and warnings', () => {
  it('keeps a card with has_answer = 0 and warns', () => {
    const f = parseFile('01-JavaScript/x.md', '### Q1: Empty?\n\n### Q2: Also empty?\n');
    expect(f.cards).toHaveLength(2);
    expect(f.cards.every((c) => !c.hasAnswer)).toBe(true);
    expect(f.warnings.filter((w) => w.code === 'empty-answer')).toHaveLength(2);
  });

  it('warns about an unclosed fence and an unclosed details', () => {
    const f = parseFile(
      '01-JavaScript/x.md',
      '### Q1: A\n<details><summary>Answer</summary>\ntext\n```js\ncode\n',
    );
    const codes = f.warnings.map((w) => w.code);
    expect(codes).toContain('unclosed-fence');
    expect(codes).toContain('unclosed-details');
  });
});

describe('card ids', () => {
  it('survive line moves and differ across files', () => {
    const a = parseFile('01-JavaScript/a.md', '### Q1: What is a closure?\nx');
    const b = parseFile('01-JavaScript/a.md', '\n\n\n### Q9: what is   a CLOSURE?\ny');
    const c = parseFile('01-JavaScript/b.md', '### Q1: What is a closure?\nx');
    expect(a.cards[0]!.id).toBe(b.cards[0]!.id);
    expect(a.cards[0]!.id).not.toBe(c.cards[0]!.id);
  });

  it('stay unique when a file repeats a question', () => {
    const f = parseFile('01-JavaScript/a.md', '### Q1: Same?\nx\n### Q2: Same?\ny');
    expect(new Set(f.cards.map((c) => c.id)).size).toBe(2);
  });
});
