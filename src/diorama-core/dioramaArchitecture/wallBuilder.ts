/**
 * Hearth & Roast — Walls, Plinths, Floors, Archways & Closing Door Facade
 * (`src/diorama-core/dioramaArchitecture/wallBuilder.ts`)
 *
 * Delegates to focused single-responsibility builders under `./wallGeometry/`.
 */

export { buildClosingDoor3D } from './wallGeometry/closingDoor';
export {
  buildFloorsAndThresholds3D,
  buildFoundationPlinthAndSteps3D,
} from './wallGeometry/foundationAndFloors';
export { buildArchway3D } from './wallGeometry/portalArchways';
export {
  buildModuleBlankingPlug3D,
  buildStationToeKickAndWallRails3D,
  buildWallBrassSconce3D,
} from './wallGeometry/sconcesAndRails';
export { buildWallSegment3D } from './wallGeometry/wallSegmentCore';
