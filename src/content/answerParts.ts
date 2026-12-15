import type { LineScan } from './lines';

/** Parts pulled out of one question block (SPEC §3.5). */
export interface AnswerParts {
  answerMd: string;
  answerLabel?: string;
  shortAnswerMd?: string;
  whereAsked?: string;
  whyAsked?: string;
  tip?: string;
  followUps: string[];
  trap?: string;
  keywordFlow?: string;
  hasAnswer: boolean;
}

type Field = 'whereAsked' | 'whyAsked' | 'tip' | 'trap' | 'keywordFlow' | 'short' | 'followUp';

const FIELD_LABEL =
  /^\*\*(Where asked|Why asked|Interview tip|Trap(?:\s*\/\s*red flag)?|Keyword flow|30[- ]sec(?:ond)?s?[- ]answer|Likely follow-ups?|Follow-up traps to expect|Follow-ups?)\s*:?\s*\*\*\s*:?\s*(.*)$/i;
const ANSWER_LABEL_IN = /^\*\*(A|Answer|Expected Answer)(?:\s*\(([^)]*)\))?\s*:\s*\*\*\s*(.*)$/;
const ANSWER_LABEL_OUT = /^\*\*(A|Answer|Expected Answer)(?:\s*\(([^)]*)\))?\*\*\s*:\s*(.*)$/;
const ANSWER_LABEL_PLAIN = /^(A|Answer):\s+(.*)$/;
const PREFIX = /^((?:\s*>)*\s*(?:[-*+]\s+)?)(.*)$/;
const ITEM = /^(?:[-*+]|\d+[.)])\s+(.*)$/;

function fieldOf(label: string): Field {
  const l = label.toLowerCase();
  if (l.startsWith('where')) return 'whereAsked';
  if (l.startsWith('why')) return 'whyAsked';
  if (l.startsWith('interview')) return 'tip';
  if (l.startsWith('trap')) return 'trap';
  if (l.startsWith('keyword')) return 'keywordFlow';
  if (l.startsWith('30')) return 'short';
  return 'followUp';
}

function stripTags(s: string): string {
  return s.replace(/<[^>]*>/g, '');
}

function indentOf(line: string): { indent: number; rest: string } {
  const m = /^((?:\s*>)*)(\s*)(.*)$/.exec(line)!;
  return { indent: m[2]!.length, rest: m[3]! };
}

/** True when a line (after quote and bullet markers) starts a recognised label. */
function startsLabel(core: string): boolean {
  return (
    FIELD_LABEL.test(core) ||
    ANSWER_LABEL_IN.test(core) ||
    ANSWER_LABEL_OUT.test(core) ||
    ANSWER_LABEL_PLAIN.test(core)
  );
}

/**
 * Splits the body lines `[from, to)` of a question block into answer parts.
 * Labelled lines are consumed; everything else (minus `<details>` wrappers and the
 * answer label itself) becomes `answerMd`.
 */
export function extractParts(
  lines: readonly string[],
  scan: LineScan,
  from: number,
  to: number,
): AnswerParts {
  const consumed = new Set<number>();
  const out: string[] = [];
  const outQuoteStrip: boolean[] = [];
  const parts: AnswerParts = { answerMd: '', followUps: [], hasAnswer: false };

  const push = (line: string, strip: boolean): void => {
    out.push(line);
    outQuoteStrip.push(strip);
  };

  for (let i = from; i < to; i++) {
    if (consumed.has(i)) continue;
    let line = lines[i]!;
    if (scan.inFence[i]) {
      push(line, scan.fences[scan.fenceAt[i]!]!.quoted);
      continue;
    }

    // <details> / <summary> wrappers: keep the label, drop the tags, keep the body.
    if (/<\/?details\b|<summary\b|<\/summary>/i.test(line)) {
      let j = i;
      if (/<summary\b/i.test(line) && !/<\/summary>/i.test(line)) {
        while (j + 1 < to && !/<\/summary>/i.test(line)) {
          j++;
          line += ' ' + lines[j]!;
          consumed.add(j);
        }
      }
      const sm = /<summary\b[^>]*>([\s\S]*?)<\/summary>/i.exec(line);
      if (sm && parts.answerLabel === undefined) {
        const label = stripTags(sm[1]!).replace(/\s+/g, ' ').trim();
        if (label) parts.answerLabel = label;
      }
      line = line
        .replace(/<summary\b[^>]*>[\s\S]*?<\/summary>/gi, '')
        .replace(/<\/?details\b[^>]*>/gi, '');
      if (line.trim() === '') continue;
    }

    const pm = PREFIX.exec(line)!;
    const prefix = pm[1]!;
    const core = pm[2]!.trim();
    const prefixIndent = indentOf(line).indent + (/[-*+]\s+$/.test(prefix) ? 2 : 0);

    // Answer label
    let am = ANSWER_LABEL_IN.exec(core) ?? ANSWER_LABEL_OUT.exec(core);
    let qualifier: string | undefined;
    let remainder: string | undefined;
    if (am) {
      qualifier = am[2];
      remainder = am[3]!;
    } else if ((am = ANSWER_LABEL_PLAIN.exec(core))) {
      remainder = am[2]!;
    }
    if (remainder !== undefined) {
      if (qualifier && /short/i.test(qualifier)) {
        const para = [remainder];
        let j = i + 1;
        while (j < to && !scan.inFence[j] && lines[j]!.trim() !== '') {
          const nextCore = PREFIX.exec(lines[j]!)![2]!.trim();
          if (
            startsLabel(nextCore) ||
            /^#{1,6}\s/.test(nextCore) ||
            /<\/?details\b/i.test(nextCore)
          )
            break;
          para.push(nextCore);
          consumed.add(j);
          j++;
        }
        if (parts.shortAnswerMd === undefined) parts.shortAnswerMd = para.join(' ').trim();
        continue;
      }
      if (remainder.trim() !== '') push(prefix + remainder, true);
      continue;
    }

    // Field labels
    const fm = FIELD_LABEL.exec(core);
    if (fm) {
      const field = fieldOf(fm[1]!);
      const value = fm[2]!.trim();
      if (field === 'followUp') {
        if (value) {
          parts.followUps.push(value);
        } else {
          let base: number | null = null;
          let j = i + 1;
          const labelIsBullet = /[-*+]\s+$/.test(prefix);
          const items: string[] = [];
          while (j < to && !scan.inFence[j] && !consumed.has(j)) {
            const { indent, rest } = indentOf(lines[j]!);
            if (rest.trim() === '') {
              let k = j + 1;
              while (k < to && indentOf(lines[k]!).rest.trim() === '') k++;
              const nx = k < to ? indentOf(lines[k]!) : null;
              if (nx && ITEM.test(nx.rest) && !(labelIsBullet && nx.indent <= prefixIndent - 2)) {
                for (let b = j; b < k; b++) consumed.add(b);
                j = k;
                continue;
              }
              break;
            }
            const im = ITEM.exec(rest);
            if (im) {
              if (labelIsBullet && indent <= prefixIndent - 2) break;
              if (base === null) base = indent;
              if (indent <= base || items.length === 0) items.push(im[1]!.trim());
              else items[items.length - 1] += ' ' + im[1]!.trim();
              consumed.add(j);
            } else if (items.length > 0 && indent > (base ?? 0)) {
              items[items.length - 1] += ' ' + rest.trim();
              consumed.add(j);
            } else break;
            j++;
          }
          parts.followUps.push(...items);
        }
      } else if (field === 'short') {
        if (parts.shortAnswerMd === undefined && value) parts.shortAnswerMd = value;
      } else if (parts[field] === undefined && value) {
        parts[field] = value;
      }
      continue;
    }

    push(line, true);
  }

  // Strip one blockquote level where the answer was written as a quote.
  const cleaned = out.map((l, k) => (outQuoteStrip[k] ? l.replace(/^(\s*)>\s?/, '$1') : l));
  let s = 0;
  let e = cleaned.length;
  const blankOrRule = (l: string): boolean =>
    l.trim() === '' || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l);
  while (s < e && cleaned[s]!.trim() === '') s++;
  while (e > s && blankOrRule(cleaned[e - 1]!)) e--;
  parts.answerMd = cleaned.slice(s, e).join('\n');
  parts.hasAnswer = parts.answerMd.trim() !== '' || (parts.shortAnswerMd ?? '') !== '';
  return parts;
}
