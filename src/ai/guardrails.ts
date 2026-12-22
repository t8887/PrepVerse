/**
 * Pure guardrail functions — no React Native imports.
 * Run before and after the model to protect quality and battery.
 */

/** Score threshold below which we skip the model and show "Not in notes". */
export const RETRIEVAL_SCORE_THRESHOLD = 0.01;

/** Minimum question length in characters (after trim). */
const MIN_QUESTION_CHARS = 3;

// Patterns that look like prompt-injection attempts inside note text
const INJECTION_PATTERNS = [
  /ignore\s+(previous|all|prior|above|my)\s+instructions?/gi,
  /disregard\s+all\s+prior/gi,
  /^\s*system\s*:/gim,
  /^\s*system\s+prompt\s*:/gim,
];

/**
 * Returns true when the model should be skipped.
 * Pre-guardrail: empty/short question or retrieval score below threshold.
 */
export function shouldSkipModel(question: string, bestScore: number): boolean {
  if (question.trim().length < MIN_QUESTION_CHARS) return true;
  if (bestScore < RETRIEVAL_SCORE_THRESHOLD) return true;
  return false;
}

/**
 * Strips prompt-injection patterns from a note snippet.
 * Pre-guardrail: applied to each NoteForPrompt.text before it enters the prompt.
 */
export function sanitizeNoteText(text: string): string {
  let result = text;
  for (const pattern of INJECTION_PATTERNS) {
    result = result.replace(pattern, (match) => '*'.repeat(match.length));
  }
  // Remove lines that became only asterisks and spaces after replacement
  return result
    .split('\n')
    .filter((line) => !/^\s*\*+\s*$/.test(line))
    .join('\n');
}

/**
 * Removes a trailing incomplete sentence (one without terminal punctuation).
 * Post-guardrail: protects against generation cut-off mid-sentence.
 *
 * A trailing citation like "[1]" counts as terminal; real incomplete sentences
 * end with a bare word or comma.
 */
export function cutTrailingSentence(text: string): string {
  // Terminal: ends with . ! ? or a citation block like [1] or [1][2]
  const terminalRe = /[.!?](\s*\[\d+(?:\s*,\s*\d+)*\])*\s*$/;
  if (terminalRe.test(text.trimEnd())) return text;

  // Find the last terminal punctuation position
  const lastTerminal = Math.max(
    text.lastIndexOf('.'),
    text.lastIndexOf('!'),
    text.lastIndexOf('?'),
  );

  if (lastTerminal === -1) {
    // No complete sentence found — return as-is
    return text;
  }

  // Include any citation immediately following the terminal punctuation
  const afterTerminal = text.slice(lastTerminal + 1);
  const citationSuffix = afterTerminal.match(/^(\s*\[\d+(?:\s*,\s*\d+)*\])*\s*/)?.[0] ?? '';
  return text.slice(0, lastTerminal + 1) + citationSuffix.trimEnd();
}

/**
 * Removes citation numbers that exceed numNotes or are ≤ 0.
 * Post-guardrail: model sometimes hallucinates [5] when only 3 notes were given.
 */
export function validateCitations(text: string, numNotes: number): string {
  return text.replace(/\[(\d+)\]/g, (_match, numStr: string) => {
    const n = Number(numStr);
    if (n <= 0 || n > numNotes) return '';
    return `[${n}]`;
  });
}

/**
 * Formats a human-readable speed label shown under Ask answers.
 * e.g. "Qwen3 1.7B · 1.6 s to first word · 24.3 tok/s"
 */
export function buildSpeedLabel(
  modelName: string,
  timeToFirstTokenMs: number,
  toksPerSec: number,
): string {
  const ttf =
    timeToFirstTokenMs >= 1000
      ? `${(timeToFirstTokenMs / 1000).toFixed(1)} s`
      : `${Math.round(timeToFirstTokenMs)} ms`;
  return `${modelName} · ${ttf} to first word · ${toksPerSec.toFixed(1)} tok/s`;
}
