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
  throw new Error('Not implemented — Onkar writes this body (R7)');
}
