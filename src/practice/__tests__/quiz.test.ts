import { buildQuizPrompt, parseQuizResponse } from '../quiz';

const VALID_RESPONSE = JSON.stringify({
  questions: [
    { q: 'What is a closure?', options: ['A', 'B', 'C', 'D'], answer: 0, why: 'Closures capture scope [1].' },
    { q: 'When does a closure form?', options: ['W', 'X', 'Y', 'Z'], answer: 2, why: 'At function definition [1].' },
    { q: 'What do closures enable?', options: ['P', 'Q', 'R', 'S'], answer: 1, why: 'Private state [1].' },
  ],
});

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

  it('system prompt asks for JSON output only', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.system.toLowerCase()).toContain('json');
  });

  it('system prompt describes the expected schema fields', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.system).toContain('"q"');
    expect(req.system).toContain('"options"');
    expect(req.system).toContain('"answer"');
    expect(req.system).toContain('"why"');
  });

  it('allows enough tokens for 3 questions', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.maxNewTokens).toBeGreaterThanOrEqual(400);
  });

  it('uses low temperature for deterministic JSON', () => {
    const req = buildQuizPrompt('some text', 'some label');
    expect(req.temperature).toBeLessThanOrEqual(0.3);
  });
});

// ─── parseQuizResponse ────────────────────────────────────────────────────────

describe('parseQuizResponse', () => {
  it('parses a valid JSON response', () => {
    const result = parseQuizResponse(VALID_RESPONSE);
    expect(result).not.toBeNull();
    expect(result?.questions).toHaveLength(3);
  });

  it('returns null for empty string', () => {
    expect(parseQuizResponse('')).toBeNull();
  });

  it('returns null for plain text (no JSON)', () => {
    expect(parseQuizResponse('Here are some questions about closures.')).toBeNull();
  });

  it('returns null when questions array is missing', () => {
    expect(parseQuizResponse(JSON.stringify({ foo: [] }))).toBeNull();
  });

  it('returns null when a question has fewer than 4 options', () => {
    const bad = { questions: [{ q: 'Q', options: ['A', 'B', 'C'], answer: 0, why: 'w' }] };
    expect(parseQuizResponse(JSON.stringify(bad))).toBeNull();
  });

  it('returns null when answer index is out of range', () => {
    const bad = { questions: [{ q: 'Q', options: ['A', 'B', 'C', 'D'], answer: 5, why: 'w' }] };
    expect(parseQuizResponse(JSON.stringify(bad))).toBeNull();
  });

  it('returns null when questions array is empty', () => {
    expect(parseQuizResponse(JSON.stringify({ questions: [] }))).toBeNull();
  });

  it('extracts JSON from markdown code fence', () => {
    const fenced = `\`\`\`json\n${VALID_RESPONSE}\n\`\`\``;
    const result = parseQuizResponse(fenced);
    expect(result).not.toBeNull();
    expect(result?.questions).toHaveLength(3);
  });

  it('extracts JSON when prefixed with preamble text', () => {
    const prefixed = `Here are your questions:\n${VALID_RESPONSE}`;
    const result = parseQuizResponse(prefixed);
    expect(result).not.toBeNull();
  });

  it('validates question fields correctly', () => {
    const result = parseQuizResponse(VALID_RESPONSE);
    const q = result?.questions[0];
    expect(q?.q).toBe('What is a closure?');
    expect(q?.options).toHaveLength(4);
    expect(q?.answer).toBe(0);
    expect(q?.why).toContain('[1]');
  });

  it('returns null when any required field is missing', () => {
    const bad = { questions: [{ q: 'Q', options: ['A', 'B', 'C', 'D'] }] };
    expect(parseQuizResponse(JSON.stringify(bad))).toBeNull();
  });
});
