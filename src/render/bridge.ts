import { z } from 'zod';

/** Messages the app sends into the note page (SPEC §9.3). */
export type ToWeb =
  | { type: 'setTheme'; scheme: 'dark' | 'light'; vars: Record<string, string> }
  | { type: 'reveal'; anchor?: string; line?: number; terms: string[] }
  | { type: 'scrollToAnchor'; anchor: string }
  | { type: 'find'; query: string }
  | { type: 'findStep'; dir: 1 | -1 }
  | { type: 'findClear' }
  | { type: 'applyHighlights'; items: { id: number; anchor: string; quote: string }[] };

const MAX_MESSAGE_BYTES = 1_000_000;

// A repo-relative note path: no leading slash, backslash or `..`, and it must end in .md.
const notePath = z
  .string()
  .min(4)
  .max(512)
  .refine(
    (p) =>
      p.endsWith('.md') && !p.startsWith('/') && !p.includes('\\') && !p.split('/').includes('..'),
  );

const fromWebSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ready'),
    headings: z.array(
      z.object({
        level: z.number().int().min(1).max(6),
        text: z.string().max(500),
        anchor: z.string().max(500),
      }),
    ),
  }),
  z.object({ type: z.literal('openNote'), path: notePath, anchor: z.string().max(500).optional() }),
  z.object({ type: z.literal('openExternal'), url: z.string().max(2048) }),
  z.object({
    type: z.literal('progress'),
    pct: z.number().min(0).max(100),
    anchor: z.string().max(500),
  }),
  z.object({
    type: z.literal('findResult'),
    count: z.number().int().min(0),
    index: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('selection'),
    anchor: z.string().max(500),
    line: z.number().int().min(1),
    quote: z.string().max(5000),
  }),
]);

/** Messages the note page sends to the app, validated. */
export type FromWeb = z.infer<typeof fromWebSchema>;

/** Parses and validates a JSON string from the page; returns null for anything unexpected. */
export function parseFromWeb(raw: string): FromWeb | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = fromWebSchema.safeParse(value);
  return r.success ? r.data : null;
}

/** True for http(s) and mailto URLs, the only kinds the app opens outside itself. */
export function isAllowedExternalUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(url);
}

/**
 * The script to inject into the page for `msg`. The message travels as a JSON string inside a
 * JS string literal, so nothing in it can break out into code.
 */
export function encodeToWeb(msg: ToWeb): string {
  // U+2028 and U+2029 are line terminators; escape them so the literal stays on one line.
  const literal = JSON.stringify(JSON.stringify(msg))
    .split(String.fromCharCode(0x2028))
    .join('\\u2028')
    .split(String.fromCharCode(0x2029))
    .join('\\u2029');
  return `window.__pvReceive(${literal});true;`;
}
