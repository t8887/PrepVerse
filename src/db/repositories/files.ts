import type { ParsedFile } from '../../content/types';
import type { Db } from '../Db';
import { cardsRepo } from './cards';
import { chunksRepo } from './chunks';
import { linksRepo } from './links';

/** A row of the `files` table. */
export interface FileRow {
  path: string;
  blob_sha: string;
  folder: string;
  folder_no: number | null;
  domain: string;
  title: string;
  is_private: number;
  is_meta: number;
  status: string | null;
  level: string | null;
  next_review: string | null;
  frontmatter: string | null;
  word_count: number;
  question_count: number;
  render_path: string | null;
  warnings: string | null;
  indexed_at: string;
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

/** One row per synced markdown file. */
export const filesRepo = {
  /**
   * Inserts or updates a file's row from its parse. The render path is kept only while the
   * blob SHA is unchanged, so a changed file is re-rendered.
   */
  async upsert(db: Db, f: ParsedFile, blobSha: string, indexedAt: string): Promise<void> {
    const fm = f.frontmatter;
    await db.run(
      `INSERT INTO files(path, blob_sha, folder, folder_no, domain, title, is_private, is_meta,
         status, level, next_review, frontmatter, word_count, question_count, render_path,
         warnings, indexed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
       ON CONFLICT(path) DO UPDATE SET
         render_path = CASE WHEN files.blob_sha = excluded.blob_sha THEN files.render_path ELSE NULL END,
         blob_sha = excluded.blob_sha, folder = excluded.folder, folder_no = excluded.folder_no,
         domain = excluded.domain, title = excluded.title, is_private = excluded.is_private,
         is_meta = excluded.is_meta, status = excluded.status, level = excluded.level,
         next_review = excluded.next_review, frontmatter = excluded.frontmatter,
         word_count = excluded.word_count, question_count = excluded.question_count,
         warnings = excluded.warnings, indexed_at = excluded.indexed_at`,
      [
        f.path,
        blobSha,
        f.folder,
        f.folderNo,
        f.domain,
        f.title,
        f.isPrivate ? 1 : 0,
        f.isMeta ? 1 : 0,
        text(fm?.status),
        text(fm?.level),
        text(fm?.next_review),
        fm ? JSON.stringify(fm) : null,
        f.wordCount,
        f.cards.length,
        JSON.stringify(f.warnings),
        indexedAt,
      ],
    );
  },

  /** One file row, or null. */
  get(db: Db, path: string): Promise<FileRow | null> {
    return db.get<FileRow>('SELECT * FROM files WHERE path = ?', [path]);
  },

  /** All files ordered by path. */
  list(db: Db): Promise<FileRow[]> {
    return db.all<FileRow>('SELECT * FROM files ORDER BY path');
  },

  /** Path to blob SHA for every indexed file (for diffing against a new tree). */
  async blobShas(db: Db): Promise<Map<string, string>> {
    const rows = await db.all<{ path: string; blob_sha: string }>(
      'SELECT path, blob_sha FROM files',
    );
    return new Map(rows.map((r) => [r.path, r.blob_sha]));
  },

  /** Render path for every indexed file (null when it has no cached render). */
  async renderPaths(db: Db): Promise<Map<string, string | null>> {
    const rows = await db.all<{ path: string; render_path: string | null }>(
      'SELECT path, render_path FROM files',
    );
    return new Map(rows.map((r) => [r.path, r.render_path]));
  },

  /** Records where the rendered HTML for a file is cached. */
  async setRenderPath(db: Db, path: string, renderPath: string | null): Promise<void> {
    await db.run('UPDATE files SET render_path = ? WHERE path = ?', [renderPath, path]);
  },

  /**
   * Removes a file that left the repo: its index rows, links and sections go; its cards are
   * kept as inactive history (with their review state).
   */
  async remove(db: Db, path: string): Promise<void> {
    await db.tx(async (d) => {
      await chunksRepo.deleteForPath(d, path);
      await linksRepo.removeForPath(d, path);
      await cardsRepo.deactivateForPath(d, path);
      await d.run('DELETE FROM files WHERE path = ?', [path]);
    });
  },
};
