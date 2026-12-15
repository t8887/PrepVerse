import type { QPattern } from './types';

/** A question line recognised by one of the §3.4 patterns. */
export interface QuestionMatch {
  pattern: QPattern;
  /** Heading level 2-4; 0 for bold-style (`QB`) questions. */
  level: number;
  question: string;
  difficulty?: string;
  series?: string;
}

// Spec regexes, with one deliberate widening: an optional letter after the number (`Q1b:`).
const QH = /^(#{2,4})\s*Q(\d+[a-z]?)?\s*[:.)]\s*(.+)$/;
const QD = /^(#{2,4})\s*Q(\d+[a-z]?)\s*[—–-]\s*(.+)$/;
const LN = /^(#{2,4})\s*([A-Z])(\d{1,2})\s*[·:—–-]\s*(.+)$/;
const QB = /^\*\*Q(\d+[a-z]?)?\s*[:.)]\s*(.+?)\*\*\s*$/;
const HQ = /^(#{3,4})\s+(.+\?)\s*(`[^`]+`)?\s*$/;

const DIFFICULTY = /\s*`(Easy|Medium|Hard|Very Hard|Tricky)`\s*$/i;

function withDifficulty(
  pattern: QPattern,
  level: number,
  text: string,
  extra: Partial<QuestionMatch> = {},
): QuestionMatch {
  const m = DIFFICULTY.exec(text);
  const question = (m ? text.slice(0, m.index) : text).trim();
  return { pattern, level, question, ...(m ? { difficulty: m[1]! } : {}), ...extra };
}

/** Detects a question line (already outside any code fence); first matching pattern wins. */
export function detectQuestion(line: string): QuestionMatch | null {
  const t = line.trim();
  if (t.length < 4) return null;
  let m: RegExpExecArray | null;
  if ((m = QH.exec(t))) return withDifficulty('QH', m[1]!.length, m[3]!);
  if ((m = QD.exec(t))) return withDifficulty('QD', m[1]!.length, m[3]!);
  if ((m = LN.exec(t))) return withDifficulty('LN', m[1]!.length, m[4]!, { series: m[2]! });
  if ((m = QB.exec(t))) return withDifficulty('QB', 0, m[2]!);
  if ((m = HQ.exec(t))) {
    const tag = m[3] ? m[3].slice(1, -1) : undefined;
    return {
      pattern: 'HQ',
      level: m[1]!.length,
      question: m[2]!.trim(),
      ...(tag ? { difficulty: tag } : {}),
    };
  }
  return null;
}
