import type { NoteForPrompt } from './retrieval';
import type { GenerateRequest } from './ExecuTorchGenerator';

const SYSTEM_PROMPT =
  'You are PrepVerse, a study assistant. You answer only from the numbered notes provided.\n' +
  'Rules:\n' +
  '1. Use only facts stated in the notes. No outside knowledge.\n' +
  '2. End every sentence with the note numbers it came from, like [1] or [2][3].\n' +
  '3. If the notes do not answer the question, reply with exactly: NOT_IN_NOTES\n' +
  '4. Answer in at most 120 words unless the user asks for more detail.\n' +
  '5. Write so the answer can be said out loud in an interview.';

/**
 * Assembles the system + user sections and generation settings for one Ask turn.
 * Pure function — no React Native imports.
 */
export function buildPrompt(question: string, notes: NoteForPrompt[]): GenerateRequest {
  const sorted = [...notes].sort((a, b) => a.index - b.index);

  const noteBlocks = sorted
    .map((n) => `[${n.index}] ${n.label}\n${n.text}`)
    .join('\n\n');

  const user = `Notes:\n${noteBlocks}\n\nQuestion: ${question}`;

  return {
    system: SYSTEM_PROMPT,
    user,
    temperature: 0.2,
    maxNewTokens: 320,
  };
}
