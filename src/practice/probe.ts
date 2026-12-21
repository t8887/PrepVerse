import type { NoteForPrompt } from '../ai/retrieval';
import type { GenerateRequest } from '../ai/ExecuTorchGenerator';

// ─── probe question generation ────────────────────────────────────────────────

const PROBE_SYSTEM =
  'Write exactly one follow-up interview question that asks "why?" or "how?" about the topic below. ' +
  'Output only the question itself, no preamble, no numbering, no explanation.';

/** Prompt asking the generator to write a single follow-up why/how question. */
export function buildProbePrompt(answerMd: string): GenerateRequest {
  return {
    system: PROBE_SYSTEM,
    user: `Answer:\n${answerMd}`,
    temperature: 0.3,
    maxNewTokens: 60,
  };
}

// ─── follow-up summary ────────────────────────────────────────────────────────

const SUMMARY_SYSTEM =
  'You are PrepVerse, a study assistant. You answer only from the numbered notes provided.\n' +
  'Rules:\n' +
  '1. Use only facts stated in the notes. No outside knowledge.\n' +
  '2. End every sentence with the note number it came from, like [1].\n' +
  '3. For each question write "Q{n}: <concise answer>" or "Q{n}: NOT_IN_NOTES" if the notes do not cover it.\n' +
  '4. Answer all questions in order.';

/** Prompt to check which follow-up questions the given notes cover. */
export function buildSummaryPrompt(
  followUps: readonly string[],
  notes: NoteForPrompt[],
): GenerateRequest {
  const noteBlocks = notes
    .map((n) => `[${n.index}] ${n.label}\n${n.text}`)
    .join('\n\n');
  const qList = followUps.map((q, i) => `${i + 1}. ${q}`).join('\n');
  return {
    system: SUMMARY_SYSTEM,
    user: `Notes:\n${noteBlocks}\n\nQuestions:\n${qList}`,
    temperature: 0.2,
    maxNewTokens: 400,
  };
}

// ─── summary response parsing ─────────────────────────────────────────────────

/** One covered follow-up with the generator's answer text (may contain citation refs). */
export interface CoveredFollowUp {
  question: string;
  answer: string;
}

/** Parsed result of a summary generation call. */
export interface SummaryResult {
  /** Follow-ups the notes answer, with citation-annotated text. */
  covered: CoveredFollowUp[];
  /** Follow-ups not covered by the notes (sent to the gap list). */
  gaps: string[];
}

/**
 * Parses the generator's Q-formatted summary into covered/gap lists.
 * Expects "Q1: answer" or "Q1: NOT_IN_NOTES" per question.
 */
export function parseSummaryResult(
  text: string,
  followUps: readonly string[],
): SummaryResult {
  const covered: CoveredFollowUp[] = [];
  const gaps: string[] = [];

  for (let i = 0; i < followUps.length; i++) {
    const qPrefix = `Q${i + 1}:`;
    const start = text.indexOf(qPrefix);
    if (start === -1) {
      gaps.push(followUps[i]);
      continue;
    }

    // Extract up to the next Qn: marker or end of text
    const nextQStart = text.indexOf(`Q${i + 2}:`, start + qPrefix.length);
    const section =
      nextQStart === -1 ? text.slice(start) : text.slice(start, nextQStart);
    const answer = section.slice(qPrefix.length).trim();

    if (!answer || answer.startsWith('NOT_IN_NOTES')) {
      gaps.push(followUps[i]);
    } else {
      covered.push({ question: followUps[i], answer });
    }
  }

  return { covered, gaps };
}
