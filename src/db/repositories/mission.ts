import type { Db } from '../Db';

/** A prereq edge: `from_path` depends on `to_path`. */
export interface PrereqEdge {
  from_path: string;
  to_path: string;
}

/** A file row for mission path display. */
export interface MissionFile {
  path: string;
  title: string;
}

/** Queries for the mission path feature. */
export const missionRepo = {
  /** Returns true when `path` has at least one outgoing prereq link. */
  async hasPrereqs(db: Db, path: string): Promise<boolean> {
    const row = await db.get<{ n: number }>(
      "SELECT 1 AS n FROM links WHERE from_path = ? AND kind = 'prereq' LIMIT 1",
      [path],
    );
    return row !== null;
  },

  /** All prereq-kind links in the database (no privacy filter — mission paths span all notes). */
  prereqEdges(db: Db): Promise<PrereqEdge[]> {
    return db.all<PrereqEdge>(
      "SELECT from_path, to_path FROM links WHERE kind = 'prereq' ORDER BY from_path, to_path",
    );
  },

  /** Titles for the given set of file paths. */
  filesByPaths(db: Db, paths: string[]): Promise<MissionFile[]> {
    if (paths.length === 0) return Promise.resolve([]);
    const placeholders = paths.map(() => '?').join(', ');
    return db.all<MissionFile>(
      `SELECT path, title FROM files WHERE path IN (${placeholders}) ORDER BY path`,
      paths,
    );
  },
};
