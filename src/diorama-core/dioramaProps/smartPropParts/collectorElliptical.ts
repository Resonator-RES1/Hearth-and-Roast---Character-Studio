/**
 * Hearth & Roast — 3D SmartProp Collector Elliptical Primitives & Concrete PropMeshCollector
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import { PropMeshCollectorArcsAndPoufs } from './collectorArcsAndPoufs';
import type { PropInkTier } from './propContractsAndMath';

export class PropMeshCollector extends PropMeshCollectorArcsAndPoufs {
  /**
   * Adds an N-sided rotated vertical elliptical cylinder (used for wide oval 2-tile
   * bistro tabletops, elliptical cradle plinths, and wide mochi cushion tiers).
   */
  addEllipticalCylinder(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    rxBot: number,
    ryBot: number,
    rxTop: number,
    ryTop: number,
    rotRad = 0,
    sides = 16,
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
    const segs = Math.max(6, sides % 2 === 0 ? sides : sides + 1);
    const step = (Math.PI * 2) / segs;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const topPts: Array<[number, number]> = [];
    const botPts: Array<[number, number]> = [];
    for (let i = 0; i < segs; i++) {
      const a = i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const bxL = ca * rxBot;
      const byL = sa * ryBot;
      const txL = ca * rxTop;
      const tyL = sa * ryTop;
      botPts.push([cx + bxL * cosR - byL * sinR, cy + bxL * sinR + byL * cosR]);
      topPts.push([cx + txL * cosR - tyL * sinR, cy + txL * sinR + tyL * cosR]);
    }
    const rxMid = Math.max(1e-4, (rxBot + rxTop) * 0.5);
    const ryMid = Math.max(1e-4, (ryBot + ryTop) * 0.5);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const midA = (i + 0.5) * step;
      const nLx = Math.cos(midA) / rxMid;
      const nLy = Math.sin(midA) / ryMid;
      const nLen = Math.hypot(nLx, nLy) || 1;
      const ux = nLx / nLen;
      const uy = nLy / nLen;
      const nx = ux * cosR - uy * sinR;
      const ny = ux * sinR + uy * cosR;
      this.addWorldQuad(
        matId,
        [botPts[i][0], botPts[i][1], z0],
        [botPts[j][0], botPts[j][1], z0],
        [topPts[j][0], topPts[j][1], z1],
        [topPts[i][0], topPts[i][1], z1],
        [nx, 0, ny]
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
    if (!options?.skipTop && rxTop > 1e-4 && ryTop > 1e-4) {
      const topMat = options?.topMat ?? matId;
      for (let i = 0; i < segs; i += 2) {
        const i1 = (i + 1) % segs;
        const i2 = (i + 2) % segs;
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
    if (!options?.skipBottom && rxBot > 1e-4 && ryBot > 1e-4) {
      for (let i = 0; i < segs; i += 2) {
        const i1 = (i + 1) % segs;
        const i2 = (i + 2) % segs;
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

  /**
   * Adds a rotated elliptical hollow arc wall / crescent shell spanning `[startAngle, endAngle]`
   * in the local unrotated ellipse frame, then rotated by `rotRad` around `(cx, cy)`.
   */
  addEllipticalArcWall(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    rxInBot: number,
    ryInBot: number,
    rxOutBot: number,
    ryOutBot: number,
    rxInTop: number,
    ryInTop: number,
    rxOutTop: number,
    ryOutTop: number,
    startAngle: number,
    endAngle: number,
    rotRad = 0,
    segments = 12,
    options?: { topMat?: PropMaterialId; inkTop?: boolean; inkTier?: PropInkTier; skipBottom?: boolean }
  ): void {
    if (z1 - z0 < 1e-4 || segments < 1) return;
    const span = endAngle - startAngle;
    if (Math.abs(span) < 1e-4) return;
    const step = span / segments;
    const topMat = options?.topMat ?? matId;
    const outerTier = options?.inkTier ?? 'outer';
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const toWorld = (lx: number, ly: number): [number, number] => [
      cx + lx * cosR - ly * sinR,
      cy + lx * sinR + ly * cosR,
    ];

    const inBot: Array<[number, number]> = [];
    const outBot: Array<[number, number]> = [];
    const inTop: Array<[number, number]> = [];
    const outTop: Array<[number, number]> = [];

    for (let i = 0; i <= segments; i++) {
      const a = startAngle + i * step;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      inBot.push(toWorld(ca * rxInBot, sa * ryInBot));
      outBot.push(toWorld(ca * rxOutBot, sa * ryOutBot));
      inTop.push(toWorld(ca * rxInTop, sa * ryInTop));
      outTop.push(toWorld(ca * rxOutTop, sa * ryOutTop));
    }

    const rxMid = Math.max(1e-4, (rxOutBot + rxOutTop) * 0.5);
    const ryMid = Math.max(1e-4, (ryOutBot + ryOutTop) * 0.5);

    for (let i = 0; i < segments; i++) {
      const j = i + 1;
      const midA = startAngle + (i + 0.5) * step;
      const nLx = Math.cos(midA) / rxMid;
      const nLy = Math.sin(midA) / ryMid;
      const nLen = Math.hypot(nLx, nLy) || 1;
      const ux = nLx / nLen;
      const uy = nLy / nLen;
      const nx = ux * cosR - uy * sinR;
      const ny = ux * sinR + uy * cosR;

      // Outer curved face
      this.addWorldQuad(
        matId,
        [outBot[i][0], outBot[i][1], z0],
        [outBot[j][0], outBot[j][1], z0],
        [outTop[j][0], outTop[j][1], z1],
        [outTop[i][0], outTop[i][1], z1],
        [nx, 0, ny]
      );
      // Inner curved face
      this.addWorldQuad(
        matId,
        [inBot[j][0], inBot[j][1], z0],
        [inBot[i][0], inBot[i][1], z0],
        [inTop[i][0], inTop[i][1], z1],
        [inTop[j][0], inTop[j][1], z1],
        [-nx, 0, -ny]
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
    const dirSign = span >= 0 ? 1 : -1;
    const t0Lx = -rxMid * Math.sin(startAngle);
    const t0Ly = ryMid * Math.cos(startAngle);
    const t0Len = Math.hypot(t0Lx, t0Ly) || 1;
    const n0Lx = -(t0Lx / t0Len) * dirSign;
    const n0Ly = -(t0Ly / t0Len) * dirSign;
    this.addWorldQuad(
      matId,
      [inBot[0][0], inBot[0][1], z0],
      [outBot[0][0], outBot[0][1], z0],
      [outTop[0][0], outTop[0][1], z1],
      [inTop[0][0], inTop[0][1], z1],
      [n0Lx * cosR - n0Ly * sinR, 0, n0Lx * sinR + n0Ly * cosR]
    );

    const t1Lx = -rxMid * Math.sin(endAngle);
    const t1Ly = ryMid * Math.cos(endAngle);
    const t1Len = Math.hypot(t1Lx, t1Ly) || 1;
    const n1Lx = (t1Lx / t1Len) * dirSign;
    const n1Ly = (t1Ly / t1Len) * dirSign;
    this.addWorldQuad(
      matId,
      [outBot[segments][0], outBot[segments][1], z0],
      [inBot[segments][0], inBot[segments][1], z0],
      [inTop[segments][0], inTop[segments][1], z1],
      [outTop[segments][0], outTop[segments][1], z1],
      [n1Lx * cosR - n1Ly * sinR, 0, n1Lx * sinR + n1Ly * cosR]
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
   * Adds a wide, plump oval mochi bean-pouf cushion with a softly cupped center nest
   * spanning up to 2 tiles wide so felted capsule characters of any size fit with zero clipping.
   */
  addEllipticalCushionPouf(
    matId: PropMaterialId,
    cx: number,
    cy: number,
    baseZ: number,
    height: number,
    rx: number,
    ry: number,
    rotRad = 0,
    sides = 16,
    options?: { topMat?: PropMaterialId; inkRim?: boolean; inkTier?: PropInkTier; dipCenter?: number }
  ): void {
    if (height < 1e-4 || rx < 1e-4 || ry < 1e-4) return;
    const segs = Math.max(8, sides % 2 === 0 ? sides : sides + 1);
    const topMat = options?.topMat ?? matId;
    const rimTier = options?.inkTier ?? 'seam';
    const dip = Math.min(height * 0.42, Math.max(0, options?.dipCenter ?? height * 0.18));

    const z1 = baseZ + height * 0.32;
    const z2 = baseZ + height * 0.72;
    const z3 = baseZ + height;
    const zCenter = z3 - dip;

    this.addEllipticalCylinder(
      matId,
      cx,
      cy,
      baseZ,
      z1,
      rx * 0.86,
      ry * 0.86,
      rx * 1.0,
      ry * 1.0,
      rotRad,
      segs,
      { skipBottom: true, skipTop: true }
    );
    this.addEllipticalCylinder(
      matId,
      cx,
      cy,
      z1,
      z2,
      rx * 1.0,
      ry * 1.0,
      rx * 0.96,
      ry * 0.96,
      rotRad,
      segs,
      { skipBottom: true, skipTop: true }
    );
    this.addEllipticalCylinder(
      matId,
      cx,
      cy,
      z2,
      z3,
      rx * 0.96,
      ry * 0.96,
      rx * 0.80,
      ry * 0.80,
      rotRad,
      segs,
      { skipBottom: true, skipTop: true }
    );

    const step = (Math.PI * 2) / segs;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const toWorld = (lx: number, ly: number): [number, number] => [
      cx + lx * cosR - ly * sinR,
      cy + lx * sinR + ly * cosR,
    ];

    const outRx = rx * 0.80;
    const outRy = ry * 0.80;
    const midRx = rx * 0.44;
    const midRy = ry * 0.44;
    const midZ = z3 - dip * 0.55;
    const midPts: Array<[number, number]> = [];
    for (let i = 0; i < segs; i++) {
      const a0 = i * step;
      const j = (i + 1) % segs;
      const a1 = j * step;
      const [ox0, oy0] = toWorld(Math.cos(a0) * outRx, Math.sin(a0) * outRy);
      const [ox1, oy1] = toWorld(Math.cos(a1) * outRx, Math.sin(a1) * outRy);
      const [mx0, my0] = toWorld(Math.cos(a0) * midRx, Math.sin(a0) * midRy);
      const [mx1, my1] = toWorld(Math.cos(a1) * midRx, Math.sin(a1) * midRy);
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
    for (let i = 0; i < segs; i += 2) {
      const i1 = (i + 1) % segs;
      const i2 = (i + 2) % segs;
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
