import { stripQuote } from './lines';

const FENCE_OPEN = /^\s*(`{3,}|~{3,})(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

/** True for a markdown table separator row such as `| --- | :-: |`. */
export function isTableSeparator(line: string): boolean {
  return line.includes('-') && line.includes('|') && TABLE_SEP.test(line);
}

/** Splits a table row into trimmed cells. */
export function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/** Strips inline markdown and HTML from one line, keeping code tokens and dropping URLs. */
export function inlinePlain(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]*\|)?([^\]#|]+)(#[^\]|]*)?\]\]/g, '$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, '$1')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/g, '')
    .replace(/<https?:[^>]*>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?=[^\w*]|$)/g, '$1$2')
    .replace(/(^|[^\w])_([^_\s][^_]*?)_(?=[^\w]|$)/g, '$1$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Converts markdown lines to plain search text (code verbatim, table cells joined with " · "). */
export function plainText(lines: readonly string[]): string {
  const out: string[] = [];
  let fence: { char: string; len: number } | null = null;
  for (const raw of lines) {
    const line = stripQuote(raw);
    if (fence) {
      const m = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
      if (m && m[1]![0] === fence.char && m[1]!.length >= fence.len) fence = null;
      else out.push(line.trimEnd());
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (open && !(open[1]![0] === '`' && open[2]!.includes('`'))) {
      fence = { char: open[1]![0]!, len: open[1]!.length };
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) continue;
    if (isTableSeparator(line)) continue;
    let text = line;
    if (/^\s*\|.*\|?\s*$/.test(line) && line.includes('|')) {
      text = tableCells(line).map(inlinePlain).join(' · ');
      if (text.replace(/[\s·]/g, '') !== '') out.push(text);
      continue;
    }
    text = text
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '');
    text = inlinePlain(text);
    if (text) out.push(text);
  }
  return out.join('\n');
}
