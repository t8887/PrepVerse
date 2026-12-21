import { buildProbePrompt, buildSummaryPrompt, parseSummaryResult } from '../probe';
import type { NoteForPrompt } from '../../ai/retrieval';

// ─── buildProbePrompt ─────────────────────────────────────────────────────────

describe('buildProbePrompt', () => {
  it('includes the answer text in the user field', () => {
    const req = buildProbePrompt('Use memoization to cache results.');
    expect(req.user).toContain('Use memoization to cache results.');
  });

  it('system prompt asks for a single question', () => {
    const req = buildProbePrompt('some answer');
    expect(req.system.toLowerCase()).toContain('question');
  });

  it('uses low temperature for determinism', () => {
    const req = buildProbePrompt('some answer');
    expect(req.temperature).toBeGreaterThanOrEqual(0);
    expect(req.temperature).toBeLessThanOrEqual(0.5);
  });

  it('limits tokens to keep output short', () => {
    const req = buildProbePrompt('some answer');
    expect(req.maxNewTokens).toBeLessThanOrEqual(80);
  });
});

// ─── buildSummaryPrompt ───────────────────────────────────────────────────────

describe('buildSummaryPrompt', () => {
  const notes: NoteForPrompt[] = [
    { index: 1, label: 'JS › closures', path: '01-JS/closures.md', anchor: '', line: 0, text: 'A closure captures its lexical scope.' },
  ];

  it('includes note text and label', () => {
    const req = buildSummaryPrompt(['Why closures matter?'], notes);
    expect(req.user).toContain('closure');
    expect(req.user).toContain('[1]');
  });

  it('numbers each follow-up question', () => {
    const req = buildSummaryPrompt(['Q A', 'Q B', 'Q C'], notes);
    expect(req.user).toContain('1.');
    expect(req.user).toContain('2.');
    expect(req.user).toContain('3.');
  });

  it('system contains citation and NOT_IN_NOTES rules', () => {
    const req = buildSummaryPrompt(['Why?'], notes);
    expect(req.system).toContain('[1]');
    expect(req.system).toContain('NOT_IN_NOTES');
  });

  it('handles multiple notes', () => {
    const twoNotes: NoteForPrompt[] = [
      ...notes,
      { index: 2, label: 'TS › generics', path: '02-TS/generics.md', anchor: '', line: 0, text: 'Generics add type parameters.' },
    ];
    const req = buildSummaryPrompt(['Why generics?'], twoNotes);
    expect(req.user).toContain('[2]');
  });

  it('handles empty follow-ups list gracefully', () => {
    const req = buildSummaryPrompt([], notes);
    expect(req.user).toBeTruthy();
  });
});

// ─── parseSummaryResult ───────────────────────────────────────────────────────

describe('parseSummaryResult', () => {
  it('marks answered questions as covered', () => {
    const text = 'Q1: Closures capture scope [1]. They enable private state.';
    const result = parseSummaryResult(text, ['Why closures matter?']);
    expect(result.covered).toHaveLength(1);
    expect(result.gaps).toHaveLength(0);
    expect(result.covered[0].question).toBe('Why closures matter?');
  });

  it('marks NOT_IN_NOTES as a gap', () => {
    const text = 'Q1: NOT_IN_NOTES';
    const result = parseSummaryResult(text, ['Why use Rust?']);
    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0]).toBe('Why use Rust?');
    expect(result.covered).toHaveLength(0);
  });

  it('handles multiple follow-ups with mixed results', () => {
    const text = 'Q1: Closures capture scope [1].\nQ2: NOT_IN_NOTES\nQ3: Async allows concurrency [1].';
    const fups = ['Why closures?', 'Why Rust?', 'Why async?'];
    const result = parseSummaryResult(text, fups);
    expect(result.covered).toHaveLength(2);
    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0]).toBe('Why Rust?');
  });

  it('treats missing Q marker as a gap', () => {
    const text = 'Some unrelated text without markers.';
    const result = parseSummaryResult(text, ['Why closures?']);
    expect(result.gaps).toHaveLength(1);
  });

  it('returns all as gaps when text is empty', () => {
    const result = parseSummaryResult('', ['Q A', 'Q B']);
    expect(result.gaps).toHaveLength(2);
    expect(result.covered).toHaveLength(0);
  });

  it('extracts answer text into covered item', () => {
    const text = 'Q1: They enable data hiding [1].';
    const result = parseSummaryResult(text, ['Why closures?']);
    expect(result.covered[0].answer).toContain('They enable data hiding');
  });
});
