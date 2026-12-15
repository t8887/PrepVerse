/** Start-of-highlight marker emitted by SQLite's snippet() function (char(2)). */
const START = '\u0002';
/** End-of-highlight marker emitted by SQLite's snippet() function (char(3)). */
const END = '\u0003';

/** One segment of a search snippet. */
export interface SnippetPart {
  text: string;
  highlight: boolean;
}

/**
 * Splits a raw FTS5 snippet (with \u0002/\u0003 markers) into highlighted and plain parts.
 * Empty parts are omitted. The Search screen renders highlighted parts as accent-tinted spans.
 */
export function parseSnippet(raw: string): SnippetPart[] {
  const parts: SnippetPart[] = [];
  const segments = raw.split(START);

  if (segments[0]) parts.push({ text: segments[0], highlight: false });

  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i]!;
    const endIdx = seg.indexOf(END);
    if (endIdx === -1) {
      // Malformed — no END marker; treat the whole segment as highlighted
      if (seg) parts.push({ text: seg, highlight: true });
    } else {
      if (endIdx > 0) parts.push({ text: seg.slice(0, endIdx), highlight: true });
      const tail = seg.slice(endIdx + 1);
      if (tail) parts.push({ text: tail, highlight: false });
    }
  }

  return parts;
}
