import type { ChunkKind } from '../content/types';

/** A row returned by one of the FTS5 SQL lists (keyword or trigram). */
export interface RawHit {
  id: number;
  path: string;
  title: string;
  kind: ChunkKind;
  heading_path: string;
  anchor: string;
  start_line: number;
  card_id: string | null;
  is_meta: number;
  /** bm25() value — negative, lower = better rank within the list. */
  score: number;
  snip: string;
}

/** A chunk after RRF merging and boost application. */
export interface RankedHit {
  id: number;
  path: string;
  title: string;
  kind: ChunkKind;
  headingPath: string;
  anchor: string;
  line: number;
  cardId?: string;
  snippet: string;
  /** Final score after RRF and boosts — higher is better. */
  score: number;
}

/**
 * Merges one or more ranked lists with Reciprocal Rank Fusion and applies boosts.
 * Returns all unique hits sorted by final score descending.
 *
 * RRF formula: score = Σ 1 / (60 + rank), where rank is 1-indexed.
 * Boosts (§8.3): qa ×1.25 · all terms in heading_path ×1.15 · meta ×0.6.
 */
export function rrfRank(lists: RawHit[][], terms: string[]): RankedHit[] {
  const rrfScores = new Map<number, number>();
  const hitMap = new Map<number, RawHit>();

  for (const list of lists) {
    for (let i = 0; i < list.length; i++) {
      const hit = list[i]!;
      const rank = i + 1; // 1-indexed
      rrfScores.set(hit.id, (rrfScores.get(hit.id) ?? 0) + 1 / (60 + rank));
      if (!hitMap.has(hit.id)) hitMap.set(hit.id, hit);
    }
  }

  const termsLower = terms.map((t) => t.toLowerCase());

  const result: RankedHit[] = [];
  for (const [id, base] of rrfScores) {
    const hit = hitMap.get(id)!;
    let score = base;

    if (hit.kind === 'qa') score *= 1.25;

    if (termsLower.length > 0) {
      const hp = hit.heading_path.toLowerCase();
      if (termsLower.every((t) => hp.includes(t))) score *= 1.15;
    }

    if (hit.is_meta === 1) score *= 0.6;

    result.push({
      id,
      path: hit.path,
      title: hit.title,
      kind: hit.kind,
      headingPath: hit.heading_path,
      anchor: hit.anchor,
      line: hit.start_line,
      cardId: hit.card_id ?? undefined,
      snippet: hit.snip,
      score,
    });
  }

  result.sort((a, b) => b.score - a.score);
  return result;
}
