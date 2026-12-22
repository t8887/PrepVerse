import { z } from 'zod';
import type { GenerateRequest } from '../ai/ExecuTorchGenerator';

// ─── schema ───────────────────────────────────────────────────────────────────

const QuizQuestionSchema = z.object({
  q: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  answer: z.number().int().min(0).max(3),
  why: z.string().min(1),
});

const QuizResponseSchema = z.object({
  questions: z.array(QuizQuestionSchema).min(1).max(10),
});

/** One validated multiple-choice question. */
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

/** The generator's validated quiz payload. */
export type QuizResponse = z.infer<typeof QuizResponseSchema>;

// ─── prompt ───────────────────────────────────────────────────────────────────

const QUIZ_SYSTEM =
  'Output ONLY valid JSON — no markdown, no preamble, no explanation.\n' +
  'Schema: { "questions": [{ "q": string, "options": [string, string, string, string], "answer": 0|1|2|3, "why": string }] }\n' +
  'Rules:\n' +
  '1. Write exactly 3 multiple-choice questions from the note below.\n' +
  '2. Each question tests one clear concept from the note.\n' +
  '3. "options" must have exactly 4 strings; only one is correct.\n' +
  '4. "answer" is the 0-based index of the correct option.\n' +
  '5. "why" explains the correct answer, ending with [1].\n' +
  '6. Begin your output with { and end with }.';

/** Prompt asking the generator to produce a JSON quiz from a note section. */
export function buildQuizPrompt(sectionText: string, sectionLabel: string): GenerateRequest {
  return {
    system: QUIZ_SYSTEM,
    user: `Notes:\n[1] ${sectionLabel}\n${sectionText}\n\nWrite 3 quiz questions about note [1].`,
    temperature: 0.2,
    maxNewTokens: 600,
  };
}

// ─── parsing and validation ───────────────────────────────────────────────────

/** Extracts the first JSON object from raw text (handles markdown code fences and preamble). */
function extractJson(raw: string): string | null {
  // Try the whole string first
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) return trimmed;

  // Strip markdown code fence
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch?.[1]) return fenceMatch[1].trim();

  // Find the first { and extract to the matching }
  const start = trimmed.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < trimmed.length; i++) {
    if (trimmed[i] === '{') depth++;
    else if (trimmed[i] === '}') {
      depth--;
      if (depth === 0) return trimmed.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Parses and validates a generator response as a quiz payload.
 * Returns null if the JSON is missing, malformed, or fails zod validation.
 * Never throws — per SPEC §12: never show unvalidated output.
 */
export function parseQuizResponse(raw: string): QuizResponse | null {
  if (!raw.trim()) return null;

  const json = extractJson(raw);
  if (!json) return null;

  try {
    const parsed: unknown = JSON.parse(json);
    const result = QuizResponseSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
