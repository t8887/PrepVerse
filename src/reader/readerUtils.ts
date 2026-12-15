import type { ToWeb } from '../render/bridge';

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** The note path from an Expo Router catch-all param (`string | string[]`). */
export function pathFromParams(p: string | string[] | undefined): string {
  const parts = Array.isArray(p) ? p : p === undefined ? [] : [p];
  return parts
    .flatMap((x) => x.split('/'))
    .filter(Boolean)
    .map(safeDecode)
    .join('/');
}

/** A positive whole number from a route param, or undefined. */
export function numberParam(v: string | string[] | undefined): number | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === undefined || !/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n > 0 ? n : undefined;
}

/** Search terms to highlight from the `q` param: lower-case words of 2+ letters, at most 8. */
export function termsFromQuery(q: string | string[] | undefined): string[] {
  const s = Array.isArray(q) ? q.join(' ') : (q ?? '');
  const seen = new Set<string>();
  for (const raw of s.split(/\s+/)) {
    const t = raw.replace(/^["'`([{<]+|["'`)\]}>,.;:!?]+$/g, '').toLowerCase();
    if (t.length >= 2) seen.add(t);
  }
  return [...seen].slice(0, 8);
}

/** The reveal message for a navigation (`anchor`, `line`, `q` params), or null if none applies. */
export function buildRevealMessage(p: {
  anchor?: string | string[];
  line?: string | string[];
  q?: string | string[];
}): Extract<ToWeb, { type: 'reveal' }> | null {
  const anchor = Array.isArray(p.anchor) ? p.anchor[0] : p.anchor;
  const line = numberParam(p.line);
  if (!anchor && line === undefined) return null;
  return {
    type: 'reveal',
    ...(anchor ? { anchor } : {}),
    ...(line !== undefined ? { line } : {}),
    terms: termsFromQuery(p.q),
  };
}

/** One row of the Contents sheet. */
export interface ContentsItem {
  text: string;
  anchor: string;
  indent: number;
}

/** Headings H1-H4 with a title and an anchor, indented by level. */
export function contentsItems(
  headings: readonly { level: number; text: string; anchor: string }[],
): ContentsItem[] {
  return headings
    .filter((h) => h.level <= 4 && h.text !== '' && h.anchor !== '')
    .map((h) => ({ text: h.text, anchor: h.anchor, indent: h.level - 1 }));
}

/** Decides when reading progress is worth saving: at most once a second, only on change. */
export class ProgressSaver {
  private lastSavedAt = -Infinity;
  private saved: { pct: number; anchor: string } | null = null;
  private latest: { pct: number; anchor: string } | null = null;

  /** Records a position; returns it when it should be saved now. */
  consider(pct: number, anchor: string, nowMs: number): { pct: number; anchor: string } | null {
    this.latest = { pct, anchor };
    const changed =
      !this.saved || this.saved.anchor !== anchor || Math.abs(this.saved.pct - pct) >= 1;
    if (!changed || nowMs - this.lastSavedAt < 1000) return null;
    this.lastSavedAt = nowMs;
    this.saved = this.latest;
    return this.latest;
  }

  /** The newest position if it was not saved yet (call when leaving the note). */
  flush(): { pct: number; anchor: string } | null {
    if (!this.latest) return null;
    const l = this.latest;
    if (this.saved && this.saved.pct === l.pct && this.saved.anchor === l.anchor) return null;
    this.saved = l;
    return l;
  }
}
