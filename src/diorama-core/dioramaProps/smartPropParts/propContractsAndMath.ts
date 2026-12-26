/**
 * Hearth & Roast — Shared 3D SmartProp Contracts, Gauge Limits & Footprint Rotation Math
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';

/**
 * Domain 2 Minimum Structural Gauge (world tile units) for thin prop rods,
 * mug handles, steam wands, cup rails, chair stretchers, and hanger cords so
 * every bar retains a crisp solid fill between `#2B1B17` ink outlines at game zoom.
 */
export const MIN_PROP_STRUCTURAL_GAUGE = 0.016;

export function clampPropGaugeRadius(radius: number): number {
  return Math.max(MIN_PROP_STRUCTURAL_GAUGE, radius);
}

export type PropInkTier = 'outer' | 'seam';

/**
 * Outer silhouette 3D chamfered ink ribbon half-radius for props (0.017T total width).
 * Thick `#2B1B17` ink is reserved exclusively for outer contours; inner seams render
 * through `softSeamLines` bound to translucent `ink_soft_seam`.
 */
export const PROP_OUTER_INK_HALF_RADIUS = 0.0085;

export interface CompiledProp3DMeshBatch {
  materialId: PropMaterialId;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

export interface CompiledPropInkRibbonBatch {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

export interface CompiledProp3DMeshes {
  batches: CompiledProp3DMeshBatch[];
  inkLines: {
    positions: Float32Array;
    segmentCount: number;
  };
  /** Thick opaque 3D chamfered ribbon strictly along outer prop silhouettes */
  inkOuterBatch: CompiledPropInkRibbonBatch | null;
  /** Soft translucent interior seams (cushion rims, cup rims, recessed trays, inner bolsters) */
  softSeamLines: {
    positions: Float32Array;
    segmentCount: number;
  };
  totalTriangles: number;
  totalVertices: number;
}

export interface MutablePropBatch {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

/**
 * Rotates a tile-local coordinate `(lx, ly)` in `[0..1] x [0..1]` around `(0.5, 0.5)`
 * according to `prop.rotation` (`0=S, 1=W, 2=N, 3=E`).
 */
export function rotateLocalBox(
  tileX: number,
  tileY: number,
  lx0: number,
  ly0: number,
  lx1: number,
  ly1: number,
  rotation: 0 | 1 | 2 | 3
): [number, number, number, number] {
  const rotPt = (lx: number, ly: number): [number, number] => {
    const dx = lx - 0.5;
    const dy = ly - 0.5;
    if (rotation === 0) return [tileX + 0.5 + dx, tileY + 0.5 + dy];
    if (rotation === 1) return [tileX + 0.5 - dy, tileY + 0.5 + dx];
    if (rotation === 2) return [tileX + 0.5 - dx, tileY + 0.5 - dy];
    return [tileX + 0.5 + dy, tileY + 0.5 - dx];
  };
  const [ax, ay] = rotPt(lx0, ly0);
  const [bx, by] = rotPt(lx1, ly1);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
}

export function rotateLocalPt(
  tileX: number,
  tileY: number,
  lx: number,
  ly: number,
  rotation: 0 | 1 | 2 | 3
): [number, number] {
  const dx = lx - 0.5;
  const dy = ly - 0.5;
  if (rotation === 0) return [tileX + 0.5 + dx, tileY + 0.5 + dy];
  if (rotation === 1) return [tileX + 0.5 - dy, tileY + 0.5 + dx];
  if (rotation === 2) return [tileX + 0.5 - dx, tileY + 0.5 - dy];
  return [tileX + 0.5 + dy, tileY + 0.5 - dx];
}

/**
 * Rotates a continuous footprint-local coordinate `(lx, ly)` in `[0..baseW] x [0..baseH]`
 * around the prop's multi-tile anchor `(tileX, tileY)` synchronously with `getSmartPropFootprint`
 * and `surfaceSlots.ts` (`0=S, 1=W, 2=N, 3=E`).
 */
export function rotateFootprintPt(
  tileX: number,
  tileY: number,
  lx: number,
  ly: number,
  baseW: number,
  baseH: number,
  rotation: 0 | 1 | 2 | 3
): [number, number] {
  if (rotation === 0) return [tileX + lx, tileY + ly];
  if (rotation === 1) return [tileX + baseH - ly, tileY + lx];
  if (rotation === 2) return [tileX + baseW - lx, tileY + baseH - ly];
  return [tileX + ly, tileY + baseW - lx];
}

export function rotateFootprintBox(
  tileX: number,
  tileY: number,
  lx0: number,
  ly0: number,
  lx1: number,
  ly1: number,
  baseW: number,
  baseH: number,
  rotation: 0 | 1 | 2 | 3
): [number, number, number, number] {
  const [ax, ay] = rotateFootprintPt(tileX, tileY, lx0, ly0, baseW, baseH, rotation);
  const [bx, by] = rotateFootprintPt(tileX, tileY, lx1, ly1, baseW, baseH, rotation);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
}
