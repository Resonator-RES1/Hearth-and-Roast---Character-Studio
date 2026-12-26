import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import type {
  CameraAngle,
  CardinalDir,
  ConnectorStyle,
  EdgeOrientation,
  LotArchetypeId,
  SolvedWorldGeometry,
} from '../../dioramaSpatial/types';
import type {
  CapVertexKind,
  Z0FoundationLayer,
  Z1FloorLayer,
  Z2CapJunction,
  Z2CapRibbon,
  Z2TopologicalCapGraph,
  Z2WallSegment,
  Z3ArchwayOpening,
  Z3WindowAperture,
  Z4HeaderBeam,
  Z4KneeBrace,
} from './layerContracts';

// ---------------------------------------------------------------------------
// Z4 · Primary Structural Framing (Outer Perimeter Only)
// ---------------------------------------------------------------------------

export interface Z4CornerPost {
  id: string;
  vx: number;
  vy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  height: number;
  isCroppedCutaway: boolean;
  isConcave: boolean;
  slotId: MaterialSlotId;
  plinthBaseSlot: MaterialSlotId;
  depth: number;
}

export interface Z4BarrelVaultRib {
  id: string;
  lotId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  clipMinX: number;
  clipMaxX: number;
  clipMinY: number;
  clipMaxY: number;
  archAxis: 'X' | 'Y';
  eaveSide: CardinalDir;
  eaveIsOuter: boolean;
  insetN: number;
  insetE: number;
  insetS: number;
  insetW: number;
  bulkheadSides: Record<CardinalDir, boolean>;
  mergedSides: Record<CardinalDir, boolean>;
  glassPortalSides: Record<CardinalDir, boolean>;
  cutawayEnabled?: boolean;
  eaveZ: number;
  apexZ: number;
  frameSlot: MaterialSlotId;
  glassSlot: MaterialSlotId;
  depth: number;
}

// ---------------------------------------------------------------------------
// Z5 · Micro-Occlusion (Corner AO & Archway Intrados AO)
// ---------------------------------------------------------------------------

export interface Z5CornerAO {
  id: string;
  kind: 'wall_baseboard' | 'archway_intrados';
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  inwardOffset: number;
  thickness: number;
  spreadDirX: number;
  spreadDirY: number;
  depth: number;
}

// ---------------------------------------------------------------------------
// Unified Depth-Sorted Structural Queue & Compiled Scene Contract
// ---------------------------------------------------------------------------

export interface SolidJunctionSideInfo {
  hasWall: boolean;
  wallHeight: number;
  wallBodySlot: MaterialSlotId | null;
  wallCapSlot: MaterialSlotId | null;
  isExteriorFace: boolean;
  coplanarNeg: boolean;
  coplanarPos: boolean;
  hasHeaderBeam: boolean;
  headerSlot: MaterialSlotId | null;
}

export interface CompiledSolidJunction {
  kind: 'solid_junction';
  id: string;
  vx: number;
  vy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  junction: Z2CapJunction | null;
  post: Z4CornerPost | null;
  sides: Record<CardinalDir, SolidJunctionSideInfo>;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  depth: number;
  layerOrder: number;
}

export interface CompiledSolidWall {
  kind: 'solid_wall';
  id: string;
  wall: Z2WallSegment;
  ribbon: Z2CapRibbon;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  depth: number;
  layerOrder: number;
}

export interface CompiledSolidArchway {
  kind: 'solid_archway';
  id: string;
  archway: Z3ArchwayOpening;
  ribbon: Z2CapRibbon | null;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  depth: number;
  layerOrder: number;
}

export type CompiledSolidItem =
  | CompiledSolidJunction
  | CompiledSolidWall
  | CompiledSolidArchway;

export type CompiledStructureItem =
  | { kind: 'z2_wall'; depth: number; layerOrder: number; wall: Z2WallSegment }
  | { kind: 'z3_archway'; depth: number; layerOrder: number; archway: Z3ArchwayOpening }
  | { kind: 'z4_corner_post'; depth: number; layerOrder: number; post: Z4CornerPost };

export interface CompiledCompositeScene {
  geometry: SolvedWorldGeometry;
  angle: CameraAngle;
  z0: Z0FoundationLayer;
  z1: Z1FloorLayer;
  z2: {
    walls: Z2WallSegment[];
    capJunctions: Z2CapJunction[];
    capGraph: Z2TopologicalCapGraph;
  };
  z3: {
    archways: Z3ArchwayOpening[];
    windows: Z3WindowAperture[];
  };
  z4: {
    cornerPosts: Z4CornerPost[];
    headerBeams: Z4HeaderBeam[];
    kneeBraces: Z4KneeBrace[];
    barrelVaults: Z4BarrelVaultRib[];
  };
  z5: {
    cornerAOs: Z5CornerAO[];
  };
  /** Legacy vertical body queue retained for backward contract compatibility */
  structureQueue: CompiledStructureItem[];
  /** Exact 2.5D disjoint-prism topological painter's queue (walls, archways, junctions + caps atomically) */
  solidQueue: CompiledSolidItem[];
}

// ---------------------------------------------------------------------------
// Internal Multi-Pass Compiler Contracts
// ---------------------------------------------------------------------------

export interface ShiftedCell {
  ix: number;
  iy: number;
  lotId: string;
  archetypeId: LotArchetypeId;
  connectorStyle?: ConnectorStyle;
}

export interface RawGraphEdge {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'outer' | 'divider' | 'archway' | 'entrance';
  outwardDir: CardinalDir | null;
  archetypeA: LotArchetypeId | null;
  connectorStyleA?: ConnectorStyle;
  archetypeB: LotArchetypeId | null;
  connectorStyleB?: ConnectorStyle;
  lotAId: string | null;
  lotBId: string | null;
  isEntranceDoor: boolean;
}

export interface DirectedPerimStep {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dx: number;
  dy: number;
  nx: number;
  ny: number;
  outwardDir: CardinalDir;
  archetypeId: LotArchetypeId;
  connectorStyle?: ConnectorStyle;
  lotId: string;
}

export interface UnitBoundaryEdge {
  orientation: EdgeOrientation;
  lineCoord: number;
  s0: number;
  s1: number;
  kind: 'outer' | 'divider';
  outwardDir: CardinalDir | null;
  archetypeA: LotArchetypeId | null;
  connectorStyleA?: ConnectorStyle;
  archetypeB: LotArchetypeId | null;
  connectorStyleB?: ConnectorStyle;
  lotAId: string | null;
  lotBId: string | null;
}

export interface EntranceDoorInfo {
  id: string;
  orientation: EdgeOrientation;
  outwardDir: CardinalDir;
  lineCoord: number;
  spanStart: number;
  spanEnd: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  archetypeId: LotArchetypeId;
  connectorStyle?: ConnectorStyle;
}

export interface ArchSpanSpec {
  id: string;
  orientation: EdgeOrientation;
  lineCoord: number;
  spanStart: number;
  spanEnd: number;
  archetypeA: LotArchetypeId | null;
  connectorStyleA?: ConnectorStyle;
  archetypeB: LotArchetypeId | null;
  connectorStyleB?: ConnectorStyle;
  lotAId: string | null;
  lotBId: string | null;
}

export interface OuterCornerInfo {
  isConvex: boolean;
  isConcave: boolean;
  nxPrev: number;
  nyPrev: number;
  nxNext: number;
  nyNext: number;
}

export interface GraphVertex {
  key: string;
  x: number;
  y: number;
  edges: RawGraphEdge[];
  dirEdges: Partial<Record<CardinalDir, RawGraphEdge>>;
  height: number;
  kind: CapVertexKind;
}
