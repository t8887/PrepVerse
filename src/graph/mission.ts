import type { Graph } from './bfs';
import { bfs } from './bfs';
import { topoSort } from './topoSort';

/** One step in a mission path. */
export interface MissionStep {
  path: string;
  title: string;
}

/**
 * Build a mission path for `targetPath`: its prereq ancestors in topological
 * order (prerequisites first), with the target as the final step.
 *
 * Returns null when the prereq graph contains a cycle involving the target.
 */
export function buildMissionPath(
  targetPath: string,
  edges: readonly { from_path: string; to_path: string }[],
  titleMap: ReadonlyMap<string, string>,
): MissionStep[] | null {
  // Build graph: node → set of its direct prerequisites.
  const graph = new Map<string, Set<string>>();
  for (const edge of edges) {
    let prereqs = graph.get(edge.from_path);
    if (!prereqs) { prereqs = new Set(); graph.set(edge.from_path, prereqs); }
    prereqs.add(edge.to_path);
  }

  // Find all ancestor prerequisites of the target via BFS.
  const ancestors = bfs(graph as Graph, targetPath);

  // Restrict to the subgraph that includes only ancestors + target.
  const relevant = new Set([...ancestors, targetPath]);
  const subgraph = new Map<string, Set<string>>();
  for (const node of relevant) {
    const prereqs = graph.get(node) ?? new Set<string>();
    subgraph.set(node, new Set([...prereqs].filter((p) => relevant.has(p))));
  }

  // Topological sort: prereqs come before the nodes that depend on them.
  const sorted = topoSort(subgraph as Graph);
  if (sorted === null) return null;

  return sorted.map((path) => ({
    path,
    title: titleMap.get(path) ?? path.split('/').pop()?.replace(/\.md$/, '') ?? path,
  }));
}
