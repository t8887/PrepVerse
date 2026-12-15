/**
 * Characters stripped from the edges of each user token before it goes into an FTS5 MATCH
 * expression. This prevents every FTS5 syntax error (SPEC §8.1).
 */
const TRIM_CHARS = /^["*^:(){}[\]\\+\-~,.;!?<>/']+|["*^:(){}[\]\\+\-~,.;!?<>/']+$/g;

/** Result of parsing the user's input into an FTS5-safe query. */
export interface FtsQuery {
  /** AND form: tokens joined by space (implicit AND in FTS5). */
  and: string;
  /** OR form: tokens joined by " OR ". Retry when AND returns no rows. */
  or: string;
  /** Lowercased, trimmed tokens — used for heading-path boost in RRF. */
  terms: string[];
}

/**
 * Builds a safe FTS5 MATCH expression from arbitrary user input.
 * Returns null when the input is empty or all tokens trim to nothing.
 */
export function toFtsQuery(input: string): FtsQuery | null {
  const tokens = input
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(TRIM_CHARS, ''))
    .filter(Boolean);

  if (tokens.length === 0) return null;

  const quoted = tokens.map((t, i) => {
    const isLast = i === tokens.length - 1;
    return isLast && t.length >= 2 ? `"${t}"*` : `"${t}"`;
  });

  return {
    and: quoted.join(' '),
    or: quoted.join(' OR '),
    terms: tokens,
  };
}

/** True when the input looks like code (contains code-specific punctuation or camelCase). */
export function looksLikeCode(input: string): boolean {
  return /[.(_$<>=]/.test(input) || /[a-z][A-Z]/.test(input);
}

/**
 * Builds a trigram MATCH expression. Returns null for inputs shorter than 3 characters.
 * Internal double-quotes are doubled (SQL LIKE escaping).
 */
export function toTrigramQuery(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length < 3) return null;
  return `"${trimmed.replace(/"/g, '""')}"`;
}
