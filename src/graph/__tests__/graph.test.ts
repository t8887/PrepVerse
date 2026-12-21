import { bfs } from '../bfs';
import { topoSort } from '../topoSort';
import { detectCycle } from '../detectCycle';
import {
  linearChain,
  diamond,
  singleton,
  simpleCycle,
  mixedGraph,
  wideGraph,
  buildGraph,
} from '../../../test/fixtures/graphs/fixtures';

// ─── bfs ──────────────────────────────────────────────────────────────────────

describe('bfs', () => {
  test('returns all prereqs of a leaf node in a linear chain', () => {
    // ReduxToolkit → Redux → JSBasics
    const result = bfs(linearChain, 'ReduxToolkit');
    expect(result).toEqual(new Set(['Redux', 'JSBasics']));
  });

  test('returns direct prereq only for mid-chain node', () => {
    const result = bfs(linearChain, 'Redux');
    expect(result).toEqual(new Set(['JSBasics']));
  });

  test('returns empty set for a root node with no prereqs', () => {
    const result = bfs(linearChain, 'JSBasics');
    expect(result.size).toBe(0);
  });

  test('returns empty set for a node not in the graph', () => {
    const result = bfs(linearChain, 'unknown-node');
    expect(result.size).toBe(0);
  });

  test('diamond: finds all three ancestors without duplicating shared node', () => {
    // D → B → A and D → C → A; A must appear exactly once
    const result = bfs(diamond, 'D');
    expect(result).toEqual(new Set(['A', 'B', 'C']));
  });

  test('singleton: node with no edges returns empty set', () => {
    const result = bfs(singleton, 'Solo');
    expect(result.size).toBe(0);
  });

  test('does not include start node itself in result', () => {
    const result = bfs(linearChain, 'ReduxToolkit');
    expect(result.has('ReduxToolkit')).toBe(false);
  });

  test('wide graph: Redux-TK ancestors = Redux and JS-Basics', () => {
    const result = bfs(wideGraph, 'Redux-TK');
    expect(result).toEqual(new Set(['Redux', 'JS-Basics']));
  });

  test('wide graph: Node-Streams ancestors span two levels', () => {
    const result = bfs(wideGraph, 'Node-Streams');
    expect(result).toEqual(new Set(['Node-Basics', 'JS-Basics']));
  });
});

// ─── topoSort ─────────────────────────────────────────────────────────────────

describe('topoSort', () => {
  test('linear chain: prereq always precedes dependent', () => {
    const order = topoSort(linearChain);
    expect(order).not.toBeNull();
    const idx = (n: string) => order!.indexOf(n);
    expect(idx('JSBasics')).toBeLessThan(idx('Redux'));
    expect(idx('Redux')).toBeLessThan(idx('ReduxToolkit'));
  });

  test('includes all nodes in the graph', () => {
    const order = topoSort(linearChain);
    expect(order).not.toBeNull();
    expect(new Set(order)).toEqual(new Set(['JSBasics', 'Redux', 'ReduxToolkit']));
  });

  test('diamond: A precedes B, C and D; B and C both precede D', () => {
    const order = topoSort(diamond);
    expect(order).not.toBeNull();
    const idx = (n: string) => order!.indexOf(n);
    expect(idx('A')).toBeLessThan(idx('B'));
    expect(idx('A')).toBeLessThan(idx('C'));
    expect(idx('B')).toBeLessThan(idx('D'));
    expect(idx('C')).toBeLessThan(idx('D'));
  });

  test('singleton: returns array with just that node', () => {
    const order = topoSort(singleton);
    expect(order).toEqual(['Solo']);
  });

  test('returns null for a simple cycle', () => {
    expect(topoSort(simpleCycle)).toBeNull();
  });

  test('returns null for mixed graph containing a cycle', () => {
    expect(topoSort(mixedGraph)).toBeNull();
  });

  test('wide graph: JS-Basics precedes all JS-dependent nodes', () => {
    const order = topoSort(wideGraph);
    expect(order).not.toBeNull();
    const idx = (n: string) => order!.indexOf(n);
    for (const dependent of ['JS-Advanced', 'Node-Basics', 'React-Basics', 'Redux']) {
      expect(idx('JS-Basics')).toBeLessThan(idx(dependent));
    }
  });

  test('empty graph returns empty array', () => {
    expect(topoSort(new Map())).toEqual([]);
  });
});

// ─── detectCycle ──────────────────────────────────────────────────────────────

describe('detectCycle', () => {
  test('returns null for a DAG (linear chain)', () => {
    expect(detectCycle(linearChain)).toBeNull();
  });

  test('returns null for a DAG (diamond)', () => {
    expect(detectCycle(diamond)).toBeNull();
  });

  test('returns null for singleton', () => {
    expect(detectCycle(singleton)).toBeNull();
  });

  test('returns null for empty graph', () => {
    expect(detectCycle(new Map())).toBeNull();
  });

  test('detects the simple cycle A → B → C → A', () => {
    const cycle = detectCycle(simpleCycle);
    expect(cycle).not.toBeNull();
    // Must be a closed path: first element equals last element
    expect(cycle![0]).toBe(cycle![cycle!.length - 1]);
    // All cycle nodes are in the result
    const nodes = new Set(cycle!.slice(0, -1));
    expect(nodes).toEqual(new Set(['A', 'B', 'C']));
  });

  test('mixed graph: finds a cycle from the cyclic branch', () => {
    const cycle = detectCycle(mixedGraph);
    expect(cycle).not.toBeNull();
    expect(cycle![0]).toBe(cycle![cycle!.length - 1]);
    // The cycle involves X, Y, Z — not Root or Leaf
    const nodes = new Set(cycle!.slice(0, -1));
    for (const n of nodes) {
      expect(['X', 'Y', 'Z']).toContain(n);
    }
  });

  test('self-loop is a cycle', () => {
    const selfLoop = buildGraph([['A', 'A']]);
    const cycle = detectCycle(selfLoop);
    expect(cycle).not.toBeNull();
    expect(cycle![0]).toBe(cycle![cycle!.length - 1]);
  });

  test('returns null for wide graph (no cycles)', () => {
    expect(detectCycle(wideGraph)).toBeNull();
  });
});
