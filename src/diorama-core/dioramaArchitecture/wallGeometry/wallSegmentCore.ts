import {
  COMPOSITE_METRICS,
  sampleWallSegmentZ,
  type Z2WallSegment,
  type Z3WindowAperture,
} from '../compositeCompiler';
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
import { buildLowRailingOrTimberBeam3D } from '../timberBuilder';
import { emitArchedWindowSlice3D } from './archedWindowSlice';
import {
  buildModuleBlankingPlug3D,
  buildStationToeKickAndWallRails3D,
  buildWallBrassSconce3D,
} from './sconcesAndRails';

export function buildWallSegment3D(
  collector: MeshBatchCollector,
  wall: Z2WallSegment,
  junctionKeys: ReadonlySet<string>,
  cornerPostKeys: ReadonlySet<string>,
  isGlassSeam: boolean,
  stubRailingWallIds: ReadonlySet<string>,
  pierKeys: ReadonlySet<string> = cornerPostKeys,
  junctionHeights?: ReadonlyMap<string, number>
): void {
  if (wall.dividerStyle === 'open_slab') return;
  if (wall.dividerStyle === 'low_railing' && stubRailingWallIds.has(wall.id)) return;
  if (wall.wallBodySlot === 'tinted_glass') return;

  const halfT = VISUAL_WALL_HALF_T;
  const isH = wall.orientation === 'H';
  const centerConst = isH ? wall.y1 : wall.x1;
  const rawS0 = isH ? wall.x1 : wall.y1;
  const rawS1 = isH ? wall.x2 : wall.y2;
  const sMin = Math.min(rawS0, rawS1);
  const sMax = Math.max(rawS0, rawS1);
  const segLen = Math.max(0.05, sMax - sMin);
  const forward = rawS1 >= rawS0;

  const keyA = junctionVertexKey(wall.x1, wall.y1);
  const keyB = junctionVertexKey(wall.x2, wall.y2);
  const hasPierA = pierKeys.has(keyA);
  const hasPierB = pierKeys.has(keyB);
  const hasJuncA = hasPierA || junctionKeys.has(keyA);
  const hasJuncB = hasPierB || junctionKeys.has(keyB);

  if (wall.dividerStyle === 'low_railing') {
    buildLowRailingOrTimberBeam3D(collector, wall, centerConst, sMin, sMax, hasJuncA, hasJuncB, false);
    return;
  }

  const trimA = hasPierA ? COMPOSITE_METRICS.pierHalfSize : hasJuncA ? halfT : 0;
  const trimB = hasPierB ? COMPOSITE_METRICS.pierHalfSize : hasJuncB ? halfT : 0;
  const effMin = sMin + (forward ? trimA : trimB);
  const effMax = sMax - (forward ? trimB : trimA);
  if (effMax - effMin < 0.02) return;

  if (wall.dividerStyle === 'timber_beam' || wall.dividerStyle === 'glass_curb') {
    buildLowRailingOrTimberBeam3D(
      collector,
      wall,
      centerConst,
      effMin,
      effMax,
      hasJuncA,
      hasJuncB,
      isGlassSeam || wall.dividerStyle === 'glass_curb'
    );
    return;
  }

  const minEndKey = forward ? keyA : keyB;
  const maxEndKey = forward ? keyB : keyA;
  const minHasJunc = forward ? hasJuncA : hasJuncB;
  const maxHasJunc = forward ? hasJuncB : hasJuncA;
  const minAbutsArch = forward ? wall.abutsArchA : wall.abutsArchB;
  const maxAbutsArch = forward ? wall.abutsArchB : wall.abutsArchA;
  const minJuncH = junctionHeights ? (junctionHeights.get(minEndKey) ?? 0) : minHasJunc ? 4.0 : 0;
  const maxJuncH = junctionHeights ? (junctionHeights.get(maxEndKey) ?? 0) : maxHasJunc ? 4.0 : 0;
  const wallStartH = forward ? wall.heightA : wall.heightB;
  const wallEndH = forward ? wall.heightB : wall.heightA;
  const fusedMin = minHasJunc && minJuncH >= wallStartH - 0.08;
  const fusedMax = maxHasJunc && maxJuncH >= wallEndH - 0.08;
  const eaveFusedMin = (minHasJunc && minJuncH >= 3.5) || minAbutsArch;
  const eaveFusedMax = (maxHasJunc && maxJuncH >= 3.5) || maxAbutsArch;

  const sampleZAtS = (s: number): number => {
    const t = forward ? (s - rawS0) / segLen : (rawS0 - s) / segLen;
    return sampleWallSegmentZ(
      Math.max(0, Math.min(1, t)),
      segLen,
      wall.rampAtA,
      wall.rampAtB,
      wall.baseHeight,
      1,
      trimA,
      trimB
    );
  };

  const hasRamp = wall.rampAtA !== 'none' || wall.rampAtB !== 'none';
  const isFullHeightSolid = !wall.isCutaway && !hasRamp && wall.baseHeight >= 3.5;
  const hasContinuousWallPlate =
    isFullHeightSolid &&
    (wall.headerBeam !== null || wall.kind === 'outer' || wall.kind === 'divider');
  const wallBodyCeilingZ = hasContinuousWallPlate ? UNIFORM_WALL_PLATE_BOT_Z : wall.baseHeight;

  const windows: Z3WindowAperture[] =
    !wall.isCutaway && wall.windows.length > 0
      ? [...wall.windows].sort((a, b) => a.centerCoord - b.centerCoord)
      : [];

  const breakSet = new Set<number>([effMin, effMax]);
  if (hasRamp) {
    const netLen = Math.max(0.05, effMax - effMin);
    const hasBothRamps = wall.rampAtA !== 'none' && wall.rampAtB !== 'none';
    const rampLen = Math.min(COMPOSITE_METRICS.cutawayRampLength, hasBothRamps ? netLen * 0.45 : netLen);
    const rampSubdivisions = 12;
    const addRampSamples = (atStartOfSorted: boolean) => {
      for (let i = 1; i <= rampSubdivisions; i++) {
        const d = (rampLen * i) / rampSubdivisions;
        const coord = atStartOfSorted ? effMin + d : effMax - d;
        if (coord > effMin + 1e-4 && coord < effMax - 1e-4) breakSet.add(coord);
      }
    };
    if (wall.rampAtA !== 'none') addRampSamples(forward);
    if (wall.rampAtB !== 'none') addRampSamples(!forward);
  }
  const winRanges: Array<{ s0: number; s1: number; win: Z3WindowAperture }> = [];
  for (const w of windows) {
    const ws0 = Math.max(effMin + 0.08, w.centerCoord - w.widthTiles * 0.5);
    const ws1 = Math.min(effMax - 0.08, w.centerCoord + w.widthTiles * 0.5);
    if (ws1 - ws0 > 0.25) {
      winRanges.push({ s0: ws0, s1: ws1, win: w });
      breakSet.add(ws0);
      breakSet.add(ws1);
    }
  }

  const breaks = Array.from(breakSet).sort((a, b) => a - b);
  const dadoH = COMPOSITE_METRICS.dadoBandHeight;
  const ptWall = (s: number, perp: number, z: number): [number, number, number] =>
    isH ? [s, centerConst + perp, z] : [centerConst + perp, s, z];
  const hostBinormal: [number, number, number] = isH ? [0, 1, 0] : [1, 0, 0];
  const useCurvedTopRibbon = !hasContinuousWallPlate && (wall.isCutaway || hasRamp);

  for (let i = 0; i < breaks.length - 1; i++) {
    const a = breaks[i];
    const b = breaks[i + 1];
    if (b - a < 1e-4) continue;
    const mid = (a + b) * 0.5;
    const rawZ0 = sampleZAtS(a);
    const rawZ1 = sampleZAtS(b);
    const z0 = hasContinuousWallPlate ? Math.min(rawZ0, wallBodyCeilingZ) : rawZ0;
    const z1 = hasContinuousWallPlate ? Math.min(rawZ1, wallBodyCeilingZ) : rawZ1;

    const hitWin = winRanges.find((wr) => mid >= wr.s0 && mid <= wr.s1);
    if (hitWin && Math.min(z0, z1) > hitWin.win.sillZ + hitWin.win.heightTiles + 0.12) {
      emitArchedWindowSlice3D({
        collector,
        wall,
        windowAperture: hitWin.win,
        centerConst,
        halfT,
        a,
        b,
        mid,
        z0,
        z1,
        capStart: i === 0 && !fusedMin,
        capEnd: i === breaks.length - 2 && !fusedMax,
        hasContinuousWallPlate,
        useCurvedTopRibbon,
        ptWall,
        hostBinormal,
      });
    } else {
      const capStart = (i === 0 && !fusedMin) || winRanges.some((wr) => Math.abs(wr.s1 - a) < 1e-3);
      const capEnd = (i === breaks.length - 2 && !fusedMax) || winRanges.some((wr) => Math.abs(wr.s0 - b) < 1e-3);
      const isExposedStart = i === 0 && !fusedMin;
      const isExposedEnd = i === breaks.length - 2 && !fusedMax;
      collector.addWallPrismSlice(
        wall.wallBodySlot,
        wall.wallCapSlot,
        wall.orientation,
        centerConst,
        halfT,
        a,
        b,
        0,
        0,
        z0,
        z1,
        capStart,
        capEnd,
        true,
        !hasContinuousWallPlate && !useCurvedTopRibbon,
        isExposedStart || isExposedEnd ? wall.wallCapSlot : wall.wallBodySlot,
        isExposedStart || isExposedEnd,
        wall.isCutaway || hasRamp || isExposedStart || isExposedEnd ? 'heavy' : 'medium'
      );
    }

    const dadoRelief = COMPOSITE_METRICS.dadoFaceRelief;
    const dadoTop = Math.min(dadoH, Math.min(z0, z1) - 0.1);
    if (wall.kind === 'outer' && wall.outwardDir && wall.exteriorDadoSlot !== wall.wallBodySlot && dadoTop > 0.1) {
      const outSign = wall.outwardDir === 'S' || wall.outwardDir === 'E' ? 1 : -1;
      const p0 = outSign > 0 ? halfT : -halfT - dadoRelief;
      const p1 = outSign > 0 ? halfT + dadoRelief : -halfT;
      if (isH) {
        collector.addWorldBox(wall.exteriorDadoSlot, a, centerConst + p0, 0, b, centerConst + p1, dadoTop, { skipBottom: true });
        collector.addInkSegment(a, centerConst + (outSign > 0 ? p1 : p0), dadoTop, b, centerConst + (outSign > 0 ? p1 : p0), dadoTop);
      } else {
        collector.addWorldBox(wall.exteriorDadoSlot, centerConst + p0, a, 0, centerConst + p1, b, dadoTop, { skipBottom: true });
        collector.addInkSegment(centerConst + (outSign > 0 ? p1 : p0), a, dadoTop, centerConst + (outSign > 0 ? p1 : p0), b, dadoTop);
      }
    }

    const trimTop = Math.min(CONTINUOUS_BASEBOARD_H, Math.min(z0, z1) - 0.1);
    if (trimTop > 0.08) {
      const sides: Array<1 | -1> =
        wall.kind === 'divider' ? [-1, 1] : wall.outwardDir === 'S' || wall.outwardDir === 'E' ? [-1] : [1];
      const baseboardSlot: MaterialSlotId =
        wall.interiorBaseboardSlot === wall.wallBodySlot ? 'terracotta_brick' : wall.interiorBaseboardSlot;
      for (const side of sides) {
        const p0 = side > 0 ? halfT : -halfT - dadoRelief;
        const p1 = side > 0 ? halfT + dadoRelief : -halfT;
        if (isH) {
          collector.addWorldBox(baseboardSlot, a, centerConst + p0, 0, b, centerConst + p1, trimTop, { skipBottom: true });
          collector.addInkSegment(a, centerConst + (side > 0 ? p1 : p0), trimTop, b, centerConst + (side > 0 ? p1 : p0), trimTop);
        } else {
          collector.addWorldBox(baseboardSlot, centerConst + p0, a, 0, centerConst + p1, b, trimTop, { skipBottom: true });
          collector.addInkSegment(centerConst + (side > 0 ? p1 : p0), a, trimTop, centerConst + (side > 0 ? p1 : p0), b, trimTop);
        }
        collector.addBaseboardAoStrip(wall.orientation, centerConst, halfT + dadoRelief, a, b, side, 0.36);
      }
    }
  }

  if (useCurvedTopRibbon && breaks.length >= 2) {
    const topPos: Array<[number, number, number]> = [];
    const topNeg: Array<[number, number, number]> = [];
    for (let i = 0; i < breaks.length; i++) {
      const s = breaks[i];
      const z = sampleZAtS(s);
      topPos.push(ptWall(s, halfT, z));
      topNeg.push(ptWall(s, -halfT, z));
    }
    collector.addInkRibbonPolyline('heavy', topPos, hostBinormal, {
      outwardRefWorld: [0, 0, 1],
      outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
      cornerFaceBias: INK_CORNER_FACE_BIAS,
    });
    collector.addInkRibbonPolyline('heavy', topNeg, hostBinormal, {
      outwardRefWorld: [0, 0, 1],
      outwardBias: INK_OUTWARD_CLEARANCE_BIAS,
      cornerFaceBias: -INK_CORNER_FACE_BIAS,
    });
  }

  if (hasContinuousWallPlate) {
    const eaveHalf = COMPOSITE_METRICS.eaveHeaderHalfWidth;
    const beamSlot: MaterialSlotId = wall.headerBeam?.slotId ?? 'umber_timber';
    const iz = UNIFORM_WALL_PLATE_TOP_Z + 0.006;
    if (isH) {
      collector.addWorldBox(beamSlot, effMin, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst + eaveHalf, UNIFORM_WALL_PLATE_TOP_Z, { skipW: eaveFusedMin, skipE: eaveFusedMax, inkTop: false });
      collector.addInkSegment(effMin, centerConst - eaveHalf, iz, effMax, centerConst - eaveHalf, iz, 'heavy');
      collector.addInkSegment(effMin, centerConst + eaveHalf, iz, effMax, centerConst + eaveHalf, iz, 'heavy');
      if (!eaveFusedMin) collector.addInkSegment(effMin, centerConst - eaveHalf, iz, effMin, centerConst + eaveHalf, iz, 'heavy');
      if (!eaveFusedMax) collector.addInkSegment(effMax, centerConst - eaveHalf, iz, effMax, centerConst + eaveHalf, iz, 'heavy');
      collector.addInkSegment(effMin, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst - eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, 'medium');
      collector.addInkSegment(effMin, centerConst + eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, effMax, centerConst + eaveHalf, UNIFORM_WALL_PLATE_BOT_Z, 'medium');
    } else {
      collector.addWorldBox(beamSlot, centerConst - eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst + eaveHalf, effMax, UNIFORM_WALL_PLATE_TOP_Z, { skipN: eaveFusedMin, skipS: eaveFusedMax, inkTop: false });
      collector.addInkSegment(centerConst - eaveHalf, effMin, iz, centerConst - eaveHalf, effMax, iz, 'heavy');
      collector.addInkSegment(centerConst + eaveHalf, effMin, iz, centerConst + eaveHalf, effMax, iz, 'heavy');
      if (!eaveFusedMin) collector.addInkSegment(centerConst - eaveHalf, effMin, iz, centerConst + eaveHalf, effMin, iz, 'heavy');
      if (!eaveFusedMax) collector.addInkSegment(centerConst - eaveHalf, effMax, iz, centerConst + eaveHalf, effMax, iz, 'heavy');
      collector.addInkSegment(centerConst - eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst - eaveHalf, effMax, UNIFORM_WALL_PLATE_BOT_Z, 'medium');
      collector.addInkSegment(centerConst + eaveHalf, effMin, UNIFORM_WALL_PLATE_BOT_Z, centerConst + eaveHalf, effMax, UNIFORM_WALL_PLATE_BOT_Z, 'medium');
    }
  }

  const centeredPlugRange = buildModuleBlankingPlug3D(collector, wall, centerConst, halfT, effMin, effMax, isFullHeightSolid, winRanges);
  const railObstructedRanges = centeredPlugRange
    ? [...winRanges, centeredPlugRange].sort((a, b) => a.s0 - b.s0)
    : winRanges;
  buildStationToeKickAndWallRails3D(collector, wall, centerConst, halfT, effMin, effMax, isFullHeightSolid, railObstructedRanges);

  if (isFullHeightSolid && wall.kind === 'outer' && wall.outwardDir && effMax - effMin >= 1.9) {
    const inSign: 1 | -1 = wall.outwardDir === 'S' || wall.outwardDir === 'E' ? -1 : 1;
    const midS = (effMin + effMax) * 0.5;
    const candidateS: number[] = [];
    if (winRanges.length > 0) {
      for (const wr of winRanges) {
        candidateS.push(wr.s0 - 0.52, wr.s1 + 0.52);
      }
    } else if (centeredPlugRange) {
      candidateS.push(centeredPlugRange.s0 - 0.36, centeredPlugRange.s1 + 0.36);
    } else {
      candidateS.push(midS);
    }

    const placedS: number[] = [];
    for (const s of candidateS) {
      if (s < effMin + 0.45 || s > effMax - 0.45) continue;
      if (sampleZAtS(s) < 3.45) continue;
      if (winRanges.some((wr) => s >= wr.s0 - 0.3 && s <= wr.s1 + 0.3)) continue;
      if (placedS.some((ps) => Math.abs(ps - s) < 2.2)) continue;
      placedS.push(s);
      buildWallBrassSconce3D(collector, wall, centerConst, halfT, s, effMin, effMax, inSign, placedS.length);
    }
  }
}
