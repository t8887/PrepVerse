import type { Graph } from '../../../src/graph/bfs';

/**
 * Build a Graph (node → direct prerequisites) from a list of directed
 * edges `[from, to]` meaning "from depends on to".
 */
export function buildGraph(edges: [string, string][], extraNodes: string[] = []): Graph {
  const g = new Map<string, Set<string>>();
  for (const [from, to] of edges) {
    if (!g.has(from)) g.set(from, new Set());
    if (!g.has(to)) g.set(to, new Set());
    g.get(from)!.add(to);
  }
  for (const n of extraNodes) {
    if (!g.has(n)) g.set(n, new Set());
  }
  return g;
}

// ─── fixture graphs ───────────────────────────────────────────────────────────

/**
 * Linear chain: JSBasics → (none), Redux → JSBasics, ReduxToolkit → Redux
 *
 *   JSBasics ← Redux ← ReduxToolkit
 *
 * Prereqs: ReduxToolkit needs Redux and JSBasics; Redux needs JSBasics.
 */
export const linearChain: Graph = buildGraph([
  ['Redux', 'JSBasics'],
  ['ReduxToolkit', 'Redux'],
]);

/**
 * Diamond: A has no prereqs; B and C both depend on A; D depends on B and C.
 *
 *       A
 *      / \
 *     B   C
 *      \ /
 *       D
 *
 * bfs(diamond, 'D') must return { A, B, C }.
 */
export const diamond: Graph = buildGraph([
  ['B', 'A'],
  ['C', 'A'],
  ['D', 'B'],
  ['D', 'C'],
]);

/**
 * Singleton: a node with no edges in either direction.
 */
export const singleton: Graph = buildGraph([], ['Solo']);

/**
 * Simple cycle: A → B → C → A  (A depends on B, B on C, C back on A).
 *
 *   A → B → C → A
 */
export const simpleCycle: Graph = buildGraph([
  ['A', 'B'],
  ['B', 'C'],
  ['C', 'A'],
]);

/**
 * Mixed graph: one DAG branch plus one cycle branch.
 *
 *   Root → Leaf (DAG)
 *   X → Y → Z → X (cycle)
 */
export const mixedGraph: Graph = buildGraph([
  ['Leaf', 'Root'],
  ['Y', 'X'],
  ['Z', 'Y'],
  ['X', 'Z'],
]);

/**
 * Wide graph: five independent domain roots with two levels each,
 * resembling real topic clusters.
 *
 *   JS-Advanced → JS-Basics
 *   Node-Streams → Node-Basics → JS-Basics
 *   React-Hooks  → React-Basics → JS-Basics
 *   Redux-TK     → Redux        → JS-Basics
 *   SD-Caching   → SD-Basics
 */
export const wideGraph: Graph = buildGraph([
  ['JS-Advanced', 'JS-Basics'],
  ['Node-Basics', 'JS-Basics'],
  ['Node-Streams', 'Node-Basics'],
  ['React-Basics', 'JS-Basics'],
  ['React-Hooks', 'React-Basics'],
  ['Redux', 'JS-Basics'],
  ['Redux-TK', 'Redux'],
  ['SD-Caching', 'SD-Basics'],
]);
