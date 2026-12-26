/**
 * Hearth & Roast — 4-Bit Fused Counter Cabinet Base & Ceramic Cup 3D Builders
 */

import type { SmartProp } from '../../dioramaSim/dioramaSimTypes';
import { resolveFusedCounterFaces } from '../counterFuser';
import type { PropMeshCollector } from './collectorElliptical';

/**
 * Builds the 4-bit fused Shaker counter cabinet base (`z = 0 .. 0.92`) with:
 * - Dark recessed toe-kick (`0.00 .. 0.14`)
 * - Warm cream cabinet body with framed Shaker panels, drawer rails & brass pulls (`0.14 .. 0.80`)
 * - Sculpted two-step overhanging honey-oak countertop (`0.78 .. 0.92`)
 */
export function buildFusedCounterBase(
  c: PropMeshCollector,
  prop: SmartProp,
  mask: number,
  isSelected: boolean
): void {
  const { hasN, hasE, hasS, hasW, outerCornerNW, outerCornerNE, outerCornerSE, outerCornerSW } =
    resolveFusedCounterFaces(mask);

  const tx = prop.tile.x;
  const ty = prop.tile.y;

  // Toe-kick recessed base
  const tkPad = 0.115;
  c.addBox(
    'toe_kick',
    tx + (hasW ? 0 : tkPad),
    ty + (hasN ? 0 : tkPad),
    0,
    tx + (hasE ? 1 : 1 - tkPad),
    ty + (hasS ? 1 : 1 - tkPad),
    0.14,
    {
      skipBottom: true,
      skipTop: true,
      skipN: hasN,
      skipE: hasE,
      skipS: hasS,
      skipW: hasW,
    }
  );

  // Cream cabinet carcass
  const bodyPad = 0.08;
  const bx0 = tx + (hasW ? 0 : bodyPad);
  const bx1 = tx + (hasE ? 1 : 1 - bodyPad);
  const by0 = ty + (hasN ? 0 : bodyPad);
  const by1 = ty + (hasS ? 1 : 1 - bodyPad);
  c.addBox('cream_panel', bx0, by0, 0.14, bx1, by1, 0.78, {
    skipBottom: true,
    skipTop: true,
    skipN: hasN,
    skipE: hasE,
    skipS: hasS,
    skipW: hasW,
    inkVerts: true,
  });

  // Sculpted Shaker panel trim + drawer divider rail + burnished brass pulls on exposed cabinet sides
  const trimOut = 0.018;
  const addExposedCabinetDetail = (face: 'S' | 'N' | 'E' | 'W') => {
    if (face === 'S' || face === 'N') {
      const yA = face === 'S' ? by1 : by0 - trimOut;
      const yB = face === 'S' ? by1 + trimOut : by0;
      const pullY0 = face === 'S' ? by1 + trimOut : by0 - trimOut - 0.022;
      const pullY1 = face === 'S' ? by1 + trimOut + 0.022 : by0 - trimOut;
      // Top & bottom Shaker rails + drawer divider
      c.addBox('oak_dark', tx + 0.12, yA, 0.14, tx + 0.88, yB, 0.20, { skipBottom: true });
      c.addBox('oak_dark', tx + 0.12, yA, 0.57, tx + 0.88, yB, 0.62, { skipBottom: true });
      c.addBox('oak_dark', tx + 0.12, yA, 0.74, tx + 0.88, yB, 0.78, { skipBottom: true });
      // Center vertical mullion splitting twin cabinet doors
      c.addBox('oak_dark', tx + 0.475, yA, 0.20, tx + 0.525, yB, 0.57, { skipBottom: true });
      // Brass drawer handle + door knobs
      c.addBox('prop_brass', tx + 0.42, pullY0, 0.665, tx + 0.58, pullY1, 0.695);
      c.addBox('prop_brass', tx + 0.41, pullY0, 0.43, tx + 0.45, pullY1, 0.49);
      c.addBox('prop_brass', tx + 0.55, pullY0, 0.43, tx + 0.59, pullY1, 0.49);
    } else {
      const xA = face === 'E' ? bx1 : bx0 - trimOut;
      const xB = face === 'E' ? bx1 + trimOut : bx0;
      const pullX0 = face === 'E' ? bx1 + trimOut : bx0 - trimOut - 0.022;
      const pullX1 = face === 'E' ? bx1 + trimOut + 0.022 : bx0 - trimOut;
      c.addBox('oak_dark', xA, ty + 0.12, 0.14, xB, ty + 0.88, 0.20, { skipBottom: true });
      c.addBox('oak_dark', xA, ty + 0.12, 0.57, xB, ty + 0.88, 0.62, { skipBottom: true });
      c.addBox('oak_dark', xA, ty + 0.12, 0.74, xB, ty + 0.88, 0.78, { skipBottom: true });
      c.addBox('oak_dark', xA, ty + 0.475, 0.20, xB, ty + 0.525, 0.57, { skipBottom: true });
      c.addBox('prop_brass', pullX0, ty + 0.42, 0.665, pullX1, ty + 0.58, 0.695);
      c.addBox('prop_brass', pullX0, ty + 0.41, 0.43, pullX1, ty + 0.45, 0.49);
      c.addBox('prop_brass', pullX0, ty + 0.55, 0.43, pullX1, ty + 0.59, 0.49);
    }
  };
  if (!hasS) addExposedCabinetDetail('S');
  if (!hasN) addExposedCabinetDetail('N');
  if (!hasE) addExposedCabinetDetail('E');
  if (!hasW) addExposedCabinetDetail('W');

  // Oak corner stiles strictly on outer corners
  const stileW = 0.072;
  const corners: Array<[boolean, number, number]> = [
    [outerCornerNW, tx + bodyPad - 0.015, ty + bodyPad - 0.015],
    [outerCornerNE, tx + 1 - bodyPad - stileW + 0.015, ty + bodyPad - 0.015],
    [outerCornerSE, tx + 1 - bodyPad - stileW + 0.015, ty + 1 - bodyPad - stileW + 0.015],
    [outerCornerSW, tx + bodyPad - 0.015, ty + 1 - bodyPad - stileW + 0.015],
  ];
  for (const [show, sx, sy] of corners) {
    if (!show) continue;
    c.addBox('oak_dark', sx, sy, 0.13, sx + stileW, sy + stileW, 0.79, {
      skipBottom: true,
      skipTop: true,
    });
  }

  // Under-counter bevel apron
  const apronPad = 0.056;
  c.addBox(
    'oak_dark',
    tx + (hasW ? 0 : apronPad),
    ty + (hasN ? 0 : apronPad),
    0.78,
    tx + (hasE ? 1 : 1 - apronPad),
    ty + (hasS ? 1 : 1 - apronPad),
    0.825,
    {
      skipBottom: true,
      skipTop: true,
      skipN: hasN,
      skipE: hasE,
      skipS: hasS,
      skipW: hasW,
    }
  );

  // Honey-oak overhanging countertop slab (fuses flush to 0..1 on connected edges)
  const topPad = 0.036;
  c.addBox(
    'oak_dark',
    tx + (hasW ? 0 : topPad),
    ty + (hasN ? 0 : topPad),
    0.825,
    tx + (hasE ? 1 : 1 - topPad),
    ty + (hasS ? 1 : 1 - topPad),
    0.92,
    {
      topMat: isSelected ? 'highlight_amber' : 'oak_top',
      skipN: hasN,
      skipE: hasE,
      skipS: hasS,
      skipW: hasW,
      inkTop: true,
    }
  );
}

export function addCeramicCup3D(
  c: PropMeshCollector,
  cx: number,
  cy: number,
  baseZ: number,
  hasCoffee = true,
  withSaucer = false
): void {
  let cupBase = baseZ;
  if (withSaucer) {
    c.addCylinder('ceramic_white', cx, cy, baseZ, baseZ + 0.022, 0.088, 0.105, 10, {
      inkTop: false,
      skipBottom: true,
    });
    cupBase = baseZ + 0.02;
  }
  c.addCylinder('ceramic_white', cx, cy, cupBase, cupBase + 0.145, 0.056, 0.068, 10, {
    topMat: hasCoffee ? 'coffee_liquid' : 'ceramic_white',
    inkTop: true,
    inkTier: 'seam',
    skipBottom: true,
  });
  // Cup handle loop
  c.addRod('ceramic_white', cx + 0.06, cy, cupBase + 0.115, cx + 0.095, cy, cupBase + 0.08, 0.013, 0.013, 6);
  c.addRod('ceramic_white', cx + 0.095, cy, cupBase + 0.08, cx + 0.056, cy, cupBase + 0.04, 0.013, 0.013, 6);
}
