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
 * A paragraph-level citation at the end of a paragraph covers all its sentences.
 */
export function lowCoverage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const paragraphs = trimmed.split(/\n\n+/).filter(Boolean);
  let totalSentences = 0;
  let citedSentences = 0;

  for (const para of paragraphs) {
    // Attach trailing citations to their preceding sentence so they don't
    // become standalone fragments: "Three. [1]" → "Three.[1]"
    const normalized = para.replace(/([.!?])\s+(\[\d+(?:\s*,\s*\d+)*\])/g, '$1$2');
    const sents = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);
    totalSentences += sents.length;
    citedSentences += sents.filter((s) => CITATION_TEST_RE.test(s)).length;
  }

  if (totalSentences === 0) return false;
  return citedSentences / totalSentences < 0.5;
}

// Patterns for openers that restate the question ("The question asks..."): strip whole first sentence.
const QUESTION_RESTATE_RE =
  /^the question (asks|is asking|requires|wants)[^.!?]*[.!?]\s*/i;

// Patterns for source-attribution openers ("Based on the notes, ..."): strip up to first comma.
const SOURCE_ATTR_RE =
  /^(based on|according to|from|looking at)\s+(the|your|my|these)\s+(provided |given )?notes?[^,]*,\s*/i;

// Pattern for "The notes say/state/indicate/show..." openers: strip up to comma.
const NOTES_SAY_RE =
  /^the\s+(provided |given )?notes?\s+(say|state|indicate|mention|show|tell us)[^,]*,\s*/i;

/**
 * Strips a meta opener from the beginning of an answer, then trims.
 * Returns the original text if no opener is found.
 * Pure function — no React Native imports.
 */
export function stripMetaOpeners(text: string): string {
  for (const re of [QUESTION_RESTATE_RE, SOURCE_ATTR_RE, NOTES_SAY_RE]) {
    const stripped = text.replace(re, '').replace(/^[,.:;\s]+/, '').trim();
    if (stripped && stripped !== text) {
      return stripped;
    }
  }
  return text;
}
