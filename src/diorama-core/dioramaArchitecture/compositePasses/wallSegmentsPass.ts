import { resolveThresholdSaddleSlot } from '../boundarySolver';
import { isFrontCutawayDir, worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset } from '../../dioramaMaterials/slots';
import type { CameraAngle, CardinalDir } from '../../dioramaSpatial/types';
import type {
  Z1FloorInlayBorder,
  Z2WallSegment,
  Z3WindowAperture,
  Z4HeaderBeam,
  Z4KneeBrace,
} from './layerContracts';
import { COMPOSITE_METRICS, HALF_WALL_THICKNESS, WALL_THICKNESS, vKey } from './metricsAndRamps';
import type {
  EntranceDoorInfo,
  GraphVertex,
  OuterCornerInfo,
  RawGraphEdge,
  Z5CornerAO,
} from './structureContracts';
import { buildClearedWindowsForWall, type WallGraphResult } from './wallGraphPass';

export interface WallSegmentsResult {
  walls: Z2WallSegment[];
  allWindows: Z3WindowAperture[];
  allKneeBraces: Z4KneeBrace[];
}

export function runWallSegmentsPass(params: {
  cx: number;
  cy: number;
  angle: CameraAngle;
  entranceDoorInfo: EntranceDoorInfo | null;
  outerCornerInfo: Map<string, OuterCornerInfo>;
  cornerPostVertices: Set<string>;
  wallGraph: WallGraphResult;
  allHeaderBeams: Z4HeaderBeam[];
  floorInlays: Z1FloorInlayBorder[];
  cornerAOs: Z5CornerAO[];
}): WallSegmentsResult {
  const {
    cx, cy, angle, entranceDoorInfo, outerCornerInfo, cornerPostVertices,
    wallGraph, allHeaderBeams, floorInlays, cornerAOs,
  } = params;
  const { rawGraphEdges, graphVertices, getEdgePreset, getEdgeDividerStyle, getEdgeNaturalHeight } = wallGraph;

  const fullH = COMPOSITE_METRICS.wallHeightFull;
  const cutH = COMPOSITE_METRICS.wallHeightCutaway;
  const hw = HALF_WALL_THICKNESS;
  const wallT = WALL_THICKNESS;

  const computeFaceMiterExt = (e: RawGraphEdge, end: 'A' | 'B'): { extOuter: number; extInner: number } => {
    const vx = end === 'A' ? e.x1 : e.x2;
    const vy = end === 'A' ? e.y1 : e.y2;
    const k = vKey(vx, vy);
    const v = graphVertices.get(k);
    if (!v || v.kind === 'End') return { extOuter: 0, extInner: 0 };

    if (e.kind === 'outer') {
      const cInfo = outerCornerInfo.get(k);
      if (cInfo?.isConvex) return { extOuter: hw, extInner: -hw };
      if (cInfo?.isConcave) return { extOuter: -hw, extInner: hw };
      return { extOuter: 0, extInner: 0 };
    }

    if (v.kind === 'T' || v.kind === 'X' || v.kind === 'L') {
      const hasPerp =
        e.orientation === 'H' ? Boolean(v.dirEdges.N || v.dirEdges.S) : Boolean(v.dirEdges.E || v.dirEdges.W);
      if (hasPerp) return { extOuter: -hw, extInner: -hw };
    }
    return { extOuter: 0, extInner: 0 };
  };

  const walls: Z2WallSegment[] = [];
  const allWindows: Z3WindowAperture[] = [];
  const allKneeBraces: Z4KneeBrace[] = [];

  for (const e of rawGraphEdges) {
    if (e.kind !== 'outer' && e.kind !== 'divider') continue;

    const length = Math.max(Math.abs(e.x2 - e.x1), Math.abs(e.y2 - e.y1));
    const { archetypeId: archId, preset } = getEdgePreset(e);
    const dividerStyle = getEdgeDividerStyle(e);
    const isCutaway =
      dividerStyle === 'cutaway_half' || (e.kind === 'outer' && isFrontCutawayDir(e.outwardDir, angle));

    const vA = graphVertices.get(vKey(e.x1, e.y1))!;
    const vB = graphVertices.get(vKey(e.x2, e.y2))!;

    let rampAtA: 'none' | 'rise_to_full' | 'drop_to_cutaway' = 'none';
    let rampAtB: 'none' | 'rise_to_full' | 'drop_to_cutaway' = 'none';

    const railH = COMPOSITE_METRICS.openRailingHeight;
    let baseHeight: number = fullH;
    let heightA: number = fullH;
    let heightB: number = fullH;
    if (dividerStyle === 'open_slab') {
      baseHeight = 0; heightA = 0; heightB = 0;
    } else if (dividerStyle === 'low_railing') {
      baseHeight = railH; heightA = railH; heightB = railH;
    } else if (dividerStyle === 'cutaway_half') {
      baseHeight = cutH;
      heightA = Math.max(cutH, vA.height);
      heightB = Math.max(cutH, vB.height);
      if (heightA >= fullH - 0.01) rampAtA = 'rise_to_full';
      if (heightB >= fullH - 0.01) rampAtB = 'rise_to_full';
    }

    if (
      e.kind === 'divider' &&
      (dividerStyle === 'timber_beam' || dividerStyle === 'low_railing') &&
      e.archetypeA &&
      e.archetypeB
    ) {
      const uvInlay = worldToCameraUV((e.x1 + e.x2) * 0.5, (e.y1 + e.y2) * 0.5, cx, cy, angle);
      floorInlays.push({
        id: `inlay-${e.id}`, orientation: e.orientation,
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, width: 0.26,
        slotId: resolveThresholdSaddleSlot(
          getRoomPreset(e.archetypeA, e.connectorStyleA),
          getRoomPreset(e.archetypeB, e.connectorStyleB)
        ),
        depth: uvInlay.u + uvInlay.v,
      });
    }

    const { extOuter: extOuterA, extInner: extInnerA } = computeFaceMiterExt(e, 'A');
    const { extOuter: extOuterB, extInner: extInnerB } = computeFaceMiterExt(e, 'B');

    const abutsArchA = vA.edges.some(
      (oe) => oe.kind === 'archway' && oe.orientation === e.orientation && getEdgeDividerStyle(oe) === 'solid'
    );
    const abutsArchB = vB.edges.some(
      (oe) => oe.kind === 'archway' && oe.orientation === e.orientation && getEdgeDividerStyle(oe) === 'solid'
    );

    const obsCoords: number[] = [];
    for (const v of graphVertices.values()) {
      const onLine =
        e.orientation === 'H'
          ? Math.abs(v.y - e.y1) < 1e-4 && v.x >= e.x1 - 1e-4 && v.x <= e.x2 + 1e-4
          : Math.abs(v.x - e.x1) < 1e-4 && v.y >= e.y1 - 1e-4 && v.y <= e.y2 + 1e-4;
      if (!onLine) continue;
      const isPerpOrPost =
        cornerPostVertices.has(v.key) ||
        (e.orientation === 'H' ? Boolean(v.dirEdges.N || v.dirEdges.S) : Boolean(v.dirEdges.E || v.dirEdges.W));
      if (isPerpOrPost) obsCoords.push(e.orientation === 'H' ? v.x : v.y);
    }

    const hasObsA =
      cornerPostVertices.has(vA.key) || vA.kind === 'L' || vA.kind === 'T' || vA.kind === 'X' ||
      vA.edges.some((oe) => oe.kind === 'entrance') ||
      (entranceDoorInfo !== null && Math.hypot(e.x1 - entranceDoorInfo.x2, e.y1 - entranceDoorInfo.y2) < 1e-4);
    const hasObsB =
      cornerPostVertices.has(vB.key) || vB.kind === 'L' || vB.kind === 'T' || vB.kind === 'X' ||
      vB.edges.some((oe) => oe.kind === 'entrance') ||
      (entranceDoorInfo !== null && Math.hypot(e.x2 - entranceDoorInfo.x1, e.y2 - entranceDoorInfo.y1) < 1e-4);

    const hasTallPerpOccluding = (v: GraphVertex, inwardStepX: number, inwardStepY: number): boolean => {
      if (e.kind !== 'outer' || isCutaway) return false;
      const wallUv0 = worldToCameraUV(0, 0, 0, 0, angle);
      const wallUvIn = worldToCameraUV(inwardStepX, inwardStepY, 0, 0, angle);
      const wallDirSx = wallUvIn.u - wallUvIn.v - (wallUv0.u - wallUv0.v);
      const perpDirs: CardinalDir[] = e.orientation === 'H' ? ['N', 'S'] : ['W', 'E'];
      for (const dir of perpDirs) {
        const pe = v.dirEdges[dir];
        if (!pe || (pe.kind !== 'divider' && pe.kind !== 'archway')) continue;
        if (getEdgeDividerStyle(pe) !== 'solid' || getEdgeNaturalHeight(pe) < fullH - 0.1) continue;
        const pUv = worldToCameraUV(dir === 'E' ? 1 : dir === 'W' ? -1 : 0, dir === 'S' ? 1 : dir === 'N' ? -1 : 0, 0, 0, angle);
        const perpDepth = pUv.u + pUv.v - (wallUv0.u + wallUv0.v);
        const perpSx = pUv.u - pUv.v - (wallUv0.u - wallUv0.v);
        if (perpDepth > 0.1 && perpSx * wallDirSx > 0.1) return true;
      }
      return false;
    };

    const windows =
      dividerStyle === 'solid'
        ? buildClearedWindowsForWall(
            e.id, e.orientation, e.x1, e.y1, e.x2, e.y2, e.kind, isCutaway, preset, obsCoords, hasObsA, hasObsB,
            hasTallPerpOccluding(vA, e.orientation === 'H' ? 1 : 0, e.orientation === 'H' ? 0 : 1),
            hasTallPerpOccluding(vB, e.orientation === 'H' ? -1 : 0, e.orientation === 'H' ? 0 : -1)
          )
        : [];
    allWindows.push(...windows);

    let headerBeam: Z4HeaderBeam | null = null;
    if (dividerStyle === 'timber_beam') {
      headerBeam = { thickness: COMPOSITE_METRICS.eaveHeaderHeight, slotId: 'umber_timber', roofRibStyle: 'beam' };
      allHeaderBeams.push(headerBeam);
    } else if (
      dividerStyle === 'solid' &&
      !isCutaway &&
      preset.perimeterProfile === 'full' &&
      preset.roofRibStyle !== 'none'
    ) {
      headerBeam = {
        thickness: COMPOSITE_METRICS.eaveHeaderHeight,
        slotId: preset.slots.structuralFrame,
        roofRibStyle: preset.roofRibStyle,
      };
      allHeaderBeams.push(headerBeam);
    }

    const kneeBraces: Z4KneeBrace[] = [];
    const uv = worldToCameraUV((e.x1 + e.x2) * 0.5, (e.y1 + e.y2) * 0.5, cx, cy, angle);

    walls.push({
      id: e.id, orientation: e.orientation, x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
      length, kind: e.kind, dividerStyle, isCutaway, archetypeId: archId, outwardDir: e.outwardDir,
      inwardOffset: 0, thickness: wallT, extOuterA, extOuterB, extInnerA, extInnerB,
      abutsArchA, abutsArchB, fusedCapA: vA.kind !== 'End', fusedCapB: vB.kind !== 'End',
      abutsPostA: cornerPostVertices.has(vA.key), abutsPostB: cornerPostVertices.has(vB.key),
      heightA, heightB, baseHeight, rampAtA, rampAtB,
      wallBodySlot: preset.slots.wallBody,
      wallCapSlot:
        dividerStyle === 'timber_beam'
          ? 'umber_timber'
          : headerBeam
            ? headerBeam.slotId
            : preset.slots.wallCap,
      exteriorDadoSlot: preset.slots.exteriorDado,
      interiorBaseboardSlot: preset.slots.interiorBaseboard,
      structuralFrameSlot: dividerStyle === 'timber_beam' ? 'umber_timber' : preset.slots.structuralFrame,
      windows, headerBeam, kneeBraces, depth: uv.u + uv.v,
      layerOrder: e.kind === 'outer' ? (isCutaway ? 2 : 0) : 1,
    });

    if (!isCutaway && dividerStyle === 'solid') {
      if (e.kind === 'outer' && e.outwardDir) {
        cornerAOs.push({
          id: `ao-base-${e.id}`, kind: 'wall_baseboard', orientation: e.orientation,
          x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, inwardOffset: 0, thickness: wallT,
          spreadDirX: e.outwardDir === 'W' ? 1 : e.outwardDir === 'E' ? -1 : 0,
          spreadDirY: e.outwardDir === 'N' ? 1 : e.outwardDir === 'S' ? -1 : 0,
          depth: uv.u + uv.v,
        });
      } else if (e.kind === 'divider') {
        const nx = e.orientation === 'H' ? 0 : 1;
        const ny = e.orientation === 'H' ? 1 : 0;
        cornerAOs.push(
          {
            id: `ao-base-${e.id}-p`, kind: 'wall_baseboard', orientation: e.orientation,
            x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, inwardOffset: 0, thickness: wallT,
            spreadDirX: nx, spreadDirY: ny, depth: uv.u + uv.v,
          },
          {
            id: `ao-base-${e.id}-n`, kind: 'wall_baseboard', orientation: e.orientation,
            x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, inwardOffset: 0, thickness: wallT,
            spreadDirX: -nx, spreadDirY: -ny, depth: uv.u + uv.v,
          }
        );
      }
    }
  }

  return { walls, allWindows, allKneeBraces };
}
