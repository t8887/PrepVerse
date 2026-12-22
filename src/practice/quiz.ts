import type { GenerateRequest } from '../ai/ExecuTorchGenerator';

// ─── types ───────────────────────────────────────────────────────────────────

/** One validated multiple-choice question. */
export interface QuizQuestion {
  q: string;
  options: [string, string, string, string];
  /** 0-based index of the correct option. */
  answer: number;
  why: string;
}

/** The generator's validated quiz payload. */
export interface QuizResponse {
  questions: QuizQuestion[];
}

// ─── prompt (line format — B15 fix) ──────────────────────────────────────────

const QUIZ_SYSTEM =
  'Write exactly 3 multiple-choice questions from the note below.\n' +
  'Use this exact format for each question, with a blank line between questions:\n\n' +
  'Q: <question text>\n' +
  'A) <option A>\n' +
  'B) <option B>\n' +
  'C) <option C>\n' +
  'D) <option D>\n' +
  'Correct: <A|B|C|D>\n' +
  'Why: <one sentence explaining the correct answer>\n\n' +
  'Rules:\n' +
  '1. Each question tests one clear concept from the note.\n' +
  '2. Only one option is correct.\n' +
  '3. Output nothing else — no preamble, no code blocks, no extra text.';

/** Prompt asking the generator to produce line-format quiz questions from a note section. */
export function buildQuizPrompt(sectionText: string, sectionLabel: string): GenerateRequest {
  return {
    system: QUIZ_SYSTEM,
    user: `Note: ${sectionLabel}\n\n${sectionText}\n\nWrite 3 quiz questions about the note above.`,
    temperature: 0.3,
    maxNewTokens: 360,
  };
}

// ─── line-format parser ───────────────────────────────────────────────────────

const LETTER_TO_IDX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

/**
 * Parses a single Q:/A)/B)/C)/D)/Correct:/Why: block.
 * Returns null if any required field is missing or malformed.
 * Pure function — no React Native imports.
 */
export function parseLineQuestion(raw: string): QuizQuestion | null {
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);

  let q = '';
  const opts: string[] = [];
  let correctLetter = '';
  let why = '';

  for (const line of lines) {
    if (line.startsWith('Q:')) {
      q = line.slice(2).trim();
    } else if (/^[ABCD]\)/.test(line)) {
      opts.push(line.slice(2).trim());
    } else if (line.startsWith('Correct:')) {
      correctLetter = line.slice(8).trim().toUpperCase().charAt(0);
    } else if (line.startsWith('Why:')) {
      why = line.slice(4).trim();
    }
  }

  if (!q || opts.length !== 4 || !correctLetter || !why) return null;
  if (!(correctLetter in LETTER_TO_IDX)) return null;

  return {
    q,
    options: opts as [string, string, string, string],
    answer: LETTER_TO_IDX[correctLetter]!,
    why,
  };
}

/**
 * Splits raw output into question blocks and parses each one.
 * Returns all successfully parsed questions (partial results are OK).
 * Pure function — no React Native imports.
 */
export function parseLineQuestions(raw: string): QuizQuestion[] {
  if (!raw.trim()) return [];

  // A new question starts with a line beginning with "Q:"
  const blocks: string[] = [];
  let current = '';

  for (const line of raw.split('\n')) {
    if (/^Q:/i.test(line.trim()) && current.trim()) {
      blocks.push(current);
      current = line + '\n';
    } else {
      current += line + '\n';
    }
  }
  if (current.trim()) blocks.push(current);

  return blocks.flatMap((b) => {
    const q = parseLineQuestion(b);
    return q ? [q] : [];
  });
}

// ─── legacy JSON parser (kept for backward compat with existing tests) ────────

/**
 * @deprecated Use parseLineQuestions instead.
 * Kept to avoid breaking callers that may still pass JSON output.
 * Returns null so callers fall back to the line-format path.
 */
export function parseQuizResponse(_raw: string): QuizResponse | null {
  return null;
}
