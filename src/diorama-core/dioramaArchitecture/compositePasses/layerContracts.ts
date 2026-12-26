import type { MaterialSlotId, StructuralRoofStyle } from '../../dioramaMaterials/slots';
import type {
  CardinalDir,
  EdgeOrientation,
  LotArchetypeId,
  TileCell,
} from '../../dioramaSpatial/types';
import type { WallDividerStyle } from './metricsAndRamps';

// ---------------------------------------------------------------------------
// Z0 · Foundation & Closed-Loop Mitered Perimeter Plinth
// ---------------------------------------------------------------------------

export interface Z0GroundShadow {
  lotId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Z0PerimeterVertex {
  x: number;
  y: number;
  /** Outward unit normal of incoming edge */
  nxPrev: number;
  nyPrev: number;
  /** Outward unit normal of outgoing edge */
  nxNext: number;
  nyNext: number;
  /** Miter point at outer wall face (+hw) */
  wallOuterX: number;
  wallOuterY: number;
  /** Miter point at top outer plinth rim (+hw + plinthOverhangExtra) */
  plinthTopX: number;
  plinthTopY: number;
  /** Miter point at bottom outer plinth base (slightly flared) */
  plinthBotX: number;
  plinthBotY: number;
  /** Miter point at outer edge of the 0.55T flush exterior perimeter apron (#2) */
  apronOuterX: number;
  apronOuterY: number;
  isConvex: boolean;
  isConcave: boolean;
}

export interface Z0PlinthSegment {
  id: string;
  /** Centerline start & end in world space */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Exact mitered inner top edge (outer wall face) */
  inA: { x: number; y: number };
  inB: { x: number; y: number };
  /** Exact mitered outer top edge of the 0.55T beveled cut-stone plinth */
  topA: { x: number; y: number };
  topB: { x: number; y: number };
  /** Exact mitered outer bottom edge of the 0.55T beveled cut-stone plinth */
  botA: { x: number; y: number };
  botB: { x: number; y: number };
  /** Exact mitered outer edge of the 0.55T flush exterior perimeter walkway apron (#2) */
  apronA: { x: number; y: number };
  apronB: { x: number; y: number };
  outwardDir: CardinalDir;
  length: number;
  slotId: MaterialSlotId;
  isCameraFront: boolean;
  isEntranceNotch: boolean;
  concaveA: boolean;
  concaveB: boolean;
  convexA: boolean;
  convexB: boolean;
  exposedEndA: boolean;
  exposedEndB: boolean;
  depth: number;
}

export interface Z0PerimeterLoop {
  id: string;
  vertices: Z0PerimeterVertex[];
  segments: Z0PlinthSegment[];
}

export interface Z0EntranceSteps {
  id: string;
  orientation: EdgeOrientation;
  /** Flush doorway cheek coordinates on the half-integer perimeter centerline */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  outwardDir: CardinalDir;
  slotId: MaterialSlotId;
  isCameraFront: boolean;
  depth: number;
}

export type Z0PlinthQueueItem =
  | { kind: 'plinth_seg'; depth: number; segment: Z0PlinthSegment }
  | { kind: 'steps'; depth: number; steps: Z0EntranceSteps };

export interface Z0FoundationLayer {
  groundShadows: Z0GroundShadow[];
  perimeterLoops: Z0PerimeterLoop[];
  plinthQueue: Z0PlinthQueueItem[];
  entranceSteps: Z0EntranceSteps | null;
}

// ---------------------------------------------------------------------------
// Z1 · Floor System
// ---------------------------------------------------------------------------

export interface Z1SubfloorSlab {
  lotId: string;
  archetypeId: LotArchetypeId;
  x: number;
  y: number;
  width: number;
  height: number;
  floorSlot: MaterialSlotId;
}

export interface Z1FloorTile {
  cell: TileCell;
  floorSlot: MaterialSlotId;
  depth: number;
}

export interface Z1FloorSkirt {
  x: number;
  y: number;
  width: number;
  height: number;
  floorSlot: MaterialSlotId;
  lotId: string;
}

export interface Z1ThresholdSaddle {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  inwardOffset: number;
  thickness: number;
  slotId: MaterialSlotId;
  isEntranceDoor: boolean;
  depth: number;
}

export interface Z1FloorInlayBorder {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  slotId: MaterialSlotId;
  depth: number;
}

export interface Z1FloorLayer {
  subfloorSlabs: Z1SubfloorSlab[];
  floorSkirts: Z1FloorSkirt[];
  floorTiles: Z1FloorTile[];
  thresholdSaddles: Z1ThresholdSaddle[];
  floorInlays: Z1FloorInlayBorder[];
}

// ---------------------------------------------------------------------------
// Z2 · Wall Core, Trim & Topological Wall-Cap Graph
// ---------------------------------------------------------------------------

export type CapVertexKind = 'End' | 'Straight' | 'L' | 'T' | 'X';

export interface Z3WindowAperture {
  id: string;
  centerFrac: number;
  centerCoord: number;
  widthTiles: number;
  heightTiles: number;
  sillZ: number;
  frameSlot: MaterialSlotId;
  mullionSlot: MaterialSlotId;
  glassSlot: MaterialSlotId;
}

export interface Z4KneeBrace {
  end: 'A' | 'B';
  spanTiles: number;
  dropTiles: number;
  slotId: MaterialSlotId;
}

export interface Z4HeaderBeam {
  thickness: number;
  slotId: MaterialSlotId;
  roofRibStyle: StructuralRoofStyle;
}

export interface Z2WallSegment {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  kind: 'outer' | 'divider';
  isCutaway: boolean;
  dividerStyle: WallDividerStyle;
  archetypeId: LotArchetypeId;
  outwardDir: CardinalDir | null;
  inwardOffset: number;
  thickness: number;
  extOuterA: number;
  extOuterB: number;
  extInnerA: number;
  extInnerB: number;
  abutsArchA: boolean;
  abutsArchB: boolean;
  fusedCapA: boolean;
  fusedCapB: boolean;
  abutsPostA: boolean;
  abutsPostB: boolean;
  heightA: number;
  heightB: number;
  baseHeight: number;
  rampAtA: 'none' | 'rise_to_full' | 'drop_to_cutaway';
  rampAtB: 'none' | 'rise_to_full' | 'drop_to_cutaway';
  wallBodySlot: MaterialSlotId;
  wallCapSlot: MaterialSlotId;
  exteriorDadoSlot: MaterialSlotId;
  interiorBaseboardSlot: MaterialSlotId;
  structuralFrameSlot: MaterialSlotId;
  windows: Z3WindowAperture[];
  headerBeam: Z4HeaderBeam | null;
  kneeBraces: Z4KneeBrace[];
  depth: number;
  layerOrder: number;
}

export interface Z2CapJunction {
  id: string;
  vx: number;
  vy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vertexKind: CapVertexKind;
  height: number;
  isCutaway: boolean;
  isConcave: boolean;
  isOuter: boolean;
  isOpenFrame: boolean;
  isLowRailingOnly: boolean;
  wallBodySlot: MaterialSlotId;
  wallCapSlot: MaterialSlotId;
  exteriorDadoSlot: MaterialSlotId;
  interiorBaseboardSlot: MaterialSlotId;
  fusedN: boolean;
  fusedE: boolean;
  fusedS: boolean;
  fusedW: boolean;
  sameMatN: boolean;
  sameMatE: boolean;
  sameMatS: boolean;
  sameMatW: boolean;
  depth: number;
}

export interface Z2CapRibbon {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  trimStart: number;
  trimEnd: number;
  thickness: number;
  heightA: number;
  heightB: number;
  baseHeight: number;
  isCutaway: boolean;
  rampAtA: 'none' | 'rise_to_full' | 'drop_to_cutaway';
  rampAtB: 'none' | 'rise_to_full' | 'drop_to_cutaway';
  wallCapSlot: MaterialSlotId;
  isTimberTop: boolean;
  isArchwayCap: boolean;
  isOuter: boolean;
  outwardDir: CardinalDir | null;
  fusedA: boolean;
  fusedB: boolean;
  sameMatA: boolean;
  sameMatB: boolean;
  passBucket: 'rear_low' | 'unified';
  depth: number;
}

export interface Z2TopologicalCapGraph {
  vertices: Map<string, { x: number; y: number; height: number; kind: CapVertexKind }>;
  junctions: Z2CapJunction[];
  ribbons: Z2CapRibbon[];
}

export interface Z3ArchwayOpening {
  id: string;
  orientation: EdgeOrientation;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  archHeight: number;
  springZ: number;
  wallHeight: number;
  kind: 'archway' | 'entrance';
  isCutaway: boolean;
  isEntranceDoor: boolean;
  isClosingDoorArch?: boolean;
  isGlassPortal: boolean;
  dividerStyle: WallDividerStyle;
  archetypeId: LotArchetypeId;
  outwardDir: CardinalDir | null;
  inwardOffset: number;
  thickness: number;
  wallBodySlot: MaterialSlotId;
  wallCapSlot: MaterialSlotId;
  interiorBaseboardSlot: MaterialSlotId;
  structuralFrameSlot: MaterialSlotId;
  headerBeam: Z4HeaderBeam | null;
  depth: number;
  layerOrder: number;
}
