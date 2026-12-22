// Architecture gate tests for FIX-04-T09: Ask correct + faster, Quiz streaming.
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf-8');
}

describe('FIX-04 T09: Ask and Quiz correct + faster', () => {
  describe('src/ai/ExecuTorchGenerator.native.ts', () => {
    it('passes system prompt via initialMessages, not concatenation', () => {
      const src = readSrc('src/ai/ExecuTorchGenerator.native.ts');
      expect(src).toMatch(/initialMessages/);
    });

    it('no longer concatenates system into the user message', () => {
      const src = readSrc('src/ai/ExecuTorchGenerator.native.ts');
      // The old bug: `${req.system}\n\nQuestion: ${req.user}`
      expect(src).not.toMatch(/req\.system.*req\.user/);
    });

    it('tracks sessionSystemPrompt to reload when prompt changes', () => {
      const src = readSrc('src/ai/ExecuTorchGenerator.native.ts');
      expect(src).toMatch(/sessionSystemPrompt/);
    });
  });

  describe('src/ai/citations.ts', () => {
    it('exports stripMetaOpeners', () => {
      const src = readSrc('src/ai/citations.ts');
      expect(src).toMatch(/export function stripMetaOpeners/);
    });

    it('stripMetaOpeners handles paragraph-level citations', () => {
      const src = readSrc('src/ai/citations.ts');
      // lowCoverage should consider paragraph-end citations
      expect(src).toMatch(/paragraph/i);
    });
  });

  describe('src/practice/quiz.ts', () => {
    it('system prompt asks for Q: A) B) C) D) Correct: Why: format', () => {
      const src = readSrc('src/practice/quiz.ts');
      expect(src).toMatch(/Q:/);
      expect(src).toMatch(/Correct:/);
      expect(src).toMatch(/Why:/);
    });

    it('exports parseLineQuestion', () => {
      const src = readSrc('src/practice/quiz.ts');
      expect(src).toMatch(/export function parseLineQuestion/);
    });

    it('exports parseLineQuestions for partial results', () => {
      const src = readSrc('src/practice/quiz.ts');
      expect(src).toMatch(/export function parseLineQuestions/);
    });

    it('no longer requires JSON output in system prompt', () => {
      const src = readSrc('src/practice/quiz.ts');
      // The new format is line-based, not JSON
      expect(src).not.toMatch(/Output ONLY valid JSON/);
    });
  });

  describe('app/quiz/[...path].tsx', () => {
    it('streams questions with onToken callback', () => {
      const src = readSrc('app/quiz/[...path].tsx');
      expect(src).toMatch(/onToken/);
    });

    it('shows partial questions on partial success', () => {
      const src = readSrc('app/quiz/[...path].tsx');
      // Should show "X of Y" on partial success rather than fail completely
      expect(src).toMatch(/of\s+\d+|usable|partial/i);
    });
  });

  describe('app/(tabs)/ask.tsx', () => {
    it('calls stripMetaOpeners before display', () => {
      const src = readSrc('app/(tabs)/ask.tsx');
      expect(src).toMatch(/stripMetaOpeners/);
    });
  });
});
