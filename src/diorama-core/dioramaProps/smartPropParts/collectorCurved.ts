/**
 * Hearth & Roast — 3D SmartProp Collector Curved Primitives (Horizontal Cylinders, Rods, Domes)
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import { ISO_3D_Y_SCALE } from '../../dioramaSpatial/dioramaCamera/pixi3dCamera';
import { PropMeshCollectorBase } from './collectorBase';
import { clampPropGaugeRadius, type PropInkTier } from './propContractsAndMath';

export class PropMeshCollectorCurved extends PropMeshCollectorBase {
  /**
   * Adds an N-sided horizontal cylinder aligned along the tile Y axis (e.g., wall clocks,
   * circular pressure gauges, front-facing dial bezels).
   */
  addCylinderAlongY(
    matId: PropMaterialId,
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    radiusBack: number,
    radiusFront = radiusBack,
    sides = 14,
    options?: { frontMat?: PropMaterialId; inkFront?: boolean; inkTier?: PropInkTier; skipBack?: boolean }
  ): void {
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    if (maxY - minY < 1e-4) return;
    const inkTier = options?.inkTier ?? 'outer';
    const step = (Math.PI * 2) / sides;
    const backPts: Array<[number, number]> = [];
    const frontPts: Array<[number, number]> = [];
    // Account for ISO_3D_Y_SCALE on Z so circular clocks/gauges look geometrically round in 3D space
    const zScaleInv = 1 / ISO_3D_Y_SCALE;
    for (let i = 0; i < sides; i++) {
      const a = i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      backPts.push([cx + ca * radiusBack, cz + sa * radiusBack * zScaleInv]);
      frontPts.push([cx + ca * radiusFront, cz + sa * radiusFront * zScaleInv]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const midA = (i + 0.5) * step;
      this.addWorldQuad(
        matId,
        [backPts[i][0], minY, backPts[i][1]],
        [backPts[j][0], minY, backPts[j][1]],
        [frontPts[j][0], maxY, frontPts[j][1]],
        [frontPts[i][0], maxY, frontPts[i][1]],
        [Math.cos(midA), Math.sin(midA), 0]
      );
      if (options?.inkFront) {
        this.addInkSegment(
          frontPts[i][0],
          maxY + 0.004,
          frontPts[i][1],
          frontPts[j][0],
          maxY + 0.004,
          frontPts[j][1],
          inkTier
        );
      }
    }
    const frontMat = options?.frontMat ?? matId;
    if (radiusFront > 1e-4) {
      for (let i = 0; i < sides; i += 2) {
        const i1 = (i + 1) % sides;
        const i2 = (i + 2) % sides;
        this.addWorldQuad(
          frontMat,
          [cx, maxY, cz],
          [frontPts[i][0], maxY, frontPts[i][1]],
          [frontPts[i1][0], maxY, frontPts[i1][1]],
          [frontPts[i2][0], maxY, frontPts[i2][1]],
          [0, 0, 1]
        );
      }
    }
    if (!options?.skipBack && radiusBack > 1e-4) {
      for (let i = 0; i < sides; i += 2) {
        const i1 = (i + 1) % sides;
        const i2 = (i + 2) % sides;
        this.addWorldQuad(
          matId,
          [cx, minY, cz],
          [backPts[i2][0], minY, backPts[i2][1]],
          [backPts[i1][0], minY, backPts[i1][1]],
          [backPts[i][0], minY, backPts[i][1]],
          [0, 0, -1]
        );
      }
    }
  }

  /**
   * Adds an N-sided horizontal cylinder aligned along the tile X axis (e.g., espresso boiler
   * drum, brass mug rail bar, rolling pin).
   */
  addCylinderAlongX(
    matId: PropMaterialId,
    x0: number,
    x1: number,
    cy: number,
    cz: number,
    radiusLeft: number,
    radiusRight = radiusLeft,
    sides = 12,
    options?: { capMat?: PropMaterialId }
  ): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    if (maxX - minX < 1e-4) return;
    const step = (Math.PI * 2) / sides;
    const leftPts: Array<[number, number]> = [];
    const rightPts: Array<[number, number]> = [];
    const zScaleInv = 1 / ISO_3D_Y_SCALE;
    for (let i = 0; i < sides; i++) {
      const a = i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      leftPts.push([cy + ca * radiusLeft, cz + sa * radiusLeft * zScaleInv]);
      rightPts.push([cy + ca * radiusRight, cz + sa * radiusRight * zScaleInv]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const midA = (i + 0.5) * step;
      this.addWorldQuad(
        matId,
        [minX, leftPts[i][0], leftPts[i][1]],
        [minX, leftPts[j][0], leftPts[j][1]],
        [maxX, rightPts[j][0], rightPts[j][1]],
        [maxX, rightPts[i][0], rightPts[i][1]],
        [0, Math.sin(midA), Math.cos(midA)]
      );
    }
    const capMat = options?.capMat ?? matId;
    for (let i = 0; i < sides; i += 2) {
      const i1 = (i + 1) % sides;
      const i2 = (i + 2) % sides;
      if (radiusRight > 1e-4) {
        this.addWorldQuad(
          capMat,
          [maxX, cy, cz],
          [maxX, rightPts[i][0], rightPts[i][1]],
          [maxX, rightPts[i1][0], rightPts[i1][1]],
          [maxX, rightPts[i2][0], rightPts[i2][1]],
          [1, 0, 0]
        );
      }
      if (radiusLeft > 1e-4) {
        this.addWorldQuad(
          capMat,
          [minX, cy, cz],
          [minX, leftPts[i2][0], leftPts[i2][1]],
          [minX, leftPts[i1][0], leftPts[i1][1]],
          [minX, leftPts[i][0], leftPts[i][1]],
          [-1, 0, 0]
        );
      }
    }
  }

  /**
   * Adds a tapered prism/rod connecting two arbitrary 3D tile-space endpoints
   * (used for gooseneck spouts, steam wands, angled A-frame legs, hanger rods, and cables).
   */
  addRod(
    matId: PropMaterialId,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radiusA: number,
    radiusB = radiusA,
    sides = 6
  ): void {
    const a3: [number, number, number] = [ax, az * ISO_3D_Y_SCALE, ay];
    const b3: [number, number, number] = [bx, bz * ISO_3D_Y_SCALE, by];
    const dx = b3[0] - a3[0];
    const dy = b3[1] - a3[1];
    const dz = b3[2] - a3[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) return;
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;

    // Build orthonormal basis (u, v) perpendicular to tangent t
    const ref: [number, number, number] = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ux = ty * ref[2] - tz * ref[1];
    let uy = tz * ref[0] - tx * ref[2];
    let uz = tx * ref[1] - ty * ref[0];
    const uLen = Math.hypot(ux, uy, uz);
    if (uLen < 1e-6) return;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;
    const vx = ty * uz - tz * uy;
    const vy = tz * ux - tx * uz;
    const vz = tx * uy - ty * ux;

    const rA = clampPropGaugeRadius(radiusA);
    const rB = clampPropGaugeRadius(radiusB);
    const ringA: Array<[number, number, number]> = [];
    const ringB: Array<[number, number, number]> = [];
    const step = (Math.PI * 2) / sides;
    const zScaleInv = 1 / ISO_3D_Y_SCALE;
    for (let i = 0; i < sides; i++) {
      const ang = i * step;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const nx = c * ux + s * vx;
      const ny = c * uy + s * vy;
      const nz = c * uz + s * vz;
      ringA.push([
        ax + nx * rA,
        ay + nz * rA,
        az + ny * rA * zScaleInv,
      ]);
      ringB.push([
        bx + nx * rB,
        by + nz * rB,
        bz + ny * rB * zScaleInv,
      ]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const ang = (i + 0.5) * step;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      this.addWorldQuad(
        matId,
        ringA[i],
        ringA[j],
        ringB[j],
        ringB[i],
        [c * ux + s * vx, c * uy + s * vy, c * uz + s * vz]
      );
    }
    if (sides >= 4) {
      this.addWorldQuad(matId, ringB[0], ringB[1], ringB[2], ringB[3], [tx, ty, tz]);
      this.addWorldQuad(matId, ringA[3], ringA[2], ringA[1], ringA[0], [-tx, -ty, -tz]);
    }
  }

  /**
   * Adds a smooth multi-tier dome/hemisphere cap (used for espresso boilers, cloches, bells).
   */
  addDome(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    baseZ: number,
    radius: number,
    height: number,
    sides = 12,
    rings = 3
  ): void {
    for (let r = 0; r < rings; r++) {
      const t0 = r / rings;
      const t1 = (r + 1) / rings;
      const a0 = t0 * (Math.PI * 0.5);
      const a1 = t1 * (Math.PI * 0.5);
      const rad0 = Math.cos(a0) * radius;
      const rad1 = Math.max(0.004, Math.cos(a1) * radius);
      const z0 = baseZ + Math.sin(a0) * height;
      const z1 = baseZ + Math.sin(a1) * height;
      this.addCylinder(matId, cx, cy, z0, z1, rad0, rad1, sides, {
        skipBottom: true,
        skipTop: r < rings - 1,
      });
    }
  }
}
