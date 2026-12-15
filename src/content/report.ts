import { scanFences } from './lines';
import type { ParsedFile, QPattern } from './types';

/** Per-file numbers in the parse report. */
export interface FileReport {
  path: string;
  cards: number;
  withoutAnswer: number;
  chunks: number;
  warnings: number;
}

/** Totals and problem lists over a set of parsed files. */
export interface ParseReport {
  totals: {
    files: number;
    cards: number;
    byPattern: Record<QPattern, number>;
    withoutAnswer: number;
    chunks: number;
    warnings: number;
    warningsByCode: Record<string, number>;
  };
  perFile: FileReport[];
  /** Files with Q-like lines outside code that produced no cards. */
  qLikeButNoCards: string[];
}

const Q_LIKE =
  /^\s*(?:#{2,4}\s*Q\d*[a-z]?\s*[:.)—–-]|#{2,4}\s*[A-Z]\d{1,2}\s*[·:—–-]|\*\*Q\d*[a-z]?\s*[:.)])/;

/** Counts lines that look like a question marker outside fences (for the "no cards" check). */
export function countQLikeLines(text: string): number {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const scan = scanFences(lines);
  let n = 0;
  lines.forEach((l, i) => {
    if (!scan.inFence[i] && Q_LIKE.test(l)) n++;
  });
  return n;
}

/** Summarises parsed files; `qLike` maps path to its `countQLikeLines` value. */
export function buildReport(
  files: readonly ParsedFile[],
  qLike: Record<string, number> = {},
): ParseReport {
  const byPattern: Record<QPattern, number> = { QH: 0, QD: 0, LN: 0, QB: 0, HQ: 0 };
  const warningsByCode: Record<string, number> = {};
  const perFile: FileReport[] = [];
  const qLikeButNoCards: string[] = [];
  let cards = 0;
  let withoutAnswer = 0;
  let chunks = 0;
  let warnings = 0;
  for (const f of files) {
    const noAns = f.cards.filter((c) => !c.hasAnswer).length;
    for (const c of f.cards) byPattern[c.pattern]++;
    for (const w of f.warnings) warningsByCode[w.code] = (warningsByCode[w.code] ?? 0) + 1;
    cards += f.cards.length;
    withoutAnswer += noAns;
    chunks += f.chunks.length;
    warnings += f.warnings.length;
    perFile.push({
      path: f.path,
      cards: f.cards.length,
      withoutAnswer: noAns,
      chunks: f.chunks.length,
      warnings: f.warnings.length,
    });
    if (f.cards.length === 0 && (qLike[f.path] ?? 0) > 0) qLikeButNoCards.push(f.path);
  }
  return {
    totals: {
      files: files.length,
      cards,
      byPattern,
      withoutAnswer,
      chunks,
      warnings,
      warningsByCode,
    },
    perFile,
    qLikeButNoCards,
  };
}
