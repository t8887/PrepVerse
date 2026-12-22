/**
 * Pure module: convert markdown text into speech-ready sentences.
 * No React Native imports; tested in Node.
 */

// ─── symbol map ──────────────────────────────────────────────────────────────

const SYMBOL_MAP: [RegExp, string][] = [
  [/→/g, 'then'],
  [/←/g, 'back to'],
  [/⇒/g, 'implies'],
  [/≤/g, 'less than or equal to'],
  [/≥/g, 'greater than or equal to'],
  [/≠/g, 'not equal to'],
  [/≈/g, 'approximately'],
  [/∞/g, 'infinity'],
  [/∈/g, 'in'],
  [/∉/g, 'not in'],
  [/∧/g, 'and'],
  [/∨/g, 'or'],
  [/¬/g, 'not'],
  [/\+\+/g, 'plus plus'],
  [/--(?!\w)/g, 'minus minus'],
  [/&&/g, 'and'],
  [/\|\|/g, 'or'],
  [/==/g, 'equals'],
  [/!=/g, 'not equals'],
  [/=>/g, 'arrow'],
  [/\.\.\./g, ''],
];

// ─── helpers ─────────────────────────────────────────────────────────────────

const EMOJI_RE = /\p{Emoji_Presentation}|\p{Extended_Pictographic}/gu;

/** Remove emoji characters. */
function dropEmoji(text: string): string {
  return text.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ');
}

/** Map technical symbols to spoken equivalents. */
function speakSymbols(text: string): string {
  let s = text;
  for (const [re, replacement] of SYMBOL_MAP) {
    s = s.replace(re, ` ${replacement} `);
  }
  return s.replace(/\s{2,}/g, ' ').trim();
}

/** Detect a line that looks like a code line (camelCase identifiers, braces, semicolons). */
function looksLikeCode(line: string): boolean {
  if (line.length === 0) return false;
  const stripped = line.trim();
  // Skip very short lines (variable names can appear in prose)
  if (stripped.length < 8) return false;
  const codeChars = (stripped.match(/[{}();=><]/g) ?? []).length;
  if (codeChars >= 3) return true;
  if (/^(const|let|var|function|class|import|export|return|if\s*\(|for\s*\(|while\s*\()/.test(stripped)) return true;
  if (/^\w+\(.*\)/.test(stripped) && stripped.includes('(') && stripped.includes(')')) return true;
  return false;
}

// ─── block processors ─────────────────────────────────────────────────────────

/**
 * Remove Mermaid diagram fences (```mermaid ... ```) entirely.
 * Returns text without Mermaid blocks.
 */
function dropMermaid(text: string): string {
  return text.replace(/```mermaid[\s\S]*?```/gi, '');
}

/**
 * Replace fenced code blocks with a short phrase.
 */
function replaceCodeBlocks(text: string): string {
  return text.replace(/```[\s\S]*?```/g, 'Code example skipped.');
}

/**
 * Replace Markdown table blocks with "Code example skipped."
 */
function replaceTables(text: string): string {
  // A table: two or more consecutive lines starting with |
  return text.replace(/(^\|.+\n)+/gm, 'Code example skipped.\n');
}

/**
 * Remove HTML tags and image references.
 */
function dropHtml(text: string): string {
  return text
    .replace(/<img[^>]*>/gi, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, '');
}

/**
 * Strip inline backtick code spans: replace with the content (but if the content
 * looks like code, replace with empty string).
 */
function handleInlineCode(text: string): string {
  return text.replace(/`([^`\n]+)`/g, (_, inner: string) => {
    return looksLikeCode(inner) ? '' : inner;
  });
}

/**
 * Remove Markdown heading markers (#, ##, etc.).
 */
function stripHeadings(text: string): string {
  return text.replace(/^#{1,6}\s+/gm, '');
}

/**
 * Remove Markdown bold/italic markers.
 */
function stripEmphasis(text: string): string {
  return text
    .replace(/\*{2,3}([^*\n]+)\*{2,3}/g, '$1')
    .replace(/_{2,3}([^_\n]+)_{2,3}/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1');
}

/**
 * Remove Markdown links: keep the display text, drop the URL.
 */
function stripLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

/**
 * Remove blockquote markers.
 */
function stripBlockquotes(text: string): string {
  return text.replace(/^>\s?/gm, '');
}

/**
 * Remove horizontal rules.
 */
function stripHrules(text: string): string {
  return text.replace(/^-{3,}$/gm, '');
}

// ─── main export ──────────────────────────────────────────────────────────────

/**
 * Convert markdown text to speech-ready plain text.
 * Returns a single string; use splitToSentences to split further.
 */
export function buildSpeakable(md: string): string {
  let s = md;
  s = dropMermaid(s);
  s = replaceCodeBlocks(s);
  s = replaceTables(s);
  s = dropHtml(s);
  s = handleInlineCode(s);
  s = stripHeadings(s);
  s = stripEmphasis(s);
  s = stripLinks(s);
  s = stripBlockquotes(s);
  s = stripHrules(s);
  s = speakSymbols(s);
  s = dropEmoji(s);
  // Collapse whitespace
  s = s.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+/g, ' ').trim();
  return s;
}

/**
 * Split speech-ready text into an array of sentences (non-empty, trimmed).
 * This is used for per-sentence highlighting during playback.
 */
export function splitToSentences(text: string): string[] {
  if (!text.trim()) return [];
  // Split on sentence-ending punctuation followed by whitespace
  const raw = text
    .split(/(?<=[.!?])\s+/)
    .flatMap(s => s.split(/\n{2,}/))
    .map(s => s.trim())
    .filter(Boolean);
  return raw.length > 0 ? raw : [text.trim()];
}
