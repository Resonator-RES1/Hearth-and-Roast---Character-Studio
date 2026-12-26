import {
  COMPOSITE_METRICS,
  type Z2WallSegment,
  type Z3WindowAperture,
} from '../compositeCompiler';
import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import {
  INK_CORNER_FACE_BIAS,
  INK_OUTWARD_CLEARANCE_BIAS,
  type MeshBatchCollector,
} from '../meshCollector';

export function emitArchedWindowSlice3D(params: {
  collector: MeshBatchCollector;
  wall: Z2WallSegment;
  windowAperture: Z3WindowAperture;
  centerConst: number;
  halfT: number;
  a: number;
  b: number;
  mid: number;
  z0: number;
  z1: number;
  capStart: boolean;
  capEnd: boolean;
  hasContinuousWallPlate: boolean;
  useCurvedTopRibbon: boolean;
  ptWall: (s: number, perp: number, z: number) => [number, number, number];
  hostBinormal: [number, number, number];
}): void {
  const {
    collector,
    wall,
    windowAperture: w,
    centerConst,
    halfT,
    a,
    b,
    mid,
    z0,
    z1,
    capStart,
    capEnd,
    hasContinuousWallPlate,
    useCurvedTopRibbon,
    ptWall,
    hostBinormal,
  } = params;

  const isH = wall.orientation === 'H';
  const sillZ = w.sillZ;
  const headZ = w.sillZ + w.heightTiles;
  const winSpan = b - a;
  const archRise = Math.min(winSpan * 0.44, w.heightTiles * 0.36);
  const springZ = headZ - archRise;
  const archSteps = 14;

  collector.fixtureMetrics.archedWindows += 1;

  // Lower masonry wall beneath window sill (0.00T..sillZ)
  collector.addWallPrismSlice(
    wall.wallBodySlot,
    wall.wallBodySlot,
    wall.orientation,
    centerConst,
    halfT,
    a,
    b,
    0,
    0,
    sillZ,
    sillZ,
    capStart,
    capEnd,
    true,
    false
  );

  // Arched masonry spandrel above window soffit (14 uniform angular segments)
  const archPtsPos: Array<[number, number, number]> = [];
  const archPtsNeg: Array<[number, number, number]> = [];
  for (let k = 0; k < archSteps; k++) {
    const t0 = k / archSteps;
    const t1 = (k + 1) / archSteps;
    const s0 = a + winSpan * t0;
    const s1 = a + winSpan * t1;
    const soffit0 = springZ + Math.sin(Math.PI * t0) * archRise;
    const soffit1 = springZ + Math.sin(Math.PI * t1) * archRise;

    collector.addWallPrismSlice(
      wall.wallBodySlot,
      wall.wallCapSlot,
      wall.orientation,
      centerConst,
      halfT,
      s0,
      s1,
      soffit0,
      soffit1,
      z0,
      z1,
      k === 0,
      k === archSteps - 1,
      true,
      !hasContinuousWallPlate && !useCurvedTopRibbon
    );

    if (k === 0) {
      archPtsPos.push(ptWall(s0, halfT + 0.015, soffit0));
      archPtsNeg.push(ptWall(s0, -halfT - 0.015, soffit0));
    }
    archPtsPos.push(ptWall(s1, halfT + 0.015, soffit1));
    archPtsNeg.push(ptWall(s1, -halfT - 0.015, soffit1));
  }

  collector.addInkRibbonPolyline('medium', archPtsPos, hostBinormal, {
    outwardRefWorld: [0, 0, 1],
    outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
    cornerFaceBias: INK_CORNER_FACE_BIAS,
  });
  collector.addInkRibbonPolyline('medium', archPtsNeg, hostBinormal, {
    outwardRefWorld: [0, 0, 1],
    outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
    cornerFaceBias: -INK_CORNER_FACE_BIAS,
  });

  const casingW = COMPOSITE_METRICS.windowCasingWidth;
  const casingHalfD = COMPOSITE_METRICS.windowCasingHalfDepth;
  const sillProj = COMPOSITE_METRICS.windowSillProjection;
  const addWinBox = (
    slot: MaterialSlotId,
    sA: number,
    sB: number,
    pA: number,
    pB: number,
    zA: number,
    zB: number,
    inkTop = false
  ) => {
    if (isH) {
      collector.addWorldBox(slot, sA, centerConst + pA, zA, sB, centerConst + pB, zB, { inkTop });
    } else {
      collector.addWorldBox(slot, centerConst + pA, sA, zA, centerConst + pB, sB, zB, { inkTop });
    }
  };

  addWinBox(w.frameSlot, a - 0.06, b + 0.06, -halfT - sillProj * 0.78, halfT + sillProj * 0.78, sillZ - 0.02, sillZ + 0.055, false);
  addWinBox(w.frameSlot, a - 0.08, b + 0.08, -halfT - sillProj, halfT + sillProj, sillZ + 0.055, sillZ + 0.105, true);
  addWinBox(w.frameSlot, a, a + casingW, -casingHalfD, casingHalfD, sillZ + 0.105, springZ);
  addWinBox(w.frameSlot, b - casingW, b, -casingHalfD, casingHalfD, sillZ + 0.105, springZ);

  for (let k = 0; k < archSteps; k++) {
    const t0 = k / archSteps;
    const t1 = (k + 1) / archSteps;
    const s0 = a + winSpan * t0;
    const s1 = a + winSpan * t1;
    const soffit0 = springZ + Math.sin(Math.PI * t0) * archRise;
    const soffit1 = springZ + Math.sin(Math.PI * t1) * archRise;
    collector.addWallPrismSlice(
      w.frameSlot,
      w.frameSlot,
      wall.orientation,
      centerConst,
      casingHalfD,
      s0,
      s1,
      Math.max(sillZ + 0.105, soffit0 - casingW),
      Math.max(sillZ + 0.105, soffit1 - casingW),
      soffit0 + 0.01,
      soffit1 + 0.01,
      false,
      false,
      false,
      false
    );
  }

  const mulHalf = COMPOSITE_METRICS.windowMullionWidth * 0.5;
  const mulDepthHalf = 0.085;
  const transomZ = springZ - 0.02;
  addWinBox(w.mullionSlot, mid - mulHalf, mid + mulHalf, -mulDepthHalf, mulDepthHalf, sillZ + 0.105, headZ - casingW * 0.75);
  addWinBox(w.mullionSlot, a + casingW, b - casingW, -mulDepthHalf, mulDepthHalf, transomZ - mulHalf, transomZ + mulHalf);

  const gS0 = a + casingW * 0.85;
  const gS1 = b - casingW * 0.85;
  const gSpan = Math.max(0.1, gS1 - gS0);
  const glassBotZ = sillZ + 0.105;
  const nPos: [number, number, number] = isH ? [0, 0, 1] : [1, 0, 0];
  const nNeg: [number, number, number] = isH ? [0, 0, -1] : [-1, 0, 0];
  for (let k = 0; k < archSteps; k++) {
    const t0 = k / archSteps;
    const t1 = (k + 1) / archSteps;
    const gs0 = gS0 + gSpan * t0;
    const gs1 = gS0 + gSpan * t1;
    const top0 = Math.max(glassBotZ + 0.05, springZ + Math.sin(Math.PI * t0) * (archRise - 0.04));
    const top1 = Math.max(glassBotZ + 0.05, springZ + Math.sin(Math.PI * t1) * (archRise - 0.04));
    collector.addAuxWorldQuad('windowGlass', ptWall(gs0, 0.018, glassBotZ), ptWall(gs1, 0.018, glassBotZ), ptWall(gs1, 0.018, top1), ptWall(gs0, 0.018, top0), nPos);
    collector.addAuxWorldQuad('windowGlass', ptWall(gs1, -0.018, glassBotZ), ptWall(gs0, -0.018, glassBotZ), ptWall(gs0, -0.018, top0), ptWall(gs1, -0.018, top1), nNeg);
  }
}
