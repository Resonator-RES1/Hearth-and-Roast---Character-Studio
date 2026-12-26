/**
 * Hearth & Roast — 3D SmartProp Collector Circular Arcs & Mochi Cushion Poufs
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import { PropMeshCollectorCurved } from './collectorCurved';
import type { PropInkTier } from './propContractsAndMath';

export class PropMeshCollectorArcsAndPoufs extends PropMeshCollectorCurved {
  /**
   * Adds a sculpted curved hollow arc wall / crescent shell spanning `[startAngle, endAngle]`
   * (used for bean-ergonomic curved timber cradle bowls and wrap-around bolster rims).
   */
  addArcWall(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    rInnerBot: number,
    rOuterBot: number,
    rInnerTop: number,
    rOuterTop: number,
    startAngle: number,
    endAngle: number,
    segments = 10,
    options?: { topMat?: PropMaterialId; inkTop?: boolean; inkTier?: PropInkTier; skipBottom?: boolean }
  ): void {
    if (z1 - z0 < 1e-4 || segments < 1) return;
    const span = endAngle - startAngle;
    if (Math.abs(span) < 1e-4) return;
    const step = span / segments;
    const topMat = options?.topMat ?? matId;
    const outerTier = options?.inkTier ?? 'outer';

    const inBot: Array<[number, number]> = [];
    const outBot: Array<[number, number]> = [];
    const inTop: Array<[number, number]> = [];
    const outTop: Array<[number, number]> = [];

    for (let i = 0; i <= segments; i++) {
      const a = startAngle + i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      inBot.push([cx + ca * rInnerBot, cy + sa * rInnerBot]);
      outBot.push([cx + ca * rOuterBot, cy + sa * rOuterBot]);
      inTop.push([cx + ca * rInnerTop, cy + sa * rInnerTop]);
      outTop.push([cx + ca * rOuterTop, cy + sa * rOuterTop]);
    }

    for (let i = 0; i < segments; i++) {
      const j = i + 1;
      const midA = startAngle + (i + 0.5) * step;
      const nx = Math.cos(midA);
      const nz = Math.sin(midA);

      // Outer curved face
      this.addWorldQuad(
        matId,
        [outBot[i][0], outBot[i][1], z0],
        [outBot[j][0], outBot[j][1], z0],
        [outTop[j][0], outTop[j][1], z1],
        [outTop[i][0], outTop[i][1], z1],
        [nx, 0, nz]
      );
      // Inner curved face
      this.addWorldQuad(
        matId,
        [inBot[j][0], inBot[j][1], z0],
        [inBot[i][0], inBot[i][1], z0],
        [inTop[i][0], inTop[i][1], z1],
        [inTop[j][0], inTop[j][1], z1],
        [-nx, 0, -nz]
      );
      // Top rim cap
      this.addWorldQuad(
        topMat,
        [inTop[i][0], inTop[i][1], z1],
        [outTop[i][0], outTop[i][1], z1],
        [outTop[j][0], outTop[j][1], z1],
        [inTop[j][0], inTop[j][1], z1],
        [0, 1, 0]
      );
      if (!options?.skipBottom) {
        this.addWorldQuad(
          matId,
          [outBot[i][0], outBot[i][1], z0],
          [inBot[i][0], inBot[i][1], z0],
          [inBot[j][0], inBot[j][1], z0],
          [outBot[j][0], outBot[j][1], z0],
          [0, -1, 0]
        );
      }
      if (options?.inkTop) {
        const iz = z1 + 0.005;
        this.addInkSegment(outTop[i][0], outTop[i][1], iz, outTop[j][0], outTop[j][1], iz, outerTier);
        this.addInkSegment(inTop[i][0], inTop[i][1], iz, inTop[j][0], inTop[j][1], iz, 'seam');
      }
    }

    // Solid end-caps at startAngle and endAngle
    const sSin = Math.sin(startAngle);
    const sCos = Math.cos(startAngle);
    const dirSign = span >= 0 ? 1 : -1;
    this.addWorldQuad(
      matId,
      [inBot[0][0], inBot[0][1], z0],
      [outBot[0][0], outBot[0][1], z0],
      [outTop[0][0], outTop[0][1], z1],
      [inTop[0][0], inTop[0][1], z1],
      [sSin * dirSign, 0, -sCos * dirSign]
    );
    const eSin = Math.sin(endAngle);
    const eCos = Math.cos(endAngle);
    this.addWorldQuad(
      matId,
      [outBot[segments][0], outBot[segments][1], z0],
      [inBot[segments][0], inBot[segments][1], z0],
      [inTop[segments][0], inTop[segments][1], z1],
      [outTop[segments][0], outTop[segments][1], z1],
      [-eSin * dirSign, 0, eCos * dirSign]
    );
    if (options?.inkTop) {
      const iz = z1 + 0.005;
      this.addInkSegment(inTop[0][0], inTop[0][1], iz, outTop[0][0], outTop[0][1], iz, 'seam');
      this.addInkSegment(
        inTop[segments][0],
        inTop[segments][1],
        iz,
        outTop[segments][0],
        outTop[segments][1],
        iz,
        'seam'
      );
      this.addInkSegment(outBot[0][0], outBot[0][1], z0, outTop[0][0], outTop[0][1], z1, outerTier);
      this.addInkSegment(
        outBot[segments][0],
        outBot[segments][1],
        z0,
        outTop[segments][0],
        outTop[segments][1],
        z1,
        outerTier
      );
    }
  }

  /**
   * Adds a plump, rounded mochi-style floor pouf cushion with a softly cupped center
   * nest basin tailored to felted capsule/bean character proportions.
   */
  addCushionPouf(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    baseZ: number,
    height: number,
    radius: number,
    sides = 14,
    options?: { topMat?: PropMaterialId; inkRim?: boolean; inkTier?: PropInkTier; dipCenter?: number }
  ): void {
    if (height < 1e-4 || radius < 1e-4) return;
    const topMat = options?.topMat ?? matId;
    const rimTier = options?.inkTier ?? 'seam';
    const dip = Math.min(height * 0.42, Math.max(0, options?.dipCenter ?? height * 0.18));

    // Rounded lower tuck -> bulging plush equator -> rolled upper shoulder
    const z1 = baseZ + height * 0.32;
    const z2 = baseZ + height * 0.72;
    const z3 = baseZ + height;
    const zCenter = z3 - dip;

    this.addCylinder(matId, cx, cy, baseZ, z1, radius * 0.84, radius * 1.0, sides, {
      skipBottom: true,
      skipTop: true,
    });
    this.addCylinder(matId, cx, cy, z1, z2, radius * 1.0, radius * 0.96, sides, {
      skipBottom: true,
      skipTop: true,
    });
    this.addCylinder(matId, cx, cy, z2, z3, radius * 0.96, radius * 0.78, sides, {
      skipBottom: true,
      skipTop: true,
    });

    // Cupped top basin tapering gently inward so a round bean body settles snugly
    const step = (Math.PI * 2) / sides;
    const outerR = radius * 0.78;
    const midR = radius * 0.42;
    const midZ = z3 - dip * 0.55;
    const midPts: Array<[number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const a0 = i * step;
      const j = (i + 1) % sides;
      const a1 = j * step;
      const ox0 = cx + Math.cos(a0) * outerR;
      const oy0 = cy + Math.sin(a0) * outerR;
      const ox1 = cx + Math.cos(a1) * outerR;
      const oy1 = cy + Math.sin(a1) * outerR;
      const mx0 = cx + Math.cos(a0) * midR;
      const my0 = cy + Math.sin(a0) * midR;
      const mx1 = cx + Math.cos(a1) * midR;
      const my1 = cy + Math.sin(a1) * midR;
      midPts.push([mx0, my0]);

      this.addWorldQuad(
        topMat,
        [ox0, oy0, z3],
        [ox1, oy1, z3],
        [mx1, my1, midZ],
        [mx0, my0, midZ],
        [0, 1, 0]
      );
      if (options?.inkRim) {
        const iz = z3 + 0.005;
        this.addInkSegment(ox0, oy0, iz, ox1, oy1, iz, rimTier);
      }
    }
    for (let i = 0; i < sides; i += 2) {
      const i1 = (i + 1) % sides;
      const i2 = (i + 2) % sides;
      this.addWorldQuad(
        topMat,
        [cx, cy, zCenter],
        [midPts[i2][0], midPts[i2][1], midZ],
        [midPts[i1][0], midPts[i1][1], midZ],
        [midPts[i][0], midPts[i][1], midZ],
        [0, 1, 0]
      );
    }
  }
}
