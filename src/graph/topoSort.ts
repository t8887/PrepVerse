import type { Graph } from './bfs';

export type { Graph };

/**
 * Return nodes in topological order: for every prereq edge A → B
 * ("A is a prerequisite of B"), A appears **before** B in the result.
 *
 * Uses Kahn's algorithm (iterative, degree-based) or DFS post-order —
 * either is acceptable.  The relative order of nodes that share no
 * dependency is unspecified; any valid topological ordering is correct.
 *
 * Nodes that appear only as targets in `graph` values (prerequisites
 * that have no entry of their own) must still appear in the output.
 *
 * @param graph Adjacency list (node → its direct prerequisites).
 * @returns Topologically sorted array of all nodes in `graph`, or
 *          `null` when the graph contains a cycle (see `detectCycle`).
 */
export function topoSort(graph: Graph): string[] | null {
  throw new Error('Not implemented — Onkar writes this body (R7)');
}
