/**
 * Hearth & Roast — Pure Simulation Unified Prop & 0.5T Wall Sub-Grid Contracts
 *
 * Strictly pure TypeScript (zero React, zero DOM, zero PixiJS/@pixi/3d).
 * Defines the 5 mount domains, canonical tile-edge keying, 0.5T × 0.5T wall
 * height bands, render modes, surface slot contracts, and placed/stashed prop records.
 */

import type { RoomArchetype } from '../dioramaRooms/roomZone';
import type { GridCoord, CardinalDir } from '../../dioramaSpatial/types';
import type { SmartPropArchetypeId } from '../dioramaSimTypes';
import type {
  StudioArtStyleId,
  StyleOverridePatch,
} from '../../dioramaStyles/stylePresets';

/** Five unified spatial mount domains */
export type MountDomain =
  | 'FLOOR_CELL'
  | 'FLOOR_DECAL'
  | 'WALL_CELL'
  | 'SURFACE_SLOT'
  | 'BEAM_OR_RIB';

export const ALL_MOUNT_DOMAINS: readonly MountDomain[] = [
  'FLOOR_CELL',
  'FLOOR_DECAL',
  'WALL_CELL',
  'SURFACE_SLOT',
  'BEAM_OR_RIB',
] as const;

export const MOUNT_DOMAIN_LABELS: Record<MountDomain, string> = {
  FLOOR_CELL: 'Floor',
  FLOOR_DECAL: 'Floor Decal',
  WALL_CELL: 'Wall',
  SURFACE_SLOT: 'Surface',
  BEAM_OR_RIB: 'Beam / Rib',
};

/** Rendering dispatch strategy for 3D diorama props & animated cards */
export type RenderMode = 'mesh_3d' | 'card_animated' | 'hybrid_rig';

/** Wind sway microclimate zones (matching Pass D Blueprint 3 multipliers) */
export type WindZoneId = 'indoor' | 'glasshouse' | 'patio';

export const WIND_ZONE_MULTIPLIERS: Record<WindZoneId, number> = {
  indoor: 0.35,
  glasshouse: 0.65,
  patio: 1.0,
};

/**
 * 0.5T vertical height bands across a 4.0T interior/exterior wall (8 rows total, v = 0..7).
 * Row 0 (BASEBOARD) and Row 7 (WALL_PLATE) are permanently reserved by architecture.
 */
export enum WallBandId {
  BASEBOARD = 0, // 0.0T – 0.5T (reserved terracotta baseboard)
  LOW_CLEAR = 1, // 0.5T – 1.0T (wainscot / low clearance)
  RAIL_HOOKS = 2, // 1.0T – 1.5T (mug rails, hooks, backsplash)
  ART_MENU_LOW = 3, // 1.5T – 2.0T (lower eye-level menu/art)
  ART_MENU_HIGH = 4, // 2.0T – 2.5T (upper eye-level menu/art)
  SHELF_SCONCE = 5, // 2.5T – 3.0T (floating oak jar shelves & brass sconces)
  HANGING_HIGH = 6, // 3.0T – 3.5T (hanging ferns & trailing pothos)
  WALL_PLATE = 7, // 3.5T – 4.0T (reserved timber wall-plate)
}

export const WALL_SUBGRID_ROWS = 8;
export const WALL_SUBGRID_COLS_PER_TILE = 2; // 0.5T horizontal pitch
export const WALL_SUBGRID_CELL_T = 0.5;

/**
 * Canonical tile-edge key invariant across freeform room merges/splits:
 * - `axis: 'N'`: Horizontal boundary along the North edge of tile `(x, y)` (`wy = y`, `wx ∈ [x, x+1]`).
 *     - `side: 'A'` faces South into tile `(x, y)` (normal `(0, +1)`).
 *     - `side: 'B'` faces North into tile `(x, y-1)` (normal `(0, -1)`).
 * - `axis: 'W'`: Vertical boundary along the West edge of tile `(x, y)` (`wx = x`, `wy ∈ [y, y+1]`).
 *     - `side: 'A'` faces East into tile `(x, y)` (normal `(+1, 0)`).
 *     - `side: 'B'` faces West into tile `(x-1, y)` (normal `(-1, 0)`).
 */
export interface CanonicalWallEdge {
  x: number;
  y: number;
  axis: 'N' | 'W';
  side: 'A' | 'B';
}

export interface WallSubGridAnchor {
  edge: CanonicalWallEdge;
  /** Horizontal 0.5T sub-cell index within the anchor tile (`0` or `1`) */
  u: 0 | 1;
  /** Vertical 0.5T sub-cell row (`0..7`, bottom-most cell of the prop footprint) */
  v: number;
}

export interface SurfaceSlotDefinition {
  slotId: string;
  /** Local horizontal offset from parent prop center in world tiles */
  localX: number;
  /** Local horizontal offset from parent prop center in world tiles */
  localY: number;
  /** Elevation above Z1 floor in world tiles */
  elevationZ: number;
  /** Optional whitelist of decor catalog IDs or tags permitted in this slot */
  acceptedTags?: readonly string[];
}

export type DecorPropId =
  // FLOOR_CELL
  | 'burlap_sacks'
  | 'terracotta_planter'
  | 'potted_fiddle_leaf'
  | 'a_frame_sign'
  | 'outdoor_shrub'
  | 'courtyard_olive_tree'
  | 'bistro_chair_cushion'
  // FLOOR_DECAL
  | 'woven_lounge_rug'
  | 'entry_welcome_mat'
  // WALL_CELL
  | 'menu_chalkboard'
  | 'floating_oak_shelf'
  | 'brass_mug_rail'
  | 'botanical_frame_art'
  | 'hanging_wall_fern'
  | 'trailing_pothos'
  | 'cafe_wall_clock'
  // SURFACE_SLOT
  | 'artisan_espresso_unit'
  | 'copper_pourover_set'
  | 'ceramic_jar_trio'
  | 'tabletop_candle'
  | 'sleeping_ginger_cat'
  | 'counter_pastry_cloche'
  // BEAM_OR_RIB
  | 'glasshouse_hanging_basket'
  | 'glasshouse_string_lights';

export type PropSwatchRef =
  | 'prop_brass'
  | 'prop_copper'
  | 'prop_burlap'
  | 'prop_chalkboard'
  | 'prop_ceramic'
  | 'prop_terracotta_pot'
  | 'prop_rug'
  | 'prop_foliage_card'
  | 'oak_top'
  | 'oak_dark'
  | 'cream_panel'
  | 'sage_fabric'
  | 'terracotta_felt'
  | 'prop_glass'
  | 'highlight_amber';

export interface DecorPropCatalogEntry {
  id: DecorPropId;
  name: string;
  shortLabel: string;
  description: string;
  mountDomain: MountDomain;
  renderMode: RenderMode;
  cost: number;
  /** Floor footprint in world tiles (for FLOOR_CELL / FLOOR_DECAL / BEAM_OR_RIB) */
  footprint: { width: number; height: number };
  /** Whether a floor prop blocks barista/patron walkability */
  blocksWalk: boolean;
  /** Wall footprint in 0.5T × 0.5T sub-cells (only for WALL_CELL) */
  wallSizeCells?: { cols: number; rows: number };
  /** Permitted vertical bands for the prop's occupied wall rows */
  allowedWallBands?: readonly WallBandId[];
  /** Soft downward foliage drape clearance in 0.5T cells below the anchor row */
  overhangDownCells?: number;
  /** Outward offset from wall face in tiles (`0.03T` boards, `0.05T` brackets, `0.10T` foliage) */
  wallOffsetT?: number;
  /** Relative wind-sway multiplier (overridden/scaled by room WindZoneId) */
  windSwayScale?: number;
  /** Permitted room archetypes (omitted = any built room; includes `'exterior'` for sidewalk/courtyard) */
  allowedRooms?: readonly (RoomArchetype | 'exterior')[];
  /** Surface slot tag emitted by this prop when placed in a SURFACE_SLOT */
  surfaceTag?: string;
  /** Surface slots hosted BY this prop (e.g. rug hosting sleeping cat, oak shelf hosting ceramic jars) */
  surfaceSlots?: readonly SurfaceSlotDefinition[];
  /** Primary Pack 05A / Pack 02 material swatch bindings */
  materials: readonly PropSwatchRef[];
  /** Optional glow emission at Dusk/Night (e.g., candle, string lights) */
  emissiveAtNight?: boolean;
  /** Animation channel driven by `propAnimator.ts` */
  animationKind?: 'none' | 'foliage_sway' | 'steam' | 'candle_flicker' | 'clock' | 'cat_breathe';
  /** Default or per-archetype Studio Art Style preset override (e.g. blocky_toy_diorama for foliage) */
  styleId?: StudioArtStyleId;
  /** Optional per-archetype style patch overrides */
  styleOverride?: StyleOverridePatch;
}

export type PropStashReason =
  | 'WALL_DISSOLVED'
  | 'WALL_OPENING_BLOCKED'
  | 'FLOOR_REMOVED'
  | 'BEAM_REMOVED'
  | 'PARENT_STASHED'
  | 'ROOM_ARCHETYPE_INVALID'
  | 'MANUAL_STASH';

export interface PlacedDecorProp {
  instanceId: string;
  catalogId: DecorPropId;
  mountDomain: MountDomain;
  /** World tile anchor (for FLOOR_CELL, FLOOR_DECAL, BEAM_OR_RIB, or derived for WALL_CELL/SURFACE_SLOT) */
  tileX: number;
  tileY: number;
  /** Quarter-turn orientation (0, 90, 180, 270) */
  rotation: 0 | 90 | 180 | 270;
  /** Required when `mountDomain === 'WALL_CELL'` */
  wallAnchor?: WallSubGridAnchor;
  /** Required when `mountDomain === 'SURFACE_SLOT'` */
  surfaceAnchor?: {
    parentInstanceId: string;
    parentKind: 'smart_prop' | 'decor_prop';
    slotId: string;
  };
  /** Optional beam/rib anchor height override (world Z tiles) */
  beamHeightZ?: number;
  /** Optional custom span in tiles for linear beam props like string lights */
  spanTiles?: number;
  /** Optional per-instance Studio Art Style override ID */
  styleId?: StudioArtStyleId;
  /** Optional per-instance Studio Art Style field overrides */
  styleOverride?: StyleOverridePatch;
}

export interface StashedDecorProp {
  instanceId: string;
  catalogId: DecorPropId;
  mountDomain: MountDomain;
  stashReason: PropStashReason;
  reasonDetail: string;
}

/** Architectural wall descriptor shared between pure-sim wall occupancy and renderer culling */
export interface CanonicalWallSegmentDescriptor {
  edge: CanonicalWallEdge;
  /** Whether the wall segment is solid plaster / wood that supports wall-mounted props */
  supportsWallProps: boolean;
  /** Architectural openings / fixtures pre-reserved on this edge */
  openings: readonly WallArchitecturalReserve[];
  /** Room archetype on the facing side of this edge */
  facingRoomArchetype: RoomArchetype | null;
}

export interface WallArchitecturalReserve {
  kind: 'baseboard' | 'wall_plate' | 'window' | 'archway' | 'sconce';
  /** Horizontal 0.5T columns within this tile edge (`0` and/or `1`) */
  uStart: 0 | 1;
  uSpan: 1 | 2;
  /** Vertical 0.5T rows (`0..7`) */
  vStart: number;
  vSpan: number;
}

export type WallGridCellStatus =
  | 'empty'
  | 'reserved_baseboard'
  | 'reserved_wall_plate'
  | 'reserved_window'
  | 'reserved_archway'
  | 'reserved_sconce'
  | 'occupied_prop'
  | 'overhang_soft';

export interface DecorPlacementValidationResult {
  valid: boolean;
  reason?:
    | 'OUT_OF_BOUNDS'
    | 'NO_WALL_SURFACE'
    | 'WALL_BAND_DISALLOWED'
    | 'WALL_CELL_OCCUPIED'
    | 'WALL_OVERHANG_BLOCKED'
    | 'FLOOR_OCCUPIED'
    | 'ROOM_ARCHETYPE_DISALLOWED'
    | 'SURFACE_SLOT_UNAVAILABLE'
    | 'BEAM_UNAVAILABLE';
  tooltip: string;
  /** Highlighted 0.5T wall cells (for WALL_CELL preview) */
  wallCells?: Array<{ edge: CanonicalWallEdge; u: 0 | 1; v: number; blocked: boolean }>;
  /** Soft downward overhang 0.5T cells (teal dashed preview) */
  overhangCells?: Array<{ edge: CanonicalWallEdge; u: 0 | 1; v: number; blocked: boolean }>;
}

/** Helper to serialize a canonical tile edge deterministically */
export function canonicalEdgeKey(edge: CanonicalWallEdge): string {
  return `${Math.round(edge.x)},${Math.round(edge.y)}:${edge.axis}:${edge.side}`;
}

/** Helper to serialize the physical wall line (ignoring which side A/B) */
export function physicalEdgeKey(x: number, y: number, axis: 'N' | 'W'): string {
  return `${Math.round(x)},${Math.round(y)}:${axis}`;
}

/** Outward world-space normal vector for a canonical wall edge side */
export function canonicalEdgeNormal(edge: CanonicalWallEdge): { nx: number; ny: number; dir: CardinalDir } {
  if (edge.axis === 'N') {
    return edge.side === 'A'
      ? { nx: 0, ny: 1, dir: 'S' }
      : { nx: 0, ny: -1, dir: 'N' };
  }
  return edge.side === 'A'
    ? { nx: 1, ny: 0, dir: 'E' }
    : { nx: -1, ny: 0, dir: 'W' };
}

/** World-space tile coordinates immediately in front of a canonical wall face */
export function canonicalEdgeFacingTile(edge: CanonicalWallEdge): GridCoord {
  if (edge.axis === 'N') {
    return edge.side === 'A'
      ? { x: edge.x, y: edge.y }
      : { x: edge.x, y: edge.y - 1 };
  }
  return edge.side === 'A'
    ? { x: edge.x, y: edge.y }
    : { x: edge.x - 1, y: edge.y };
}

/** Step horizontally along the same wall plane by `deltaSubCells` (0.5T units) */
export function stepWallSubCell(
  anchor: WallSubGridAnchor,
  deltaU: number,
  deltaV: number
): WallSubGridAnchor {
  const rawU = anchor.u + deltaU;
  const tileDelta = Math.floor(rawU / WALL_SUBGRID_COLS_PER_TILE);
  const nextU = (((rawU % WALL_SUBGRID_COLS_PER_TILE) + WALL_SUBGRID_COLS_PER_TILE) %
    WALL_SUBGRID_COLS_PER_TILE) as 0 | 1;

  return {
    edge: {
      x: anchor.edge.axis === 'N' ? anchor.edge.x + tileDelta : anchor.edge.x,
      y: anchor.edge.axis === 'W' ? anchor.edge.y + tileDelta : anchor.edge.y,
      axis: anchor.edge.axis,
      side: anchor.edge.side,
    },
    u: nextU,
    v: anchor.v + deltaV,
  };
}

/** Resolve microclimate wind multiplier for a given room archetype */
export function resolveWindZoneForRoom(archetype: RoomArchetype | 'exterior' | null): WindZoneId {
  if (archetype === 'glasshouse') return 'glasshouse';
  if (archetype === 'patio' || archetype === 'exterior' || archetype === null) return 'patio';
  return 'indoor';
}

/** Functional SmartProp archetypes that expose counter/table surface slots */
export const SMART_PROP_SURFACE_SLOTS: Partial<
  Record<SmartPropArchetypeId, readonly SurfaceSlotDefinition[]>
> = {
  coffee_block: [
    { slotId: 'counter_center', localX: 0, localY: 0, elevationZ: 0.96, acceptedTags: ['brew', 'decor', 'light'] },
  ],
  pour_over_bar: [
    { slotId: 'counter_center', localX: 0, localY: 0, elevationZ: 0.96, acceptedTags: ['brew', 'decor', 'light'] },
  ],
  pastry_display: [
    { slotId: 'counter_center', localX: 0, localY: 0, elevationZ: 0.96, acceptedTags: ['pastry', 'decor'] },
  ],
  work_counter: [
    { slotId: 'counter_center', localX: 0, localY: 0, elevationZ: 0.96, acceptedTags: ['brew', 'jar', 'decor', 'light'] },
  ],
  service_counter: [
    { slotId: 'counter_center', localX: 0, localY: 0, elevationZ: 0.96, acceptedTags: ['decor', 'light', 'pastry'] },
  ],
  lounge_seat: [
    { slotId: 'table_center', localX: 0, localY: 0.54, elevationZ: 0.58, acceptedTags: ['light', 'decor', 'cat'] },
  ],
};
