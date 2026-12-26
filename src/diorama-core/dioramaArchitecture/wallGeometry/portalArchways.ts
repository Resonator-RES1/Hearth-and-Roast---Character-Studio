import { COMPOSITE_METRICS, type Z3ArchwayOpening } from '../compositeCompiler';
import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import {
  CONTINUOUS_BASEBOARD_H,
  INK_CORNER_FACE_BIAS,
  INK_OUTWARD_CLEARANCE_BIAS,
  UNIFORM_WALL_PLATE_BOT_Z,
  UNIFORM_WALL_PLATE_TOP_Z,
  VISUAL_WALL_HALF_T,
  junctionVertexKey,
  type MeshBatchCollector,
} from '../meshCollector';
import { addMergedRailingNewelPost } from '../timberBuilder';
import { buildClosingDoor3D } from './closingDoor';

export function buildArchway3D(
  collector: MeshBatchCollector,
  arch: Z3ArchwayOpening,
  junctionKeys: ReadonlySet<string>,
  isGlassSeam: boolean,
  activeRailingVertexKeys: ReadonlySet<string>,
  pierKeys: ReadonlySet<string> = junctionKeys
): void {
  const isH = arch.orientation === 'H';
  const centerConst = isH ? arch.y1 : arch.x1;
  const halfT = VISUAL_WALL_HALF_T;
  const rawS0 = isH ? arch.x1 : arch.y1;
  const rawS1 = isH ? arch.x2 : arch.y2;
  const forward = rawS1 >= rawS0;
  const sMin = Math.min(rawS0, rawS1);
  const sMax = Math.max(rawS0, rawS1);

  const keyA = junctionVertexKey(arch.x1, arch.y1);
  const keyB = junctionVertexKey(arch.x2, arch.y2);
  const hasPierA = pierKeys.has(keyA);
  const hasPierB = pierKeys.has(keyB);
  const hasJuncA = hasPierA || junctionKeys.has(keyA);
  const hasJuncB = hasPierB || junctionKeys.has(keyB);
  const trimA = hasPierA ? COMPOSITE_METRICS.pierHalfSize : hasJuncA ? halfT : 0;
  const trimB = hasPierB ? COMPOSITE_METRICS.pierHalfSize : hasJuncB ? halfT : 0;
  const effMin = sMin + (forward ? trimA : trimB);
  const effMax = sMax - (forward ? trimB : trimA);
  const span = Math.max(0.4, effMax - effMin);
  const jambW = COMPOSITE_METRICS.portalJambWidth;
  const frameHalfD = COMPOSITE_METRICS.portalFrameHalfDepth;

  if (arch.dividerStyle === 'open_slab') {
    if (arch.isEntranceDoor) {
      buildClosingDoor3D(collector, arch, effMin, effMax, 1.48, 0.36, true);
    }
    return;
  }

  if (arch.dividerStyle === 'low_railing') {
    const h = COMPOSITE_METRICS.openRailingHeight + 0.08;
    if (activeRailingVertexKeys.has(keyA) && !hasJuncA) {
      addMergedRailingNewelPost(collector, arch.x1, arch.y1, h);
    }
    if (activeRailingVertexKeys.has(keyB) && !hasJuncB) {
      addMergedRailingNewelPost(collector, arch.x2, arch.y2, h);
    }
    return;
  }

  if (arch.dividerStyle === 'timber_beam') {
    const beamSlot: MaterialSlotId = isGlassSeam ? 'sage_metal' : 'umber_timber';
    const bHalf = isGlassSeam ? 0.068 : COMPOSITE_METRICS.eaveHeaderHalfWidth;
    const beamBot = isGlassSeam ? UNIFORM_WALL_PLATE_TOP_Z - 0.16 : UNIFORM_WALL_PLATE_BOT_Z;
    collector.addWorldBox(
      beamSlot,
      isH ? effMin : centerConst - bHalf,
      isH ? centerConst - bHalf : effMin,
      beamBot,
      isH ? effMax : centerConst + bHalf,
      isH ? centerConst + bHalf : effMax,
      UNIFORM_WALL_PLATE_TOP_Z,
      { inkTop: true }
    );
    return;
  }

  const dadoRelief = COMPOSITE_METRICS.dadoFaceRelief;
  const addJambBaseboard = (a: number, b: number, maxZ: number) => {
    const trimTop = Math.min(CONTINUOUS_BASEBOARD_H, maxZ - 0.1);
    if (trimTop <= 0.08 || arch.isGlassPortal || b - a < 0.02) return;
    const sides: Array<1 | -1> = !arch.isEntranceDoor
      ? [-1, 1]
      : arch.outwardDir === 'S' || arch.outwardDir === 'E'
        ? [-1]
        : [1];
    const dadoSlot: MaterialSlotId =
      arch.interiorBaseboardSlot === arch.wallBodySlot ? 'terracotta_brick' : arch.interiorBaseboardSlot;
    for (const side of sides) {
      const p0 = side > 0 ? halfT : -halfT - dadoRelief;
      const p1 = side > 0 ? halfT + dadoRelief : -halfT;
      if (isH) {
        collector.addWorldBox(dadoSlot, a, centerConst + p0, 0, b, centerConst + p1, trimTop, { skipBottom: true });
      } else {
        collector.addWorldBox(dadoSlot, centerConst + p0, a, 0, centerConst + p1, b, trimTop, { skipBottom: true });
      }
      collector.addBaseboardAoStrip(arch.orientation, centerConst, halfT + dadoRelief, a, b, side, 0.36);
    }
  };

  if (arch.isCutaway || arch.wallHeight <= COMPOSITE_METRICS.wallHeightCutaway + 0.25) {
    const lowH = Math.min(arch.wallHeight, COMPOSITE_METRICS.wallHeightCutaway);
    const stubW = Math.min(jambW, span * 0.2);
    collector.addWallPrismSlice(arch.wallBodySlot, arch.wallCapSlot, arch.orientation, centerConst, halfT, effMin, effMin + stubW, 0, 0, lowH, lowH, false, true, true, true, arch.wallCapSlot, true, 'heavy');
    collector.addWallPrismSlice(arch.wallBodySlot, arch.wallCapSlot, arch.orientation, centerConst, halfT, effMax - stubW, effMax, 0, 0, lowH, lowH, true, false, true, true, arch.wallCapSlot, true, 'heavy');
    addJambBaseboard(effMin, effMin + stubW, lowH);
    addJambBaseboard(effMax - stubW, effMax, lowH);
    if (arch.isEntranceDoor) {
      buildClosingDoor3D(collector, arch, effMin + stubW, effMax - stubW, lowH + 0.25, 0, false);
    }
    return;
  }

  const hasUniformPlate = !arch.isGlassPortal && arch.wallHeight >= 3.5;
  const bodyTopZ = hasUniformPlate ? UNIFORM_WALL_PLATE_BOT_Z : arch.wallHeight;
  const openS0 = effMin;
  const openS1 = effMax;
  const openSpan = Math.max(0.4, openS1 - openS0);
  const springZ = Math.min(arch.springZ, arch.archHeight - 0.15);
  const crownZ = Math.min(arch.archHeight, bodyTopZ - 0.15);
  const archRise = Math.max(0.15, crownZ - springZ);
  const bodySlot = arch.isGlassPortal ? arch.structuralFrameSlot : arch.wallBodySlot;
  const trimSlot: MaterialSlotId = arch.isGlassPortal
    ? arch.structuralFrameSlot
    : arch.isEntranceDoor
      ? 'cut_stone'
      : 'plaster_cap';

  const archSteps = 14;
  const pt = (s: number, perp: number, z: number): [number, number, number] =>
    isH ? [s, centerConst + perp, z] : [centerConst + perp, s, z];
  const archHostBinormal: [number, number, number] = isH ? [0, 1, 0] : [1, 0, 0];
  const portalArchPos: Array<[number, number, number]> = [];
  const portalArchNeg: Array<[number, number, number]> = [];

  const nPosArch: [number, number, number] = isH ? [0, 0, 1] : [1, 0, 0];
  const nNegArch: [number, number, number] = isH ? [0, 0, -1] : [-1, 0, 0];
  const outerS0 = openS0 - jambW;
  const outerS1 = openS1 + jambW;
  const outerSpan = outerS1 - outerS0;
  const outerRise = Math.min(bodyTopZ - springZ, archRise + 0.18);

  for (let i = 0; i < archSteps; i++) {
    const t0 = i / archSteps;
    const t1 = (i + 1) / archSteps;
    const a0 = openS0 + openSpan * t0;
    const a1 = openS0 + openSpan * t1;
    const soffit0 = springZ + Math.sin(Math.PI * t0) * archRise;
    const soffit1 = springZ + Math.sin(Math.PI * t1) * archRise;
    const oa0 = outerS0 + outerSpan * t0;
    const oa1 = outerS0 + outerSpan * t1;
    const extrados0 = Math.min(bodyTopZ, springZ + Math.sin(Math.PI * t0) * outerRise);
    const extrados1 = Math.min(bodyTopZ, springZ + Math.sin(Math.PI * t1) * outerRise);

    collector.addWallPrismSlice(bodySlot, arch.wallCapSlot, arch.orientation, centerConst, halfT, a0, a1, soffit0, soffit1, bodyTopZ, bodyTopZ, false, false, true, !hasUniformPlate);
    collector.addWorldQuad(trimSlot, pt(a0, frameHalfD, soffit0), pt(a1, frameHalfD, soffit1), pt(oa1, frameHalfD, extrados1), pt(oa0, frameHalfD, extrados0), nPosArch);
    collector.addWorldQuad(trimSlot, pt(a1, -frameHalfD, soffit1), pt(a0, -frameHalfD, soffit0), pt(oa0, -frameHalfD, extrados0), pt(oa1, -frameHalfD, extrados1), nNegArch);

    const extDx = oa1 - oa0;
    const extDz = extrados1 - extrados0;
    const extLen = Math.hypot(extDx, extDz) || 1;
    const extNormS = -extDz / extLen;
    const extNormZ = extDx / extLen;
    const nExt: [number, number, number] = isH ? [extNormS, extNormZ, 0] : [0, extNormZ, extNormS];
    collector.addWorldQuad(trimSlot, pt(oa0, -frameHalfD, extrados0), pt(oa0, frameHalfD, extrados0), pt(oa1, frameHalfD, extrados1), pt(oa1, -frameHalfD, extrados1), nExt);
    collector.addWorldQuad(trimSlot, pt(a0, frameHalfD, soffit0), pt(a0, -frameHalfD, soffit0), pt(a1, -frameHalfD, soffit1), pt(a1, frameHalfD, soffit1), [0, -1, 0]);

    if (i === 0) {
      portalArchPos.push(pt(a0, frameHalfD + 0.012, soffit0));
      portalArchNeg.push(pt(a0, -frameHalfD - 0.012, soffit0));
    }
    portalArchPos.push(pt(a1, frameHalfD + 0.012, soffit1));
    portalArchNeg.push(pt(a1, -frameHalfD - 0.012, soffit1));
  }

  collector.addInkRibbonPolyline('medium', portalArchPos, archHostBinormal, {
    outwardRefWorld: [0, 0, 1],
    outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
    cornerFaceBias: INK_CORNER_FACE_BIAS,
  });
  collector.addInkRibbonPolyline('medium', portalArchNeg, archHostBinormal, {
    outwardRefWorld: [0, 0, 1],
    outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
    cornerFaceBias: -INK_CORNER_FACE_BIAS,
  });

  const jambLeft0 = openS0 - jambW;
  const jambLeft1 = openS0 + 0.01;
  const jambRight0 = openS1 - 0.01;
  const jambRight1 = openS1 + jambW;
  if (isH) {
    collector.addWorldBox(trimSlot, jambLeft0, centerConst - frameHalfD, 0, jambLeft1, centerConst + frameHalfD, springZ, { skipBottom: true, skipTop: true });
    collector.addWorldBox(trimSlot, jambRight0, centerConst - frameHalfD, 0, jambRight1, centerConst + frameHalfD, springZ, { skipBottom: true, skipTop: true });
  } else {
    collector.addWorldBox(trimSlot, centerConst - frameHalfD, jambLeft0, 0, centerConst + frameHalfD, jambLeft1, springZ, { skipBottom: true, skipTop: true });
    collector.addWorldBox(trimSlot, centerConst - frameHalfD, jambRight0, 0, centerConst + frameHalfD, jambRight1, springZ, { skipBottom: true, skipTop: true });
  }

  for (const s of [openS0, openS1]) {
    for (const side of [frameHalfD + 0.012, -frameHalfD - 0.012]) {
      const bot = pt(s, side, 0.02);
      const top = pt(s, side, springZ);
      collector.addInkSegment(bot[0], bot[1], bot[2], top[0], top[1], top[2]);
    }
  }

  if (hasUniformPlate && span > 0.2) {
    const eaveHalf = COMPOSITE_METRICS.eaveHeaderHalfWidth;
    const plateSlot: MaterialSlotId = arch.headerBeam?.slotId ?? 'umber_timber';
    const iz = UNIFORM_WALL_PLATE_TOP_Z + 0.012;
    if (isH) {
      collector.addWorldBox(plateSlot, effMin, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst + eaveHalf, UNIFORM_WALL_PLATE_TOP_Z, { skipW: true, skipE: true, inkTop: false });
      collector.addInkSegment(effMin, centerConst - eaveHalf, iz, effMax, centerConst - eaveHalf, iz);
      collector.addInkSegment(effMin, centerConst + eaveHalf, iz, effMax, centerConst + eaveHalf, iz);
      collector.addInkSegment(effMin, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z);
      collector.addInkSegment(effMin, centerConst + eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst + eaveHalf, UNIFORM_WALL_PLATE_BOT_Z);
    } else {
      collector.addWorldBox(plateSlot, centerConst - eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst + eaveHalf, effMax, UNIFORM_WALL_PLATE_TOP_Z, { skipN: true, skipS: true, inkTop: false });
      collector.addInkSegment(centerConst - eaveHalf, effMin, iz, centerConst - eaveHalf, effMax, iz);
      collector.addInkSegment(centerConst + eaveHalf, effMin, iz, centerConst + eaveHalf, effMax, iz);
      collector.addInkSegment(centerConst - eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst - eaveHalf, effMax, UNIFORM_WALL_PLATE_BOT_Z);
      collector.addInkSegment(centerConst + eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst + eaveHalf, effMax, UNIFORM_WALL_PLATE_BOT_Z);
    }
  }

  if (arch.isEntranceDoor || arch.isClosingDoorArch) {
    buildClosingDoor3D(collector, arch, openS0, openS1, springZ, archRise, true);
  }
}
