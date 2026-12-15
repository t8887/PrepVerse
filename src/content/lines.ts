/** A fenced code block, 0-based inclusive line indexes. */
export interface Fence {
  start: number;
  end: number;
  lang: string;
  /** True when the opening line sits inside a blockquote (`> ```js`). */
  quoted: boolean;
  closed: boolean;
}

/** Result of one pass over a file's lines to find fences. */
export interface LineScan {
  /** `inFence[i]` is true for the opening line, content and closing line of every fence. */
  inFence: boolean[];
  /** Index into `fences` for lines inside a fence, else -1. */
  fenceAt: number[];
  fences: Fence[];
}

const QUOTE_PREFIX = /^(?:\s*>)+\s?/;
const OPEN = /^\s*(`{3,}|~{3,})(.*)$/;

/** Removes leading blockquote markers (`> > `). */
export function stripQuote(line: string): string {
  return line.replace(QUOTE_PREFIX, '');
}

/** Finds every fenced code block, including fences inside list items and blockquotes. */
export function scanFences(lines: readonly string[]): LineScan {
  const n = lines.length;
  const inFence = new Array<boolean>(n).fill(false);
  const fenceAt = new Array<number>(n).fill(-1);
  const fences: Fence[] = [];
  let open: { char: string; len: number; fence: Fence } | null = null;

  for (let i = 0; i < n; i++) {
    const raw = lines[i]!;
    const stripped = stripQuote(raw);
    if (open === null) {
      const m = OPEN.exec(stripped);
      if (m && !(m[1]![0] === '`' && m[2]!.includes('`'))) {
        const fence: Fence = {
          start: i,
          end: n - 1,
          lang: m[2]!.trim().split(/\s+/)[0] ?? '',
          quoted: stripped !== raw,
          closed: false,
        };
        fences.push(fence);
        open = { char: m[1]![0]!, len: m[1]!.length, fence };
        inFence[i] = true;
        fenceAt[i] = fences.length - 1;
      }
    } else {
      inFence[i] = true;
      fenceAt[i] = fences.length - 1;
      const m = /^\s*(`{3,}|~{3,})\s*$/.exec(stripped);
      if (m && m[1]![0] === open.char && m[1]!.length >= open.len) {
        open.fence.end = i;
        open.fence.closed = true;
        open = null;
      }
    }
  }
  return { inFence, fenceAt, fences };
}
