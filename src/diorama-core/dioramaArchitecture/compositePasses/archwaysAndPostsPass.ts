import { resolveThresholdSaddleSlot } from '../boundarySolver';
import { isFrontCutawayDir, worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset, type MaterialSlotId } from '../../dioramaMaterials/slots';
import type { CameraAngle } from '../../dioramaSpatial/types';
import type {
  Z1FloorInlayBorder,
  Z1ThresholdSaddle,
  Z3ArchwayOpening,
  Z4HeaderBeam,
} from './layerContracts';
import { COMPOSITE_METRICS, WALL_THICKNESS } from './metricsAndRamps';
import type {
  GraphVertex,
  OuterCornerInfo,
  RawGraphEdge,
  Z4CornerPost,
  Z5CornerAO,
} from './structureContracts';
import type { WallGraphResult } from './wallGraphPass';

export interface ArchwaysAndPostsResult {
  cornerPosts: Z4CornerPost[];
  cornerPostVertices: Set<string>;
  archways: Z3ArchwayOpening[];
  thresholdSaddles: Z1ThresholdSaddle[];
  floorInlays: Z1FloorInlayBorder[];
  allHeaderBeams: Z4HeaderBeam[];
  cornerAOs: Z5CornerAO[];
}

export function runArchwaysAndPostsPass(params: {
  cx: number;
  cy: number;
  angle: CameraAngle;
  isDirectBoundary: boolean;
  outerCornerInfo: Map<string, OuterCornerInfo>;
  wallGraph: WallGraphResult;
}): ArchwaysAndPostsResult {
  const { cx, cy, angle, isDirectBoundary, outerCornerInfo, wallGraph } = params;
  const {
    rawGraphEdges,
    graphVertices,
    getEdgePreset,
    isPrimaryPatioEntryEdge,
    getEdgeDividerStyle,
    getEdgeNaturalHeight,
  } = wallGraph;

  const fullH = COMPOSITE_METRICS.wallHeightFull;
  const cutH = COMPOSITE_METRICS.wallHeightCutaway;
  const wallT = WALL_THICKNESS;

  const cornerPosts: Z4CornerPost[] = [];
  const cornerPostVertices = new Set<string>();
  const archways: Z3ArchwayOpening[] = [];
  const thresholdSaddles: Z1ThresholdSaddle[] = [];
  const floorInlays: Z1FloorInlayBorder[] = [];
  const allHeaderBeams: Z4HeaderBeam[] = [];
  const cornerAOs: Z5CornerAO[] = [];

  const pushPost = (id: string, v: GraphVertex, height: number, isCroppedCutaway: boolean, isConcave: boolean) => {
    const postHalf = COMPOSITE_METRICS.pierHalfSize;
    const uv = worldToCameraUV(v.x, v.y, cx, cy, angle);
    cornerPostVertices.add(v.key);
    cornerPosts.push({
      id,
      vx: v.x,
      vy: v.y,
      x0: v.x - postHalf,
      y0: v.y - postHalf,
      x1: v.x + postHalf,
      y1: v.y + postHalf,
      height,
      isCroppedCutaway,
      isConcave,
      slotId: 'umber_timber' as MaterialSlotId,
      plinthBaseSlot: 'cut_stone',
      depth: uv.u + uv.v,
    });
  };

  for (const v of graphVertices.values()) {
    const outerEdges = v.edges.filter((e) => e.kind === 'outer' || e.kind === 'entrance');
    if (outerEdges.length === 0 || v.height <= 0.05) continue;

    const cInfo = outerCornerInfo.get(v.key);
    const outerPresets = outerEdges.map((e) => getEdgePreset(e).preset);
    const allLowStone = outerPresets.every((p) => p.perimeterProfile === 'half');
    const hasGlass = outerPresets.some((p) => p.slots.structuralFrame === 'sage_metal');
    const anyFullOuter = outerEdges.some((e) => getEdgeNaturalHeight(e) >= fullH - 0.01);
    const anyFullDivider = v.edges.some(
      (e) => (e.kind === 'divider' || e.kind === 'archway') && getEdgeNaturalHeight(e) >= fullH - 0.01
    );
    const anyHalfOuter = outerPresets.some((p) => p.perimeterProfile === 'half');
    const hasDroppedFront = outerEdges.some(
      (e) => getEdgeDividerStyle(e) === 'open_slab' || getEdgeDividerStyle(e) === 'cutaway_half'
    );

    if (cInfo?.isConvex && !allLowStone && v.height >= fullH - 0.01) {
      pushPost(`post-${v.key}`, v, fullH, false, false);
    } else if (cInfo?.isConvex && !allLowStone && v.height >= cutH - 0.01) {
      pushPost(`post-cut-${v.key}`, v, cutH, true, false);
    } else if (cInfo?.isConcave && (anyFullOuter || anyFullDivider) && !allLowStone) {
      pushPost(`post-concave-${v.key}`, v, fullH, false, true);
    } else if (!cInfo && anyFullOuter && anyHalfOuter && !allLowStone) {
      pushPost(`post-trans-${v.key}`, v, fullH, false, false);
    } else if (!cInfo && hasDroppedFront && anyFullDivider) {
      const hasTimberBeamDiv = v.edges.some(
        (e: RawGraphEdge) => (e.kind === 'divider' || e.kind === 'archway') && getEdgeDividerStyle(e) === 'timber_beam'
      );
      if (hasTimberBeamDiv && !hasGlass) {
        pushPost(`post-frame-${v.key}`, v, fullH, false, false);
      }
    }
  }

  for (const e of rawGraphEdges) {
    if (e.kind !== 'archway' && e.kind !== 'entrance') continue;

    const isOuter = e.kind === 'entrance';
    const isCutaway = isOuter && isFrontCutawayDir(e.outwardDir, angle);
    const dividerStyle = getEdgeDividerStyle(e);
    const { archetypeId: archId, preset } = getEdgePreset(e);
    const isGlassPortal = e.kind === 'archway' && preset.slots.wallBody === 'tinted_glass';

    const uv = worldToCameraUV((e.x1 + e.x2) * 0.5, (e.y1 + e.y2) * 0.5, cx, cy, angle);

    if (e.isEntranceDoor) {
      thresholdSaddles.push({
        id: `saddle-${e.id}`,
        orientation: e.orientation,
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
        inwardOffset: 0, thickness: wallT,
        slotId: preset.slots.foundationPlinth,
        isEntranceDoor: true, depth: uv.u + uv.v,
      });
    } else if (e.archetypeA && e.archetypeB) {
      const saddleSlot = resolveThresholdSaddleSlot(
        getRoomPreset(e.archetypeA, e.connectorStyleA),
        getRoomPreset(e.archetypeB, e.connectorStyleB)
      );
      if (dividerStyle === 'timber_beam') {
        floorInlays.push({
          id: `inlay-${e.id}`, orientation: e.orientation,
          x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
          width: 0.26, slotId: saddleSlot, depth: uv.u + uv.v,
        });
      } else {
        thresholdSaddles.push({
          id: `saddle-${e.id}`, orientation: e.orientation,
          x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
          inwardOffset: 0, thickness: wallT,
          slotId: saddleSlot, isEntranceDoor: false, depth: uv.u + uv.v,
        });
      }
    }

    if (isOuter && isCutaway) continue;

    const wallHeight =
      dividerStyle === 'low_railing'
        ? COMPOSITE_METRICS.openRailingHeight
        : dividerStyle === 'open_slab'
          ? 0
          : dividerStyle === 'cutaway_half'
            ? cutH
            : fullH;

    if (e.isEntranceDoor && preset.perimeterProfile === 'half') continue;

    let headerBeam: Z4HeaderBeam | null = null;
    if (isOuter && !isCutaway && dividerStyle === 'solid' && preset.roofRibStyle !== 'none') {
      headerBeam = {
        thickness: COMPOSITE_METRICS.headerBeamThickness,
        slotId: preset.slots.structuralFrame,
        roofRibStyle: preset.roofRibStyle,
      };
      allHeaderBeams.push(headerBeam);
    }

    const isClosingDoorArch =
      isDirectBoundary && !isOuter && dividerStyle === 'solid' && isPrimaryPatioEntryEdge(e);

    archways.push({
      id: e.id, orientation: e.orientation,
      x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
      width: Math.max(Math.abs(e.x2 - e.x1), Math.abs(e.y2 - e.y1)),
      archHeight: COMPOSITE_METRICS.archHeight,
      springZ: COMPOSITE_METRICS.archSpringZ,
      wallHeight, kind: isOuter ? 'entrance' : 'archway',
      dividerStyle, isCutaway, isEntranceDoor: e.isEntranceDoor,
      isClosingDoorArch: isClosingDoorArch || undefined,
      isGlassPortal, archetypeId: archId, outwardDir: e.outwardDir,
      inwardOffset: 0, thickness: wallT,
      wallBodySlot: isGlassPortal ? 'tinted_glass' : preset.slots.wallBody,
      wallCapSlot:
        dividerStyle === 'timber_beam'
          ? 'umber_timber'
          : isGlassPortal
            ? 'sage_metal'
            : preset.slots.wallCap,
      interiorBaseboardSlot: preset.slots.interiorBaseboard,
      structuralFrameSlot:
        dividerStyle === 'timber_beam'
          ? 'umber_timber'
          : isGlassPortal
            ? 'sage_metal'
            : preset.slots.structuralFrame,
      headerBeam, depth: uv.u + uv.v,
      layerOrder: isOuter ? (isCutaway ? 2 : 0) : 1,
    });

    if (!isCutaway && dividerStyle === 'solid') {
      cornerAOs.push({
        id: `ao-${e.id}`, kind: 'archway_intrados', orientation: e.orientation,
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
        inwardOffset: 0, thickness: wallT, spreadDirX: 0, spreadDirY: 0, depth: uv.u + uv.v,
      });
    }
  }

  return { cornerPosts, cornerPostVertices, archways, thresholdSaddles, floorInlays, allHeaderBeams, cornerAOs };
}
