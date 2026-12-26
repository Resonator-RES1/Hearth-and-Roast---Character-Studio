import { isFrontCutawayDir, worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import type { CameraAngle, CardinalDir } from '../../dioramaSpatial/types';
import type {
  CapVertexKind,
  Z2CapJunction,
  Z2CapRibbon,
  Z2TopologicalCapGraph,
  Z2WallSegment,
  Z3ArchwayOpening,
} from './layerContracts';
import {
  COMPOSITE_METRICS,
  HALF_WALL_THICKNESS,
  WALL_THICKNESS,
  vKey,
  type WallDividerStyle,
} from './metricsAndRamps';
import type { OuterCornerInfo, RawGraphEdge } from './structureContracts';
import type { WallGraphResult } from './wallGraphPass';

export interface CapGraphResult {
  capJunctions: Z2CapJunction[];
  capRibbons: Z2CapRibbon[];
  capGraph: Z2TopologicalCapGraph;
  junctionSlotByKey: Map<string, MaterialSlotId>;
  wallById: Map<string, Z2WallSegment>;
  archById: Map<string, Z3ArchwayOpening>;
}

export function runCapGraphPass(params: {
  cx: number;
  cy: number;
  angle: CameraAngle;
  walls: Z2WallSegment[];
  archways: Z3ArchwayOpening[];
  outerCornerInfo: Map<string, OuterCornerInfo>;
  wallGraph: WallGraphResult;
}): CapGraphResult {
  const { cx, cy, angle, walls, archways, outerCornerInfo, wallGraph } = params;
  const { graphVertices, getEdgePreset, getEdgeDividerStyle } = wallGraph;
  const hw = HALF_WALL_THICKNESS;
  const wallT = WALL_THICKNESS;
  const fullH = COMPOSITE_METRICS.wallHeightFull;
  const cutH = COMPOSITE_METRICS.wallHeightCutaway;

  const wallById = new Map(walls.map((w) => [w.id, w]));
  const archById = new Map(archways.map((a) => [a.id, a]));

  const getEdgeCapSlot = (e: RawGraphEdge): MaterialSlotId => {
    const w = wallById.get(e.id);
    if (w) return w.wallCapSlot;
    const a = archById.get(e.id);
    if (a) return a.headerBeam ? a.headerBeam.slotId : a.wallCapSlot;
    return 'plaster_cap';
  };

  const getEdgeBodySlot = (e: RawGraphEdge): MaterialSlotId => {
    const w = wallById.get(e.id);
    if (w) return w.wallBodySlot;
    const a = archById.get(e.id);
    if (a) return a.wallBodySlot;
    return 'butter_cream_plaster';
  };

  const capJunctions: Z2CapJunction[] = [];
  const capVertexSummary = new Map<string, { x: number; y: number; height: number; kind: CapVertexKind }>();
  const junctionSlotByKey = new Map<string, MaterialSlotId>();

  for (const v of graphVertices.values()) {
    capVertexSummary.set(v.key, { x: v.x, y: v.y, height: v.height, kind: v.kind });
    if (v.height <= 0.05) continue;

    const activeEdges = v.edges.filter((e) => getEdgeDividerStyle(e) !== 'open_slab');
    const isSolidMasonryStyle = (style: WallDividerStyle) => style === 'solid' || style === 'cutaway_half';
    const slots = activeEdges.map((e) => getEdgeCapSlot(e));
    const uniqueSlots = new Set(slots);
    const hasOpenFrameEdge = activeEdges.some((e) => !isSolidMasonryStyle(getEdgeDividerStyle(e)));
    const needsJunctionSquare =
      v.kind === 'L' || v.kind === 'T' || v.kind === 'X' ||
      (v.kind === 'Straight' && (uniqueSlots.size > 1 || hasOpenFrameEdge));
    if (!needsJunctionSquare) continue;

    const isOpenFrame = !activeEdges.some((e) => isSolidMasonryStyle(getEdgeDividerStyle(e)));
    const isLowRailingOnly = activeEdges.every((e) => getEdgeDividerStyle(e) === 'low_railing');

    const bodySlots = activeEdges.map((e) => getEdgeBodySlot(e));
    const chosenBodySlot: MaterialSlotId = bodySlots.includes('butter_cream_plaster')
      ? 'butter_cream_plaster'
      : bodySlots.includes('tinted_glass')
        ? 'tinted_glass'
        : 'cut_stone';

    const outerSlots = activeEdges
      .filter((e) => e.kind === 'outer' || e.kind === 'entrance')
      .map((e) => getEdgeCapSlot(e));
    const capPriority = (s: MaterialSlotId): number =>
      s === 'umber_timber' ? 0 : s === 'plaster_cap' ? 1 : s === 'sage_metal' ? 2 : 3;
    const outerHasPlasterOrTimber = outerSlots.some((s) => s === 'umber_timber' || s === 'plaster_cap');
    const anyHasPlasterOrTimber = slots.some((s) => s === 'umber_timber' || s === 'plaster_cap');
    const pool =
      outerSlots.length > 0 &&
      !(chosenBodySlot === 'butter_cream_plaster' && !outerHasPlasterOrTimber && anyHasPlasterOrTimber)
        ? outerSlots
        : slots;
    pool.sort((a, b) => capPriority(a) - capPriority(b));
    const chosenCapSlot =
      isOpenFrame && !isLowRailingOnly
        ? 'umber_timber'
        : v.height <= cutH + 0.01 && chosenBodySlot === 'butter_cream_plaster'
          ? 'plaster_cap'
          : (pool[0] ?? 'plaster_cap');
    junctionSlotByKey.set(v.key, chosenCapSlot);

    const cInfo = outerCornerInfo.get(v.key);
    const isOuter = v.edges.some((e) => e.kind === 'outer' || e.kind === 'entrance');
    const isCutaway = isLowRailingOnly || v.height <= cutH + 0.01;
    const uv = worldToCameraUV(v.x, v.y, cx, cy, angle);

    const checkDir = (dir: CardinalDir) => {
      const de = v.dirEdges[dir];
      if (!de || getEdgeDividerStyle(de) === 'open_slab') return { fused: false, sameMat: false };
      return { fused: true, sameMat: getEdgeCapSlot(de) === chosenCapSlot };
    };
    const nState = checkDir('N');
    const eState = checkDir('E');
    const sState = checkDir('S');
    const wState = checkDir('W');

    const idPrefix =
      v.kind === 'X' ? 'cap-x' : v.kind === 'T' && isOuter ? 'cap-t-outer' : v.kind === 'T' ? 'cap-t-int' : v.kind === 'L' ? 'cap-l' : 'cap-seam';

    const interiorDadoSlots = activeEdges
      .map((e) => wallById.get(e.id)?.interiorBaseboardSlot ?? archById.get(e.id)?.interiorBaseboardSlot)
      .filter((s): s is MaterialSlotId => Boolean(s));
    const chosenInteriorDadoSlot: MaterialSlotId =
      chosenBodySlot === 'cut_stone'
        ? 'cut_stone'
        : interiorDadoSlots.includes('umber_timber')
          ? 'umber_timber'
          : (interiorDadoSlots[0] ?? 'terracotta_brick');

    capJunctions.push({
      id: `${idPrefix}-${v.key}`, vx: v.x, vy: v.y,
      x0: v.x - hw, y0: v.y - hw, x1: v.x + hw, y1: v.y + hw,
      vertexKind: v.kind, height: v.height, isCutaway, isConcave: Boolean(cInfo?.isConcave),
      isOuter, isOpenFrame, isLowRailingOnly,
      wallBodySlot: chosenBodySlot, wallCapSlot: chosenCapSlot,
      exteriorDadoSlot: chosenBodySlot === 'cut_stone' ? 'cut_stone' : 'terracotta_brick',
      interiorBaseboardSlot: chosenInteriorDadoSlot,
      fusedN: nState.fused, fusedE: eState.fused, fusedS: sState.fused, fusedW: wState.fused,
      sameMatN: nState.sameMat, sameMatE: eState.sameMat, sameMatS: sState.sameMat, sameMatW: wState.sameMat,
      depth: uv.u + uv.v,
    });
  }

  const fullWalls = walls.filter((w) => w.dividerStyle === 'solid' && w.baseHeight >= fullH - 0.1);
  const isBehindTallerWall = (midX: number, midY: number, d: number): boolean => {
    const uv = worldToCameraUV(midX, midY, cx, cy, angle);
    const screenCol = uv.u - uv.v;
    for (const fw of fullWalls) {
      if (fw.depth <= d + 0.5 || fw.depth - d > 7.5) continue;
      const uvA = worldToCameraUV(fw.x1, fw.y1, cx, cy, angle);
      const uvB = worldToCameraUV(fw.x2, fw.y2, cx, cy, angle);
      if (screenCol >= Math.min(uvA.u - uvA.v, uvB.u - uvB.v) - 0.6 && screenCol <= Math.max(uvA.u - uvA.v, uvB.u - uvB.v) + 0.6) {
        return true;
      }
    }
    return false;
  };

  const capRibbons: Z2CapRibbon[] = [];
  const isOpenEntranceEdge = (oe: RawGraphEdge): boolean =>
    oe.isEntranceDoor && (isFrontCutawayDir(oe.outwardDir, angle) || getEdgePreset(oe).preset.perimeterProfile === 'half');

  for (const w of walls) {
    if (w.dividerStyle !== 'solid' && w.dividerStyle !== 'cutaway_half') continue;
    const kA = vKey(w.x1, w.y1);
    const kB = vKey(w.x2, w.y2);
    const jSlotA = junctionSlotByKey.get(kA);
    const jSlotB = junctionSlotByKey.get(kB);
    const vA = graphVertices.get(kA)!;
    const vB = graphVertices.get(kB)!;
    const isMasonryEdge = (oe: RawGraphEdge) => {
      const st = getEdgeDividerStyle(oe);
      return st === 'solid' || st === 'cutaway_half';
    };
    const isLowFlat = w.heightA <= cutH + 0.01 && w.heightB <= cutH + 0.01 && w.rampAtA === 'none' && w.rampAtB === 'none';
    const passBucket: 'rear_low' | 'unified' =
      isLowFlat && !w.isCutaway && isBehindTallerWall((w.x1 + w.x2) * 0.5, (w.y1 + w.y2) * 0.5, w.depth) ? 'rear_low' : 'unified';

    capRibbons.push({
      id: `cap-${w.id}`, orientation: w.orientation, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2,
      length: w.length, trimStart: jSlotA ? hw : 0, trimEnd: jSlotB ? hw : 0, thickness: wallT,
      heightA: w.heightA, heightB: w.heightB, baseHeight: w.baseHeight, isCutaway: w.isCutaway,
      rampAtA: w.rampAtA, rampAtB: w.rampAtB, wallCapSlot: w.wallCapSlot,
      isTimberTop: w.headerBeam !== null && w.wallCapSlot === 'umber_timber',
      isArchwayCap: false, isOuter: w.kind === 'outer', outwardDir: w.outwardDir,
      fusedA: vA.edges.some((oe) => oe.id !== w.id && !isOpenEntranceEdge(oe) && isMasonryEdge(oe)),
      fusedB: vB.edges.some((oe) => oe.id !== w.id && !isOpenEntranceEdge(oe) && isMasonryEdge(oe)),
      sameMatA: jSlotA ? jSlotA === w.wallCapSlot : vA.edges.some((oe) => oe.id !== w.id && !isOpenEntranceEdge(oe) && isMasonryEdge(oe) && getEdgeCapSlot(oe) === w.wallCapSlot),
      sameMatB: jSlotB ? jSlotB === w.wallCapSlot : vB.edges.some((oe) => oe.id !== w.id && !isOpenEntranceEdge(oe) && isMasonryEdge(oe) && getEdgeCapSlot(oe) === w.wallCapSlot),
      passBucket, depth: w.depth,
    });
  }

  for (const a of archways) {
    if (a.dividerStyle !== 'solid') continue;
    if (a.isEntranceDoor && (a.isCutaway || a.wallHeight <= cutH + 0.1)) continue;
    const kA = vKey(a.x1, a.y1);
    const kB = vKey(a.x2, a.y2);
    const jSlotA = junctionSlotByKey.get(kA);
    const jSlotB = junctionSlotByKey.get(kB);
    const vA = graphVertices.get(kA);
    const vB = graphVertices.get(kB);
    const capSlot = a.headerBeam ? a.headerBeam.slotId : a.wallCapSlot;

    capRibbons.push({
      id: `cap-${a.id}`, orientation: a.orientation, x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2,
      length: a.width, trimStart: jSlotA ? hw : 0, trimEnd: jSlotB ? hw : 0, thickness: wallT,
      heightA: a.wallHeight, heightB: a.wallHeight, baseHeight: a.wallHeight, isCutaway: false,
      rampAtA: 'none', rampAtB: 'none', wallCapSlot: capSlot,
      isTimberTop: a.headerBeam !== null && capSlot === 'umber_timber',
      isArchwayCap: true, isOuter: a.kind === 'entrance', outwardDir: a.outwardDir,
      fusedA: vA ? vA.kind !== 'End' : true, fusedB: vB ? vB.kind !== 'End' : true,
      sameMatA: jSlotA ? jSlotA === capSlot : Boolean(vA?.edges.some((oe) => oe.id !== a.id && getEdgeDividerStyle(oe) === 'solid' && getEdgeCapSlot(oe) === capSlot)),
      sameMatB: jSlotB ? jSlotB === capSlot : Boolean(vB?.edges.some((oe) => oe.id !== a.id && getEdgeDividerStyle(oe) === 'solid' && getEdgeCapSlot(oe) === capSlot)),
      passBucket: 'unified', depth: a.depth,
    });
  }

  return {
    capJunctions,
    capRibbons,
    capGraph: { vertices: capVertexSummary, junctions: capJunctions, ribbons: capRibbons },
    junctionSlotByKey,
    wallById,
    archById,
  };
}
