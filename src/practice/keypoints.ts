/** Key point extracted from a card's answer markdown per SPEC §12. */
export interface KeyPoint {
  /** Human-readable text of the key point. */
  text: string;
  /** Source category. */
  kind: 'bold' | 'list-lead' | 'short-answer' | 'keyword-flow';
  /** Content words to match against a transcript. */
  keywords: readonly string[];
}

/** Common English stop words excluded from keyword sets. */
const STOP = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall',
  'should', 'may', 'might', 'must', 'can', 'could', 'to', 'of', 'in',
  'on', 'at', 'by', 'for', 'with', 'and', 'or', 'but', 'not', 'it',
  'its', 'this', 'that', 'these', 'those', 'from', 'into', 'than', 'as',
  'so', 'if', 'when', 'what', 'which', 'then', 'up', 'out', 'all',
]);

/** Splits text into content keywords (lowercase, min 3 chars, no stop words). */
function toKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 '-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOP.has(w));
}

/** Removes duplicates by normalised text. */
function dedup(points: KeyPoint[]): KeyPoint[] {
  const seen = new Set<string>();
  return points.filter(p => {
    const key = p.text.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Strips markdown inline marks from text. */
function stripMarks(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1');
}

/**
 * Extracts key points from a card's answer markdown per SPEC §12:
 * bold phrases, list-item lead phrases, 30-sec-answer sentences, keyword-flow items.
 */
export function extractKeyPoints(
  answerMd: string,
  shortAnswerMd?: string | null,
): KeyPoint[] {
  const points: KeyPoint[] = [];

  // 1. Bold phrases: **text** or __text__
  const boldRe = /\*\*([^*\n]{2,})\*\*|__([^_\n]{2,})__/g;
  let m: RegExpExecArray | null;
  while ((m = boldRe.exec(answerMd)) !== null) {
    const text = (m[1] ?? m[2]).trim();
    if (text.length >= 3) {
      points.push({ text, kind: 'bold', keywords: toKeywords(text) });
    }
  }

  // 2. List-item lead phrases (cut at first , . : ; — after ≥3 chars, max 60)
  for (const line of answerMd.split('\n')) {
    const listMatch = /^[-*+]\s+(.+)/.exec(line) ?? /^\d+\.\s+(.+)/.exec(line);
    if (!listMatch) continue;
    let text = stripMarks(listMatch[1]);
    const cut = text.search(/[,.:;—]/);
    if (cut >= 3 && cut <= 60) text = text.slice(0, cut);
    text = text.trim();
    if (text.length >= 5) {
      points.push({ text, kind: 'list-lead', keywords: toKeywords(text) });
    }
  }

  // 3. 30-sec-answer sentences (from shortAnswerMd)
  if (shortAnswerMd) {
    const clean = stripMarks(shortAnswerMd);
    // Split on sentence-ending punctuation followed by whitespace
    const sentences = clean.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length >= 10);
    for (const text of sentences) {
      points.push({ text, kind: 'short-answer', keywords: toKeywords(text) });
    }
  }

  // 4. Keyword-flow items: lines containing → or -> or ⟶
  for (const line of answerMd.split('\n')) {
    if (!/→|->|⟶/.test(line)) continue;
    const text = stripMarks(line.replace(/^[-*+\d.]\s*/, '')).trim();
    if (text.length >= 5) {
      points.push({ text, kind: 'keyword-flow', keywords: toKeywords(text) });
    }
  }

  return dedup(points);
}
