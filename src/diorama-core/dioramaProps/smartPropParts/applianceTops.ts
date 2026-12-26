/**
 * Hearth & Roast — Countertop 3D Appliance Builders (Register, Espresso, Pour-Over, Pastry, Sink)
 */

import type { PropMaterialId } from '../../dioramaMaterials/feltedProps';
import type { SmartProp } from '../../dioramaSim/dioramaSimTypes';
import type { PropMeshCollector } from './collectorElliptical';
import { addCeramicCup3D } from './counterBase';
import { rotateLocalBox, rotateLocalPt, type PropInkTier } from './propContractsAndMath';

export function buildPropApplianceTop(
  c: PropMeshCollector,
  prop: SmartProp,
  isSelected: boolean
): void {
  const tx = prop.tile.x;
  const ty = prop.tile.y;
  const rot = prop.rotation;
  const topZ = 0.92;
  const addRotBox = (
    mat: PropMaterialId,
    lx0: number,
    ly0: number,
    z0: number,
    lx1: number,
    ly1: number,
    z1: number,
    topMat?: PropMaterialId,
    inkTop = true,
    inkVerts = true,
    inkTier: PropInkTier = 'outer'
  ) => {
    const [x0, y0, x1, y1] = rotateLocalBox(tx, ty, lx0, ly0, lx1, ly1, rot);
    c.addBox(mat, x0, y0, z0, x1, y1, z1, {
      topMat,
      skipBottom: true,
      inkTop,
      inkVerts,
      inkTier,
    });
  };
  const addRotRod = (
    mat: PropMaterialId,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    ra: number,
    rb = ra
  ) => {
    const [pAx, pAy] = rotateLocalPt(tx, ty, ax, ay, rot);
    const [pBx, pBy] = rotateLocalPt(tx, ty, bx, by, rot);
    c.addRod(mat, pAx, pAy, az, pBx, pBy, bz, ra, rb, 6);
  };

  switch (prop.archetypeId) {
    case 'order_register': {
      // Vintage brass & oak cafe cash register with cash drawer, stepped key bank,
      // angled display hood, receipt roll, and stoneware tip jar.
      addRotBox('oak_dark', 0.16, 0.22, topZ, 0.78, 0.78, topZ + 0.13, 'oak_top', true, true);
      // Brass drawer faceplate & curved drawer pull
      addRotBox('prop_brass', 0.21, 0.77, topZ + 0.025, 0.73, 0.805, topZ + 0.11, 'prop_brass', false, false);
      addRotBox('oak_dark', 0.40, 0.795, topZ + 0.055, 0.54, 0.835, topZ + 0.085, 'prop_brass', false, false);
      // Stepped register body housing (antique brass)
      addRotBox('prop_brass', 0.20, 0.24, topZ + 0.13, 0.74, 0.56, topZ + 0.44, 'prop_brass', true, true);
      // Sloped keyboard deck with 3 rows of porcelain key caps
      addRotBox('espresso_metal', 0.22, 0.54, topZ + 0.13, 0.72, 0.74, topZ + 0.24, 'espresso_metal', false, false);
      for (let row = 0; row < 3; row++) {
        const ky = 0.57 + row * 0.055;
        const kz = topZ + 0.24 - row * 0.022;
        for (let col = 0; col < 4; col++) {
          const kx = 0.28 + col * 0.105;
          const [px, py] = rotateLocalPt(tx, ty, kx, ky, rot);
          c.addCylinder('ceramic_white', px, py, kz, kz + 0.032, 0.026, 0.024, 6, { skipBottom: true });
        }
      }
      // Price marquee & cream glass display faceplate
      addRotBox('oak_dark', 0.24, 0.28, topZ + 0.44, 0.70, 0.44, topZ + 0.54, 'prop_brass', true, false, 'seam');
      addRotBox('cream_panel', 0.27, 0.43, topZ + 0.455, 0.67, 0.46, topZ + 0.525, 'cream_panel', false, false);
      // Side crank handle + brass knob
      addRotRod('prop_brass', 0.74, 0.40, topZ + 0.26, 0.81, 0.40, topZ + 0.26, 0.018);
      addRotRod('oak_dark', 0.81, 0.40, topZ + 0.26, 0.81, 0.52, topZ + 0.34, 0.022, 0.026);
      // Stoneware tip jar beside register
      const [jx, jy] = rotateLocalPt(tx, ty, 0.86, 0.68, rot);
      c.addCylinder('prop_ceramic', jx, jy, topZ, topZ + 0.19, 0.072, 0.064, 10, {
        topMat: 'oak_dark',
        inkTop: true,
        inkTier: 'seam',
        skipBottom: true,
      });
      break;
    }

    case 'service_counter': {
      // Beveled walnut pickup tray with raised rim rails
      addRotBox('oak_dark', 0.12, 0.18, topZ, 0.88, 0.82, topZ + 0.035, 'cream_panel', true, false);
      addRotBox('oak_dark', 0.12, 0.18, topZ + 0.035, 0.88, 0.22, topZ + 0.065, 'oak_top', false, false);
      addRotBox('oak_dark', 0.12, 0.78, topZ + 0.035, 0.88, 0.82, topZ + 0.065, 'oak_top', false, false);
      // Antique domed brass call bell with plunger finial
      const [bx, by] = rotateLocalPt(tx, ty, 0.76, 0.34, rot);
      c.addCylinder('espresso_metal', bx, by, topZ + 0.035, topZ + 0.055, 0.088, 0.082, 10, { skipBottom: true });
      c.addDome('prop_brass', bx, by, topZ + 0.055, 0.076, 0.072, 10, 3);
      c.addCylinder('prop_brass', bx, by, topZ + 0.125, topZ + 0.155, 0.016, 0.022, 8, { skipBottom: true });
      // Napkin caddy & stir-stick pot
      addRotBox('oak_dark', 0.18, 0.24, topZ + 0.035, 0.34, 0.38, topZ + 0.18, 'oak_top', true, false, 'seam');
      addRotBox('cream_panel', 0.20, 0.27, topZ + 0.06, 0.32, 0.35, topZ + 0.21, 'cream_panel', false, false);
      const [sx, sy] = rotateLocalPt(tx, ty, 0.24, 0.56, rot);
      c.addCylinder('prop_ceramic', sx, sy, topZ + 0.035, topZ + 0.16, 0.048, 0.052, 8, {
        topMat: 'oak_top',
        skipBottom: true,
      });
      // Featured latte cup on saucer (always render saucer; add steaming cup when ready or solo specimen)
      const [cx, cy] = rotateLocalPt(tx, ty, 0.52, 0.54, rot);
      addCeramicCup3D(c, cx, cy, topZ + 0.035, Boolean(prop.state.readyCupTicketId) || true, true);
      break;
    }

    case 'coffee_block': {
      // Hero dual-group brass & aged copper espresso machine with raised feet,
      // slotted drip tray, twin group heads with walnut portafilters, side steam wand,
      // boiler dome, cup warming rail + stacked cups, and glass bean hopper!
      // Four cast-iron machine feet
      for (const [fx, fy] of [
        [0.18, 0.20],
        [0.82, 0.20],
        [0.18, 0.78],
        [0.82, 0.78],
      ]) {
        const [px, py] = rotateLocalPt(tx, ty, fx, fy, rot);
        c.addCylinder('toe_kick', px, py, topZ, topZ + 0.05, 0.045, 0.038, 8, { skipBottom: true });
      }
      // Lower chassis deck + slotted front drip tray grate
      addRotBox('espresso_metal', 0.14, 0.18, topZ + 0.04, 0.86, 0.82, topZ + 0.11, 'espresso_metal', true, false);
      addRotBox('prop_brass', 0.18, 0.62, topZ + 0.105, 0.82, 0.80, topZ + 0.135, 'prop_brass', true, false, 'seam');
      // Sculpted drip-grate bars
      for (let i = 0; i < 5; i++) {
        const gx = 0.24 + i * 0.125;
        addRotBox('toe_kick', gx, 0.64, topZ + 0.132, gx + 0.03, 0.78, topZ + 0.146, 'toe_kick', false, false);
      }
      // Sculpted main brass boiler chassis with copper side cheeks
      addRotBox('prop_brass', 0.15, 0.18, topZ + 0.11, 0.85, 0.56, topZ + 0.52, 'prop_brass', true, true);
      addRotBox('prop_copper', 0.12, 0.20, topZ + 0.14, 0.16, 0.54, topZ + 0.50, 'prop_copper', false, false);
      addRotBox('prop_copper', 0.84, 0.20, topZ + 0.14, 0.88, 0.54, topZ + 0.50, 'prop_copper', false, false);
      // Recessed front brew apron & upper angled gauge fascia
      addRotBox('oak_dark', 0.20, 0.55, topZ + 0.12, 0.80, 0.61, topZ + 0.36, 'oak_dark', false, false);
      addRotBox('prop_brass', 0.18, 0.54, topZ + 0.35, 0.82, 0.66, topZ + 0.50, 'prop_brass', true, false, 'seam');
      // Pressure gauge dial on center fascia
      const [gx, gy] = rotateLocalPt(tx, ty, 0.50, 0.66, rot);
      c.addCylinder('prop_copper', gx, gy, topZ + 0.39, topZ + 0.47, 0.048, 0.048, 10, {
        topMat: 'ceramic_white',
        skipBottom: true,
      });
      // Twin copper group heads + walnut portafilter handles
      for (const lx of [0.33, 0.67]) {
        const [px, py] = rotateLocalPt(tx, ty, lx, 0.68, rot);
        c.addCylinder('prop_copper', px, py, topZ + 0.32, topZ + 0.43, 0.068, 0.062, 10, { skipBottom: true });
        c.addCylinder('espresso_metal', px, py, topZ + 0.27, topZ + 0.33, 0.056, 0.062, 10, { skipBottom: true });
        addRotRod('oak_dark', lx, 0.72, topZ + 0.30, lx, 0.89, topZ + 0.27, 0.022, 0.028);
      }
      // Side articulated steam wand
      addRotRod('prop_brass', 0.80, 0.62, topZ + 0.42, 0.86, 0.72, topZ + 0.34, 0.015, 0.012);
      addRotRod('prop_brass', 0.86, 0.72, topZ + 0.34, 0.84, 0.76, topZ + 0.20, 0.012, 0.01);
      // Cup warming gallery rails on top deck
      addRotBox('prop_copper', 0.17, 0.20, topZ + 0.52, 0.83, 0.23, topZ + 0.60, 'prop_copper', false, false);
      addRotBox('prop_copper', 0.17, 0.20, topZ + 0.52, 0.20, 0.54, topZ + 0.60, 'prop_copper', false, false);
      addRotBox('prop_copper', 0.80, 0.20, topZ + 0.52, 0.83, 0.54, topZ + 0.60, 'prop_copper', false, false);
      // Warmed ceramic cups on top & one cup brewing on drip tray
      const [tc1x, tc1y] = rotateLocalPt(tx, ty, 0.28, 0.34, rot);
      const [tc2x, tc2y] = rotateLocalPt(tx, ty, 0.72, 0.34, rot);
      const [bcx, bcy] = rotateLocalPt(tx, ty, 0.33, 0.71, rot);
      c.addCylinder('prop_ceramic', tc1x, tc1y, topZ + 0.52, topZ + 0.63, 0.048, 0.044, 8, { skipBottom: true });
      c.addCylinder('prop_ceramic', tc2x, tc2y, topZ + 0.52, topZ + 0.63, 0.048, 0.044, 8, { skipBottom: true });
      addCeramicCup3D(c, bcx, bcy, topZ + 0.14, true, false);
      // Glass bean hopper with roasted bean fill & brass lid
      const [hx, hy] = rotateLocalPt(tx, ty, 0.50, 0.38, rot);
      const beanRatio =
        prop.state.maxBeans > 0
          ? Math.max(0.22, Math.min(1, prop.state.beanCount / prop.state.maxBeans))
          : 0.72;
      c.addCylinder('prop_brass', hx, hy, topZ + 0.52, topZ + 0.57, 0.08, 0.10, 10, { skipBottom: true });
      if (prop.state.beanCount > 0) {
        c.addCylinder('coffee_liquid', hx, hy, topZ + 0.56, topZ + 0.56 + 0.21 * beanRatio, 0.095, 0.135, 10, {
          skipBottom: true,
        });
      }
      c.addCylinder('prop_glass', hx, hy, topZ + 0.56, topZ + 0.82, 0.115, 0.16, 10, {
        inkTop: true,
        inkTier: 'seam',
        skipBottom: true,
      });
      c.addDome('prop_brass', hx, hy, topZ + 0.82, 0.155, 0.05, 10, 2);
      break;
    }

    case 'pour_over_bar': {
      // Sculpted oak & wrought-iron dual-station pour-over bridge with brass dripper rings,
      // fluted ceramic cones, glass carafes, and copper gooseneck kettle with angled spout + handle.
      addRotBox('oak_dark', 0.14, 0.18, topZ, 0.86, 0.50, topZ + 0.045, 'oak_top', true, false);
      // Twin cast-iron uprights with arched top brace
      const [p1x, p1y] = rotateLocalPt(tx, ty, 0.20, 0.34, rot);
      const [p2x, p2y] = rotateLocalPt(tx, ty, 0.80, 0.34, rot);
      c.addCylinder('espresso_metal', p1x, p1y, topZ + 0.04, topZ + 0.44, 0.028, 0.024, 8, { skipBottom: true });
      c.addCylinder('espresso_metal', p2x, p2y, topZ + 0.04, topZ + 0.44, 0.028, 0.024, 8, { skipBottom: true });
      addRotBox('oak_dark', 0.16, 0.25, topZ + 0.40, 0.84, 0.43, topZ + 0.465, 'oak_top', true, false);

      // Two pour-over brewer stations
      for (const sx of [0.38, 0.62]) {
        const [dx, dy] = rotateLocalPt(tx, ty, sx, 0.34, rot);
        // Brass collar ring
        c.addCylinder('prop_brass', dx, dy, topZ + 0.46, topZ + 0.495, 0.088, 0.095, 10, { skipBottom: true });
        // Fluted ceramic V60 dripper cone
        c.addCylinder('prop_ceramic', dx, dy, topZ + 0.48, topZ + 0.65, 0.042, 0.105, 10, {
          topMat: 'coffee_liquid',
          inkTop: true,
          inkTier: 'seam',
          skipBottom: true,
        });
        // Glass server carafe + brewed coffee inside
        c.addCylinder('coffee_liquid', dx, dy, topZ + 0.05, topZ + 0.17, 0.085, 0.072, 10, { skipBottom: true });
        c.addCylinder('prop_glass', dx, dy, topZ + 0.045, topZ + 0.29, 0.10, 0.068, 10, {
          inkTop: true,
          inkTier: 'seam',
          skipBottom: true,
        });
        c.addCylinder('oak_dark', dx, dy, topZ + 0.24, topZ + 0.285, 0.076, 0.076, 10, { skipBottom: true });
      }

      // Sculpted copper gooseneck kettle in foreground
      const [kx, ky] = rotateLocalPt(tx, ty, 0.68, 0.70, rot);
      c.addCylinder('prop_copper', kx, ky, topZ, topZ + 0.24, 0.12, 0.075, 12, {
        topMat: 'prop_copper',
        inkTop: true,
        inkTier: 'seam',
        skipBottom: true,
      });
      c.addDome('prop_copper', kx, ky, topZ + 0.24, 0.074, 0.036, 10, 2);
      c.addCylinder('oak_dark', kx, ky, topZ + 0.275, topZ + 0.315, 0.022, 0.026, 8, { skipBottom: true });
      // Swan-neck pouring spout
      addRotRod('prop_copper', 0.58, 0.70, topZ + 0.06, 0.48, 0.70, topZ + 0.22, 0.018, 0.013);
      addRotRod('prop_copper', 0.48, 0.70, topZ + 0.22, 0.44, 0.70, topZ + 0.26, 0.013, 0.011);
      // Black wood D-handle
      addRotRod('oak_dark', 0.76, 0.70, topZ + 0.20, 0.85, 0.70, topZ + 0.17, 0.016, 0.016);
      addRotRod('oak_dark', 0.85, 0.70, topZ + 0.17, 0.80, 0.70, topZ + 0.06, 0.016, 0.016);
      // Ceramic tasting cup beside kettle
      const [cx, cy] = rotateLocalPt(tx, ty, 0.30, 0.72, rot);
      addCeramicCup3D(c, cx, cy, topZ, true, true);
      break;
    }

    case 'pastry_display': {
      // Framed brass-and-oak patisserie vitrine with two interior tiers & sculpted pastries
      addRotBox('oak_dark', 0.10, 0.12, topZ, 0.90, 0.88, topZ + 0.06, 'cream_panel', true, false);
      // Interior raised walnut & brass shelf tier
      addRotBox('oak_top', 0.18, 0.20, topZ + 0.24, 0.82, 0.52, topZ + 0.275, 'cream_panel', false, false);
      for (const [sx, sy] of [
        [0.22, 0.24],
        [0.78, 0.24],
        [0.22, 0.48],
        [0.78, 0.48],
      ]) {
        const [px, py] = rotateLocalPt(tx, ty, sx, sy, rot);
        c.addCylinder('prop_brass', px, py, topZ + 0.06, topZ + 0.24, 0.016, 0.016, 6, { skipBottom: true });
      }
      // Sculpted golden croissants, brioches & tarts across both tiers
      const pastryCount = Math.max(4, Math.min(6, prop.state.pastryCount || 6));
      const pastrySpots: Array<[number, number, number]> = [
        [0.32, 0.68, topZ + 0.06],
        [0.52, 0.68, topZ + 0.06],
        [0.72, 0.68, topZ + 0.06],
        [0.34, 0.36, topZ + 0.275],
        [0.54, 0.36, topZ + 0.275],
        [0.72, 0.36, topZ + 0.275],
      ];
      for (let i = 0; i < pastryCount; i++) {
        const [lx, ly, pz] = pastrySpots[i];
        const [px, py] = rotateLocalPt(tx, ty, lx, ly, rot);
        // White paper doily
        c.addCylinder('ceramic_white', px, py, pz, pz + 0.012, 0.085, 0.085, 10, { skipBottom: true });
        // Sculpted dome pastry
        c.addDome('pastry_gold', px, py, pz + 0.01, 0.072, 0.095, 10, 3);
      }
      // Brass corner mullions framing the glass dome case
      for (const [fx, fy] of [
        [0.13, 0.15],
        [0.87, 0.15],
        [0.13, 0.85],
        [0.87, 0.85],
      ]) {
        const [px, py] = rotateLocalPt(tx, ty, fx, fy, rot);
        c.addCylinder('prop_brass', px, py, topZ + 0.06, topZ + 0.56, 0.018, 0.018, 6, { skipBottom: true });
      }
      addRotBox('prop_brass', 0.12, 0.14, topZ + 0.54, 0.88, 0.86, topZ + 0.575, 'prop_brass', true, false);
      // Translucent glass vitrine panels
      addRotBox('prop_glass', 0.14, 0.16, topZ + 0.06, 0.86, 0.84, topZ + 0.54, 'prop_glass', false, false);
      break;
    }

    case 'wash_sink': {
      // Raised porcelain farmhouse sink rim with recessed rinse water, curved gooseneck brass
      // faucet, dual cross-handles, soap dispenser, and drying rack with stacked mugs.
      addRotBox('ceramic_white', 0.10, 0.14, topZ, 0.90, 0.86, topZ + 0.09, 'ceramic_white', true, true);
      // Recessed water surface framed inside basin rim
      addRotBox('water_basin', 0.17, 0.24, topZ + 0.055, 0.66, 0.78, topZ + 0.098, 'water_basin', false, false);
      // Curved gooseneck brass faucet + twin cross-handles
      const [fx, fy] = rotateLocalPt(tx, ty, 0.42, 0.18, rot);
      c.addCylinder('prop_brass', fx, fy, topZ + 0.09, topZ + 0.42, 0.028, 0.022, 8, { skipBottom: true });
      addRotRod('prop_brass', 0.42, 0.18, topZ + 0.42, 0.42, 0.30, topZ + 0.48, 0.02, 0.018);
      addRotRod('prop_brass', 0.42, 0.30, topZ + 0.48, 0.42, 0.40, topZ + 0.38, 0.018, 0.016);
      for (const hx of [0.31, 0.53]) {
        const [px, py] = rotateLocalPt(tx, ty, hx, 0.18, rot);
        c.addCylinder('prop_brass', px, py, topZ + 0.09, topZ + 0.16, 0.02, 0.018, 8, { skipBottom: true });
        addRotBox('prop_brass', hx - 0.045, 0.165, topZ + 0.15, hx + 0.045, 0.195, topZ + 0.175, 'prop_brass', false, false);
      }
      // Drying mat & mug stack on right side of basin
      addRotBox('espresso_metal', 0.69, 0.24, topZ + 0.09, 0.86, 0.78, topZ + 0.115, 'espresso_metal', false, false);
      const dirtyCount = Math.max(2, Math.min(3, prop.state.dirtyMugCount || 2));
      for (let i = 0; i < dirtyCount; i++) {
        const [mx, my] = rotateLocalPt(tx, ty, 0.77, 0.34 + i * 0.19, rot);
        addCeramicCup3D(c, mx, my, topZ + 0.115, false, false);
      }
      break;
    }

    case 'work_counter':
    default: {
      // Inlaid butcher-block prep board, wooden rolling pin, & brass towel rail on front
      addRotBox('oak_top', 0.16, 0.22, topZ, 0.74, 0.76, topZ + 0.048, isSelected ? 'highlight_amber' : 'oak_top', true, false);
      // Striped hardwood accent inlay across cutting board
      addRotBox('oak_dark', 0.20, 0.32, topZ + 0.045, 0.70, 0.36, topZ + 0.052, 'oak_dark', false, false);
      addRotBox('oak_dark', 0.20, 0.62, topZ + 0.045, 0.70, 0.66, topZ + 0.052, 'oak_dark', false, false);
      // Wooden rolling pin resting at edge
      addRotRod('oak_top', 0.24, 0.48, topZ + 0.082, 0.64, 0.48, topZ + 0.082, 0.035, 0.035);
      addRotRod('oak_dark', 0.17, 0.48, topZ + 0.082, 0.24, 0.48, topZ + 0.082, 0.018, 0.018);
      addRotRod('oak_dark', 0.64, 0.48, topZ + 0.082, 0.71, 0.48, topZ + 0.082, 0.018, 0.018);
      // Stoneware crock with wooden spoons
      const [px, py] = rotateLocalPt(tx, ty, 0.83, 0.30, rot);
      c.addCylinder('prop_ceramic', px, py, topZ, topZ + 0.18, 0.068, 0.062, 10, {
        topMat: 'oak_dark',
        inkTop: true,
        inkTier: 'seam',
        skipBottom: true,
      });
      addRotRod('oak_top', 0.81, 0.28, topZ + 0.15, 0.78, 0.24, topZ + 0.31, 0.014, 0.018);
      addRotRod('oak_top', 0.85, 0.32, topZ + 0.15, 0.89, 0.35, topZ + 0.29, 0.014, 0.018);
      break;
    }
  }
}
