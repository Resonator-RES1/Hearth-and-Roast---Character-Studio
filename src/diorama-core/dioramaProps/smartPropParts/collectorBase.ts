/**
 * Hearth & Roast — 3D SmartProp Mesh Collector Base (Quads, Boxes, Cylinders, Ink Ribbons)
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import { ISO_3D_Y_SCALE } from '../../dioramaSpatial/dioramaCamera/pixi3dCamera';
import {
  PROP_OUTER_INK_HALF_RADIUS,
  type CompiledProp3DMeshBatch,
  type CompiledProp3DMeshes,
  type CompiledPropInkRibbonBatch,
  type MutablePropBatch,
  type PropInkTier,
} from './propContractsAndMath';

export class PropMeshCollectorBase {
  protected readonly builders = new Map<PropMaterialId, MutablePropBatch>();
  readonly inkLinePositions: number[] = [];
  readonly softSeamPositions: number[] = [];
  protected readonly outerInkBatch: MutablePropBatch = {
    positions: [],
    normals: [],
    uvs: [],
    indices: [],
  };

  protected getBuilder(id: PropMaterialId): MutablePropBatch {
    let b = this.builders.get(id);
    if (!b) {
      b = { positions: [], normals: [], uvs: [], indices: [] };
      this.builders.set(id, b);
    }
    return b;
  }

  protected pushOuterInkRibbonSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): void {
    const pAx = ax;
    const pAy = az * ISO_3D_Y_SCALE;
    const pAz = ay;
    const pBx = bx;
    const pBy = bz * ISO_3D_Y_SCALE;
    const pBz = by;

    let tx = pBx - pAx;
    let ty = pBy - pAy;
    let tz = pBz - pAz;
    const len = Math.hypot(tx, ty, tz);
    if (!Number.isFinite(len) || len < 1e-6) return;
    tx /= len;
    ty /= len;
    tz /= len;

    // Tiny endpoint weld extension so corner joins meet seamlessly without pinholes
    const weld = 0.0025;
    const sAx = pAx - tx * weld;
    const sAy = pAy - ty * weld;
    const sAz = pAz - tz * weld;
    const sBx = pBx + tx * weld;
    const sBy = pBy + ty * weld;
    const sBz = pBz + tz * weld;

    // Build orthonormal cross-section frame (u, v) perpendicular to segment tangent
    const refX = Math.abs(ty) < 0.9 ? 0 : 1;
    const refY = Math.abs(ty) < 0.9 ? 1 : 0;
    const refZ = 0;
    let ux = ty * refZ - tz * refY;
    let uy = tz * refX - tx * refZ;
    let uz = tx * refY - ty * refX;
    const uLen = Math.hypot(ux, uy, uz);
    if (uLen < 1e-6) return;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;

    const vx = ty * uz - tz * uy;
    const vy = tz * ux - tx * uz;
    const vz = tx * uy - ty * ux;

    const r = PROP_OUTER_INK_HALF_RADIUS;
    const offs: ReadonlyArray<[number, number, number]> = [
      [ux, uy, uz],
      [vx, vy, vz],
      [-ux, -uy, -uz],
      [-vx, -vy, -vz],
    ];

    const batch = this.outerInkBatch;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const o0 = offs[i];
      const o1 = offs[j];
      const nx = (o0[0] + o1[0]) * 0.70710678;
      const ny = (o0[1] + o1[1]) * 0.70710678;
      const nz = (o0[2] + o1[2]) * 0.70710678;

      const baseIdx = batch.positions.length / 3;
      batch.positions.push(
        sAx + o0[0] * r, sAy + o0[1] * r, sAz + o0[2] * r,
        sAx + o1[0] * r, sAy + o1[1] * r, sAz + o1[2] * r,
        sBx + o1[0] * r, sBy + o1[1] * r, sBz + o1[2] * r,
        sBx + o0[0] * r, sBy + o0[1] * r, sBz + o0[2] * r
      );
      for (let k = 0; k < 4; k++) {
        batch.normals.push(nx, ny, nz);
      }
      batch.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      batch.indices.push(
        baseIdx, baseIdx + 1, baseIdx + 2,
        baseIdx, baseIdx + 2, baseIdx + 3
      );
    }
  }

  addInkSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    tier: PropInkTier = 'outer'
  ): void {
    if (tier === 'seam') {
      this.softSeamPositions.push(
        ax,
        az * ISO_3D_Y_SCALE,
        ay,
        bx,
        bz * ISO_3D_Y_SCALE,
        by
      );
      return;
    }
    this.inkLinePositions.push(
      ax,
      az * ISO_3D_Y_SCALE,
      ay,
      bx,
      bz * ISO_3D_Y_SCALE,
      by
    );
    this.pushOuterInkRibbonSegment(ax, ay, az, bx, by, bz);
  }

  addSoftSeamSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): void {
    this.addInkSegment(ax, ay, az, bx, by, bz, 'seam');
  }

  addWorldQuad(
    matId: PropMaterialId,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    desiredNormal3D?: [number, number, number]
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

    const batch = this.getBuilder(matId);
    const baseIdx = batch.positions.length / 3;
    const verts = flip ? [a, d, c, b] : [a, b, c, d];
    const uvs: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];

    for (let i = 0; i < 4; i++) {
      batch.positions.push(verts[i][0], verts[i][1], verts[i][2]);
      batch.normals.push(nx, ny, nz);
      batch.uvs.push(uvs[i][0], uvs[i][1]);
    }
    batch.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  addBox(
    matId: PropMaterialId,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    options?: {
      topMat?: PropMaterialId;
      skipBottom?: boolean;
      skipTop?: boolean;
      skipN?: boolean;
      skipS?: boolean;
      skipW?: boolean;
      skipE?: boolean;
      inkTop?: boolean;
      inkVerts?: boolean;
      inkTier?: PropInkTier;
    }
  ): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    if (maxX - minX < 1e-5 || maxY - minY < 1e-5 || maxZ - minZ < 1e-5) return;
    const inkTier = options?.inkTier ?? 'outer';

    if (!options?.skipTop) {
      this.addWorldQuad(
        options?.topMat ?? matId,
        [minX, minY, maxZ],
        [minX, maxY, maxZ],
        [maxX, maxY, maxZ],
        [maxX, minY, maxZ],
        [0, 1, 0]
      );
      if (options?.inkTop) {
        const iz = maxZ + 0.006;
        if (!options.skipN) this.addInkSegment(minX, minY, iz, maxX, minY, iz, inkTier);
        if (!options.skipE) this.addInkSegment(maxX, minY, iz, maxX, maxY, iz, inkTier);
        if (!options.skipS) this.addInkSegment(maxX, maxY, iz, minX, maxY, iz, inkTier);
        if (!options.skipW) this.addInkSegment(minX, maxY, iz, minX, minY, iz, inkTier);
      }
    }
    if (!options?.skipBottom) {
      this.addWorldQuad(
        matId,
        [minX, minY, minZ],
        [maxX, minY, minZ],
        [maxX, maxY, minZ],
        [minX, maxY, minZ],
        [0, -1, 0]
      );
    }
    if (!options?.skipS) {
      this.addWorldQuad(
        matId,
        [minX, maxY, minZ],
        [maxX, maxY, minZ],
        [maxX, maxY, maxZ],
        [minX, maxY, maxZ],
        [0, 0, 1]
      );
    }
    if (!options?.skipN) {
      this.addWorldQuad(
        matId,
        [maxX, minY, minZ],
        [minX, minY, minZ],
        [minX, minY, maxZ],
        [maxX, minY, maxZ],
        [0, 0, -1]
      );
    }
    if (!options?.skipE) {
      this.addWorldQuad(
        matId,
        [maxX, maxY, minZ],
        [maxX, minY, minZ],
        [maxX, minY, maxZ],
        [maxX, maxY, maxZ],
        [1, 0, 0]
      );
    }
    if (!options?.skipW) {
      this.addWorldQuad(
        matId,
        [minX, minY, minZ],
        [minX, maxY, minZ],
        [minX, maxY, maxZ],
        [minX, minY, maxZ],
        [-1, 0, 0]
      );
    }

    if (options?.inkVerts) {
      if (!options.skipN && !options.skipW) this.addInkSegment(minX, minY, minZ, minX, minY, maxZ, inkTier);
      if (!options.skipN && !options.skipE) this.addInkSegment(maxX, minY, minZ, maxX, minY, maxZ, inkTier);
      if (!options.skipS && !options.skipE) this.addInkSegment(maxX, maxY, minZ, maxX, maxY, maxZ, inkTier);
      if (!options.skipS && !options.skipW) this.addInkSegment(minX, maxY, minZ, minX, maxY, maxZ, inkTier);
    }
  }

  /**
   * Adds an N-sided vertical cylinder (used for round oak bistro tables, mugs, kegs, hoppers).
   */
  addCylinder(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    radiusBot: number,
    radiusTop = radiusBot,
    sides = 12,
    options?: {
      topMat?: PropMaterialId;
      inkTop?: boolean;
      inkTier?: PropInkTier;
      skipTop?: boolean;
      skipBottom?: boolean;
    }
  ): void {
    if (z1 - z0 < 1e-4) return;
    const inkTier = options?.inkTier ?? 'outer';
    const step = (Math.PI * 2) / sides;
    const topPts: Array<[number, number]> = [];
    const botPts: Array<[number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const a = i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      botPts.push([cx + ca * radiusBot, cy + sa * radiusBot]);
      topPts.push([cx + ca * radiusTop, cy + sa * radiusTop]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const midA = (i + 0.5) * step;
      this.addWorldQuad(
        matId,
        [botPts[i][0], botPts[i][1], z0],
        [botPts[j][0], botPts[j][1], z0],
        [topPts[j][0], topPts[j][1], z1],
        [topPts[i][0], topPts[i][1], z1],
        [Math.cos(midA), 0, Math.sin(midA)]
      );
      if (options?.inkTop && !options?.skipTop) {
        this.addInkSegment(
          topPts[i][0],
          topPts[i][1],
          z1 + 0.005,
          topPts[j][0],
          topPts[j][1],
          z1 + 0.005,
          inkTier
        );
      }
    }
    if (!options?.skipTop && radiusTop > 1e-4) {
      const topMat = options?.topMat ?? matId;
      for (let i = 0; i < sides; i += 2) {
        const i1 = (i + 1) % sides;
        const i2 = (i + 2) % sides;
        this.addWorldQuad(
          topMat,
          [cx, cy, z1],
          [topPts[i2][0], topPts[i2][1], z1],
          [topPts[i1][0], topPts[i1][1], z1],
          [topPts[i][0], topPts[i][1], z1],
          [0, 1, 0]
        );
      }
    }
    if (!options?.skipBottom && radiusBot > 1e-4) {
      for (let i = 0; i < sides; i += 2) {
        const i1 = (i + 1) % sides;
        const i2 = (i + 2) % sides;
        this.addWorldQuad(
          matId,
          [cx, cy, z0],
          [botPts[i][0], botPts[i][1], z0],
          [botPts[i1][0], botPts[i1][1], z0],
          [botPts[i2][0], botPts[i2][1], z0],
          [0, -1, 0]
        );
      }
    }
  }

  finalize(): CompiledProp3DMeshes {
    const batches: CompiledProp3DMeshBatch[] = [];
    let totalTriangles = 0;
    let totalVertices = 0;

    // Emit opaque materials first, translucent `prop_glass` last
    const keys = Array.from(this.builders.keys()).sort((a, b) => {
      if (a === 'prop_glass' && b !== 'prop_glass') return 1;
      if (b === 'prop_glass' && a !== 'prop_glass') return -1;
      return a < b ? -1 : a > b ? 1 : 0;
    });

    for (const materialId of keys) {
      const b = this.builders.get(materialId)!;
      if (b.indices.length === 0) continue;
      const vertexCount = b.positions.length / 3;
      const triangleCount = b.indices.length / 3;
      batches.push({
        materialId,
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

    const inkPositions = new Float32Array(this.inkLinePositions);
    const softSeamPositions = new Float32Array(this.softSeamPositions);
    const inkOuterBatch: CompiledPropInkRibbonBatch | null =
      this.outerInkBatch.indices.length > 0
        ? {
            positions: new Float32Array(this.outerInkBatch.positions),
            normals: new Float32Array(this.outerInkBatch.normals),
            uvs: new Float32Array(this.outerInkBatch.uvs),
            indices: new Uint32Array(this.outerInkBatch.indices),
            vertexCount: this.outerInkBatch.positions.length / 3,
            triangleCount: this.outerInkBatch.indices.length / 3,
          }
        : null;

    return {
      batches,
      inkLines: {
        positions: inkPositions,
        segmentCount: Math.floor(inkPositions.length / 6),
      },
      inkOuterBatch,
      softSeamLines: {
        positions: softSeamPositions,
        segmentCount: Math.floor(softSeamPositions.length / 6),
      },
      totalTriangles,
      totalVertices,
    };
  }
}
