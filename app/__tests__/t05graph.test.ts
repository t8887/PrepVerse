/**
 * T05 architecture gate tests: graph screen improvements (B11).
 * Verifies: no boundary clamp piling, normalization spreads nodes, Fit button,
 * legend, and label zoom-gate exist.
 */

import { readFileSync } from 'fs';
import * as path from 'path';
import { computeLayout } from '../../src/graph/layout';

const ROOT = path.join(__dirname, '..', '..');

function readSrc(rel: string): string {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const MANY_NODES = Array.from({ length: 30 }, (_, i) => ({
  path: `folder${i % 5}/node${i}.md`,
  title: `Node ${i}`,
  domain: `Domain${i % 5}`,
  folder: `folder${i % 5}`,
}));

// ---------------------------------------------------------------------------
// layout.ts – no hard clamping, nodes spread after normalization
// ---------------------------------------------------------------------------

it('layout.ts does not use hard boundary clamp during simulation (B11)', () => {
  const src = readSrc('src/graph/layout.ts');
  // The old clamping pattern was: Math.max(10, Math.min(CANVAS_SIZE - 10, ...
  expect(src).not.toMatch(/Math\.max\(10.*Math\.min\(CANVAS_SIZE/);
});

it('computeLayout spreads nodes across at least 40 % of canvas width (B11)', () => {
  const layout = computeLayout(MANY_NODES, []);
  const xs = layout.nodes.map((n) => n.x);
  const spread = Math.max(...xs) - Math.min(...xs);
  expect(spread).toBeGreaterThan(layout.width * 0.4);
});

it('computeLayout spreads nodes across at least 40 % of canvas height (B11)', () => {
  const layout = computeLayout(MANY_NODES, []);
  const ys = layout.nodes.map((n) => n.y);
  const spread = Math.max(...ys) - Math.min(...ys);
  expect(spread).toBeGreaterThan(layout.height * 0.4);
});

// ---------------------------------------------------------------------------
// graph.tsx – Fit button, legend, label zoom gate
// ---------------------------------------------------------------------------

it('graph screen has a Fit button (B11)', () => {
  const src = readSrc('app/graph.tsx');
  expect(src).toMatch(/Fit/);
});

it('graph screen has a legend (B11)', () => {
  const src = readSrc('app/graph.tsx');
  expect(src).toMatch(/[Ll]egend/);
});

it('graph screen shows domain cluster labels (B11)', () => {
  const src = readSrc('app/graph.tsx');
  expect(src).toMatch(/domain.*[Ll]abel|[Ll]abel.*domain|centroid|cluster.*label/i);
});

it('graph screen gates note labels behind a zoom threshold (B11)', () => {
  const src = readSrc('app/graph.tsx');
  expect(src).toMatch(/LABEL_ZOOM|labelZoom|showLabels/);
});
