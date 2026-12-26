import type { CameraAngle, SolvedWorldGeometry } from '../dioramaSpatial/types';
import { runArchwaysAndPostsPass } from './compositePasses/archwaysAndPostsPass';
import { runBarrelVaultsAndPostsCleanupPass } from './compositePasses/barrelVaultsPass';
import { runCapGraphPass } from './compositePasses/capGraphPass';
import { runFootprintAndFloorsPass } from './compositePasses/footprintAndFloorsPass';
import { runSolidQueuePass } from './compositePasses/solidQueuePass';
import type { CompiledCompositeScene } from './compositePasses/structureContracts';
import { runWallGraphPass } from './compositePasses/wallGraphPass';
import { runWallSegmentsPass } from './compositePasses/wallSegmentsPass';

export {
  CANONICAL_WALL_HALF_T,
  CANONICAL_WALL_THICKNESS,
  classifyVertexCorner,
  COMPOSITE_METRICS,
  HALF_WALL_THICKNESS,
  sampleSCurveRampZ,
  sampleWallSegmentZ,
  WALL_THICKNESS,
  type WallDividerStyle,
} from './compositePasses/metricsAndRamps';

export type {
  CapVertexKind,
  Z0EntranceSteps,
  Z0FoundationLayer,
  Z0GroundShadow,
  Z0PerimeterLoop,
  Z0PerimeterVertex,
  Z0PlinthQueueItem,
  Z0PlinthSegment,
  Z1FloorInlayBorder,
  Z1FloorLayer,
  Z1FloorSkirt,
  Z1FloorTile,
  Z1SubfloorSlab,
  Z1ThresholdSaddle,
  Z2CapJunction,
  Z2CapRibbon,
  Z2TopologicalCapGraph,
  Z2WallSegment,
  Z3ArchwayOpening,
  Z3WindowAperture,
  Z4HeaderBeam,
  Z4KneeBrace,
} from './compositePasses/layerContracts';

export type {
  CompiledCompositeScene,
  CompiledSolidArchway,
  CompiledSolidItem,
  CompiledSolidJunction,
  CompiledSolidWall,
  CompiledStructureItem,
  SolidJunctionSideInfo,
  Z4BarrelVaultRib,
  Z4CornerPost,
  Z5CornerAO,
} from './compositePasses/structureContracts';

/**
 * Main pure deterministic topological multi-pass compiler (Z0 through Z5).
 * Orchestrates focused single-responsibility passes under `./compositePasses/`.
 */
export function compileCompositeScene(
  geometry: SolvedWorldGeometry,
  angle: CameraAngle
): CompiledCompositeScene {
  const cx = geometry.bounds.centerX;
  const cy = geometry.bounds.centerY;

  const base = runFootprintAndFloorsPass(geometry, angle);
  const wallGraph = runWallGraphPass({
    unitWallEdges: base.unitWallEdges,
    internalArchSpecs: base.internalArchSpecs,
    entranceDoorInfo: base.entranceDoorInfo,
    isDirectBoundary: base.isDirectBoundary,
    angle,
  });
  const ap = runArchwaysAndPostsPass({
    cx,
    cy,
    angle,
    isDirectBoundary: base.isDirectBoundary,
    outerCornerInfo: base.outerCornerInfo,
    wallGraph,
  });
  const segs = runWallSegmentsPass({
    cx,
    cy,
    angle,
    entranceDoorInfo: base.entranceDoorInfo,
    outerCornerInfo: base.outerCornerInfo,
    cornerPostVertices: ap.cornerPostVertices,
    wallGraph,
    allHeaderBeams: ap.allHeaderBeams,
    floorInlays: ap.floorInlays,
    cornerAOs: ap.cornerAOs,
  });
  const caps = runCapGraphPass({
    cx,
    cy,
    angle,
    walls: segs.walls,
    archways: ap.archways,
    outerCornerInfo: base.outerCornerInfo,
    wallGraph,
  });
  const barrelVaults = runBarrelVaultsAndPostsCleanupPass({
    geometry,
    angle,
    cx,
    cy,
    isDirectBoundary: base.isDirectBoundary,
    shiftedCells: base.shiftedCells,
    walls: segs.walls,
    archways: ap.archways,
    cornerPosts: ap.cornerPosts,
    cornerPostVertices: ap.cornerPostVertices,
  });
  const { structureQueue, solidQueue } = runSolidQueuePass({
    cx,
    cy,
    angle,
    shiftedCells: base.shiftedCells,
    graphVertices: wallGraph.graphVertices,
    walls: segs.walls,
    archways: ap.archways,
    cornerPosts: ap.cornerPosts,
    capJunctions: caps.capJunctions,
    capRibbons: caps.capRibbons,
    junctionSlotByKey: caps.junctionSlotByKey,
    wallById: caps.wallById,
    archById: caps.archById,
  });

  return {
    geometry,
    angle,
    z0: {
      groundShadows: base.groundShadows,
      perimeterLoops: base.perimeterLoops,
      plinthQueue: base.plinthQueue,
      entranceSteps: base.entranceSteps,
    },
    z1: {
      subfloorSlabs: base.subfloorSlabs,
      floorSkirts: base.floorSkirts,
      floorTiles: base.floorTiles,
      thresholdSaddles: ap.thresholdSaddles,
      floorInlays: ap.floorInlays,
    },
    z2: {
      walls: segs.walls,
      capJunctions: caps.capJunctions,
      capGraph: caps.capGraph,
    },
    z3: {
      archways: ap.archways,
      windows: segs.allWindows,
    },
    z4: {
      cornerPosts: ap.cornerPosts,
      headerBeams: ap.allHeaderBeams,
      kneeBraces: segs.allKneeBraces,
      barrelVaults,
    },
    z5: {
      cornerAOs: ap.cornerAOs,
    },
    structureQueue,
    solidQueue,
  };
}
