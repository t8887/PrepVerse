import type { ChunkKind } from '../content/types';
import type { Db } from '../db/Db';
import type { Embedder } from './embeddingJob';
import { looksLikeCode, toFtsQuery, toTrigramQuery } from '../search/query';
import { lastHeading } from '../search/hitLocation';

/** Options for a retrieval request. */
export interface RetrievalOptions {
  /** Include private chunks (default: true). */
  showPrivate?: boolean;
  /** Generator's token budget — words × 1.35 (default: 1 400). */
  tokenBudget?: number;
}

/** One Tier-0 Answer card shown immediately before the generator responds. */
export interface AnswerCard {
  chunkId: number;
  path: string;
  kind: ChunkKind;
  headingPath: string;
  anchor: string;
  line: number;
  cardId?: string;
  /** Card question text (qa) or last heading segment (others). */
  question: string;
  /** short_answer_md or first 60 words of answer/text. */
  shortAnswer: string;
  score: number;
}

/** One note passed to the generator prompt, with its 1-based index. */
export interface NoteForPrompt {
  /** 1-based; used as [1], [2] in the prompt. */
  index: number;
  /** Display label: `folder › file › Q{n}` or heading. */
  label: string;
  path: string;
  anchor: string;
  line: number;
  /** Expanded note text (≤350 words for qa; chunk text ± next chunk for others). */
  text: string;
}

/** Full result returned by retrieve(). */
export interface RetrievalResult {
  /** Top 3 hits for Tier-0 immediate display. */
  cards: AnswerCard[];
  /** Up to 5 notes (≤2/file, within budget) for the generator prompt. */
  notes: NoteForPrompt[];
  elapsedMs: number;
}

const DEFAULT_BUDGET = 1400;
const MAX_NOTES = 5;
const MAX_PER_FILE = 2;
const TIER0_COUNT = 3;
const TOKEN_FACTOR = 1.35;
const QA_EXPAND_WORDS = 350;
const SHORT_ANSWER_WORDS = 60;

function wordCount(text: string): number {
  const t = text.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

function firstWords(text: string, n: number): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= n) return text.trim();
  return words.slice(0, n).join(' ') + '…';
}

function truncateWords(text: string, n: number): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= n) return text.trim();
  return words.slice(0, n).join(' ');
}

interface RetRawHit {
  id: number;
  path: string;
  title: string;
  kind: ChunkKind;
  heading_path: string;
  anchor: string;
  start_line: number;
  card_id: string | null;
  is_meta: number;
  score: number;
  text: string;
  section_id: number | null;
}

interface ScoredHit {
  id: number;
  path: string;
  title: string;
  kind: ChunkKind;
  headingPath: string;
  anchor: string;
  line: number;
  cardId?: string;
  sectionId: number | null;
  score: number;
  text: string;
}

function buildWhere(showPrivate: boolean): { clause: string; params: (string | number)[] } {
  const extra: string[] = ['c.is_meta = 0'];
  const params: (string | number)[] = [];
  if (!showPrivate) {
    extra.push('c.is_private = 0');
  }
  return { clause: extra.length ? ` AND ${extra.join(' AND ')}` : '', params };
}

async function runKw(db: Db, matchExpr: string, showPrivate: boolean): Promise<RetRawHit[]> {
  const { clause, params } = buildWhere(showPrivate);
  return db.all<RetRawHit>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta, c.text, c.section_id,
            bm25(chunks_fts, 1.0, 2.5) AS score
     FROM chunks_fts
     JOIN chunks c ON c.id = chunks_fts.rowid
     JOIN files f ON f.path = c.path
     WHERE chunks_fts MATCH ?${clause}
     ORDER BY score
     LIMIT 40`,
    [matchExpr, ...params],
  );
}

async function runTri(db: Db, matchExpr: string, showPrivate: boolean): Promise<RetRawHit[]> {
  const { clause, params } = buildWhere(showPrivate);
  return db.all<RetRawHit>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta, c.text, c.section_id,
            bm25(chunks_tri) AS score
     FROM chunks_tri
     JOIN chunks c ON c.id = chunks_tri.rowid
     JOIN files f ON f.path = c.path
     WHERE chunks_tri MATCH ?${clause}
     ORDER BY score
     LIMIT 20`,
    [matchExpr, ...params],
  );
}

async function runVec(db: Db, embedding: Uint8Array, showPrivate: boolean): Promise<RetRawHit[]> {
  let vecRows: { id: number; distance: number }[];
  try {
    vecRows = await db.all<{ id: number; distance: number }>(
      'SELECT rowid AS id, distance FROM chunk_vec WHERE embedding MATCH ? AND k = 40',
      [embedding],
    );
  } catch {
    return [];
  }
  if (vecRows.length === 0) return [];

  const ids = vecRows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  const { clause, params } = buildWhere(showPrivate);
  const rows = await db.all<RetRawHit & { distance: number }>(
    `SELECT c.id, c.path, f.title, c.kind, c.heading_path, c.anchor, c.start_line,
            c.card_id, c.is_meta, c.text, c.section_id, 0 AS score
     FROM chunks c
     JOIN files f ON f.path = c.path
     WHERE c.id IN (${ph})${clause}`,
    [...ids, ...params],
  );

  const distMap = new Map(vecRows.map((r) => [r.id, r.distance]));
  rows.sort((a, b) => (distMap.get(a.id) ?? 999) - (distMap.get(b.id) ?? 999));
  // score = -distance so lower distance = higher score
  return rows.map((r) => ({ ...r, score: -(distMap.get(r.id) ?? 999) }));
}

/** RRF merge for retrieval: meta excluded from queries; qa ×1.3; heading ×1.15. */
function mergeRrf(lists: RetRawHit[][], terms: string[]): ScoredHit[] {
  const rrfScores = new Map<number, number>();
  const hitMap = new Map<number, RetRawHit>();

  for (const list of lists) {
    for (let i = 0; i < list.length; i++) {
      const hit = list[i]!;
      const rank = i + 1;
      rrfScores.set(hit.id, (rrfScores.get(hit.id) ?? 0) + 1 / (60 + rank));
      if (!hitMap.has(hit.id)) hitMap.set(hit.id, hit);
    }
  }

  const termsLower = terms.map((t) => t.toLowerCase());
  const result: ScoredHit[] = [];

  for (const [id, base] of rrfScores) {
    const hit = hitMap.get(id)!;
    let score = base;
    if (hit.kind === 'qa') score *= 1.3;
    if (termsLower.length > 0) {
      const hp = hit.heading_path.toLowerCase();
      if (termsLower.every((t) => hp.includes(t))) score *= 1.15;
    }
    result.push({
      id,
      path: hit.path,
      title: hit.title,
      kind: hit.kind,
      headingPath: hit.heading_path,
      anchor: hit.anchor,
      line: hit.start_line,
      cardId: hit.card_id ?? undefined,
      sectionId: hit.section_id,
      score,
      text: hit.text,
    });
  }

  result.sort((a, b) => b.score - a.score);
  return result;
}

/** Formats the note label for the prompt: `folder › file › Q{n}|heading`. */
function noteLabel(hit: ScoredHit): string {
  const parts = hit.path.split('/');
  const folder = parts[0] ?? '';
  const basename = (parts.at(-1) ?? '').replace(/\.md$/, '');
  if (hit.cardId) {
    const m = hit.cardId.match(/#?[qQ](\d+)/);
    const q = m ? `Q${m[1]}` : lastHeading(hit.headingPath);
    return `${folder} › ${basename} › ${q}`;
  }
  if (hit.headingPath) return `${folder} › ${basename} › ${lastHeading(hit.headingPath)}`;
  return `${folder} › ${basename}`;
}

/** Fetches a card's expanded text (≤350 words) and short answer. */
async function fetchCardTexts(
  db: Db,
  cardId: string,
): Promise<{ fullText: string; shortAnswer: string } | null> {
  const row = await db.get<{ answer_md: string; short_answer_md: string | null }>(
    'SELECT answer_md, short_answer_md FROM cards WHERE id = ?',
    [cardId],
  );
  if (!row) return null;
  const fullText = truncateWords(row.answer_md, QA_EXPAND_WORDS);
  const shortAnswer = row.short_answer_md
    ? row.short_answer_md
    : firstWords(row.answer_md, SHORT_ANSWER_WORDS);
  return { fullText, shortAnswer };
}

/** Fetches the next chunk in the same section (for text expansion). */
async function fetchNextChunk(
  db: Db,
  hit: ScoredHit,
): Promise<string | null> {
  if (hit.sectionId === null) return null;
  const row = await db.get<{ text: string }>(
    `SELECT text FROM chunks
     WHERE section_id = ? AND start_line > ? AND kind = 'text'
     ORDER BY start_line LIMIT 1`,
    [hit.sectionId, hit.line],
  );
  return row?.text ?? null;
}

/**
 * Retrieves and ranks notes for a question. Returns Tier-0 AnswerCards and
 * a prompt-ready NoteForPrompt list within the token budget.
 *
 * Pass embedder as null to run keyword + trigram only (useful in tests or
 * when the native model is not yet loaded).
 */
export async function retrieve(
  db: Db,
  question: string,
  embedder: Embedder | null,
  opts?: RetrievalOptions,
): Promise<RetrievalResult> {
  const start = Date.now();
  const showPrivate = opts?.showPrivate ?? true;
  const budget = opts?.tokenBudget ?? DEFAULT_BUDGET;

  const ftsQ = toFtsQuery(question);
  if (!ftsQ) {
    return { cards: [], notes: [], elapsedMs: 0 };
  }

  // Candidate lists
  const lists: RetRawHit[][] = [];

  // Vec KNN (k=40)
  if (embedder) {
    try {
      const f32 = await embedder.embed(question);
      const bytes = new Uint8Array(f32.buffer);
      const vecList = await runVec(db, bytes, showPrivate);
      if (vecList.length > 0) lists.push(vecList);
    } catch {
      // embedder not available; skip vec
    }
  }

  // Keyword (k=40); try AND first, fall back to OR
  let kwList = await runKw(db, ftsQ.and, showPrivate);
  if (kwList.length === 0 && ftsQ.and !== ftsQ.or) {
    kwList = await runKw(db, ftsQ.or, showPrivate);
  }
  if (kwList.length > 0) lists.push(kwList);

  // Trigram (k=20) — only for code-like queries
  if (looksLikeCode(question)) {
    const triExpr = toTrigramQuery(question);
    if (triExpr) {
      const triList = await runTri(db, triExpr, showPrivate);
      if (triList.length > 0) lists.push(triList);
    }
  }

  if (lists.length === 0) {
    return { cards: [], notes: [], elapsedMs: Date.now() - start };
  }

  const ranked = mergeRrf(lists, ftsQ.terms);

  // Apply budget: at most MAX_NOTES notes, at most MAX_PER_FILE per file, no duplicate sections
  const fileCounts = new Map<string, number>();
  const seenAnchors = new Set<string>();
  const picked: ScoredHit[] = [];
  let usedTokens = 0;

  for (const hit of ranked) {
    if (picked.length >= MAX_NOTES) break;
    const fileCount = fileCounts.get(hit.path) ?? 0;
    if (fileCount >= MAX_PER_FILE) continue;
    // Skip duplicate sections (B14 fix): same path + anchor = same content
    const anchorKey = `${hit.path}#${hit.anchor}`;
    if (seenAnchors.has(anchorKey)) continue;
    seenAnchors.add(anchorKey);

    // Estimate tokens for this hit
    const estimatedTokens = Math.ceil(wordCount(hit.text) * TOKEN_FACTOR);
    if (usedTokens + estimatedTokens > budget && picked.length > 0) continue;

    fileCounts.set(hit.path, fileCount + 1);
    picked.push(hit);
    usedTokens += estimatedTokens;
  }

  // Build NoteForPrompt and AnswerCard in parallel
  const notes: NoteForPrompt[] = [];
  const cards: AnswerCard[] = [];

  for (let i = 0; i < picked.length; i++) {
    const hit = picked[i]!;
    let expandedText = hit.text;
    let shortAnswer = firstWords(hit.text, SHORT_ANSWER_WORDS);
    const question_ = hit.headingPath ? lastHeading(hit.headingPath) : hit.title;

    if (hit.kind === 'qa' && hit.cardId) {
      const cardTexts = await fetchCardTexts(db, hit.cardId);
      if (cardTexts) {
        expandedText = cardTexts.fullText;
        shortAnswer = cardTexts.shortAnswer;
      }
    } else if (hit.kind === 'text') {
      // Try to append next chunk if it fits in the remaining budget
      const remaining = budget - usedTokens;
      const next = await fetchNextChunk(db, hit);
      if (next && Math.ceil(wordCount(next) * TOKEN_FACTOR) <= remaining) {
        expandedText = hit.text + '\n' + next;
        usedTokens += Math.ceil(wordCount(next) * TOKEN_FACTOR);
      }
    }

    notes.push({
      index: i + 1,
      label: noteLabel(hit),
      path: hit.path,
      anchor: hit.anchor,
      line: hit.line,
      text: expandedText,
    });

    if (cards.length < TIER0_COUNT) {
      cards.push({
        chunkId: hit.id,
        path: hit.path,
        kind: hit.kind,
        headingPath: hit.headingPath,
        anchor: hit.anchor,
        line: hit.line,
        cardId: hit.cardId,
        question: hit.kind === 'qa' && hit.cardId
          ? (await db.get<{ question: string }>('SELECT question FROM cards WHERE id = ?', [hit.cardId]))?.question ?? question_
          : question_,
        shortAnswer,
        score: hit.score,
      });
    }
  }

  return { cards, notes, elapsedMs: Date.now() - start };
}
