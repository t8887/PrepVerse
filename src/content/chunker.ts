import { countWords, firstWords } from '../utils/text';
import type { LineScan } from './lines';
import { isTableSeparator, plainText, tableCells, inlinePlain } from './plain';
import type { Card, Chunk, Section } from './types';

/** A question block's extent: `[start, end)` 0-based, `last` is the last non-blank line. */
export interface BlockRange {
  start: number;
  end: number;
  last: number;
  card: Card;
}

type UnitKind = 'para' | 'fence' | 'table' | 'details';
interface Unit {
  kind: UnitKind;
  start: number;
  end: number; // inclusive
  words: number;
  lines: string[];
  lang?: string;
  rows?: number;
}

const MIN_WORDS = 80;
const MAX_WORDS = 220;
const CODE_LINES = 40;
const TABLE_ROWS = 4;

function isTableLine(l: string): boolean {
  return l.trimStart().startsWith('|');
}

/** Builds qa, text, code and table chunks for a file (SPEC §7.2-7.3). */
export function buildChunks(
  lines: readonly string[],
  scan: LineScan,
  sections: readonly Section[],
  blocks: readonly BlockRange[],
): Chunk[] {
  const n = lines.length;
  const chunks: Chunk[] = [];
  const blockAt = new Map<number, BlockRange>();
  for (const b of blocks) blockAt.set(b.start, b);
  const sectionStart = new Map<number, Section>();
  for (const s of sections) sectionStart.set(s.startLine - 1, s);

  let curSection: Section | null = null;
  let units: Unit[] = [];

  const pathOf = (): { headingPath: string; anchor: string } =>
    curSection
      ? { headingPath: curSection.headingPath, anchor: curSection.anchor }
      : { headingPath: '', anchor: '' };

  const textChunk = (us: Unit[]): Chunk => {
    const { headingPath, anchor } = pathOf();
    const text = us
      .map((u) => plainText(u.lines))
      .filter(Boolean)
      .join('\n');
    return {
      kind: 'text',
      headingPath,
      anchor,
      startLine: us[0]!.start + 1,
      endLine: us[us.length - 1]!.end + 1,
      text,
      embedText: (headingPath ? headingPath + '\n' : '') + firstWords(text, 170),
    };
  };

  const flush = (): void => {
    if (units.length === 0) return;
    let cur: Unit[] = [];
    let curWords = 0;
    const emit = (): void => {
      if (cur.length === 0) return;
      const c = textChunk(cur);
      const prev = chunks[chunks.length - 1];
      if (
        curWords < MIN_WORDS &&
        prev &&
        prev.kind === 'text' &&
        prev.headingPath === c.headingPath &&
        countWords(prev.text) + curWords <= MAX_WORDS
      ) {
        prev.text += '\n' + c.text;
        prev.endLine = c.endLine;
        prev.embedText =
          (prev.headingPath ? prev.headingPath + '\n' : '') + firstWords(prev.text, 170);
      } else chunks.push(c);
      cur = [];
      curWords = 0;
    };
    const { headingPath, anchor } = pathOf();
    for (const u of units) {
      if (u.kind === 'fence' && u.lines.length > CODE_LINES) {
        emit();
        const text = plainText(u.lines);
        chunks.push({
          kind: 'code',
          headingPath,
          anchor,
          startLine: u.start + 1,
          endLine: u.end + 1,
          text,
          embedText: `${headingPath}\n${u.lang || 'plain'} code: ${firstWords(text, 120)}`,
        });
        continue;
      }
      if (u.kind === 'table' && (u.rows ?? 0) >= TABLE_ROWS) {
        emit();
        const text = plainText(u.lines);
        const header = inlinePlain(tableCells(u.lines[0]!).join(' '));
        chunks.push({
          kind: 'table',
          headingPath,
          anchor,
          startLine: u.start + 1,
          endLine: u.end + 1,
          text,
          embedText: `${headingPath}\nTable: ${header} ${firstWords(text, 120)}`,
        });
        continue;
      }
      if (cur.length > 0 && curWords >= MIN_WORDS && curWords + u.words > MAX_WORDS) emit();
      cur.push(u);
      curWords += u.words;
    }
    emit();
    units = [];
  };

  const stopAt = (i: number): boolean => blockAt.has(i) || sectionStart.has(i);

  let i = 0;
  while (i < n) {
    const block = blockAt.get(i);
    if (block) {
      flush();
      const s = sectionStart.get(i);
      if (s) curSection = s;
      const c = block.card;
      const body = plainText([...lines.slice(block.start + 1, block.last + 1)]);
      const answerPlain = plainText((c.shortAnswerMd ?? c.answerMd).split('\n'));
      const q = inlinePlain(c.question);
      chunks.push({
        kind: 'qa',
        headingPath: curSection?.headingPath ?? '',
        anchor: c.anchor,
        startLine: block.start + 1,
        endLine: block.last + 1,
        text: [
          q,
          c.shortAnswerMd ? plainText(c.shortAnswerMd.split('\n')) : '',
          plainText(c.answerMd.split('\n')) || body,
        ]
          .filter(Boolean)
          .join('\n'),
        embedText: `Q: ${q}\nA: ${firstWords(answerPlain, 150)}`,
        cardId: c.id,
      });
      i = block.end;
      continue;
    }
    const sec = sectionStart.get(i);
    if (sec) {
      flush();
      curSection = sec;
      i++;
      continue;
    }
    const line = lines[i]!;
    if (!scan.inFence[i] && line.trim() === '') {
      i++;
      continue;
    }

    if (scan.inFence[i]) {
      const f = scan.fences[scan.fenceAt[i]!]!;
      const end = Math.min(f.end, n - 1);
      units.push({
        kind: 'fence',
        start: i,
        end,
        lines: lines.slice(i, end + 1),
        words: countWords(plainText(lines.slice(i, end + 1))),
        lang: f.lang,
      });
      i = end + 1;
      continue;
    }

    if (/<details\b/i.test(line)) {
      let depth = 0;
      let j = i;
      for (; j < n; j++) {
        if (j > i && stopAt(j)) break;
        if (!scan.inFence[j]) {
          depth += (lines[j]!.match(/<details\b/gi) ?? []).length;
          depth -= (lines[j]!.match(/<\/details>/gi) ?? []).length;
          if (depth <= 0) break;
        }
      }
      const end = Math.min(j, n - 1);
      units.push({
        kind: 'details',
        start: i,
        end,
        lines: lines.slice(i, end + 1),
        words: countWords(plainText(lines.slice(i, end + 1))),
      });
      i = end + 1;
      continue;
    }

    if (isTableLine(line)) {
      let j = i;
      while (j + 1 < n && !scan.inFence[j + 1] && isTableLine(lines[j + 1]!) && !stopAt(j + 1)) j++;
      const tl = lines.slice(i, j + 1);
      units.push({
        kind: 'table',
        start: i,
        end: j,
        lines: tl,
        words: countWords(plainText(tl)),
        rows: tl.filter((l) => !isTableSeparator(l)).length,
      });
      i = j + 1;
      continue;
    }

    let j = i;
    while (
      j + 1 < n &&
      !scan.inFence[j + 1] &&
      lines[j + 1]!.trim() !== '' &&
      !isTableLine(lines[j + 1]!) &&
      !/<details\b/i.test(lines[j + 1]!) &&
      !stopAt(j + 1)
    )
      j++;
    const pl = lines.slice(i, j + 1);
    units.push({ kind: 'para', start: i, end: j, lines: pl, words: countWords(plainText(pl)) });
    i = j + 1;
  }
  flush();
  return chunks.filter((c) => c.text.trim() !== '');
}
