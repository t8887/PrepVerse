import type { Db } from '../Db';

/** A file node in the knowledge graph. */
export interface GraphNode {
  path: string;
  title: string;
  domain: string;
  folder: string;
  is_private: number;
  is_meta: number;
}

/** An edge in the knowledge graph (from the links table). */
export interface GraphEdge {
  from_path: string;
  to_path: string;
  kind: 'prereq' | 'related' | 'body';
}

/** Queries for the knowledge graph screen. */
export const graphRepo = {
  /**
   * File nodes visible in the graph. Pass showPrivate=false to hide private folders;
   * pass includeMeta=false to hide meta folders.
   */
  async nodes(db: Db, showPrivate: boolean, includeMeta: boolean): Promise<GraphNode[]> {
    const clauses: string[] = [];
    if (!showPrivate) clauses.push('is_private = 0');
    if (!includeMeta) clauses.push('is_meta = 0');
    const where = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    return db.all<GraphNode>(
      `SELECT path, title, domain, folder, is_private, is_meta FROM files${where} ORDER BY folder, path`,
    );
  },

  /**
   * All edges connecting visible nodes. Only returns edges where both endpoints pass the
   * same privacy/meta filter as nodes().
   */
  async edges(db: Db, showPrivate: boolean, includeMeta: boolean): Promise<GraphEdge[]> {
    const clauses: string[] = ["l.kind IN ('prereq', 'related', 'body')"];
    if (!showPrivate) clauses.push('ff.is_private = 0 AND tf.is_private = 0');
    if (!includeMeta) clauses.push('ff.is_meta = 0 AND tf.is_meta = 0');
    const where = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    return db.all<GraphEdge>(
      `SELECT l.from_path, l.to_path, l.kind
       FROM links l
       JOIN files ff ON ff.path = l.from_path
       JOIN files tf ON tf.path = l.to_path${where}
       ORDER BY l.from_path, l.to_path`,
    );
  },
};
