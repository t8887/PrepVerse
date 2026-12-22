/** A node in the computed graph layout. */
export interface LayoutNode {
  path: string;
  title: string;
  domain: string;
  folder: string;
  x: number;
  y: number;
}

/** An edge in the graph layout. */
export interface LayoutEdge {
  from_path: string;
  to_path: string;
  kind: 'prereq' | 'related' | 'body';
}

/** Full graph layout ready for rendering. */
export interface GraphLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  /** Canvas width in logical pixels. */
  width: number;
  /** Canvas height in logical pixels. */
  height: number;
}

type InputNode = { path: string; title: string; domain: string; folder: string };
type InputEdge = { from_path: string; to_path: string; kind: 'prereq' | 'related' | 'body' };

const CANVAS_SIZE = 2000;
const CLUSTER_RADIUS = 100;
const ITERATIONS = 200;
const GRAVITY = 0.06;
/** Minimum centre-to-centre distance for collision repulsion (canvas px). */
const COLLISION_DIST = 24;
/** Padding after normalization so nodes don't touch edges. */
const NORMALIZE_MARGIN = 60;

/** Assign each folder a grid cluster center across the canvas. */
function clusterCenters(folders: string[]): Map<string, [number, number]> {
  const map = new Map<string, [number, number]>();
  if (folders.length === 0) return map;
  const cols = Math.ceil(Math.sqrt(folders.length));
  const rows = Math.ceil(folders.length / cols);
  folders.forEach((folder, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const stepX = CANVAS_SIZE / (cols + 1);
    const stepY = CANVAS_SIZE / (rows + 1);
    map.set(folder, [(col + 1) * stepX, (row + 1) * stepY]);
  });
  return map;
}

/**
 * Compute a Fruchterman-Reingold force-simulation layout for the knowledge graph.
 *
 * Nodes are clustered by folder. Cluster centers are arranged in a grid.
 * Layout is deterministic given the same input (no randomness).
 */
export function computeLayout(inputNodes: InputNode[], inputEdges: InputEdge[]): GraphLayout {
  if (inputNodes.length === 0) {
    return { nodes: [], edges: [], width: CANVAS_SIZE, height: CANVAS_SIZE };
  }

  const folders = [...new Set(inputNodes.map((n) => n.folder))].sort();
  const centers = clusterCenters(folders);
  const pathSet = new Set(inputNodes.map((n) => n.path));

  // Only keep edges whose both endpoints are in the visible set
  const relevantEdges = inputEdges.filter(
    (e) => pathSet.has(e.from_path) && pathSet.has(e.to_path),
  );

  // Initialize positions: golden-angle spiral within each folder cluster (deterministic)
  const folderIndex = new Map<string, number>(folders.map((f) => [f, 0]));
  const x = new Float64Array(inputNodes.length);
  const y = new Float64Array(inputNodes.length);

  inputNodes.forEach((node, i) => {
    const [cx, cy] = centers.get(node.folder) ?? [CANVAS_SIZE / 2, CANVAS_SIZE / 2];
    const idx = folderIndex.get(node.folder) ?? 0;
    folderIndex.set(node.folder, idx + 1);
    // Golden angle ≈ 2.399963 radians
    const angle = idx * 2.399963;
    const r = idx === 0 ? 0 : CLUSTER_RADIUS * 0.5 * Math.sqrt(idx);
    x[i] = cx + r * Math.cos(angle);
    y[i] = cy + r * Math.sin(angle);
  });

  const vx = new Float64Array(inputNodes.length);
  const vy = new Float64Array(inputNodes.length);

  // Build path → index map for edge lookups
  const pathIndex = new Map<string, number>(inputNodes.map((n, i) => [n.path, i]));

  const k = Math.sqrt((CANVAS_SIZE * CANVAS_SIZE) / inputNodes.length);
  const n = inputNodes.length;

  for (let iter = 0; iter < ITERATIONS; iter++) {
    const temp = (1 - iter / ITERATIONS) * (k * 0.4);

    // Repulsive forces between all pairs (including collision boost)
    for (let i = 0; i < n; i++) {
      vx[i] = 0;
      vy[i] = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = x[i]! - x[j]!;
        const dy = y[i]! - y[j]!;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        let f = (k * k) / d;
        // Extra collision force when nodes are too close
        if (d < COLLISION_DIST) {
          f += k * (COLLISION_DIST - d) / d;
        }
        vx[i]! += (dx / d) * f;
        vy[i]! += (dy / d) * f;
      }
    }

    // Attractive forces along edges
    for (const edge of relevantEdges) {
      const ia = pathIndex.get(edge.from_path)!;
      const ib = pathIndex.get(edge.to_path)!;
      const dx = x[ib]! - x[ia]!;
      const dy = y[ib]! - y[ia]!;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = (d * d) / k;
      vx[ia]! += (dx / d) * f;
      vy[ia]! += (dy / d) * f;
      vx[ib]! -= (dx / d) * f;
      vy[ib]! -= (dy / d) * f;
    }

    // Cluster gravity: pull each node toward its folder center
    inputNodes.forEach((node, i) => {
      const [cx, cy] = centers.get(node.folder) ?? [CANVAS_SIZE / 2, CANVAS_SIZE / 2];
      vx[i]! += (cx - x[i]!) * GRAVITY;
      vy[i]! += (cy - y[i]!) * GRAVITY;
    });

    // Apply velocities clamped to temperature (no hard boundary — normalize after)
    for (let i = 0; i < n; i++) {
      const speed = Math.sqrt(vx[i]! * vx[i]! + vy[i]! * vy[i]!) || 0.01;
      const factor = Math.min(speed, temp) / speed;
      x[i] = x[i]! + vx[i]! * factor;
      y[i] = y[i]! + vy[i]! * factor;
    }
  }

  // Normalize positions to fill [NORMALIZE_MARGIN, CANVAS_SIZE - NORMALIZE_MARGIN]
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i]! < minX) minX = x[i]!;
    if (x[i]! > maxX) maxX = x[i]!;
    if (y[i]! < minY) minY = y[i]!;
    if (y[i]! > maxY) maxY = y[i]!;
  }
  const usable = CANVAS_SIZE - 2 * NORMALIZE_MARGIN;
  const rangeX = Math.max(1, maxX - minX);
  const rangeY = Math.max(1, maxY - minY);
  const normScale = Math.min(usable / rangeX, usable / rangeY);
  const offX = NORMALIZE_MARGIN + (usable - rangeX * normScale) / 2 - minX * normScale;
  const offY = NORMALIZE_MARGIN + (usable - rangeY * normScale) / 2 - minY * normScale;
  for (let i = 0; i < n; i++) {
    x[i] = x[i]! * normScale + offX;
    y[i] = y[i]! * normScale + offY;
  }

  const nodes: LayoutNode[] = inputNodes.map((node, i) => ({
    path: node.path,
    title: node.title,
    domain: node.domain,
    folder: node.folder,
    x: x[i]!,
    y: y[i]!,
  }));

  return { nodes, edges: relevantEdges, width: CANVAS_SIZE, height: CANVAS_SIZE };
}
