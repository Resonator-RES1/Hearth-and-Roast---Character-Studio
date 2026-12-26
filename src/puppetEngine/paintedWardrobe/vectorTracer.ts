/**
 * Hearth & Roast — Deterministic Raster-to-Vector Contour Tracer
 *
 * Pure math module converting palette-indexed pixel grids into normalized
 * [0, 1] closed SVG/Path2D vector paths with evenodd hole support and
 * optional Ligne Claire corner-cutting quadratic Bézier smoothing.
 */

import { DEFAULT_VECTORIZE_SETTINGS, PAINTED_HEX_RE } from './slotRegistry';
import type {
  PaintedGridResolution,
  PaintedPieceDesign,
  VectorPathShape,
  VectorizeSettings,
} from '../types';

interface GridPoint {
  x: number;
  y: number;
}

interface DirectedEdge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dir: 0 | 1 | 2 | 3; // 0=East, 1=South, 2=West, 3=North
  used: boolean;
}

function fmtUv(n: number): string {
  const rounded = Math.round(n * 10000) / 10000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Extracts all closed orthogonal boundary loops for a single color index.
 * Uses right-most turn priority at 4-way diagonal vertices so touching corners
 * decompose into clean, non-self-intersecting closed loops (supporting holes).
 */
function traceColorBoundaryLoops(
  pixels: readonly number[],
  res: number,
  colorIndex: number
): GridPoint[][] {
  const edges: DirectedEdge[] = [];
  const outgoing = new Map<number, DirectedEdge[]>();

  const vertexKey = (x: number, y: number) => y * (res + 1) + x;
  const addEdge = (x0: number, y0: number, x1: number, y1: number, dir: 0 | 1 | 2 | 3) => {
    const e: DirectedEdge = { x0, y0, x1, y1, dir, used: false };
    edges.push(e);
    const k = vertexKey(x0, y0);
    let bucket = outgoing.get(k);
    if (!bucket) {
      bucket = [];
      outgoing.set(k, bucket);
    }
    bucket.push(e);
  };

  const at = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= res || y >= res) return 0;
    return pixels[y * res + x] ?? 0;
  };

  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      if (at(x, y) !== colorIndex) continue;
      if (at(x, y - 1) !== colorIndex) addEdge(x, y, x + 1, y, 0);
      if (at(x + 1, y) !== colorIndex) addEdge(x + 1, y, x + 1, y + 1, 1);
      if (at(x, y + 1) !== colorIndex) addEdge(x + 1, y + 1, x, y + 1, 2);
      if (at(x - 1, y) !== colorIndex) addEdge(x, y + 1, x, y, 3);
    }
  }

  const loops: GridPoint[][] = [];

  for (const startEdge of edges) {
    if (startEdge.used) continue;

    const pts: GridPoint[] = [];
    let curr: DirectedEdge | undefined = startEdge;
    let guard = 0;
    const maxSteps = edges.length + 2;

    while (curr && !curr.used && guard < maxSteps) {
      guard++;
      curr.used = true;
      pts.push({ x: curr.x0, y: curr.y0 });

      const nextBucket = outgoing.get(vertexKey(curr.x1, curr.y1));
      if (!nextBucket || nextBucket.length === 0) break;

      const available = nextBucket.filter((e) => !e.used);
      if (available.length === 0) break;

      if (available.length === 1) {
        curr = available[0];
      } else {
        // Right-most turn preference: turnRight = (dir + 1) % 4, straight = dir, left = (dir + 3) % 4
        const dir = curr.dir;
        const preferredOrder: number[] = [
          (dir + 1) & 3,
          dir,
          (dir + 3) & 3,
          (dir + 2) & 3,
        ];
        curr =
          preferredOrder
            .map((d: number) => available.find((e: DirectedEdge) => e.dir === d))
            .find((e): e is DirectedEdge => Boolean(e)) ?? available[0];
      }
    }

    if (pts.length >= 3) {
      loops.push(simplifyCollinearLoop(pts));
    }
  }

  return loops;
}

/** Removes redundant collinear vertices along straight horizontal or vertical spans */
function simplifyCollinearLoop(pts: GridPoint[]): GridPoint[] {
  const n = pts.length;
  if (n <= 3) return pts;
  const out: GridPoint[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const cross = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(cross) > 1e-6) {
      out.push(curr);
    }
  }
  return out.length >= 3 ? out : pts;
}

/**
 * Relaxes consecutive 1-cell diagonal staircase vertices toward edge midpoints
 * while preserving long straight structural spans (stripes, hems, collars).
 */
function relaxStaircaseLoop(pts: GridPoint[], strength: number): GridPoint[] {
  const n = pts.length;
  if (n < 4) return pts;

  const dist = (a: GridPoint, b: GridPoint) => Math.hypot(b.x - a.x, b.y - a.y);

  const out: GridPoint[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const lIn = dist(prev, curr);
    const lOut = dist(curr, next);

    // Only relax short pixel-staircase corners; keep long straight edges crisp!
    if (lIn <= 1.55 && lOut <= 1.55) {
      const avgX = (prev.x + next.x) * 0.5;
      const avgY = (prev.y + next.y) * 0.5;
      const w = 0.48 * strength;
      out[i] = {
        x: curr.x + (avgX - curr.x) * w,
        y: curr.y + (avgY - curr.y) * w,
      };
    } else if (Math.min(lIn, lOut) <= 1.55 && Math.max(lIn, lOut) <= 2.5) {
      const avgX = (prev.x + next.x) * 0.5;
      const avgY = (prev.y + next.y) * 0.5;
      const w = 0.24 * strength;
      out[i] = {
        x: curr.x + (avgX - curr.x) * w,
        y: curr.y + (avgY - curr.y) * w,
      };
    } else {
      out[i] = curr;
    }
  }
  return out;
}

/** Formats a single closed loop into normalized [0,1] SVG path data */
function formatLoopToUvPath(
  rawPts: GridPoint[],
  res: number,
  settings: VectorizeSettings
): string {
  const smoothness = Math.max(0, Math.min(1, settings.smoothness));
  const invRes = 1 / res;

  if (settings.mode === 'crisp' || smoothness <= 0.01) {
    const parts: string[] = [];
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      parts.push(`${i === 0 ? 'M' : 'L'}${fmtUv(p.x * invRes)} ${fmtUv(p.y * invRes)}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }

  // Smooth Ligne Claire vector mode:
  // 1. Relax 1-cell diagonal staircases so curved motifs lose jagged teeth
  let pts = rawPts;
  if (smoothness >= 0.25) {
    pts = relaxStaircaseLoop(pts, smoothness);
    if (smoothness >= 0.65) {
      pts = relaxStaircaseLoop(pts, smoothness * 0.72);
    }
  }

  // 2. Corner-cutting quadratic Bézier tangent fillets at every vertex
  const n = pts.length;
  const maxCut = 0.2 + smoothness * 0.62; // in grid cells
  const segStarts: GridPoint[] = new Array(n);
  const segEnds: GridPoint[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const dxIn = curr.x - prev.x;
    const dyIn = curr.y - prev.y;
    const lIn = Math.hypot(dxIn, dyIn) || 1;

    const dxOut = next.x - curr.x;
    const dyOut = next.y - curr.y;
    const lOut = Math.hypot(dxOut, dyOut) || 1;

    const cutIn = Math.min(lIn * 0.48, maxCut);
    const cutOut = Math.min(lOut * 0.48, maxCut);

    segStarts[i] = {
      x: curr.x - (dxIn / lIn) * cutIn,
      y: curr.y - (dyIn / lIn) * cutIn,
    };
    segEnds[i] = {
      x: curr.x + (dxOut / lOut) * cutOut,
      y: curr.y + (dyOut / lOut) * cutOut,
    };
  }

  const parts: string[] = [
    `M${fmtUv(segStarts[0].x * invRes)} ${fmtUv(segStarts[0].y * invRes)}`,
  ];

  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const end = segEnds[i];
    const nextStart = segStarts[(i + 1) % n];

    parts.push(
      `Q${fmtUv(curr.x * invRes)} ${fmtUv(curr.y * invRes)} ${fmtUv(end.x * invRes)} ${fmtUv(end.y * invRes)}`
    );

    if (Math.hypot(nextStart.x - end.x, nextStart.y - end.y) > 0.015) {
      parts.push(`L${fmtUv(nextStart.x * invRes)} ${fmtUv(nextStart.y * invRes)}`);
    }
  }

  parts.push('Z');
  return parts.join(' ');
}

/**
 * Deterministic Raster-to-Vector Converter.
 * Traces a palette-indexed pixel grid into normalized [0, 1] closed SVG paths
 * with zero bitmap upscaling and full evenodd hole support.
 */
export function tracePixelGridToVectors(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  palette: readonly string[],
  settings: VectorizeSettings = DEFAULT_VECTORIZE_SETTINGS
): VectorPathShape[] {
  const usedColorIndices = new Set<number>();
  const expectedLen = resolution * resolution;
  for (let i = 0; i < expectedLen; i++) {
    const c = pixels[i] ?? 0;
    if (c > 0 && c < palette.length && PAINTED_HEX_RE.test(palette[c])) {
      usedColorIndices.add(c);
    }
  }

  if (usedColorIndices.size === 0) return [];

  const sortedIndices = Array.from(usedColorIndices).sort((a, b) => a - b);
  const shapes: VectorPathShape[] = [];

  for (const cIdx of sortedIndices) {
    const color = palette[cIdx];
    const loops = traceColorBoundaryLoops(pixels, resolution, cIdx);
    if (loops.length === 0) continue;
    const d = loops.map((loop) => formatLoopToUvPath(loop, resolution, settings)).join(' ');
    if (d) {
      shapes.push({ color, d });
    }
  }

  return shapes;
}

/** Recompiles frontVectors and backVectors deterministically from a piece's pixel grids */
export function compilePieceVectors(piece: PaintedPieceDesign): PaintedPieceDesign {
  const settings: VectorizeSettings = {
    mode: piece.vectorize?.mode === 'crisp' ? 'crisp' : 'smooth',
    smoothness:
      typeof piece.vectorize?.smoothness === 'number' && Number.isFinite(piece.vectorize.smoothness)
        ? Math.max(0, Math.min(1, piece.vectorize.smoothness))
        : DEFAULT_VECTORIZE_SETTINGS.smoothness,
  };
  return {
    ...piece,
    vectorize: settings,
    frontVectors: tracePixelGridToVectors(piece.frontPixels, piece.resolution, piece.palette, settings),
    backVectors: tracePixelGridToVectors(piece.backPixels, piece.resolution, piece.palette, settings),
  };
}
