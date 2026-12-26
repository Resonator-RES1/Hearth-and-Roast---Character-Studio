/**
 * Hearth & Roast — Shared 3D Architectural Mesh Batch Collector & Metrics
 *
 * Pure, DOM-free & WebGL-free geometry accumulator shared across `wallBuilder.ts`,
 * `timberBuilder.ts`, and `glasshouseBuilder.ts`. Enforces strict counter-clockwise
 * outward winding for `@pixi/3d` back-face culling.
 */

import { COMPOSITE_METRICS } from './compositeCompiler';
import type { MaterialSlotId } from '../dioramaMaterials/slots';
import { ISO_3D_Y_SCALE } from '../dioramaSpatial/dioramaCamera/pixi3dCamera';

export interface CompiledAuxiliaryMeshBatch {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

export interface Compiled3DMeshBatch extends CompiledAuxiliaryMeshBatch {
  slotId: MaterialSlotId;
}

export interface Compiled3DLineBatch {
  positions: Float32Array;
  segmentCount: number;
}

export interface SconceGlowAnchor3D {
  id: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  inX: number;
  inY: number;
  phase: number;
  /** Host plaster wall orientation ('H' runs along worldX, 'V' runs along worldY) */
  orientation: 'H' | 'V';
  /** Sconce center coordinate along host wall span axis */
  sCoord: number;
  /** Interior plaster wall face coordinate along perpendicular axis */
  wallFaceCoord: number;
  /** Clamped plaster span min/max along host wall so glow decals never overhang corners */
  wallMinS: number;
  wallMaxS: number;
}

export type InkStrokeTier = 'heavy' | 'medium' | 'hairline';

/** 3-Tier Ligne Claire Ink Stroke System canonical geometry metrics (§5) */
export const INK_HEAVY_HALF_RADIUS = 0.018; // 0.036T chamfered 4-sided 3D ribbon (outer silhouettes only)
export const INK_MEDIUM_HALF_RADIUS = 0.0055; // 0.011T slim interior structural seam ribbon (rendered soft)
export const INK_OUTWARD_CLEARANCE_BIAS = 0.006; // +0.006T outward along miter bisector
export const INK_CORNER_FACE_BIAS = 0.004; // +0.004T along exposed corner face normal
export const INK_ENDPOINT_WELD_EXT = 0.004; // 0.004T weld extension into piers/headers/collars
export const INK_MAX_MITER_SCALE = 1.8; // Clamped miter extension (1 / max(0.55, dot))
export const INK_HAIRLINE_LIFT_Z = 0.004; // +0.004T lift above floor slab for 1px floor grid

export type AuxiliaryBatchId =
  | 'windowGlass'
  | 'sconceBrass'
  | 'sconceBulb'
  | 'sconceGlow'
  | 'closingDoor'
  | 'closingDoorSign'
  | 'baseboardAo'
  | 'inkHeavy'
  | 'inkMedium';

export interface CompiledFixtureMetrics {
  archedWindows: number;
  vaultBays: number;
  cutawayCollars: number;
  sconces: number;
  stationToeKicks: number;
  stationRails: number;
  blankingPlugs: number;
}

export interface CompiledInkMetrics {
  heavyTriangles: number;
  mediumTriangles: number;
  hairlineSegments: number;
  curvedRibbons: number;
}

export interface CurveInkRibbonData {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  ringCount: number;
  maxMiterScale: number;
}

/**
 * Pure deterministic Host-Axis-Anchored 4-Sided Chamfered 3D Ink Ribbon Generator (§5).
 * Locks the curve binormal `B_i = normalize(hostBinormalWorld)` to the curve's host plane normal
 * so S-curve inflection elbows and barrel-vault crowns never suffer Frenet-Serret twisting.
 * Clamps interior miter joins to `1.8×` (`1 / max(0.55, dot(M_i, N_i))`), applies `+0.006T`
 * outward clearance bias, extends endpoints by `0.004T`, and caps both ends.
 */
export function buildCurveInkRibbonGeometry(
  pointsWorld: ReadonlyArray<readonly [number, number, number]>,
  hostBinormalWorld: readonly [number, number, number],
  halfRadius: number,
  options?: {
    outwardRefWorld?: readonly [number, number, number];
    outwardBias?: number;
    cornerFaceBias?: number;
    endpointWeldExt?: number;
    capEnds?: boolean;
  }
): CurveInkRibbonData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  if (pointsWorld.length < 2 || halfRadius <= 0) {
    return { positions, normals, uvs, indices, ringCount: 0, maxMiterScale: 1 };
  }

  // Convert world [wx, wy, wz] -> Pixi3D scene [x, y, z] = [wx, wz * ISO_3D_Y_SCALE, wy]
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < pointsWorld.length; i++) {
    const p = pointsWorld[i];
    const sx = p[0];
    const sy = p[2] * ISO_3D_Y_SCALE;
    const sz = p[1];
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      if (Math.hypot(sx - prev[0], sy - prev[1], sz - prev[2]) < 1e-5) continue;
    }
    pts.push([sx, sy, sz]);
  }
  if (pts.length < 2) {
    return { positions, normals, uvs, indices, ringCount: 0, maxMiterScale: 1 };
  }

  // Convert locked host binormal & outward reference vector into Pixi3D scene space
  let bx = hostBinormalWorld[0];
  let by = hostBinormalWorld[2];
  let bz = hostBinormalWorld[1];
  const bLen = Math.hypot(bx, by, bz);
  if (bLen > 1e-6) {
    bx /= bLen;
    by /= bLen;
    bz /= bLen;
  } else {
    bx = 0;
    by = 0;
    bz = 1;
  }

  const refW = options?.outwardRefWorld ?? [0, 0, 1];
  let rx = refW[0];
  let ry = refW[2];
  let rz = refW[1];
  const rLen = Math.hypot(rx, ry, rz);
  if (rLen > 1e-6) {
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;
  } else {
    rx = 0;
    ry = 1;
    rz = 0;
  }

  const weldExt = options?.endpointWeldExt ?? INK_ENDPOINT_WELD_EXT;
  if (weldExt > 0) {
    const t0x = pts[1][0] - pts[0][0];
    const t0y = pts[1][1] - pts[0][1];
    const t0z = pts[1][2] - pts[0][2];
    const l0 = Math.hypot(t0x, t0y, t0z) || 1;
    pts[0] = [
      pts[0][0] - (t0x / l0) * weldExt,
      pts[0][1] - (t0y / l0) * weldExt,
      pts[0][2] - (t0z / l0) * weldExt,
    ];
    const last = pts.length - 1;
    const t1x = pts[last][0] - pts[last - 1][0];
    const t1y = pts[last][1] - pts[last - 1][1];
    const t1z = pts[last][2] - pts[last - 1][2];
    const l1 = Math.hypot(t1x, t1y, t1z) || 1;
    pts[last] = [
      pts[last][0] + (t1x / l1) * weldExt,
      pts[last][1] + (t1y / l1) * weldExt,
      pts[last][2] + (t1z / l1) * weldExt,
    ];
  }

  // Compute twist-free in-plane segment normals Nseg = globalSign * normalize(B_host × Tseg)
  const segCount = pts.length - 1;
  const rawSegNormals: Array<[number, number, number]> = [];
  let bestAlignAbs = -1;
  let globalSign = 1;

  for (let s = 0; s < segCount; s++) {
    const dx = pts[s + 1][0] - pts[s][0];
    const dy = pts[s + 1][1] - pts[s][1];
    const dz = pts[s + 1][2] - pts[s][2];
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / dLen;
    const ty = dy / dLen;
    const tz = dz / dLen;

    let nx = by * tz - bz * ty;
    let ny = bz * tx - bx * tz;
    let nz = bx * ty - by * tx;
    let nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-5) {
      // Degenerate parallel tangent fallback: orthogonalize against reference
      nx = ry * tz - rz * ty;
      ny = rz * tx - rx * tz;
      nz = rx * ty - ry * tx;
      nLen = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    rawSegNormals.push([nx, ny, nz]);

    const align = nx * rx + ny * ry + nz * rz;
    if (Math.abs(align) > bestAlignAbs) {
      bestAlignAbs = Math.abs(align);
      globalSign = align < 0 ? -1 : 1;
    }
  }

  const segNormals: Array<[number, number, number]> = rawSegNormals.map((n) => [
    n[0] * globalSign,
    n[1] * globalSign,
    n[2] * globalSign,
  ]);

  const outwardBias = options?.outwardBias ?? INK_OUTWARD_CLEARANCE_BIAS;
  const cornerFaceBias = options?.cornerFaceBias ?? 0;
  const rings: Array<[[number, number, number], [number, number, number], [number, number, number], [number, number, number]]> = [];
  const centers: Array<[number, number, number]> = [];
  let maxMiterScale = 1;

  for (let i = 0; i < pts.length; i++) {
    let mx: number;
    let my: number;
    let mz: number;
    let miterK = 1;

    if (i === 0) {
      [mx, my, mz] = segNormals[0];
    } else if (i === pts.length - 1) {
      [mx, my, mz] = segNormals[segCount - 1];
    } else {
      const nPrev = segNormals[i - 1];
      const nNext = segNormals[i];
      mx = nPrev[0] + nNext[0];
      my = nPrev[1] + nNext[1];
      mz = nPrev[2] + nNext[2];
      const mLen = Math.hypot(mx, my, mz);
      if (mLen > 1e-5) {
        mx /= mLen;
        my /= mLen;
        mz /= mLen;
        const cosHalf = mx * nNext[0] + my * nNext[1] + mz * nNext[2];
        miterK = Math.min(INK_MAX_MITER_SCALE, 1 / Math.max(0.55, cosHalf));
      } else {
        [mx, my, mz] = nNext;
      }
    }
    if (miterK > maxMiterScale) maxMiterScale = miterK;

    const p = pts[i];
    const cx = p[0] + mx * outwardBias + bx * cornerFaceBias;
    const cy = p[1] + my * outwardBias + by * cornerFaceBias;
    const cz = p[2] + mz * outwardBias + bz * cornerFaceBias;
    centers.push([cx, cy, cz]);

    const rM = halfRadius * miterK;
    const rB = halfRadius;
    rings.push([
      [cx + mx * rM, cy + my * rM, cz + mz * rM],
      [cx + bx * rB, cy + by * rB, cz + bz * rB],
      [cx - mx * rM, cy - my * rM, cz - mz * rM],
      [cx - bx * rB, cy - by * rB, cz - bz * rB],
    ]);
  }

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    outHint: [number, number, number]
  ) => {
    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-7) return;
    nx /= len;
    ny /= len;
    nz /= len;
    const dot = nx * outHint[0] + ny * outHint[1] + nz * outHint[2];
    const flip = dot < 0;
    if (flip) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const base = positions.length / 3;
    const verts = flip ? [a, d, c, b] : [a, b, c, d];
    for (let k = 0; k < 4; k++) {
      positions.push(verts[k][0], verts[k][1], verts[k][2]);
      normals.push(nx, ny, nz);
      uvs.push(k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Connect consecutive 4-sided chamfered rings (4 quads = 8 triangles per segment)
  for (let i = 0; i < rings.length - 1; i++) {
    const rA = rings[i];
    const rB = rings[i + 1];
    const cMidX = (centers[i][0] + centers[i + 1][0]) * 0.5;
    const cMidY = (centers[i][1] + centers[i + 1][1]) * 0.5;
    const cMidZ = (centers[i][2] + centers[i + 1][2]) * 0.5;
    for (let f = 0; f < 4; f++) {
      const fNext = (f + 1) % 4;
      const a = rA[f];
      const b = rB[f];
      const c = rB[fNext];
      const d = rA[fNext];
      const qMidX = (a[0] + b[0] + c[0] + d[0]) * 0.25 - cMidX;
      const qMidY = (a[1] + b[1] + c[1] + d[1]) * 0.25 - cMidY;
      const qMidZ = (a[2] + b[2] + c[2] + d[2]) * 0.25 - cMidZ;
      pushQuad(a, b, c, d, [qMidX, qMidY, qMidZ]);
    }
  }

  // Cap both ends to prevent corner light leaks
  if (options?.capEnds !== false) {
    const t0x = pts[0][0] - pts[1][0];
    const t0y = pts[0][1] - pts[1][1];
    const t0z = pts[0][2] - pts[1][2];
    pushQuad(rings[0][0], rings[0][1], rings[0][2], rings[0][3], [t0x, t0y, t0z]);

    const last = rings.length - 1;
    const t1x = pts[last][0] - pts[last - 1][0];
    const t1y = pts[last][1] - pts[last - 1][1];
    const t1z = pts[last][2] - pts[last - 1][2];
    pushQuad(rings[last][0], rings[last][1], rings[last][2], rings[last][3], [t1x, t1y, t1z]);
  }

  return {
    positions,
    normals,
    uvs,
    indices,
    ringCount: rings.length,
    maxMiterScale,
  };
}

export interface Compiled3DWorldMeshes {
  /** Opaque & translucent material batches grouped by MaterialSlotId */
  batches: Compiled3DMeshBatch[];
  /** Hairline Tier (1px WebGL line-list) for subtle floor tile grids & open-zone inlay seams */
  inkLines: Compiled3DLineBatch;
  /** Heavy Tier (0.036T 4-sided chamfered 3D ink ribbons) for outer silhouettes, S-curves & collars */
  inkHeavyBatch: CompiledAuxiliaryMeshBatch | null;
  /** Medium Tier (0.018T 4-sided chamfered 3D ink ribbons) for structural trim, arches & vault ribs */
  inkMediumBatch: CompiledAuxiliaryMeshBatch | null;
  /** Dedicated dual-state arched window glass sub-mesh (clear daylight <-> night emissive amber) */
  windowGlassBatch: CompiledAuxiliaryMeshBatch | null;
  /** Dedicated 3D geometric brass wall sconce frames (#8B5E34) */
  sconceBrassBatch: CompiledAuxiliaryMeshBatch | null;
  /** Dedicated 3D emissive diffuser bulbs inside geometric wall sconces (#FFD97D) */
  sconceBulbBatch: CompiledAuxiliaryMeshBatch | null;
  /** Dedicated warm additive radial wall glow pools behind geometric sconces (#20) */
  sconceGlowBatch: CompiledAuxiliaryMeshBatch | null;
  /** Deterministic world-space anchors for additive radial sconce glow decals */
  sconceAnchors: SconceGlowAnchor3D[];
  /** Dedicated 3D wooden paneled entry door shown automatically during 22:45 Closing */
  closingDoorBatch: CompiledAuxiliaryMeshBatch | null;
  /** Dedicated UV-mapped "CLOSED" wooden sign hanging on the Closing entry door */
  closingDoorSignBatch: CompiledAuxiliaryMeshBatch | null;
  /** Z5 interior baseboard floor-contact AO strips (u=0 at wall -> u=1 clear floor) */
  baseboardAoBatch: CompiledAuxiliaryMeshBatch | null;
  /** Deterministic component emission counters for Tier 3 & Tier 4 architectural elements */
  fixtureMetrics: CompiledFixtureMetrics;
  /** Deterministic 3-tier ink geometry counters */
  inkMetrics: CompiledInkMetrics;
  totalTriangles: number;
  totalVertices: number;
}

/** Uniform full-height eave header top & bottom elevations (3.55T–4.00T) */
export const UNIFORM_WALL_PLATE_TOP_Z = COMPOSITE_METRICS.wallHeightFull; // 4.00T
export const UNIFORM_WALL_PLATE_BOT_Z = COMPOSITE_METRICS.eaveHeaderBottomZ; // 3.55T
/** Unified flat lower dado band datum (0.00T–1.00T) */
export const CONTINUOUS_BASEBOARD_H = COMPOSITE_METRICS.dadoBandHeight; // 1.00T
/** Canonical solid masonry wall half-thickness (0.45T / 2 = 0.225T) */
export const VISUAL_WALL_HALF_T = COMPOSITE_METRICS.wallThickness * 0.5; // 0.225T
export const GLASS_CURB_H = COMPOSITE_METRICS.glassCurbHeight; // 0.35T

export function junctionVertexKey(x: number, y: number): string {
  return `${Math.round(x * 100)},${Math.round(y * 100)}`;
}

export function newelPostKey(x: number, y: number): string {
  return `${Math.round(x * 5)},${Math.round(y * 5)}`;
}

interface MutableBatchBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

export class MeshBatchCollector {
  private readonly builders = new Map<MaterialSlotId, MutableBatchBuilder>();
  private readonly auxBuilders = new Map<AuxiliaryBatchId, MutableBatchBuilder>();
  readonly inkLinePositions: number[] = [];
  readonly sconceAnchors: SconceGlowAnchor3D[] = [];
  readonly emittedNewelKeys = new Set<string>();
  readonly emittedCutawayPostKeys = new Set<string>();
  readonly emittedPierKeys = new Set<string>();
  private curvedInkRibbonCount = 0;
  readonly fixtureMetrics: CompiledFixtureMetrics = {
    archedWindows: 0,
    vaultBays: 0,
    cutawayCollars: 0,
    sconces: 0,
    stationToeKicks: 0,
    stationRails: 0,
    blankingPlugs: 0,
  };

  private getBuilder(slotId: MaterialSlotId): MutableBatchBuilder {
    let b = this.builders.get(slotId);
    if (!b) {
      b = { positions: [], normals: [], uvs: [], indices: [] };
      this.builders.set(slotId, b);
    }
    return b;
  }

  private getAuxBuilder(auxId: AuxiliaryBatchId): MutableBatchBuilder {
    let b = this.auxBuilders.get(auxId);
    if (!b) {
      b = { positions: [], normals: [], uvs: [], indices: [] };
      this.auxBuilders.set(auxId, b);
    }
    return b;
  }

  hasAuxBatch(auxId: AuxiliaryBatchId): boolean {
    const b = this.auxBuilders.get(auxId);
    return b !== undefined && b.indices.length > 0;
  }

  addAuxWorldQuad(
    auxId: AuxiliaryBatchId,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    desiredNormal3D?: [number, number, number],
    explicitUvs?: [[number, number], [number, number], [number, number], [number, number]]
  ): void {
    const a: [number, number, number] = [p0[0], p0[2] * ISO_3D_Y_SCALE, p0[1]];
    const b: [number, number, number] = [p1[0], p1[2] * ISO_3D_Y_SCALE, p1[1]];
    const c: [number, number, number] = [p2[0], p2[2] * ISO_3D_Y_SCALE, p2[1]];
    const d: [number, number, number] = [p3[0], p3[2] * ISO_3D_Y_SCALE, p3[1]];

    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-7) return;
    nx /= len;
    ny /= len;
    nz /= len;

    let flip = false;
    if (desiredNormal3D) {
      const dot = nx * desiredNormal3D[0] + ny * desiredNormal3D[1] + nz * desiredNormal3D[2];
      if (dot < 0) {
        flip = true;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }

    const batch = this.getAuxBuilder(auxId);
    const baseIdx = batch.positions.length / 3;
    const verts = flip ? [a, d, c, b] : [a, b, c, d];
    const uvSet = explicitUvs
      ? flip
        ? [explicitUvs[0], explicitUvs[3], explicitUvs[2], explicitUvs[1]]
        : explicitUvs
      : ([
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as Array<[number, number]>);

    for (let i = 0; i < 4; i++) {
      batch.positions.push(verts[i][0], verts[i][1], verts[i][2]);
      batch.normals.push(nx, ny, nz);
      batch.uvs.push(uvSet[i][0], uvSet[i][1]);
    }
    batch.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  addAuxWorldBox(
    auxId: AuxiliaryBatchId,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    options?: { skipBottom?: boolean; skipTop?: boolean; inkEdges?: boolean }
  ): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    if (maxX - minX < 1e-5 || maxY - minY < 1e-5 || maxZ - minZ < 1e-5) return;

    if (!options?.skipTop) {
      this.addAuxWorldQuad(
        auxId,
        [minX, minY, maxZ],
        [minX, maxY, maxZ],
        [maxX, maxY, maxZ],
        [maxX, minY, maxZ],
        [0, 1, 0]
      );
    }
    if (!options?.skipBottom) {
      this.addAuxWorldQuad(
        auxId,
        [minX, minY, minZ],
        [maxX, minY, minZ],
        [maxX, maxY, minZ],
        [minX, maxY, minZ],
        [0, -1, 0]
      );
    }
    this.addAuxWorldQuad(
      auxId,
      [minX, maxY, minZ],
      [maxX, maxY, minZ],
      [maxX, maxY, maxZ],
      [minX, maxY, maxZ],
      [0, 0, 1]
    );
    this.addAuxWorldQuad(
      auxId,
      [maxX, minY, minZ],
      [minX, minY, minZ],
      [minX, minY, maxZ],
      [maxX, minY, maxZ],
      [0, 0, -1]
    );
    this.addAuxWorldQuad(
      auxId,
      [maxX, maxY, minZ],
      [maxX, minY, minZ],
      [maxX, minY, maxZ],
      [maxX, maxY, maxZ],
      [1, 0, 0]
    );
    this.addAuxWorldQuad(
      auxId,
      [minX, minY, minZ],
      [minX, maxY, minZ],
      [minX, maxY, maxZ],
      [minX, minY, maxZ],
      [-1, 0, 0]
    );

    if (options?.inkEdges) {
      this.addInkSegment(minX, minY, maxZ, maxX, minY, maxZ);
      this.addInkSegment(maxX, minY, maxZ, maxX, maxY, maxZ);
      this.addInkSegment(maxX, maxY, maxZ, minX, maxY, maxZ);
      this.addInkSegment(minX, maxY, maxZ, minX, minY, maxZ);
      this.addInkSegment(minX, minY, minZ, minX, minY, maxZ);
      this.addInkSegment(maxX, minY, minZ, maxX, minY, maxZ);
      this.addInkSegment(maxX, maxY, minZ, maxX, maxY, maxZ);
      this.addInkSegment(minX, maxY, minZ, minX, maxY, maxZ);
    }
  }

  /**
   * Emits a Z5 floor-contact AO strip flush along an interior wall face (`z = 0.006`),
   * with `u = 0` at the wall seam and `u = 1` feathering cleanly `aoDepth` tiles inward.
   */
  addBaseboardAoStrip(
    orientation: 'H' | 'V',
    centerConst: number,
    halfT: number,
    s0: number,
    s1: number,
    inwardSign: 1 | -1,
    aoDepth = 0.36
  ): void {
    const a = Math.min(s0, s1);
    const b = Math.max(s0, s1);
    if (b - a < 0.04) return;
    const zAo = 0.006;
    const pNear = inwardSign > 0 ? halfT + 0.012 : -halfT - 0.012;
    const pFar = inwardSign > 0 ? pNear + aoDepth : pNear - aoDepth;

    const pt = (s: number, perp: number): [number, number, number] =>
      orientation === 'H' ? [s, centerConst + perp, zAo] : [centerConst + perp, s, zAo];

    this.addAuxWorldQuad(
      'baseboardAo',
      pt(a, pNear),
      pt(a, pFar),
      pt(b, pFar),
      pt(b, pNear),
      [0, 1, 0],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]
    );
  }

  /**
   * Appends a continuous twist-free 4-sided chamfered 3D ink ribbon along an arbitrary
   * straight or curved polyline (`pointsWorld`) anchored to `hostBinormalWorld`.
   */
  addInkRibbonPolyline(
    tier: 'heavy' | 'medium',
    pointsWorld: ReadonlyArray<readonly [number, number, number]>,
    hostBinormalWorld: readonly [number, number, number],
    options?: {
      outwardRefWorld?: readonly [number, number, number];
      outwardBias?: number;
      cornerFaceBias?: number;
      endpointWeldExt?: number;
      capEnds?: boolean;
    }
  ): void {
    if (pointsWorld.length < 2) return;
    const halfRadius = tier === 'heavy' ? INK_HEAVY_HALF_RADIUS : INK_MEDIUM_HALF_RADIUS;
    const ribbon = buildCurveInkRibbonGeometry(pointsWorld, hostBinormalWorld, halfRadius, options);
    if (ribbon.indices.length === 0) return;

    const batch = this.getAuxBuilder(tier === 'heavy' ? 'inkHeavy' : 'inkMedium');
    const baseIdx = batch.positions.length / 3;
    for (let i = 0; i < ribbon.positions.length; i++) {
      batch.positions.push(ribbon.positions[i]);
      batch.normals.push(ribbon.normals[i]);
    }
    for (let i = 0; i < ribbon.uvs.length; i++) {
      batch.uvs.push(ribbon.uvs[i]);
    }
    for (let i = 0; i < ribbon.indices.length; i++) {
      batch.indices.push(baseIdx + ribbon.indices[i]);
    }
    if (pointsWorld.length >= 3) {
      this.curvedInkRibbonCount += 1;
    }
  }

  addInkSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    tier: InkStrokeTier = 'medium'
  ): void {
    if (tier === 'hairline') {
      this.inkLinePositions.push(
        ax,
        az * ISO_3D_Y_SCALE,
        ay,
        bx,
        bz * ISO_3D_Y_SCALE,
        by
      );
      return;
    }

    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const horiz = Math.hypot(dx, dy);
    const isVertical = Math.abs(dz) > horiz;
    const hostBinormal: [number, number, number] = isVertical
      ? [1, 0, 0]
      : Math.abs(dx) >= Math.abs(dy)
        ? [0, 1, 0]
        : [1, 0, 0];
    const outwardRef: [number, number, number] = isVertical ? [0, 1, 0] : [0, 0, 1];
    this.addInkRibbonPolyline(
      tier,
      [
        [ax, ay, az],
        [bx, by, bz],
      ],
      hostBinormal,
      {
        outwardRefWorld: outwardRef,
        outwardBias: isVertical ? 0.002 : 0.004,
        endpointWeldExt: INK_ENDPOINT_WELD_EXT,
      }
    );
  }

  /**
   * World-space tile-locked UV density per material slot (repeats per world tile).
   * Ensures arbitrary freeform L/U-shaped rooms, walls, and roofs maintain uniform
   * texel density with zero stretching across non-8×8 polygons.
   */
  private getSlotUvScale(slotId: MaterialSlotId): number {
    switch (slotId) {
      case 'butter_cream_plaster':
        return 0.35;
      case 'oak_floorboards':
      case 'umber_timber':
        return 0.45;
      case 'flagstone':
        return 0.42;
      case 'tinted_glass':
        return 0.48;
      case 'cream_checker_tile':
      case 'terracotta_brick':
      case 'terracotta_pavers':
      case 'cut_stone':
      case 'plaster_cap':
      case 'sage_metal':
      default:
        return 0.5;
    }
  }

  addWorldQuad(
    slotId: MaterialSlotId,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    desiredNormal3D?: [number, number, number],
    explicitUvs?: [[number, number], [number, number], [number, number], [number, number]]
  ): void {
    const a: [number, number, number] = [p0[0], p0[2] * ISO_3D_Y_SCALE, p0[1]];
    const b: [number, number, number] = [p1[0], p1[2] * ISO_3D_Y_SCALE, p1[1]];
    const c: [number, number, number] = [p2[0], p2[2] * ISO_3D_Y_SCALE, p2[1]];
    const d: [number, number, number] = [p3[0], p3[2] * ISO_3D_Y_SCALE, p3[1]];
    this.addQuad3D(slotId, a, b, c, d, desiredNormal3D, explicitUvs);
  }

  addQuad3D(
    slotId: MaterialSlotId,
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    desiredNormal3D?: [number, number, number],
    explicitUvs?: [[number, number], [number, number], [number, number], [number, number]]
  ): void {
    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-7) return;
    nx /= len;
    ny /= len;
    nz /= len;

    let flip = false;
    if (desiredNormal3D) {
      const dot = nx * desiredNormal3D[0] + ny * desiredNormal3D[1] + nz * desiredNormal3D[2];
      if (dot < 0) {
        flip = true;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }

    const batch = this.getBuilder(slotId);
    const baseIdx = batch.positions.length / 3;
    const verts = flip ? [a, d, c, b] : [a, b, c, d];
    const orderedUvs = explicitUvs
      ? flip
        ? [explicitUvs[0], explicitUvs[3], explicitUvs[2], explicitUvs[1]]
        : explicitUvs
      : null;

    const absNx = Math.abs(nx);
    const absNy = Math.abs(ny);
    const absNz = Math.abs(nz);
    const uvScale = this.getSlotUvScale(slotId);

    // Precompute vertical worldZ span for grain-aligned horizontal timber beams vs vertical posts
    let minWZ = Infinity;
    let maxWZ = -Infinity;
    let minHoriz = Infinity;
    let maxHoriz = -Infinity;
    if (!orderedUvs && (slotId === 'umber_timber' || slotId === 'sage_metal') && absNy < 0.7) {
      for (let i = 0; i < 4; i++) {
        const wz = verts[i][1] / ISO_3D_Y_SCALE;
        const wh = absNx >= absNz ? verts[i][2] : verts[i][0];
        if (wz < minWZ) minWZ = wz;
        if (wz > maxWZ) maxWZ = wz;
        if (wh < minHoriz) minHoriz = wh;
        if (wh > maxHoriz) maxHoriz = wh;
      }
    }
    const vertSpanZ = maxWZ - minWZ;
    const horizSpan = maxHoriz - minHoriz;

    for (let i = 0; i < 4; i++) {
      const vx = verts[i][0];
      const vy = verts[i][1];
      const vz = verts[i][2];
      batch.positions.push(vx, vy, vz);
      batch.normals.push(nx, ny, nz);

      if (orderedUvs) {
        batch.uvs.push(orderedUvs[i][0], orderedUvs[i][1]);
      } else if (absNy >= 0.7) {
        // Horizontal floors, wall caps, plinth rims: strict world-space (X, Y) tile-lock
        batch.uvs.push(vx * uvScale, vz * uvScale);
      } else {
        const worldZ = vy / ISO_3D_Y_SCALE;
        const horizCoord = absNx >= absNz ? vz : vx;
        const uCoord = horizCoord * uvScale;
        if (slotId === 'butter_cream_plaster') {
          // Lock plaster V strictly to world elevation [0..4.0T] so vertical gradient never stretches
          const vNorm = 0.98 - Math.max(0, Math.min(1, worldZ / UNIFORM_WALL_PLATE_TOP_Z)) * 0.96;
          batch.uvs.push(uCoord, vNorm);
        } else if (slotId === 'umber_timber' || slotId === 'sage_metal') {
          if (vertSpanZ <= 0.45 && horizSpan > vertSpanZ) {
            // Horizontal wall-plate / beam / rail: longitudinal grain runs along world horizontal span,
            // while top-bevel highlight locks to top edge (v=0.02) and contact shade to bottom (v=0.98).
            const vBeam =
              vertSpanZ > 1e-4 ? 0.98 - ((worldZ - minWZ) / vertSpanZ) * 0.96 : 0.5;
            batch.uvs.push(uCoord, vBeam);
          } else {
            // Vertical corner post / mullion: longitudinal grain runs vertically along worldZ
            const vPost =
              horizSpan > 1e-4 ? 0.04 + ((horizCoord - minHoriz) / horizSpan) * 0.92 : 0.5;
            batch.uvs.push(worldZ * uvScale, vPost);
          }
        } else {
          batch.uvs.push(uCoord, worldZ * uvScale);
        }
      }
    }

    batch.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  /**
   * Appends a single smooth triangle in Hearth & Roast world coords `(wx, wy, wz)`
   * wound counter-clockwise relative to `desiredNormal3D` (3D right-handed X/Y/Z).
   * Uses slope-aware tangent-plane world-space UVs so 45° hipped mitered glass
   * skylight facets maintain uniform, unstretched pane seams and specular sheen.
   */
  addWorldTri(
    slotId: MaterialSlotId,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    desiredNormal3D?: [number, number, number]
  ): void {
    const a: [number, number, number] = [p0[0], p0[2] * ISO_3D_Y_SCALE, p0[1]];
    const b: [number, number, number] = [p1[0], p1[2] * ISO_3D_Y_SCALE, p1[1]];
    const c: [number, number, number] = [p2[0], p2[2] * ISO_3D_Y_SCALE, p2[1]];

    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-7) return;
    nx /= len;
    ny /= len;
    nz /= len;

    let flip = false;
    if (desiredNormal3D) {
      const dot = nx * desiredNormal3D[0] + ny * desiredNormal3D[1] + nz * desiredNormal3D[2];
      if (dot < 0) {
        flip = true;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }

    // Build orthonormal surface tangent frame (T horizontal along facet base, B up the slope)
    const horizLen = Math.hypot(nx, nz);
    const tx = horizLen > 1e-4 ? -nz / horizLen : 1;
    const ty = 0;
    const tz = horizLen > 1e-4 ? nx / horizLen : 0;
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;

    const batch = this.getBuilder(slotId);
    const baseIdx = batch.positions.length / 3;
    const verts = flip ? [a, c, b] : [a, b, c];
    const uvScale = this.getSlotUvScale(slotId);
    for (let i = 0; i < 3; i++) {
      const vx = verts[i][0];
      const vy = verts[i][1];
      const vz = verts[i][2];
      batch.positions.push(vx, vy, vz);
      batch.normals.push(nx, ny, nz);
      const uSlope = (vx * tx + vy * ty + vz * tz) * uvScale;
      const vSlope = (vx * bx + vy * by + vz * bz) * uvScale;
      batch.uvs.push(uSlope, vSlope);
    }
    batch.indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
  }

  /**
   * Emits a true smooth oriented 3D rectangular beam prism running along any arbitrary
   * sloped vector from `p0` to `p1` (world coords `[wx, wy, wz]`) — zero stair-stepped boxes.
   * Projects world-space arc-length UVs along the beam axis so wood/iron grain aligns naturally.
   */
  addOrientedBeam3D(
    slotId: MaterialSlotId,
    p0: [number, number, number],
    p1: [number, number, number],
    halfWidth: number,
    halfHeight: number
  ): void {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const horizLen = Math.hypot(dx, dy);
    const len3 = Math.hypot(dx, dy, dz);
    if (len3 < 1e-5) return;

    const rx = horizLen > 1e-5 ? (-dy / horizLen) * halfWidth : halfWidth;
    const ry = horizLen > 1e-5 ? (dx / horizLen) * halfWidth : 0;

    const ax = dx / len3;
    const ay = dy / len3;
    const az = dz / len3;
    const sx = horizLen > 1e-5 ? -dy / horizLen : 1;
    const sy = horizLen > 1e-5 ? dx / horizLen : 0;
    let ux = sy * az;
    let uy = -sx * az;
    let uz = sx * ay - sy * ax;
    if (uz < 0) {
      ux = -ux;
      uy = -uy;
      uz = -uz;
    }
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux = (ux / uLen) * halfHeight;
    uy = (uy / uLen) * halfHeight;
    uz = (uz / uLen) * halfHeight;

    const off = (p: [number, number, number], sr: number, su: number): [number, number, number] => [
      p[0] + rx * sr + ux * su,
      p[1] + ry * sr + uy * su,
      p[2] + uz * su,
    ];

    const a0 = off(p0, -1, -1);
    const a1 = off(p0, 1, -1);
    const a2 = off(p0, 1, 1);
    const a3 = off(p0, -1, 1);
    const b0 = off(p1, -1, -1);
    const b1 = off(p1, 1, -1);
    const b2 = off(p1, 1, 1);
    const b3 = off(p1, -1, 1);

    const uvScale = this.getSlotUvScale(slotId);
    const u0 = (p0[0] * ax + p0[1] * ay + p0[2] * az) * uvScale;
    const u1 = u0 + len3 * uvScale;
    const topUvs: [[number, number], [number, number], [number, number], [number, number]] = [
      [u0, 0.04],
      [u0, 0.32],
      [u1, 0.32],
      [u1, 0.04],
    ];
    const botUvs: [[number, number], [number, number], [number, number], [number, number]] = [
      [u0, 0.96],
      [u1, 0.96],
      [u1, 0.68],
      [u0, 0.68],
    ];
    const sidePosUvs: [[number, number], [number, number], [number, number], [number, number]] = [
      [u0, 0.96],
      [u1, 0.96],
      [u1, 0.04],
      [u0, 0.04],
    ];
    const sideNegUvs: [[number, number], [number, number], [number, number], [number, number]] = [
      [u0, 0.96],
      [u0, 0.04],
      [u1, 0.04],
      [u1, 0.96],
    ];

    this.addWorldQuad(slotId, a3, a2, b2, b3, [ux, uz, uy], topUvs);
    this.addWorldQuad(slotId, a0, b0, b1, a1, [-ux, -uz, -uy], botUvs);
    this.addWorldQuad(slotId, a1, b1, b2, a2, [rx, 0, ry], sidePosUvs);
    this.addWorldQuad(slotId, a0, a3, b3, b0, [-rx, 0, -ry], sideNegUvs);
    this.addWorldQuad(slotId, a0, a1, a2, a3, [-ax, -az, -ay]);
    this.addWorldQuad(slotId, b1, b0, b3, b2, [ax, az, ay]);
  }

  addWorldBox(
    slotId: MaterialSlotId,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    options?: {
      topSlot?: MaterialSlotId;
      skipBottom?: boolean;
      skipTop?: boolean;
      skipN?: boolean;
      skipS?: boolean;
      skipW?: boolean;
      skipE?: boolean;
      inkTop?: boolean | 'heavy' | 'medium';
    }
  ): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    if (maxX - minX < 1e-5 || maxY - minY < 1e-5 || maxZ - minZ < 1e-5) return;

    if (!options?.skipTop) {
      this.addWorldQuad(
        options?.topSlot ?? slotId,
        [minX, minY, maxZ],
        [minX, maxY, maxZ],
        [maxX, maxY, maxZ],
        [maxX, minY, maxZ],
        [0, 1, 0]
      );
      if (options?.inkTop) {
        const tier: 'heavy' | 'medium' = options.inkTop === 'heavy' ? 'heavy' : 'medium';
        const iz = maxZ + 0.004;
        this.addInkSegment(minX, minY, iz, maxX, minY, iz, tier);
        this.addInkSegment(maxX, minY, iz, maxX, maxY, iz, tier);
        this.addInkSegment(maxX, maxY, iz, minX, maxY, iz, tier);
        this.addInkSegment(minX, maxY, iz, minX, minY, iz, tier);
      }
    }
    if (!options?.skipBottom) {
      this.addWorldQuad(
        slotId,
        [minX, minY, minZ],
        [maxX, minY, minZ],
        [maxX, maxY, minZ],
        [minX, maxY, minZ],
        [0, -1, 0]
      );
    }
    if (!options?.skipS) {
      this.addWorldQuad(
        slotId,
        [minX, maxY, minZ],
        [maxX, maxY, minZ],
        [maxX, maxY, maxZ],
        [minX, maxY, maxZ],
        [0, 0, 1]
      );
    }
    if (!options?.skipN) {
      this.addWorldQuad(
        slotId,
        [maxX, minY, minZ],
        [minX, minY, minZ],
        [minX, minY, maxZ],
        [maxX, minY, maxZ],
        [0, 0, -1]
      );
    }
    if (!options?.skipE) {
      this.addWorldQuad(
        slotId,
        [maxX, maxY, minZ],
        [maxX, minY, minZ],
        [maxX, minY, maxZ],
        [maxX, maxY, maxZ],
        [1, 0, 0]
      );
    }
    if (!options?.skipW) {
      this.addWorldQuad(
        slotId,
        [minX, minY, minZ],
        [minX, maxY, minZ],
        [minX, maxY, maxZ],
        [minX, minY, maxZ],
        [-1, 0, 0]
      );
    }
  }

  addWallPrismSlice(
    bodySlot: MaterialSlotId,
    capSlot: MaterialSlotId,
    orientation: 'H' | 'V',
    centerConst: number,
    halfT: number,
    s0: number,
    s1: number,
    zBot0: number,
    zBot1: number,
    zTop0: number,
    zTop1: number,
    capStart: boolean,
    capEnd: boolean,
    includeTopCap: boolean,
    includeInkTop: boolean,
    endCapSlot: MaterialSlotId = bodySlot,
    includeInkEnds = false,
    inkTier: 'heavy' | 'medium' = 'medium'
  ): void {
    if (s1 - s0 < 1e-4) return;
    if (Math.max(zTop0 - zBot0, zTop1 - zBot1) < 1e-4) return;

    const pt = (s: number, perp: number, z: number): [number, number, number] =>
      orientation === 'H' ? [s, centerConst + perp, z] : [centerConst + perp, s, z];

    const nPos: [number, number, number] = orientation === 'H' ? [0, 0, 1] : [1, 0, 0];
    const nNeg: [number, number, number] = orientation === 'H' ? [0, 0, -1] : [-1, 0, 0];
    const nStart: [number, number, number] = orientation === 'H' ? [-1, 0, 0] : [0, 0, -1];
    const nEnd: [number, number, number] = orientation === 'H' ? [1, 0, 0] : [0, 0, 1];

    this.addWorldQuad(
      bodySlot,
      pt(s0, halfT, zBot0),
      pt(s1, halfT, zBot1),
      pt(s1, halfT, zTop1),
      pt(s0, halfT, zTop0),
      nPos
    );
    this.addWorldQuad(
      bodySlot,
      pt(s1, -halfT, zBot1),
      pt(s0, -halfT, zBot0),
      pt(s0, -halfT, zTop0),
      pt(s1, -halfT, zTop1),
      nNeg
    );
    if (includeTopCap) {
      this.addWorldQuad(
        capSlot,
        pt(s0, -halfT, zTop0),
        pt(s0, halfT, zTop0),
        pt(s1, halfT, zTop1),
        pt(s1, -halfT, zTop1),
        [0, 1, 0]
      );
      if (includeInkTop) {
        const pA0 = pt(s0, -halfT, zTop0 + 0.004);
        const pA1 = pt(s1, -halfT, zTop1 + 0.004);
        const pB0 = pt(s0, halfT, zTop0 + 0.004);
        const pB1 = pt(s1, halfT, zTop1 + 0.004);
        this.addInkSegment(pA0[0], pA0[1], pA0[2], pA1[0], pA1[1], pA1[2], inkTier);
        this.addInkSegment(pB0[0], pB0[1], pB0[2], pB1[0], pB1[1], pB1[2], inkTier);
      }
    }
    if (zBot0 > 0.02 || zBot1 > 0.02) {
      this.addWorldQuad(
        bodySlot,
        pt(s0, halfT, zBot0),
        pt(s0, -halfT, zBot0),
        pt(s1, -halfT, zBot1),
        pt(s1, halfT, zBot1),
        [0, -1, 0]
      );
    }
    if (capStart) {
      this.addWorldQuad(
        endCapSlot,
        pt(s0, -halfT, zBot0),
        pt(s0, halfT, zBot0),
        pt(s0, halfT, zTop0),
        pt(s0, -halfT, zTop0),
        nStart
      );
      if (includeInkEnds) {
        const c0 = pt(s0, -halfT, zBot0);
        const c1 = pt(s0, halfT, zBot0);
        const c2 = pt(s0, halfT, zTop0);
        const c3 = pt(s0, -halfT, zTop0);
        this.addInkSegment(c0[0], c0[1], c0[2], c3[0], c3[1], c3[2], inkTier);
        this.addInkSegment(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], inkTier);
        this.addInkSegment(c3[0], c3[1], c3[2], c2[0], c2[1], c2[2], inkTier);
      }
    }
    if (capEnd) {
      this.addWorldQuad(
        endCapSlot,
        pt(s1, halfT, zBot1),
        pt(s1, -halfT, zBot1),
        pt(s1, -halfT, zTop1),
        pt(s1, halfT, zTop1),
        nEnd
      );
      if (includeInkEnds) {
        const c0 = pt(s1, -halfT, zBot1);
        const c1 = pt(s1, halfT, zBot1);
        const c2 = pt(s1, halfT, zTop1);
        const c3 = pt(s1, -halfT, zTop1);
        this.addInkSegment(c0[0], c0[1], c0[2], c3[0], c3[1], c3[2], inkTier);
        this.addInkSegment(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], inkTier);
        this.addInkSegment(c3[0], c3[1], c3[2], c2[0], c2[1], c2[2], inkTier);
      }
    }
  }

  finalize(): Compiled3DWorldMeshes {
    const batches: Compiled3DMeshBatch[] = [];
    let totalTriangles = 0;
    let totalVertices = 0;

    const orderedKeys = Array.from(this.builders.keys()).sort((a, b) => {
      if (a === 'tinted_glass' && b !== 'tinted_glass') return 1;
      if (b === 'tinted_glass' && a !== 'tinted_glass') return -1;
      return a < b ? -1 : a > b ? 1 : 0;
    });

    for (const slotId of orderedKeys) {
      const b = this.builders.get(slotId)!;
      if (b.indices.length === 0) continue;
      const vertexCount = b.positions.length / 3;
      const triangleCount = b.indices.length / 3;
      batches.push({
        slotId,
        positions: new Float32Array(b.positions),
        normals: new Float32Array(b.normals),
        uvs: new Float32Array(b.uvs),
        indices: new Uint32Array(b.indices),
        vertexCount,
        triangleCount,
      });
      totalTriangles += triangleCount;
      totalVertices += vertexCount;
    }

    const finalizeAux = (auxId: AuxiliaryBatchId): CompiledAuxiliaryMeshBatch | null => {
      const b = this.auxBuilders.get(auxId);
      if (!b || b.indices.length === 0) return null;
      return {
        positions: new Float32Array(b.positions),
        normals: new Float32Array(b.normals),
        uvs: new Float32Array(b.uvs),
        indices: new Uint32Array(b.indices),
        vertexCount: b.positions.length / 3,
        triangleCount: b.indices.length / 3,
      };
    };

    const inkPositions = new Float32Array(this.inkLinePositions);
    const hairlineSegments = Math.floor(inkPositions.length / 6);
    const inkHeavyBatch = finalizeAux('inkHeavy');
    const inkMediumBatch = finalizeAux('inkMedium');
    return {
      batches,
      inkLines: {
        positions: inkPositions,
        segmentCount: hairlineSegments,
      },
      inkHeavyBatch,
      inkMediumBatch,
      windowGlassBatch: finalizeAux('windowGlass'),
      sconceBrassBatch: finalizeAux('sconceBrass'),
      sconceBulbBatch: finalizeAux('sconceBulb'),
      sconceGlowBatch: finalizeAux('sconceGlow'),
      sconceAnchors: this.sconceAnchors,
      closingDoorBatch: finalizeAux('closingDoor'),
      closingDoorSignBatch: finalizeAux('closingDoorSign'),
      baseboardAoBatch: finalizeAux('baseboardAo'),
      fixtureMetrics: { ...this.fixtureMetrics },
      inkMetrics: {
        heavyTriangles: inkHeavyBatch?.triangleCount ?? 0,
        mediumTriangles: inkMediumBatch?.triangleCount ?? 0,
        hairlineSegments,
        curvedRibbons: this.curvedInkRibbonCount,
      },
      totalTriangles,
      totalVertices,
    };
  }
}
