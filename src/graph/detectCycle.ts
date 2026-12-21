import type { Graph } from './bfs';

export type { Graph };

/**
 * Detect a cycle in `graph` and return one cycle path, or `null` when
 * the graph is a DAG.
 *
 * The returned array contains the nodes that form the cycle in
 * traversal order and must be **closed**: the first and last elements
 * are the same node.  For example, a cycle A → B → C → A returns
 * `['A', 'B', 'C', 'A']` (or any rotation thereof with the same
 * start = end invariant).
 *
 * When multiple cycles exist, returning any one of them is correct.
 *
 * @param graph Adjacency list (node → its direct prerequisites).
 * @returns A closed cycle path `[n0, n1, …, n0]`, or `null` if acyclic.
 */
export function detectCycle(graph: Graph): string[] | null {
  const allNodes = new Set<string>(graph.keys());
  for (const prereqs of graph.values()) {
    for (const p of prereqs) allNodes.add(p);
  }

  // Three-colour DFS: WHITE (unvisited) = 0, GRAY (on stack) = 1, BLACK (done) = 2.
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  const parent = new Map<string, string>();
  for (const node of allNodes) color.set(node, WHITE);

  function dfs(node: string): string[] | null {
    color.set(node, GRAY);
    for (const prereq of graph.get(node) ?? []) {
      if (color.get(prereq) === GRAY) {
        // Back edge found: reconstruct the closed cycle path.
        // Trace parent links from `node` back to `prereq`, then close it.
        const cycle: string[] = [prereq];
        let cur = node;
        while (cur !== prereq) {
          cycle.push(cur);
          cur = parent.get(cur)!;
        }
        cycle.push(prereq); // close: first === last
        cycle.reverse();
        return cycle;
      }
      if (color.get(prereq) === WHITE) {
        parent.set(prereq, node);
        const found = dfs(prereq);
        if (found !== null) return found;
      }
    }
    color.set(node, BLACK);
    return null;
  }

  for (const node of allNodes) {
    if (color.get(node) === WHITE) {
      const found = dfs(node);
      if (found !== null) return found;
    }
  }
  return null;
}
