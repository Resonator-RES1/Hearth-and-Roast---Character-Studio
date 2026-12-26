import { COMPOSITE_METRICS, type Z2WallSegment } from '../compositeCompiler';
import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import type { MeshBatchCollector } from '../meshCollector';

/**
 * Component #20 — Simplified Geometric Ligne Claire Wall Sconce + Warm Glow Pool.
 */
export function buildWallBrassSconce3D(
  collector: MeshBatchCollector,
  wall: Z2WallSegment,
  centerConst: number,
  halfT: number,
  sCoord: number,
  wallMinS: number,
  wallMaxS: number,
  inSign: 1 | -1,
  idx: number
): void {
  const isH = wall.orientation === 'H';
  const zMount = 2.42;
  const wallFacePerp = inSign * halfT;
  const wallNormalOffset = 0.095;
  const armPerp = inSign * (halfT + wallNormalOffset);
  const wx = isH ? sCoord : centerConst + armPerp;
  const wy = isH ? centerConst + armPerp : sCoord;

  const bpP0 = wallFacePerp;
  const bpP1 = wallFacePerp + inSign * 0.024;
  collector.addAuxWorldBox(
    'sconceBrass',
    isH ? sCoord - 0.06 : Math.min(bpP0, bpP1) + centerConst,
    isH ? Math.min(bpP0, bpP1) + centerConst : sCoord - 0.06,
    zMount - 0.11,
    isH ? sCoord + 0.06 : Math.max(bpP0, bpP1) + centerConst,
    isH ? Math.max(bpP0, bpP1) + centerConst : sCoord + 0.06,
    zMount + 0.11,
    { inkEdges: true }
  );

  const armP0 = wallFacePerp + inSign * 0.018;
  const armP1 = wallFacePerp + inSign * (wallNormalOffset + 0.018);
  collector.addAuxWorldBox(
    'sconceBrass',
    isH ? sCoord - 0.018 : Math.min(armP0, armP1) + centerConst,
    isH ? Math.min(armP0, armP1) + centerConst : sCoord - 0.018,
    zMount + 0.055,
    isH ? sCoord + 0.018 : Math.max(armP0, armP1) + centerConst,
    isH ? Math.max(armP0, armP1) + centerConst : sCoord + 0.018,
    zMount + 0.092,
    { inkEdges: false }
  );

  const capR = 0.082;
  collector.addAuxWorldBox(
    'sconceBrass',
    wx - capR,
    wy - capR,
    zMount + 0.01,
    wx + capR,
    wy + capR,
    zMount + 0.062,
    { inkEdges: true }
  );
  const rimR = 0.064;
  collector.addAuxWorldBox(
    'sconceBrass',
    wx - rimR,
    wy - rimR,
    zMount - 0.185,
    wx + rimR,
    wy + rimR,
    zMount - 0.16,
    { inkEdges: true }
  );

  const bulbR = 0.054;
  collector.addAuxWorldBox(
    'sconceBulb',
    wx - bulbR,
    wy - bulbR,
    zMount - 0.16,
    wx + bulbR,
    wy + bulbR,
    zMount + 0.01
  );

  const glowHalfW = 0.62;
  const glowS0 = Math.max(wallMinS + 0.14, sCoord - glowHalfW);
  const glowS1 = Math.min(wallMaxS - 0.14, sCoord + glowHalfW);
  const glowZ0 = 1.55;
  const glowZ1 = 3.25;
  if (glowS1 - glowS0 > 0.25) {
    const glowPerp = wallFacePerp + inSign * 0.016;
    const ptGlow = (s: number, z: number): [number, number, number] =>
      isH ? [s, centerConst + glowPerp, z] : [centerConst + glowPerp, s, z];
    const nIn: [number, number, number] = isH ? [0, 0, inSign] : [inSign, 0, 0];
    const u0 = (glowS0 - (sCoord - glowHalfW)) / (glowHalfW * 2);
    const u1 = (glowS1 - (sCoord - glowHalfW)) / (glowHalfW * 2);
    collector.addAuxWorldQuad(
      'sconceGlow',
      ptGlow(glowS0, glowZ0),
      ptGlow(glowS1, glowZ0),
      ptGlow(glowS1, glowZ1),
      ptGlow(glowS0, glowZ1),
      nIn,
      [
        [u0, 0],
        [u1, 0],
        [u1, 1],
        [u0, 1],
      ]
    );
  }

  collector.fixtureMetrics.sconces += 1;

  const inX = isH ? 0 : inSign;
  const inY = isH ? inSign : 0;
  collector.sconceAnchors.push({
    id: `sconce-${wall.id}-${idx}`,
    worldX: wx,
    worldY: wy,
    worldZ: zMount - 0.08,
    inX,
    inY,
    phase: Math.abs(wx * 13.7 + wy * 7.3) % (Math.PI * 2),
    orientation: wall.orientation,
    sCoord,
    wallFaceCoord: centerConst + wallFacePerp,
    wallMinS,
    wallMaxS,
  });
}

/**
 * Component #21 — Station Toe-Kick Plinths & Wall Rails.
 */
export function buildStationToeKickAndWallRails3D(
  collector: MeshBatchCollector,
  wall: Z2WallSegment,
  centerConst: number,
  halfT: number,
  effMin: number,
  effMax: number,
  isFullHeightSolid: boolean,
  winRanges: ReadonlyArray<{ s0: number; s1: number }>
): void {
  const isServiceArchetype =
    wall.archetypeId === 'brew_hall' ||
    wall.archetypeId === 'pantry_boh' ||
    wall.archetypeId === 'hearth_lounge';
  if (!isServiceArchetype || effMax - effMin < 0.6) return;

  const isH = wall.orientation === 'H';
  const dadoRelief = COMPOSITE_METRICS.dadoFaceRelief;
  const toeKickH = COMPOSITE_METRICS.stationToeKickHeight;
  const toeKickDepth = 0.012;
  const sides: Array<1 | -1> =
    wall.kind === 'divider'
      ? [-1, 1]
      : wall.outwardDir === 'S' || wall.outwardDir === 'E'
        ? [-1]
        : [1];

  for (const side of sides) {
    const faceBase = halfT + dadoRelief;
    const p0 = side > 0 ? faceBase : -faceBase - toeKickDepth;
    const p1 = side > 0 ? faceBase + toeKickDepth : -faceBase;
    if (isH) {
      collector.addWorldBox('umber_timber', effMin, centerConst + p0, 0, effMax, centerConst + p1, toeKickH, {
        skipBottom: true,
      });
      collector.addInkSegment(effMin, centerConst + (side > 0 ? p1 : p0), toeKickH, effMax, centerConst + (side > 0 ? p1 : p0), toeKickH);
    } else {
      collector.addWorldBox('umber_timber', centerConst + p0, effMin, 0, centerConst + p1, effMax, toeKickH, {
        skipBottom: true,
      });
      collector.addInkSegment(centerConst + (side > 0 ? p1 : p0), effMin, toeKickH, centerConst + (side > 0 ? p1 : p0), effMax, toeKickH);
    }
    collector.fixtureMetrics.stationToeKicks += 1;
  }

  if (!isFullHeightSolid || (wall.archetypeId !== 'brew_hall' && wall.archetypeId !== 'pantry_boh')) {
    return;
  }

  const clearRuns: Array<[number, number]> = [];
  let cursor = effMin + 0.22;
  for (const wr of winRanges) {
    if (wr.s0 - 0.14 > cursor) clearRuns.push([cursor, wr.s0 - 0.14]);
    cursor = Math.max(cursor, wr.s1 + 0.14);
  }
  if (effMax - 0.22 > cursor) clearRuns.push([cursor, effMax - 0.22]);

  const railZ = COMPOSITE_METRICS.stationWallRailZ;
  for (const [r0, r1] of clearRuns) {
    const span = r1 - r0;
    if (span < 0.95) continue;
    const clampedSpan = Math.min(span, 2.6);
    const mid = (r0 + r1) * 0.5;
    const a = mid - clampedSpan * 0.5;
    const b = mid + clampedSpan * 0.5;

    for (const side of sides) {
      const cleatP0 = side > 0 ? halfT : -halfT - 0.024;
      const cleatP1 = side > 0 ? halfT + 0.024 : -halfT;
      const barP0 = side > 0 ? halfT + 0.048 : -halfT - 0.072;
      const barP1 = side > 0 ? halfT + 0.072 : -halfT - 0.048;

      if (isH) {
        collector.addWorldBox('umber_timber', a, centerConst + cleatP0, railZ - 0.032, b, centerConst + cleatP1, railZ + 0.032, { inkTop: true });
      } else {
        collector.addWorldBox('umber_timber', centerConst + cleatP0, a, railZ - 0.032, centerConst + cleatP1, b, railZ + 0.032, { inkTop: true });
      }

      collector.addAuxWorldBox(
        'sconceBrass',
        isH ? a + 0.06 : centerConst + barP0,
        isH ? centerConst + barP0 : a + 0.06,
        railZ - 0.014,
        isH ? b - 0.06 : centerConst + barP1,
        isH ? centerConst + barP1 : b - 0.06,
        railZ + 0.014,
        { inkEdges: false }
      );
      for (const pegS of [a + 0.12, b - 0.12]) {
        const pegP0 = side > 0 ? halfT + 0.02 : -halfT - 0.056;
        const pegP1 = side > 0 ? halfT + 0.056 : -halfT - 0.02;
        collector.addAuxWorldBox(
          'sconceBrass',
          isH ? pegS - 0.016 : centerConst + pegP0,
          isH ? centerConst + pegP0 : pegS - 0.016,
          railZ - 0.016,
          isH ? pegS + 0.016 : centerConst + pegP1,
          isH ? centerConst + pegP1 : pegS + 0.016,
          railZ + 0.016,
          { inkEdges: false }
        );
      }
      collector.fixtureMetrics.stationRails += 1;
    }
  }
}

/**
 * Component #22 — Module Joinery & Blanking Plugs sealing unused centered 2.00T portal sockets.
 */
export function buildModuleBlankingPlug3D(
  collector: MeshBatchCollector,
  wall: Z2WallSegment,
  centerConst: number,
  halfT: number,
  effMin: number,
  effMax: number,
  isFullHeightSolid: boolean,
  winRanges: ReadonlyArray<{ s0: number; s1: number }>
): { s0: number; s1: number } | null {
  if (!isFullHeightSolid || wall.kind !== 'outer' || !wall.outwardDir) return null;
  if (
    wall.wallBodySlot === 'tinted_glass' ||
    wall.archetypeId === 'stone_patio' ||
    wall.archetypeId === 'entry_courtyard'
  ) {
    return null;
  }

  const rawS0 = wall.orientation === 'H' ? wall.x1 : wall.y1;
  const rawS1 = wall.orientation === 'H' ? wall.x2 : wall.y2;
  const forward = rawS1 >= rawS0;
  const archClearMin = (forward ? wall.abutsArchA : wall.abutsArchB) ? COMPOSITE_METRICS.portalJambWidth + 0.14 : 0;
  const archClearMax = (forward ? wall.abutsArchB : wall.abutsArchA) ? COMPOSITE_METRICS.portalJambWidth + 0.14 : 0;
  const clearMin = effMin + archClearMin;
  const clearMax = effMax - archClearMax;
  const availSpan = clearMax - clearMin;
  if (availSpan < 2.15) return null;

  const plugW = Math.min(COMPOSITE_METRICS.blankingPlugWidth, availSpan - 0.35);
  const midS = (clearMin + clearMax) * 0.5;
  const pMin = midS - plugW * 0.5;
  const pMax = midS + plugW * 0.5;
  const windowOverlapsSocket = winRanges.some((wr) => wr.s1 > pMin - 0.25 && wr.s0 < pMax + 0.25);

  const isH = wall.orientation === 'H';
  const plugBotZ = COMPOSITE_METRICS.dadoBandHeight;
  const plugTopZ = COMPOSITE_METRICS.archHeight;
  const jambW = 0.11;
  const trimHalfD = halfT + 0.018;

  const addPlugBox = (
    slot: MaterialSlotId,
    sA: number,
    sB: number,
    pHalf: number,
    zA: number,
    zB: number,
    inkTop = false
  ) => {
    if (isH) {
      collector.addWorldBox(slot, sA, centerConst - pHalf, zA, sB, centerConst + pHalf, zB, {
        skipBottom: zA <= 0.01,
        inkTop,
      });
    } else {
      collector.addWorldBox(slot, centerConst - pHalf, sA, zA, centerConst + pHalf, sB, zB, {
        skipBottom: zA <= 0.01,
        inkTop,
      });
    }
  };

  addPlugBox('cut_stone', pMin - 0.04, pMax + 0.04, trimHalfD + 0.008, 0, 0.24, true);

  if (windowOverlapsSocket) {
    for (const side of [-1, 1] as const) {
      const faceP = centerConst + side * (trimHalfD + 0.006);
      if (isH) {
        collector.addInkSegment(pMin, faceP, 0.24, pMin, faceP, plugBotZ);
        collector.addInkSegment(pMax, faceP, 0.24, pMax, faceP, plugBotZ);
      } else {
        collector.addInkSegment(faceP, pMin, 0.24, faceP, pMin, plugBotZ);
        collector.addInkSegment(faceP, pMax, 0.24, faceP, pMax, plugBotZ);
      }
    }
    collector.fixtureMetrics.blankingPlugs += 1;
    return null;
  }

  addPlugBox('cut_stone', pMin - 0.04, pMax + 0.04, trimHalfD + 0.008, plugBotZ - 0.04, plugBotZ + 0.05, true);
  addPlugBox('plaster_cap', pMin, pMin + jambW, trimHalfD, plugBotZ + 0.05, plugTopZ - 0.11, false);
  addPlugBox('plaster_cap', pMax - jambW, pMax, trimHalfD, plugBotZ + 0.05, plugTopZ - 0.11, false);
  addPlugBox('plaster_cap', pMin - 0.03, pMax + 0.03, trimHalfD + 0.008, plugTopZ - 0.11, plugTopZ, true);

  for (const side of [-1, 1] as const) {
    const faceP = centerConst + side * (trimHalfD + 0.006);
    if (isH) {
      collector.addInkSegment(pMin, faceP, 0.24, pMin, faceP, plugTopZ);
      collector.addInkSegment(pMax, faceP, 0.24, pMax, faceP, plugTopZ);
      collector.addInkSegment(pMin, faceP, plugTopZ, pMax, faceP, plugTopZ);
    } else {
      collector.addInkSegment(faceP, pMin, 0.24, faceP, pMin, plugTopZ);
      collector.addInkSegment(faceP, pMax, 0.24, faceP, pMax, plugTopZ);
      collector.addInkSegment(faceP, pMin, plugTopZ, faceP, pMax, plugTopZ);
    }
  }

  collector.fixtureMetrics.blankingPlugs += 1;
  return { s0: pMin - 0.06, s1: pMax + 0.06 };
}
