import { buildQuizPrompt, parseLineQuestion, parseLineQuestions } from '../quiz';

const VALID_LINE_BLOCK = `Q: What is a closure?
A) A function that runs immediately
B) A function that captures outer scope variables
C) A loop control statement
D) A type of promise
Correct: B
Why: Closures capture the lexical environment at the time of function definition [1].`;

const VALID_LINE_RESPONSE = `Q: What is a closure?
A) A function that runs immediately
B) A function that captures outer scope variables
C) A loop control statement
D) A type of promise
Correct: B
Why: Closures capture the lexical environment at the time of function definition [1].

Q: When does a closure form?
A) At function call
B) At module load
C) At function definition
D) At garbage collection
Correct: C
Why: The closure is created when the function is defined, not when it is called [1].

Q: What do closures enable?
A) Private state
B) Faster execution
C) Multiple inheritance
D) Lazy evaluation
Correct: A
Why: Closures allow data privacy by encapsulating variables in an outer function scope [1].`;

// ─── buildQuizPrompt ──────────────────────────────────────────────────────────

describe('buildQuizPrompt', () => {
  it('includes the section text in the user field', () => {
    const req = buildQuizPrompt('Closures capture lexical scope.', 'JS › closures');
    expect(req.user).toContain('Closures capture lexical scope.');
  });

  it('includes the section label in the user field', () => {
    const req = buildQuizPrompt('some text', 'JS › closures');
    expect(req.user).toContain('JS › closures');
  });

  it('system prompt asks for Q: A) B) C) D) Correct: Why: format', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.system).toContain('Q:');
    expect(req.system).toContain('Correct:');
    expect(req.system).toContain('Why:');
  });

  it('system prompt does not ask for JSON', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.system.toLowerCase()).not.toContain('json');
  });

  it('allows enough tokens for 3 questions', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.maxNewTokens).toBeGreaterThanOrEqual(360);
  });
});

// ─── parseLineQuestion ────────────────────────────────────────────────────────

describe('parseLineQuestion', () => {
  it('parses a valid line-format question', () => {
    const result = parseLineQuestion(VALID_LINE_BLOCK);
    expect(result).not.toBeNull();
    expect(result?.q).toBe('What is a closure?');
    expect(result?.options).toHaveLength(4);
    expect(result?.answer).toBe(1); // B = index 1
    expect(result?.why).toContain('definition');
  });

  it('maps A→0, B→1, C→2, D→3', () => {
    const a = parseLineQuestion(VALID_LINE_BLOCK.replace('Correct: B', 'Correct: A'));
    expect(a?.answer).toBe(0);
    const c = parseLineQuestion(VALID_LINE_BLOCK.replace('Correct: B', 'Correct: C'));
    expect(c?.answer).toBe(2);
    const d = parseLineQuestion(VALID_LINE_BLOCK.replace('Correct: B', 'Correct: D'));
    expect(d?.answer).toBe(3);
  });

  it('returns null when Q: is missing', () => {
    const noQ = VALID_LINE_BLOCK.replace('Q: What is a closure?', '');
    expect(parseLineQuestion(noQ)).toBeNull();
  });

  it('returns null when fewer than 4 options', () => {
    const noD = VALID_LINE_BLOCK.replace('D) A type of promise\n', '');
    expect(parseLineQuestion(noD)).toBeNull();
  });

  it('returns null when Correct: is missing', () => {
    const noCorrect = VALID_LINE_BLOCK.replace('Correct: B', '');
    expect(parseLineQuestion(noCorrect)).toBeNull();
  });

  it('returns null when Why: is missing', () => {
    const noWhy = VALID_LINE_BLOCK.replace(/Why:.*/, '');
    expect(parseLineQuestion(noWhy)).toBeNull();
  });

  it('handles extra whitespace around fields', () => {
    const padded = VALID_LINE_BLOCK.replace('Q:', 'Q: ').replace('Correct: B', 'Correct:  B ');
    expect(parseLineQuestion(padded)).not.toBeNull();
  });
});

// ─── parseLineQuestions ───────────────────────────────────────────────────────

describe('parseLineQuestions', () => {
  it('parses 3 questions from a full response', () => {
    const result = parseLineQuestions(VALID_LINE_RESPONSE);
    expect(result).toHaveLength(3);
  });

  it('returns partial results when only 1 of 3 is complete', () => {
    // Only the first question block is complete; the rest is garbage
    const partial = VALID_LINE_BLOCK + '\n\nQ: Incomplete question\nA) only one option';
    const result = parseLineQuestions(partial);
    expect(result).toHaveLength(1);
  });

  it('returns empty array for garbage output', () => {
    expect(parseLineQuestions('Here are some questions about closures.')).toHaveLength(0);
  });

  it('returns empty array for empty string', () => {
    expect(parseLineQuestions('')).toHaveLength(0);
  });

  it('each parsed question has options array of length 4', () => {
    const result = parseLineQuestions(VALID_LINE_RESPONSE);
    for (const q of result) {
      expect(q.options).toHaveLength(4);
    }
  });

  it('handles model output with preamble before first Q:', () => {
    const withPreamble = `Sure, here are 3 questions:\n\n${VALID_LINE_RESPONSE}`;
    const result = parseLineQuestions(withPreamble);
    expect(result).toHaveLength(3);
  });
});
