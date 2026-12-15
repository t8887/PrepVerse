import type { Db } from '../Db';

/** Aggregated data for one folder in the Library list. */
export interface FolderSummary {
  folder: string;
  folder_no: number | null;
  domain: string;
  /** 1 when any file in the folder is private. */
  is_private: number;
  /** 1 when any file in the folder is meta. */
  is_meta: number;
  file_count: number;
  word_count: number;
  question_count: number;
}

/** A file row joined with its reading progress, used in the Folder screen. */
export interface FolderFileRow {
  path: string;
  title: string;
  status: string | null;
  level: string | null;
  question_count: number;
  word_count: number;
  is_private: number;
  /** Furthest read percentage (0 when never opened). */
  read_pct: number;
  last_opened_at: string | null;
}

/** Queries that drive the Library and Folder screens. */
export const libraryRepo = {
  /**
   * All folders with aggregated counts. Meta folders appear last; within each group, ordered by
   * folder_no ascending (nulls trail). Pass showPrivate=false to omit private folders entirely.
   */
  async folders(db: Db, showPrivate: boolean): Promise<FolderSummary[]> {
    const where = showPrivate ? '' : ' WHERE is_private = 0';
    return db.all<FolderSummary>(
      `SELECT folder,
              MAX(folder_no)     AS folder_no,
              MAX(domain)        AS domain,
              MAX(is_private)    AS is_private,
              MAX(is_meta)       AS is_meta,
              COUNT(*)           AS file_count,
              SUM(word_count)    AS word_count,
              SUM(question_count) AS question_count
       FROM files${where}
       GROUP BY folder
       ORDER BY MAX(is_meta) ASC,
                COALESCE(MAX(folder_no), 999) ASC`,
    );
  },

  /**
   * All files in one folder with their reading progress. Ordered by path. Pass
   * showPrivate=false to omit private files.
   */
  async filesForFolder(
    db: Db,
    folder: string,
    showPrivate: boolean,
  ): Promise<FolderFileRow[]> {
    const privacy = showPrivate ? '' : ' AND f.is_private = 0';
    return db.all<FolderFileRow>(
      `SELECT f.path, f.title, f.status, f.level,
              f.question_count, f.word_count, f.is_private,
              COALESCE(p.read_pct, 0) AS read_pct,
              p.last_opened_at
       FROM files f
       LEFT JOIN progress p ON p.path = f.path
       WHERE f.folder = ?${privacy}
       ORDER BY f.path`,
      [folder],
    );
  },
};
