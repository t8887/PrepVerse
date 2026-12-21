/**
 * Directed graph as an adjacency list.
 *
 * `graph.get(node)` = the set of **direct prerequisites** of `node`
 * (the nodes whose knowledge must come before `node`).
 *
 * Built from the `links` table by collecting every row where
 * `kind = 'prereq'`: for each such row `(from, to)`, add `to` to
 * `graph.get(from)` — meaning `from` depends on `to`.
 */
export type Graph = ReadonlyMap<string, ReadonlySet<string>>;

/**
 * Return every ancestor (prerequisite) of `start` by BFS over its
 * incoming prereq edges.
 *
 * "Incoming prereq edge" of a node N = an edge that feeds knowledge
 * INTO N, i.e. a direct prerequisite of N.  Following them
 * transitively yields all topics that must be mastered before N.
 *
 * @param graph Adjacency list (node → its direct prerequisites).
 * @param start The target note whose prerequisite ancestors to find.
 * @returns A set of all ancestor nodes, **not** including `start` itself.
 *          Returns an empty set when `start` has no prerequisites or is
 *          not present in `graph`.
 */
export function bfs(graph: Graph, start: string): Set<string> {
  const ancestors = new Set<string>();
  const queue: string[] = [...(graph.get(start) ?? [])];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (ancestors.has(node)) continue;
    ancestors.add(node);
    for (const prereq of graph.get(node) ?? []) {
      if (!ancestors.has(prereq)) queue.push(prereq);
    }
  }
  return ancestors;
}
