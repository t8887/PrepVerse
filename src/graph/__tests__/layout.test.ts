import { computeLayout } from '../layout';

const NODE_A = { path: 'JS/a.md', title: 'Closures', domain: 'JavaScript', folder: '01-JS' };
const NODE_B = { path: 'JS/b.md', title: 'Promises', domain: 'JavaScript', folder: '01-JS' };
const NODE_C = { path: 'TS/c.md', title: 'Types', domain: 'TypeScript', folder: '02-TS' };
const EDGE_AB = { from_path: 'JS/b.md', to_path: 'JS/a.md', kind: 'prereq' as const };
const EDGE_BC = { from_path: 'TS/c.md', to_path: 'JS/b.md', kind: 'related' as const };

describe('computeLayout', () => {
  it('returns empty layout for empty input', () => {
    const layout = computeLayout([], []);
    expect(layout.nodes).toHaveLength(0);
    expect(layout.edges).toHaveLength(0);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it('outputs one LayoutNode per input node', () => {
    const layout = computeLayout([NODE_A, NODE_B, NODE_C], [EDGE_AB]);
    expect(layout.nodes).toHaveLength(3);
  });

  it('every input node appears in output with correct path and title', () => {
    const layout = computeLayout([NODE_A, NODE_B, NODE_C], []);
    const paths = new Set(layout.nodes.map((n) => n.path));
    expect(paths.has('JS/a.md')).toBe(true);
    expect(paths.has('JS/b.md')).toBe(true);
    expect(paths.has('TS/c.md')).toBe(true);
    const c = layout.nodes.find((n) => n.path === 'TS/c.md')!;
    expect(c.title).toBe('Types');
    expect(c.domain).toBe('TypeScript');
    expect(c.folder).toBe('02-TS');
  });

  it('all nodes are within canvas bounds', () => {
    const nodes = Array.from({ length: 20 }, (_, i) => ({
      path: `folder/node${i}.md`,
      title: `Node ${i}`,
      domain: i < 10 ? 'JavaScript' : 'TypeScript',
      folder: i < 10 ? '01-JS' : '02-TS',
    }));
    const layout = computeLayout(nodes, []);
    for (const n of layout.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(layout.width);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(layout.height);
    }
  });

  it('edges in output are a subset of input edges connecting visible nodes', () => {
    const layout = computeLayout([NODE_A, NODE_B, NODE_C], [EDGE_AB, EDGE_BC]);
    expect(layout.edges).toHaveLength(2);
    const fromPaths = new Set(layout.edges.map((e) => e.from_path));
    expect(fromPaths.has('JS/b.md')).toBe(true);
    expect(fromPaths.has('TS/c.md')).toBe(true);
  });

  it('edges referencing absent nodes are excluded', () => {
    const dangling = { from_path: 'missing/x.md', to_path: 'JS/a.md', kind: 'related' as const };
    const layout = computeLayout([NODE_A], [dangling]);
    expect(layout.edges).toHaveLength(0);
  });

  it('layout is deterministic: same input produces same output', () => {
    const nodes = [NODE_A, NODE_B, NODE_C];
    const edges = [EDGE_AB, EDGE_BC];
    const layout1 = computeLayout(nodes, edges);
    const layout2 = computeLayout(nodes, edges);
    for (let i = 0; i < layout1.nodes.length; i++) {
      expect(layout1.nodes[i]!.x).toBeCloseTo(layout2.nodes[i]!.x, 5);
      expect(layout1.nodes[i]!.y).toBeCloseTo(layout2.nodes[i]!.y, 5);
    }
  });

  it('single node layout has valid position', () => {
    const layout = computeLayout([NODE_A], []);
    expect(layout.nodes).toHaveLength(1);
    const [n] = layout.nodes;
    expect(Number.isFinite(n!.x)).toBe(true);
    expect(Number.isFinite(n!.y)).toBe(true);
  });
});
