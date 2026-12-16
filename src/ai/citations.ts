/** One resolved citation reference within an answer. */
export interface ParsedCitation {
  /** 1-based note index as it appears in the prompt. */
  n: number;
}

// Matches [n], [n][m], or [n, m] — including spaces around commas.
// Global flag is needed for String.prototype.matchAll.
const CITATION_RE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

// Non-global version safe for repeated .test() calls across different strings.
const CITATION_TEST_RE = /\[\d+(?:\s*,\s*\d+)*\]/;

/**
 * Parses all citation references from an answer string.
 * Returns unique, in-range citations only (1 ≤ n ≤ numNotes).
 * Pure function — no React Native imports.
 */
export function parseCitations(text: string, numNotes: number): ParsedCitation[] {
  const seen = new Set<number>();
  const result: ParsedCitation[] = [];

  for (const match of text.matchAll(CITATION_RE)) {
    const nums = match[1].split(',').map((s) => parseInt(s.trim(), 10));
    for (const n of nums) {
      if (n >= 1 && n <= numNotes && !seen.has(n)) {
        seen.add(n);
        result.push({ n });
      }
    }
  }

  return result;
}

/**
 * Returns true when the answer text starts with NOT_IN_NOTES,
 * which is the model's signal that the notes do not answer the question.
 */
export function isNotInNotes(text: string): boolean {
  return text.trimStart().startsWith('NOT_IN_NOTES');
}

/**
 * Returns true when fewer than half of the sentences in the answer carry
 * a citation reference, indicating low source coverage.
 */
export function lowCoverage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  // Split on sentence-ending punctuation followed by whitespace or end of string.
  const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length === 0) return false;

  // Use the non-global regex to avoid lastIndex side-effects across filter iterations.
  const withCitation = sentences.filter((s) => CITATION_TEST_RE.test(s));

  return withCitation.length / sentences.length < 0.5;
}
