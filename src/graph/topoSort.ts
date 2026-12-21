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
  // Collect every node, including prereqs that have no entry of their own.
  const allNodes = new Set<string>(graph.keys());
  for (const prereqs of graph.values()) {
    for (const p of prereqs) allNodes.add(p);
  }
  if (allNodes.size === 0) return [];

  // in-degree[N] = number of direct prerequisites of N (nodes that must come before N).
  // dependents[N] = nodes that list N as a direct prereq (nodes unblocked when N is emitted).
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, Set<string>>();
  for (const node of allNodes) {
    inDegree.set(node, graph.get(node)?.size ?? 0);
    dependents.set(node, new Set());
  }
  for (const [node, prereqs] of graph) {
    for (const prereq of prereqs) {
      dependents.get(prereq)!.add(node);
    }
  }

  // Kahn's algorithm: start with nodes that have no prerequisites.
  const queue: string[] = [];
  for (const [node, deg] of inDegree) {
    if (deg === 0) queue.push(node);
  }

  const result: string[] = [];
  while (queue.length > 0) {
    const node = queue.shift()!;
    result.push(node);
    for (const dependent of dependents.get(node)!) {
      const newDeg = inDegree.get(dependent)! - 1;
      inDegree.set(dependent, newDeg);
      if (newDeg === 0) queue.push(dependent);
    }
  }

  return result.length === allNodes.size ? result : null;
}
