import {
  CANONICAL_WALL_HALF_T,
  COMPOSITE_METRICS,
  type CompiledCompositeScene,
} from '../compositeCompiler';
import { INK_HAIRLINE_LIFT_Z, type MeshBatchCollector } from '../meshCollector';

export function buildFoundationPlinthAndSteps3D(
  collector: MeshBatchCollector,
  scene: CompiledCompositeScene
): void {
  const zGround = -COMPOSITE_METRICS.plinthHeight; // -0.55T
  const zBevel = -0.09; // Crisp top bevel chamfer on unified stone plinth
  const zFloor = 0.0;
  const zApronBot = zGround - 0.08; // Flush 0.08T stone apron curb thickness

  for (const loop of scene.z0.perimeterLoops) {
    for (const seg of loop.segments) {
      const nx = seg.outwardDir === 'E' ? 1 : seg.outwardDir === 'W' ? -1 : 0;
      const nz = seg.outwardDir === 'S' ? 1 : seg.outwardDir === 'N' ? -1 : 0;
      const outN: [number, number, number] = [nx, 0, nz];

      // Component #1 — Unified Beveled Cut-Stone Foundation Plinth (-0.55T..0.00T, +0.08T overhang)
      collector.addWorldQuad(
        'cut_stone',
        [seg.inA.x, seg.inA.y, zFloor],
        [seg.inB.x, seg.inB.y, zFloor],
        [seg.topB.x, seg.topB.y, zFloor],
        [seg.topA.x, seg.topA.y, zFloor],
        [0, 1, 0]
      );
      collector.addWorldQuad(
        'cut_stone',
        [seg.botA.x, seg.botA.y, zBevel],
        [seg.botB.x, seg.botB.y, zBevel],
        [seg.topB.x, seg.topB.y, zFloor],
        [seg.topA.x, seg.topA.y, zFloor],
        [nx * 0.78, 0.62, nz * 0.78]
      );
      collector.addWorldQuad(
        'cut_stone',
        [seg.botA.x, seg.botA.y, zGround],
        [seg.botB.x, seg.botB.y, zGround],
        [seg.botB.x, seg.botB.y, zBevel],
        [seg.botA.x, seg.botA.y, zBevel],
        outN
      );

      // Component #2 — Narrow Flush Exterior Perimeter Apron (0.55T wide mitered walkway at zGround)
      collector.addWorldQuad(
        'cut_stone',
        [seg.botA.x, seg.botA.y, zGround],
        [seg.botB.x, seg.botB.y, zGround],
        [seg.apronB.x, seg.apronB.y, zGround],
        [seg.apronA.x, seg.apronA.y, zGround],
        [0, 1, 0]
      );
      collector.addWorldQuad(
        'cut_stone',
        [seg.apronA.x, seg.apronA.y, zApronBot],
        [seg.apronB.x, seg.apronB.y, zApronBot],
        [seg.apronB.x, seg.apronB.y, zGround],
        [seg.apronA.x, seg.apronA.y, zGround],
        outN
      );

      // Tier 1 Heavy espresso-ink plinth rim, footing base & exterior apron outer curb
      collector.addInkSegment(seg.topA.x, seg.topA.y, zFloor + 0.006, seg.topB.x, seg.topB.y, zFloor + 0.006, 'heavy');
      collector.addInkSegment(seg.botA.x, seg.botA.y, zGround + 0.006, seg.botB.x, seg.botB.y, zGround + 0.006, 'heavy');
      collector.addInkSegment(seg.apronA.x, seg.apronA.y, zGround + 0.006, seg.apronB.x, seg.apronB.y, zGround + 0.006, 'heavy');
      if (seg.convexA) {
        collector.addInkSegment(seg.botA.x, seg.botA.y, zGround, seg.botA.x, seg.botA.y, zBevel, 'heavy');
        collector.addInkSegment(seg.botA.x, seg.botA.y, zBevel, seg.topA.x, seg.topA.y, zFloor, 'heavy');
        collector.addInkSegment(seg.apronA.x, seg.apronA.y, zApronBot, seg.apronA.x, seg.apronA.y, zGround, 'heavy');
      }
    }
  }

  // Component #3 — Clean Stepped Cut-Stone Entrance Stairs descending from 0.00T to -0.55T across the apron
  const steps = scene.z0.entranceSteps;
  if (steps) {
    const ux = steps.outwardDir === 'E' ? 1 : steps.outwardDir === 'W' ? -1 : 0;
    const uy = steps.outwardDir === 'S' ? 1 : steps.outwardDir === 'N' ? -1 : 0;
    const isH = steps.orientation === 'H';
    const baseOut = CANONICAL_WALL_HALF_T + COMPOSITE_METRICS.plinthOverhangExtra + 0.055;
    const treadCount = 3;
    const treadDepth = COMPOSITE_METRICS.exteriorApronWidth / treadCount;

    for (let t = 0; t < treadCount; t++) {
      const zTop = zFloor - (t / treadCount) * COMPOSITE_METRICS.plinthHeight;
      const d0 = baseOut + t * treadDepth;
      const d1 = baseOut + (t + 1) * treadDepth;
      if (isH) {
        const yA = steps.y1 + uy * d0;
        const yB = steps.y1 + uy * d1;
        collector.addWorldBox(
          'cut_stone',
          Math.min(steps.x1, steps.x2) - 0.04,
          Math.min(yA, yB),
          zGround,
          Math.max(steps.x1, steps.x2) + 0.04,
          Math.max(yA, yB),
          zTop,
          { skipBottom: true, inkTop: 'heavy' }
        );
      } else {
        const xA = steps.x1 + ux * d0;
        const xB = steps.x1 + ux * d1;
        collector.addWorldBox(
          'cut_stone',
          Math.min(xA, xB),
          Math.min(steps.y1, steps.y2) - 0.04,
          zGround,
          Math.max(xA, xB),
          Math.max(steps.y1, steps.y2) + 0.04,
          zTop,
          { skipBottom: true, inkTop: 'heavy' }
        );
      }
    }
  }
}

export function buildFloorsAndThresholds3D(
  collector: MeshBatchCollector,
  scene: CompiledCompositeScene
): void {
  const isDirectBoundary = Boolean(scene.geometry.isDirectBoundaryLayout);
  const tiles = scene.geometry.tiles;
  const edgePad = CANONICAL_WALL_HALF_T - 0.01; // 0.215T

  for (const skirt of scene.z1.floorSkirts) {
    let padW = edgePad;
    let padE = edgePad;
    let padN = edgePad;
    let padS = edgePad;
    if (isDirectBoundary && tiles.size > 0) {
      const midX = Math.floor(skirt.x + skirt.width * 0.5);
      const midY = Math.floor(skirt.y + skirt.height * 0.5);
      if (tiles.has(`${Math.floor(skirt.x) - 1},${midY}`)) padW = 0;
      if (tiles.has(`${Math.ceil(skirt.x + skirt.width)},${midY}`)) padE = 0;
      if (tiles.has(`${midX},${Math.floor(skirt.y) - 1}`)) padN = 0;
      if (tiles.has(`${midX},${Math.ceil(skirt.y + skirt.height)}`)) padS = 0;
    }
    const x0 = skirt.x - padW;
    const y0 = skirt.y - padN;
    const x1 = skirt.x + skirt.width + padE;
    const y1 = skirt.y + skirt.height + padS;
    collector.addWorldQuad(
      skirt.floorSlot,
      [x0, y0, 0.0],
      [x0, y1, 0.0],
      [x1, y1, 0.0],
      [x1, y0, 0.0],
      [0, 1, 0]
    );
  }

  for (const slab of scene.z1.subfloorSlabs) {
    if (slab.width !== 1 || slab.height !== 1) continue;
    const x0 = slab.x - 0.02;
    const y0 = slab.y - 0.02;
    const x1 = slab.x + 1.02;
    const y1 = slab.y + 1.02;
    collector.addWorldQuad(
      slab.floorSlot,
      [x0, y0, -0.002],
      [x0, y1, -0.002],
      [x1, y1, -0.002],
      [x1, y0, -0.002],
      [0, 1, 0]
    );
  }

  const emittedFloorEdges = new Set<string>();
  const addFloorHairline = (ax: number, ay: number, bx: number, by: number) => {
    const x0 = ax < bx || (ax === bx && ay <= by) ? ax : bx;
    const y0 = ax < bx || (ax === bx && ay <= by) ? ay : by;
    const x1 = x0 === ax && y0 === ay ? bx : ax;
    const y1 = x0 === ax && y0 === ay ? by : ay;
    const key = `${Math.round(x0 * 10)},${Math.round(y0 * 10)}-${Math.round(x1 * 10)},${Math.round(y1 * 10)}`;
    if (emittedFloorEdges.has(key)) return;
    emittedFloorEdges.add(key);
    collector.addInkSegment(x0, y0, INK_HAIRLINE_LIFT_Z, x1, y1, INK_HAIRLINE_LIFT_Z, 'hairline');
  };

  if (scene.z1.floorTiles.length > 0) {
    for (const tile of scene.z1.floorTiles) {
      const tx = tile.cell.x;
      const ty = tile.cell.y;
      addFloorHairline(tx, ty, tx + 1, ty);
      addFloorHairline(tx + 1, ty, tx + 1, ty + 1);
      addFloorHairline(tx + 1, ty + 1, tx, ty + 1);
      addFloorHairline(tx, ty + 1, tx, ty);
    }
  } else {
    for (const slab of scene.z1.subfloorSlabs) {
      const x0 = Math.round(slab.x);
      const y0 = Math.round(slab.y);
      const x1 = Math.round(slab.x + slab.width);
      const y1 = Math.round(slab.y + slab.height);
      for (let gx = x0; gx <= x1; gx++) addFloorHairline(gx, y0, gx, y1);
      for (let gy = y0; gy <= y1; gy++) addFloorHairline(x0, gy, x1, gy);
    }
  }

  for (const inlay of scene.z1.floorInlays) {
    const halfW = inlay.width * 0.5;
    const isH = inlay.orientation === 'H';
    const x0 = isH ? Math.min(inlay.x1, inlay.x2) : inlay.x1 - halfW;
    const x1 = isH ? Math.max(inlay.x1, inlay.x2) : inlay.x1 + halfW;
    const y0 = isH ? inlay.y1 - halfW : Math.min(inlay.y1, inlay.y2);
    const y1 = isH ? inlay.y1 + halfW : Math.max(inlay.y1, inlay.y2);
    collector.addWorldQuad(
      inlay.slotId,
      [x0, y0, 0.005],
      [x0, y1, 0.005],
      [x1, y1, 0.005],
      [x1, y0, 0.005],
      [0, 1, 0]
    );
    if (isH) {
      collector.addInkSegment(x0, y0, 0.009, x1, y0, 0.009, 'hairline');
      collector.addInkSegment(x0, y1, 0.009, x1, y1, 0.009, 'hairline');
    } else {
      collector.addInkSegment(x0, y0, 0.009, x0, y1, 0.009, 'hairline');
      collector.addInkSegment(x1, y0, 0.009, x1, y1, 0.009, 'hairline');
    }
  }

  for (const saddle of scene.z1.thresholdSaddles) {
    const halfT = saddle.thickness * 0.5;
    const isH = saddle.orientation === 'H';
    const x0 = isH ? Math.min(saddle.x1, saddle.x2) : saddle.x1 - halfT;
    const x1 = isH ? Math.max(saddle.x1, saddle.x2) : saddle.x1 + halfT;
    const y0 = isH ? saddle.y1 - halfT : Math.min(saddle.y1, saddle.y2);
    const y1 = isH ? saddle.y1 + halfT : Math.max(saddle.y1, saddle.y2);
    collector.addWorldBox(saddle.slotId, x0, y0, -0.004, x1, y1, 0.01, {
      skipBottom: true,
      inkTop: 'medium',
    });
  }
}
