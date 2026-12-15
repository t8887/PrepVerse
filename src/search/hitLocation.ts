import type { SearchHit } from './searchService';

/** Returns the last segment of a heading path like "HTTP > REST > Authentication". */
export function lastHeading(headingPath: string): string {
  const parts = headingPath.split('>');
  return parts.at(-1)?.trim() ?? headingPath.trim();
}

/** Extracts Q-number from cardId (e.g. "file#q3" → 3). */
function extractQNum(cardId: string): number | null {
  const m = cardId.match(/#?[qQ](\d+)/);
  return m ? parseInt(m[1]!, 10) : null;
}

/**
 * Formats the MonoLabel string for a search hit per SPEC §8.5.
 * Pattern: `folder › basename › Q{n}|heading · line N`
 */
export function hitLocation(
  hit: Pick<SearchHit, 'path' | 'kind' | 'headingPath' | 'line' | 'cardId'>,
): string {
  const parts = hit.path.split('/');
  const folder = parts[0] ?? '';
  const basename = (parts.at(-1) ?? '').replace(/\.md$/, '');
  const linePart = `line ${hit.line}`;

  const qNum = hit.cardId ? extractQNum(hit.cardId) : null;
  const sub = qNum !== null
    ? `Q${qNum}`
    : hit.headingPath
      ? lastHeading(hit.headingPath)
      : null;

  if (sub) return `${folder} › ${basename} › ${sub} · ${linePart}`;
  return `${folder} › ${basename} · ${linePart}`;
}

/** Strips leading separator characters (·, |, whitespace) from table cell snippets. */
export function cleanTableSnippet(raw: string): string {
  return raw.replace(/^[\s·|]+/, '');
}
