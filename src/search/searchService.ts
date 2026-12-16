import type { ChunkKind } from '../content/types';
import type { Db } from '../db/Db';
import { log } from '../utils/log';
import { looksLikeCode, toFtsQuery, toTrigramQuery } from './query';
import { rrfRank, type RawHit, type RankedHit } from './rrf';

/** Filters applied to a search request. */
export interface SearchOptions {
  /** Include private chunks (default: true). */
  showPrivate?: boolean;
  /** Include meta chunks (default: false). */
  includeMeta?: boolean;
  /** Restrict to files whose path starts with this folder name. */
  folder?: string | null;
  /** Restrict to this chunk kind. */
  kind?: ChunkKind | null;
  /** Zero-based page number (default: 0). */
  page?: number;
  /** Add a vector (KNN) list to RRF when true (default: false). */
  byMeaning?: boolean;
  /** Pre-computed embedding of the query as a Uint8Array (float32 LE bytes). Required when byMeaning is true. */
  queryEmbedding?: Uint8Array;
}

/** One matching chunk within a file group. */
export interface SearchHit {
  chunkId: number;
  path: string;
  title: string;
  kind: ChunkKind;
  headingPath: string;
  anchor: string;
  line: number;
  /** Raw snippet with \u0002/\u0003 highlight markers. Use parseSnippet() to render. */
  snippet: string;
  cardId?: string;
  score: number;
}

/** Up to 3 hits from one file, with a count of additional matches. */
export interface FileGroup {
  path: string;
  title: string;
  hits: SearchHit[];
  /** Hits beyond the first 3 — shown as "+N more in this file". */
  moreCount: number;
}

/** Paged search result with timing. */
export interface SearchResult {
  groups: FileGroup[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  elapsedMs: number;
}

const PAGE_SIZE = 20;
const MAX_PER_FILE = 3;

interface NormOptions {
  showPrivate: boolean;
  includeMeta: boolean;
  folder: string | null;
  kind: ChunkKind | null;
  page: number;
  byMeaning: boolean;
  queryEmbedding: Uint8Array | undefined;
}

function normalize(o?: SearchOptions): NormOptions {
  return {
    showPrivate: o?.showPrivate ?? true,
    includeMeta: o?.includeMeta ?? false,
    folder: o?.folder ?? null,
    kind: o?.kind ?? null,
    page: o?.page ?? 0,
    byMeaning: o?.byMeaning ?? false,
    queryEmbedding: o?.queryEmbedding,
  };
}

function emptyResult(page: number, start: number): SearchResult {
  return { groups: [], total: 0, page, pageSize: PAGE_SIZE, hasMore: false, elapsedMs: Date.now() - start };
}

/** Builds and executes the keyword FTS5 list. */
async function runKw(db: Db, matchExpr: string, opts: NormOptions): Promise<RawHit[]> {
  const extra: string[] = [];
  const params: (string | number)[] = [matchExpr];

  if (!opts.showPrivate) extra.push('c.is_private = 0');
  if (!opts.includeMeta) extra.push('c.is_meta = 0');
  if (opts.folder) {
    extra.push('c.path LIKE ?');
    params.push(`${opts.folder}/%`);
  }
  if (opts.kind) {
    extra.push('c.kind = ?');
    params.push(opts.kind);
  }

  const where = extra.length ? ` AND ${extra.join(' AND ')}` : '';
  return db.all<RawHit>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta,
            bm25(chunks_fts, 1.0, 2.5) AS score,
            snippet(chunks_fts, 0, char(2), char(3), '…', 14) AS snip
     FROM chunks_fts
     JOIN chunks c ON c.id = chunks_fts.rowid
     JOIN files f ON f.path = c.path
     WHERE chunks_fts MATCH ?${where}
     ORDER BY score
     LIMIT 60`,
    params,
  );
}

/** Builds and executes the trigram FTS5 list. */
async function runTri(db: Db, matchExpr: string, opts: NormOptions): Promise<RawHit[]> {
  const extra: string[] = [];
  const params: (string | number)[] = [matchExpr];

  if (!opts.showPrivate) extra.push('c.is_private = 0');
  if (!opts.includeMeta) extra.push('c.is_meta = 0');
  if (opts.folder) {
    extra.push('c.path LIKE ?');
    params.push(`${opts.folder}/%`);
  }
  if (opts.kind) {
    extra.push('c.kind = ?');
    params.push(opts.kind);
  }

  const where = extra.length ? ` AND ${extra.join(' AND ')}` : '';
  return db.all<RawHit>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta,
            bm25(chunks_tri) AS score,
            snippet(chunks_tri, 0, char(2), char(3), '…', 14) AS snip
     FROM chunks_tri
     JOIN chunks c ON c.id = chunks_tri.rowid
     JOIN files f ON f.path = c.path
     WHERE chunks_tri MATCH ?${where}
     ORDER BY score
     LIMIT 30`,
    params,
  );
}

/** Builds and executes the vector KNN list (§8.2 meaning list). */
async function runVec(db: Db, embedding: Uint8Array, opts: NormOptions): Promise<RawHit[]> {
  // Step 1: KNN query — returns rowids sorted by ascending distance (most similar first)
  let vecRows: { id: number; distance: number }[];
  try {
    vecRows = await db.all<{ id: number; distance: number }>(
      'SELECT rowid AS id, distance FROM chunk_vec WHERE embedding MATCH ? AND k = 60',
      [embedding],
    );
  } catch {
    return [];
  }
  if (vecRows.length === 0) return [];

  // Step 2: fetch full chunk data with the same filters as keyword/trigram lists
  const ids = vecRows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  const extra: string[] = [`c.id IN (${ph})`];
  const params: (string | number)[] = [...ids];

  if (!opts.showPrivate) extra.push('c.is_private = 0');
  if (!opts.includeMeta) extra.push('c.is_meta = 0');
  if (opts.folder) {
    extra.push('c.path LIKE ?');
    params.push(`${opts.folder}/%`);
  }
  if (opts.kind) {
    extra.push('c.kind = ?');
    params.push(opts.kind);
  }

  type ChunkRow = Omit<RawHit, 'score' | 'snip'>;
  const chunkRows = await db.all<ChunkRow>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta
     FROM chunks c
     JOIN files f ON f.path = c.path
     WHERE ${extra.join(' AND ')}`,
    params,
  );

  // Sort filtered rows by ascending distance (preserve KNN rank order)
  const distMap = new Map(vecRows.map((r) => [r.id, r.distance]));
  const sorted = chunkRows
    .filter((r) => distMap.has(r.id))
    .sort((a, b) => distMap.get(a.id)! - distMap.get(b.id)!);

  // Negate distance so the sign convention matches bm25 (more relevant = higher magnitude)
  return sorted.map((r) => ({ ...r, score: -(distMap.get(r.id)!), snip: '' }));
}

function toSearchHit(h: RankedHit): SearchHit {
  return {
    chunkId: h.id,
    path: h.path,
    title: h.title,
    kind: h.kind,
    headingPath: h.headingPath,
    anchor: h.anchor,
    line: h.line,
    snippet: h.snippet,
    cardId: h.cardId,
    score: h.score,
  };
}

function buildGroups(ranked: RankedHit[], page: number): { groups: FileGroup[]; hasMore: boolean } {
  // Collect hits per file in rank order
  const fileHits = new Map<string, { title: string; hits: RankedHit[] }>();
  for (const hit of ranked) {
    if (!fileHits.has(hit.path)) fileHits.set(hit.path, { title: hit.title, hits: [] });
    fileHits.get(hit.path)!.hits.push(hit);
  }

  // Build groups with max 3 visible + moreCount
  const allGroups: FileGroup[] = [];
  for (const [path, { title, hits }] of fileHits) {
    allGroups.push({
      path,
      title,
      hits: hits.slice(0, MAX_PER_FILE).map(toSearchHit),
      moreCount: Math.max(0, hits.length - MAX_PER_FILE),
    });
  }

  const start = page * PAGE_SIZE;
  return {
    groups: allGroups.slice(start, start + PAGE_SIZE),
    hasMore: allGroups.length > start + PAGE_SIZE,
  };
}

/**
 * Runs keyword + optional trigram lists, merges with RRF, applies boosts, and returns
 * paged file groups. Never throws — errors from the trigram list are silently ignored.
 */
export async function search(
  db: Db,
  input: string,
  options?: SearchOptions,
): Promise<SearchResult> {
  const start = Date.now();
  const opts = normalize(options);

  const fts = toFtsQuery(input);
  if (!fts) return emptyResult(opts.page, start);

  // Keyword AND
  let kwHits = await runKw(db, fts.and, opts);

  // OR fallback when AND finds nothing
  if (kwHits.length === 0) {
    kwHits = await runKw(db, fts.or, opts);
  }

  // Trigram: run when input looks like code or keyword returned fewer than 5 hits
  let triHits: RawHit[] = [];
  const triQ = toTrigramQuery(input);
  if (triQ && (looksLikeCode(input) || kwHits.length < 5)) {
    try {
      triHits = await runTri(db, triQ, opts);
    } catch {
      // Trigram may reject very short or syntax-only inputs; ignore and use keyword only
    }
  }

  // Vector list: run when byMeaning is on and a query embedding was supplied
  let vecHits: RawHit[] = [];
  if (opts.byMeaning && opts.queryEmbedding) {
    try {
      vecHits = await runVec(db, opts.queryEmbedding, opts);
    } catch {
      // Vec table may be empty or not yet populated; fall back to keyword only
    }
  }

  const lists: RawHit[][] = [kwHits];
  if (triHits.length > 0) lists.push(triHits);
  if (vecHits.length > 0) lists.push(vecHits);

  const ranked = rrfRank(lists, fts.terms);
  const total = ranked.length;
  const { groups, hasMore } = buildGroups(ranked, opts.page);

  const elapsed = Date.now() - start;
  log('search', {
    input_len: input.length,
    kw: kwHits.length,
    tri: triHits.length,
    total,
    elapsed_ms: elapsed,
    page: opts.page,
  });

  return { groups, total, page: opts.page, pageSize: PAGE_SIZE, hasMore, elapsedMs: elapsed };
}
