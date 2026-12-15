import { sha1Hex } from '../utils/hash';
import { headingPlainText } from './slug';

/** Lower-cases, strips markdown, the `Q1`/`F1` prefix and the difficulty tag, collapses spaces. */
export function normalizeQuestion(question: string): string {
  return headingPlainText(question)
    .toLowerCase()
    .replace(/\s*`?(easy|medium|hard|very hard|tricky)`?\s*$/i, '')
    .replace(/^q\d*[a-z]?\s*[:.)—–-]\s*/, '')
    .replace(/^[a-z]\d{1,2}\s*[·:—–-]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Stable 16-hex card id from the file path and question; `occurrence` separates repeats. */
export function cardId(path: string, question: string, occurrence = 0): string {
  const base = `${path}\n${normalizeQuestion(question)}`;
  return sha1Hex(occurrence > 0 ? `${base}\n#${occurrence + 1}` : base).slice(0, 16);
}
