import { parseFile } from '../content/parseFile';
import type { ParseConfig, ParsedFile, Section } from '../content/types';
import type { Db } from '../db/Db';
import {
  cardsRepo,
  chunksRepo,
  filesRepo,
  linksRepo,
  metaRepo,
  sectionsRepo,
} from '../db/repositories';
import { log } from '../utils/log';

/** Bump when the parser or chunker changes output; a mismatch re-indexes every file. */
export const INDEX_VERSION = 1;

/** Reads the text of a synced note (from `content/` on the device, a map in tests). */
export interface ContentSource {
  read(path: string): Promise<string>;
}

/** Renders a note to cached HTML (implemented with expo-file-system on the device). */
export interface RenderPort {
  /** Renders and stores one note; returns the path to save in `files.render_path`. */
  render(input: {
    path: string;
    text: string;
    blobSha: string;
    knownPaths: ReadonlySet<string>;
  }): Promise<string>;
  /** Deletes a stored render. */
  remove(renderPath: string): Promise<void>;
}

/** A note to index with the blob SHA it was synced at. */
export interface IndexInput {
  path: string;
  blobSha: string;
}

/** Progress over the files that need work. */
export interface IndexProgress {
  done: number;
  total: number;
}

/** Knobs for `indexFiles`. */
export interface IndexOptions {
  /** Commit the content came from; stored as `meta.synced_commit`. */
  commit?: string;
  /** Re-index every file even if its blob SHA is unchanged. */
  force?: boolean;
  onProgress?: (p: IndexProgress) => void;
  /** Called after each file so the UI thread can paint; defaults to a macrotask tick. */
  yieldToUi?: () => Promise<void>;
  now?: () => Date;
  config?: Partial<ParseConfig>;
  /** When set, notes are rendered to cached HTML as they are indexed (and when a render is missing). */
  render?: RenderPort;
}

/** What an index run did. */
export interface IndexSummary {
  total: number;
  indexed: number;
  skipped: number;
  removed: number;
  failed: string[];
  /** Notes rendered in this run, and notes whose render failed (they still index). */
  rendered: number;
  renderFailed: string[];
  sections: number;
  chunks: number;
  links: number;
  warnings: number;
  cards: { added: number; updated: number; deactivated: number };
  parseMs: number;
  dbMs: number;
  totalMs: number;
  slowest: { path: string; parseMs: number; words: number } | null;
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Section id for each chunk: the last section starting at or before the chunk's first line. */
function sectionIdsFor(
  file: ParsedFile,
  sections: readonly Section[],
  ids: readonly number[],
): (number | null)[] {
  const order = sections.map((s, i) => ({ start: s.startLine, id: ids[i]! }));
  return file.chunks.map((c) => {
    let found: number | null = null;
    for (const o of order) {
      if (o.start <= c.startLine) found = o.id;
      else break;
    }
    return found;
  });
}

async function writeFile(
  db: Db,
  file: ParsedFile,
  blobSha: string,
  indexedAt: string,
): Promise<{ added: number; updated: number; deactivated: number }> {
  return db.tx(async (d) => {
    await chunksRepo.deleteForPath(d, file.path);
    await sectionsRepo.deleteForPath(d, file.path);
    await filesRepo.upsert(d, file, blobSha, indexedAt);
    const ids = await sectionsRepo.insertMany(d, file.path, file.sections);
    await chunksRepo.insertMany(d, file.path, file.chunks, {
      isPrivate: file.isPrivate,
      isMeta: file.isMeta,
      sectionIds: sectionIdsFor(file, file.sections, ids),
    });
    const cards = await cardsRepo.syncForFile(d, file.path, file.cards, file.isPrivate);
    await linksRepo.replaceForPath(d, file.path, file.links);
    return cards;
  });
}

/**
 * Brings the database in line with `files`, the complete current list of notes:
 * new or changed files (or all, when forced or the index version changed) are parsed and
 * written one transaction each; files no longer listed are removed. A file that fails is
 * recorded and skipped; it never blocks the rest.
 */
export async function indexFiles(
  db: Db,
  source: ContentSource,
  files: readonly IndexInput[],
  options: IndexOptions = {},
): Promise<IndexSummary> {
  const started = performance.now();
  const now = options.now ?? (() => new Date());
  const yieldToUi = options.yieldToUi ?? tick;
  const known = new Set(files.map((f) => f.path));
  const stored = await filesRepo.blobShas(db);
  const oldRenders = options.render
    ? await filesRepo.renderPaths(db)
    : new Map<string, string | null>();
  const versionStale = (await metaRepo.get(db, 'index_version')) !== String(INDEX_VERSION);
  const force = options.force === true || versionStale;
  const todo = files.filter((f) => force || stored.get(f.path) !== f.blobSha);

  const summary: IndexSummary = {
    total: files.length,
    indexed: 0,
    skipped: files.length - todo.length,
    removed: 0,
    failed: [],
    rendered: 0,
    renderFailed: [],
    sections: 0,
    chunks: 0,
    links: 0,
    warnings: 0,
    cards: { added: 0, updated: 0, deactivated: 0 },
    parseMs: 0,
    dbMs: 0,
    totalMs: 0,
    slowest: null,
  };

  const renderer = options.render;
  const renderOne = async (path: string, text: string, blobSha: string): Promise<void> => {
    if (!renderer) return;
    try {
      const renderPath = await renderer.render({ path, text, blobSha, knownPaths: known });
      await filesRepo.setRenderPath(db, path, renderPath);
      summary.rendered++;
    } catch {
      summary.renderFailed.push(path);
    }
    // Drop the previous render once the database no longer points at it.
    const old = oldRenders.get(path);
    if (old) {
      const current = (await filesRepo.get(db, path))?.render_path ?? null;
      if (old !== current) await renderer.remove(old).catch(() => undefined);
    }
  };

  const config: Partial<ParseConfig> = { ...options.config, knownPaths: known };
  const indexedAt = now().toISOString();
  for (let i = 0; i < todo.length; i++) {
    const input = todo[i]!;
    try {
      const text = await source.read(input.path);
      const p0 = performance.now();
      const parsed = parseFile(input.path, text, config);
      const parseMs = performance.now() - p0;
      const d0 = performance.now();
      const cards = await writeFile(db, parsed, input.blobSha, indexedAt);
      summary.dbMs += performance.now() - d0;
      summary.parseMs += parseMs;
      summary.indexed++;
      summary.sections += parsed.sections.length;
      summary.chunks += parsed.chunks.length;
      summary.links += parsed.links.length;
      summary.warnings += parsed.warnings.length;
      summary.cards.added += cards.added;
      summary.cards.updated += cards.updated;
      summary.cards.deactivated += cards.deactivated;
      if (!summary.slowest || parseMs > summary.slowest.parseMs) {
        summary.slowest = { path: input.path, parseMs, words: parsed.wordCount };
      }
      await renderOne(input.path, text, input.blobSha);
    } catch {
      summary.failed.push(input.path);
    }
    options.onProgress?.({ done: i + 1, total: todo.length });
    await yieldToUi();
  }

  // Unchanged notes whose render is missing (it failed earlier, or renders were switched on).
  if (renderer) {
    const handled = new Set(todo.map((f) => f.path));
    for (const f of files) {
      if (handled.has(f.path) || oldRenders.get(f.path) !== null) continue;
      try {
        await renderOne(f.path, await source.read(f.path), f.blobSha);
      } catch {
        summary.renderFailed.push(f.path);
      }
      await yieldToUi();
    }
  }

  const gone = [...stored.keys()].filter((p) => !known.has(p));
  if (gone.length > 0) {
    await db.tx(async (d) => {
      for (const p of gone) await filesRepo.remove(d, p);
    });
    summary.removed = gone.length;
    if (renderer) {
      for (const p of gone) {
        const old = oldRenders.get(p);
        if (old) await renderer.remove(old).catch(() => undefined);
      }
    }
  }

  if (summary.failed.length === 0) await metaRepo.set(db, 'index_version', String(INDEX_VERSION));
  if (options.commit) {
    await metaRepo.set(db, 'synced_commit', options.commit);
    await metaRepo.set(db, 'synced_at', indexedAt);
  }

  summary.totalMs = performance.now() - started;
  log('index.done', {
    files: summary.total,
    indexed: summary.indexed,
    skipped: summary.skipped,
    removed: summary.removed,
    failed: summary.failed.length,
    rendered: summary.rendered,
    renderFailed: summary.renderFailed.length,
    sections: summary.sections,
    chunks: summary.chunks,
    cards: summary.cards.added + summary.cards.updated,
    warnings: summary.warnings,
    parseMs: Math.round(summary.parseMs),
    dbMs: Math.round(summary.dbMs),
    totalMs: Math.round(summary.totalMs),
    slowestParseMs: Math.round(summary.slowest?.parseMs ?? 0),
    slowestWords: summary.slowest?.words ?? 0,
  });
  return summary;
}
