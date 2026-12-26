/**
 * Hearth & Roast — Standalone 3D Furniture Builders & SmartProp Mesh Batch Compiler
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import { SMART_PROP_CATALOG } from '../../dioramaSim/dioramaPlacement/smartPropCatalog';
import type { SmartProp } from '../../dioramaSim/dioramaSimTypes';
import { buildPropApplianceTop } from './applianceTops';
import { PropMeshCollector } from './collectorElliptical';
import { addCeramicCup3D, buildFusedCounterBase } from './counterBase';
import {
  rotateFootprintBox,
  rotateFootprintPt,
  rotateLocalPt,
  type CompiledProp3DMeshes,
} from './propContractsAndMath';

export function buildStandaloneProp3D(
  c: PropMeshCollector,
  prop: SmartProp,
  isSelected: boolean
): void {
  const tx = prop.tile.x;
  const ty = prop.tile.y;
  const rot = prop.rotation;

  switch (prop.archetypeId) {
    case 'bean_crate': {
      // Slatted roastery timber crate with corner posts, raised slats, burlap inner liner,
      // rounded mound of roasted coffee beans, and brass-banded wooden scoop.
      const slatMat: PropMaterialId = isSelected ? 'highlight_amber' : 'oak_top';
      // Recessed inner burlap liner box
      c.addBox('prop_burlap', tx + 0.16, ty + 0.16, 0.06, tx + 0.84, ty + 0.84, 0.66, {
        topMat: 'coffee_liquid',
        skipBottom: true,
      });
      // Four sturdy corner posts
      for (const [bx, by] of [
        [tx + 0.11, ty + 0.11],
        [tx + 0.79, ty + 0.11],
        [tx + 0.79, ty + 0.79],
        [tx + 0.11, ty + 0.79],
      ]) {
        c.addBox('oak_dark', bx, by, 0, bx + 0.10, by + 0.10, 0.76, {
          topMat: slatMat,
          skipBottom: true,
          inkTop: true,
          inkVerts: true,
        });
      }
      // Three horizontal slatted bands wrapping all four sides
      for (const zBand of [0.06, 0.30, 0.54]) {
        c.addBox(slatMat, tx + 0.12, ty + 0.115, zBand, tx + 0.88, ty + 0.165, zBand + 0.17, { skipBottom: true });
        c.addBox(slatMat, tx + 0.12, ty + 0.835, zBand, tx + 0.88, ty + 0.885, zBand + 0.17, { skipBottom: true });
        c.addBox(slatMat, tx + 0.115, ty + 0.12, zBand, tx + 0.165, ty + 0.88, zBand + 0.17, { skipBottom: true });
        c.addBox(slatMat, tx + 0.835, ty + 0.12, zBand, tx + 0.885, ty + 0.88, zBand + 0.17, { skipBottom: true });
      }
      // Heaped mound of glossy roasted coffee beans
      c.addDome('coffee_liquid', tx + 0.5, ty + 0.5, 0.64, 0.33, 0.25, 12, 3);
      // Brass & oak coffee scoop tucked into the beans
      c.addRod('oak_top', tx + 0.56, ty + 0.52, 0.82, tx + 0.78, ty + 0.68, 0.98, 0.022, 0.018, 6);
      c.addCylinder('prop_brass', tx + 0.50, ty + 0.47, 0.76, 0.85, 0.065, 0.055, 8, { skipBottom: true });
      break;
    }

    case 'keg': {
      // Sculpted cold-brew oak cask on beveled cradle chocks with 3 iron hoops, brass draft
      // column, curved wooden tap handle, brass drip tray, and waiting tumbler.
      // Cradle chocks
      c.addBox('oak_dark', tx + 0.16, ty + 0.20, 0, tx + 0.84, ty + 0.34, 0.14, { skipBottom: true });
      c.addBox('oak_dark', tx + 0.16, ty + 0.66, 0, tx + 0.84, ty + 0.80, 0.14, { skipBottom: true });
      // Bulged staved oak barrel (3-tier silhouette for authentic coopered belly)
      const bodyMat: PropMaterialId = isSelected ? 'highlight_amber' : 'oak_top';
      c.addCylinder(bodyMat, tx + 0.5, ty + 0.5, 0.12, 0.38, 0.30, 0.355, 14, { skipTop: true });
      c.addCylinder(bodyMat, tx + 0.5, ty + 0.5, 0.38, 0.70, 0.355, 0.355, 14, { skipTop: true, skipBottom: true });
      c.addCylinder(bodyMat, tx + 0.5, ty + 0.5, 0.70, 0.96, 0.355, 0.305, 14, {
        topMat: 'oak_dark',
        inkTop: true,
        skipBottom: true,
      });
      // Three riveted dark-iron barrel hoops
      c.addCylinder('espresso_metal', tx + 0.5, ty + 0.5, 0.20, 0.26, 0.335, 0.345, 14, { skipTop: true, skipBottom: true });
      c.addCylinder('espresso_metal', tx + 0.5, ty + 0.5, 0.51, 0.57, 0.368, 0.368, 14, { skipTop: true, skipBottom: true });
      c.addCylinder('espresso_metal', tx + 0.5, ty + 0.5, 0.80, 0.86, 0.345, 0.332, 14, { skipTop: true, skipBottom: true });
      // Brass flange & draft tower
      const [tapX, tapY] = rotateLocalPt(tx, ty, 0.50, 0.44, rot);
      c.addCylinder('prop_brass', tapX, tapY, 0.96, 1.02, 0.11, 0.085, 10, { skipBottom: true });
      c.addCylinder('prop_brass', tapX, tapY, 1.02, 1.38, 0.058, 0.052, 10, {
        inkTop: true,
        inkTier: 'seam',
        skipBottom: true,
      });
      c.addDome('prop_brass', tapX, tapY, 1.38, 0.052, 0.04, 10, 2);
      // Forward faucet spout + tilted wooden pull handle
      const [spX, spY] = rotateLocalPt(tx, ty, 0.50, 0.62, rot);
      const [hTopX, hTopY] = rotateLocalPt(tx, ty, 0.50, 0.56, rot);
      c.addRod('prop_brass', tapX, tapY, 1.24, spX, spY, 1.24, 0.022, 0.018, 8);
      c.addRod('prop_brass', spX, spY, 1.24, spX, spY, 1.13, 0.018, 0.014, 6);
      c.addRod('oak_dark', spX, spY, 1.26, hTopX, hTopY, 1.48, 0.016, 0.028, 6);
      // Recessed brass drip tray + cold-brew cup
      const [gx, gy] = rotateLocalPt(tx, ty, 0.50, 0.64, rot);
      c.addCylinder('espresso_metal', gx, gy, 0.96, 0.985, 0.105, 0.105, 10, { skipBottom: true });
      if (prop.state.readyColdBrewTicketId || true) {
        addCeramicCup3D(c, gx, gy, 0.985, true, false);
      }
      break;
    }

    case 'break_nook': {
      // Spacious 2×1-tile Bean-Ergonomic Staff Rest Nest (x ∈ [0..2], y ∈ [0..1]):
      // grounded low oak tatami platform, twin generous cupped sage mochi bean-poufs
      // sized for plump capsule baristas, sculpted rear oak cove-wall with curved left cheek,
      // wide plush oval bolsters, terracotta throw pillow, and right-wing tea ledge + mug.
      const baseW = 2;
      const baseH = 1;
      const rotRad = rot * (Math.PI * 0.5);

      // Grounded recessed walnut floor plinth (z = 0.00 .. 0.11)
      const [px0, py0, px1, py1] = rotateFootprintBox(tx, ty, 0.08, 0.11, 1.92, 0.89, baseW, baseH, rot);
      c.addBox('oak_dark', px0, py0, 0.0, px1, py1, 0.11, {
        skipBottom: true,
        skipTop: true,
        inkVerts: true,
      });
      // Beveled honey-oak resting deck slab (z = 0.11 .. 0.17)
      const [dx0, dy0, dx1, dy1] = rotateFootprintBox(tx, ty, 0.05, 0.08, 1.95, 0.92, baseW, baseH, rot);
      c.addBox('oak_dark', dx0, dy0, 0.11, dx1, dy1, 0.17, {
        topMat: isSelected ? 'highlight_amber' : 'oak_top',
        skipBottom: true,
        inkTop: true,
        inkVerts: true,
      });

      // Twin wide cupped sage mochi bean-poufs (left pouf aligned with seatLocalOffset (-0.38, +0.05) -> (0.62, 0.55))
      const [p1x, p1y] = rotateFootprintPt(tx, ty, 0.62, 0.55, baseW, baseH, rot);
      const [p2x, p2y] = rotateFootprintPt(tx, ty, 1.28, 0.55, baseW, baseH, rot);
      c.addEllipticalCushionPouf('sage_fabric', p1x, p1y, 0.17, 0.19, 0.30, 0.29, rotRad, 16, {
        inkRim: true,
        dipCenter: 0.05,
      });
      c.addEllipticalCushionPouf('sage_fabric', p2x, p2y, 0.17, 0.19, 0.30, 0.29, rotRad, 16, {
        inkRim: true,
        dipCenter: 0.05,
      });

      // Low sculpted oak cove-wall along rear (z = 0.17 .. 0.58)
      const [bfx0, bfy0, bfx1, bfy1] = rotateFootprintBox(tx, ty, 0.07, 0.09, 1.93, 0.21, baseW, baseH, rot);
      c.addBox('oak_dark', bfx0, bfy0, 0.17, bfx1, bfy1, 0.58, {
        topMat: 'oak_top',
        skipBottom: true,
        inkTop: true,
        inkVerts: true,
      });
      // Curved left cove cheek hugging the left bean nest
      const [lcx, lcy] = rotateFootprintPt(tx, ty, 0.42, 0.48, baseW, baseH, rot);
      c.addEllipticalArcWall(
        'oak_dark',
        lcx,
        lcy,
        0.17,
        0.47,
        0.26,
        0.26,
        0.33,
        0.33,
        0.27,
        0.27,
        0.34,
        0.34,
        Math.PI * 0.72,
        Math.PI * 1.44,
        rotRad,
        10,
        { topMat: 'oak_top', inkTop: true, skipBottom: true }
      );

      // Plush oval rear sage bolster pillows nestled along the low cove-wall
      const [rb1x, rb1y] = rotateFootprintPt(tx, ty, 0.62, 0.29, baseW, baseH, rot);
      const [rb2x, rb2y] = rotateFootprintPt(tx, ty, 1.28, 0.29, baseW, baseH, rot);
      c.addEllipticalCushionPouf('sage_fabric', rb1x, rb1y, 0.26, 0.27, 0.26, 0.14, rotRad, 14, {
        inkRim: true,
        dipCenter: 0.02,
      });
      c.addEllipticalCushionPouf('sage_fabric', rb2x, rb2y, 0.26, 0.27, 0.26, 0.14, rotRad, 14, {
        inkRim: true,
        dipCenter: 0.02,
      });

      // Cozy round terracotta mochi throw pillow tucked in left cove corner
      const [tpx, tpy] = rotateFootprintPt(tx, ty, 0.26, 0.44, baseW, baseH, rot);
      c.addCushionPouf('terracotta_felt', tpx, tpy, 0.31, 0.18, 0.14, 14, {
        inkRim: true,
        dipCenter: 0.02,
      });

      // Low built-in honey-oak side tea-ledge on the right wing + barista breather mug
      const [tlx0, tly0, tlx1, tly1] = rotateFootprintBox(tx, ty, 1.66, 0.22, 1.93, 0.84, baseW, baseH, rot);
      c.addBox('oak_dark', tlx0, tly0, 0.17, tlx1, tly1, 0.39, {
        topMat: 'oak_top',
        skipBottom: true,
        inkTop: true,
        inkVerts: true,
      });
      const [mugX, mugY] = rotateFootprintPt(tx, ty, 1.80, 0.64, baseW, baseH, rot);
      addCeramicCup3D(c, mugX, mugY, 0.39, false, true);
      break;
    }

    case 'lounge_seat': {
      // Spacious 2×2-tile Bean Nest Table (4 tiles total):
      // - Chair strip occupies 2 full tiles (x ∈ [0..2], y ∈ [0..1], centered at (1.0, 0.45))
      //   with a wide 1.64T curved elliptical oak cradle & 1.44T cupped terracotta mochi
      //   bean-pouf that accommodates characters of any size with zero clipping.
      // - Table strip occupies 2 full tiles (x ∈ [0..2], y ∈ [1..2], centered at (1.0, 1.54))
      //   with a generous 1.52T × 0.76T beveled oval honey-oak tabletop at z = 0.58T on
      //   twin turned spool pedestals & brass stretcher, leaving a clean 0.32T aisle gap.
      const baseW = 2;
      const baseH = 2;
      const rotRad = rot * (Math.PI * 0.5);

      // ── 1. Two-Tile Low Oval Bean Bistro Table (top at z = 0.58T) ──────────
      const [tabX, tabY] = rotateFootprintPt(tx, ty, 1.0, 1.54, baseW, baseH, rot);
      const [leg1X, leg1Y] = rotateFootprintPt(tx, ty, 0.58, 1.54, baseW, baseH, rot);
      const [leg2X, leg2Y] = rotateFootprintPt(tx, ty, 1.42, 1.54, baseW, baseH, rot);

      // Twin weighted cast-iron bases + brass collars + turned oak spool pedestals
      for (const [lx, ly] of [
        [leg1X, leg1Y],
        [leg2X, leg2Y],
      ]) {
        c.addCylinder('espresso_metal', lx, ly, 0.0, 0.06, 0.20, 0.145, 12, { skipBottom: true });
        c.addCylinder('prop_brass', lx, ly, 0.06, 0.10, 0.135, 0.10, 12, { skipBottom: true });
        c.addCylinder('oak_dark', lx, ly, 0.10, 0.30, 0.095, 0.078, 10, { skipBottom: true });
        c.addCylinder('oak_top', lx, ly, 0.29, 0.36, 0.115, 0.115, 10, { skipBottom: true });
        c.addCylinder('oak_dark', lx, ly, 0.36, 0.49, 0.078, 0.115, 10, { skipBottom: true });
      }
      // Low burnished brass cross-stretcher connecting the twin pedestals
      c.addRod('prop_brass', leg1X, leg1Y, 0.14, leg2X, leg2Y, 0.14, 0.026, 0.026, 8);

      // Wide beveled oval honey-oak tabletop (1.52T × 0.76T) with burnished brass fillet rim
      c.addEllipticalCylinder('prop_brass', tabX, tabY, 0.49, 0.525, 0.72, 0.35, 0.75, 0.375, rotRad, 18, {
        skipBottom: true,
      });
      c.addEllipticalCylinder('oak_dark', tabX, tabY, 0.525, 0.58, 0.76, 0.38, 0.76, 0.38, rotRad, 18, {
        topMat: isSelected ? 'highlight_amber' : 'oak_top',
        inkTop: true,
        skipBottom: true,
      });

      // ── 2. Two-Tile Oversized Bean-Cradle Pouf Chair facing the table (+Y) ─
      const [seatX, seatY] = rotateFootprintPt(tx, ty, 1.0, 0.45, baseW, baseH, rot);
      // Grounded wide oval roasted-oak plinth ring (1.56T × 0.78T)
      c.addEllipticalCylinder('oak_dark', seatX, seatY, 0.0, 0.09, 0.78, 0.39, 0.76, 0.38, rotRad, 18, {
        topMat: 'oak_top',
        skipBottom: true,
      });
      // Oversized plump cupped terracotta mochi bean-pouf (1.44T × 0.72T; basin z ≈ 0.23T)
      c.addEllipticalCushionPouf('terracotta_felt', seatX, seatY, 0.08, 0.20, 0.72, 0.36, rotRad, 18, {
        inkRim: true,
        dipCenter: 0.055,
      });
      // Wide wrap-around curved oak crescent cradle shell (1.64T outer width, open +Y front)
      const backCenter = -Math.PI * 0.5;
      c.addEllipticalArcWall(
        'oak_dark',
        seatX,
        seatY,
        0.08,
        0.44,
        0.69,
        0.34,
        0.81,
        0.43,
        0.70,
        0.35,
        0.82,
        0.44,
        backCenter - Math.PI * 0.60,
        backCenter + Math.PI * 0.60,
        rotRad,
        14,
        { topMat: 'oak_top', inkTop: true, skipBottom: true }
      );
      // Contoured scalloped honey-oak rear crest cradling the bean's curved back
      c.addEllipticalArcWall(
        'oak_top',
        seatX,
        seatY,
        0.44,
        0.58,
        0.70,
        0.35,
        0.82,
        0.44,
        0.71,
        0.36,
        0.83,
        0.445,
        backCenter - Math.PI * 0.40,
        backCenter + Math.PI * 0.40,
        rotRad,
        12,
        { topMat: 'oak_top', inkTop: true, skipBottom: true }
      );
      // Wide plush butter-cream crescent lumbar bolster lining the inside curve of the cradle
      c.addEllipticalArcWall(
        'cream_panel',
        seatX,
        seatY,
        0.24,
        0.49,
        0.57,
        0.26,
        0.69,
        0.34,
        0.58,
        0.27,
        0.70,
        0.35,
        backCenter - Math.PI * 0.38,
        backCenter + Math.PI * 0.38,
        rotRad,
        12,
        { topMat: 'cream_panel', inkTop: true, inkTier: 'seam', skipBottom: true }
      );

      // Cozy saucer latte cup(s) placed cleanly left/right of the central `table_center` surface slot
      const dirtyCount = Math.max(1, Math.min(2, prop.state.seatDirtyMugs || 1));
      const cupSpots: Array<[number, number]> = [
        [0.68, 1.52],
        [1.32, 1.52],
      ];
      for (let i = 0; i < dirtyCount; i++) {
        const [mx, my] = rotateFootprintPt(tx, ty, cupSpots[i][0], cupSpots[i][1], baseW, baseH, rot);
        addCeramicCup3D(c, mx, my, 0.58, i === 0, true);
      }
      break;
    }

    default:
      break;
  }
}

/**
 * Compiles all placed SmartProps into batched 3D cel-shaded geometry & espresso-ink lines.
 */
export function buildSmartProps3DMeshBatches(
  props: readonly SmartProp[],
  bitmaskMap: ReadonlyMap<string, number>,
  selectedPropId: string | null = null,
  movingPropId: string | null = null
): CompiledProp3DMeshes {
  const collector = new PropMeshCollector();

  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (movingPropId && prop.id === movingPropId) continue;

    const def = SMART_PROP_CATALOG[prop.archetypeId];
    const isSelected = prop.id === selectedPropId;
    if (def?.connectsCounter) {
      const mask = bitmaskMap.get(prop.id) ?? 0;
      buildFusedCounterBase(collector, prop, mask, isSelected);
      buildPropApplianceTop(collector, prop, isSelected);
    } else {
      buildStandaloneProp3D(collector, prop, isSelected);
    }
  }

  return collector.finalize();
}
