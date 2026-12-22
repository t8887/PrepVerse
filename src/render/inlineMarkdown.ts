/** Part of an inline-markdown parse: a styled text run within a paragraph. */
export type InlinePart =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string };

/** A block-level element in a markdown answer. */
export type Block =
  | { type: 'paragraph'; parts: InlinePart[] }
  | { type: 'list'; items: InlinePart[][] }
  | { type: 'codeblock'; text: string };

/**
 * Parse inline markdown markers (bold, italic, inline code) in a single-line text string.
 * Handles: **bold**, _italic_ / *italic*, `code`.
 */
export function parseInlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let i = 0;
  let buf = '';

  while (i < text.length) {
    // Bold: **...** or __...__
    if (
      (text[i] === '*' && text[i + 1] === '*') ||
      (text[i] === '_' && text[i + 1] === '_')
    ) {
      const marker = text.slice(i, i + 2);
      const end = text.indexOf(marker, i + 2);
      if (end !== -1) {
        if (buf) { parts.push({ type: 'text', text: buf }); buf = ''; }
        parts.push({ type: 'bold', text: text.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    // Inline code: `...`
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end !== -1) {
        if (buf) { parts.push({ type: 'text', text: buf }); buf = ''; }
        parts.push({ type: 'code', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    // Italic: *...* (single) or _..._ (single, only when not part of a word boundary)
    if (text[i] === '*' || text[i] === '_') {
      const marker = text[i]!;
      const end = text.indexOf(marker, i + 1);
      if (end !== -1 && end > i + 1) {
        if (buf) { parts.push({ type: 'text', text: buf }); buf = ''; }
        parts.push({ type: 'italic', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    buf += text[i];
    i++;
  }
  if (buf) parts.push({ type: 'text', text: buf });
  return parts;
}

/**
 * Parse a markdown answer string into blocks (paragraphs, lists, code blocks).
 * Pure function: no React Native imports.
 */
export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  const rawLines = md.split('\n');
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let listItems: InlinePart[][] = [];
  let paragraphLines: string[] = [];

  function flushList() {
    if (listItems.length > 0) {
      blocks.push({ type: 'list', items: listItems });
      listItems = [];
    }
  }

  function flushParagraph() {
    const joined = paragraphLines.join(' ').trim();
    if (joined) blocks.push({ type: 'paragraph', parts: parseInlineParts(joined) });
    paragraphLines = [];
  }

  for (const rawLine of rawLines) {
    const line = rawLine.trimEnd();

    // Code fence
    if (line.startsWith('```')) {
      if (inCodeBlock) {
        blocks.push({ type: 'codeblock', text: codeLines.join('\n') });
        codeLines = [];
        inCodeBlock = false;
      } else {
        flushParagraph();
        flushList();
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    // Blank line â†’ flush current paragraph/list
    if (line === '') {
      flushParagraph();
      flushList();
      continue;
    }

    // List item (-, *, or 1.)
    const listMatch = /^[-*]\s+(.+)$/.exec(line) ?? /^\d+\.\s+(.+)$/.exec(line);
    if (listMatch) {
      flushParagraph();
      listItems.push(parseInlineParts(listMatch[1]!));
      continue;
    }

    // Strip block-quote prefix
    const stripped = line.replace(/^>\s*/, '');
    // Strip heading markers (treat as paragraph)
    const noHeading = stripped.replace(/^#{1,4}\s+/, '');
    paragraphLines.push(noHeading);
  }

  flushParagraph();
  flushList();
  if (inCodeBlock && codeLines.length > 0) {
    blocks.push({ type: 'codeblock', text: codeLines.join('\n') });
  }

  return blocks;
}

/**
 * Returns true when an answer looks like a pointer reference:
 * fewer than 20 words and matches "see Â§â€¦", "see above", "see section",
 * or is a markdown link pointing to an anchor in the same file.
 */
export function isPointerAnswer(text: string): boolean {
  const words = text.trim().split(/\s+/);
  if (words.length >= 20) return false;
  return (
    /see\s+Â§/i.test(text) ||
    /see\s+above/i.test(text) ||
    /see\s+section/i.test(text) ||
    /see\s+answer\s+above/i.test(text) ||
    /^\[.+\]\(#.+\)$/.test(text.trim())
  );
}

