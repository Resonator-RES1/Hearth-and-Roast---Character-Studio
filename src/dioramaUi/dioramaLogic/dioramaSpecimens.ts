/**
 * Hearth & Roast — Pure Headless Diorama Specimen Logic
 *
 * Zero React, DOM, or PixiJS rendering calls. Compiles architectural room
 * specimens, unified SmartProp + DecorProp catalogs, adaptive mount-domain
 * pedestals, and Day/Night lighting keyframes directly from `src/diorama-core/`.
 */

import {
  buildCafe3DMeshBatches,
  compileCompositeScene,
  dioramaArchitecture,
  dioramaGrid,
  dioramaMaterials,
  dioramaPlacement,
  dioramaProps,
  dioramaStyles,
  type CompiledCompositeScene,
  type PropMaterialId,
} from '../../diorama-core';
import type { Compiled3DWorldMeshes } from '../../diorama-core/dioramaArchitecture';
import type {
  MaterialSlotId,
  TexturePackConfig,
} from '../../diorama-core/dioramaMaterials';
import type {
  CanonicalWallSegmentDescriptor,
  DecorPropId,
  MountDomain,
  PlacedDecorProp,
  RenderMode,
  WallBandId,
  WindZoneId,
} from '../../diorama-core/dioramaSim/dioramaPlacement';
import type {
  SmartProp,
  SmartPropArchetypeId,
} from '../../diorama-core/dioramaSim/dioramaSimTypes';
import type {
  CameraAngle,
  ConnectorStyle,
  GridCoord,
  LotArchetypeId,
  LotRotation,
  PlacedLot,
  SolvedWorldGeometry,
} from '../../diorama-core/dioramaSpatial/types';
import type { VisibleWallFaceInfo } from '../../diorama-core/dioramaProps/wallPropCuller';
import type { EvaluatedLightingRig } from './dioramaShaderSystem';
import {
  serializeBlueprintComposite,
  type BlueprintMaterialSlot,
} from '../dioramaBlueprint/materialSlot';

// ============================================================================
// 1. Lighting Phase Keyframes (Dawn -> Midday -> Golden Hour -> Night)
// ============================================================================

export type LightingPhaseName = 'Dawn' | 'Midday' | 'Golden Hour' | 'Night';

export interface DioramaLightingState {
  phase01: number;
  phaseName: LightingPhaseName;
  sunColorHex: number;
  sunIntensity: number;
  sunPosition: { x: number; y: number; z: number };
  rimColorHex: number;
  rimIntensity: number;
  ambientColorHex: number;
  ambientIntensity: number;
  envSkyColorHex: number;
  envGroundColorHex: number;
  envIntensity: number;
  /** 0.0 during day -> 1.0 at night (drives emissive sconces, candles, and string lights) */
  nightWarmth: number;
}

interface LightingKeyframe {
  t: number;
  name: LightingPhaseName;
  sunColor: [number, number, number];
  sunIntensity: number;
  sunPos: [number, number, number];
  rimColor: [number, number, number];
  rimIntensity: number;
  ambientColor: [number, number, number];
  ambientIntensity: number;
  envSky: [number, number, number];
  envGround: [number, number, number];
  envIntensity: number;
  nightWarmth: number;
}

const LIGHTING_KEYFRAMES: readonly LightingKeyframe[] = [
  {
    t: 0.0,
    name: 'Dawn',
    sunColor: [255, 212, 174],
    sunIntensity: 2.25,
    sunPos: [8.5, 8.2, 8.5],
    rimColor: [148, 198, 218],
    rimIntensity: 1.05,
    ambientColor: [248, 224, 200],
    ambientIntensity: 1.45,
    envSky: [198, 212, 222],
    envGround: [48, 58, 60],
    envIntensity: 0.8,
    nightWarmth: 0.35,
  },
  {
    t: 0.35,
    name: 'Midday',
    sunColor: [255, 248, 232],
    sunIntensity: 2.75,
    sunPos: [7.0, 12.5, 8.5],
    rimColor: [165, 222, 212],
    rimIntensity: 1.15,
    ambientColor: [255, 246, 234],
    ambientIntensity: 1.65,
    envSky: [228, 240, 234],
    envGround: [58, 70, 66],
    envIntensity: 0.92,
    nightWarmth: 0.0,
  },
  {
    t: 0.68,
    name: 'Golden Hour',
    sunColor: [255, 208, 142],
    sunIntensity: 2.55,
    sunPos: [9.0, 8.5, 9.0],
    rimColor: [142, 196, 198],
    rimIntensity: 1.1,
    ambientColor: [252, 226, 192],
    ambientIntensity: 1.5,
    envSky: [224, 204, 182],
    envGround: [54, 52, 52],
    envIntensity: 0.84,
    nightWarmth: 0.55,
  },
  {
    t: 1.0,
    name: 'Night',
    sunColor: [162, 188, 234],
    sunIntensity: 1.25,
    sunPos: [-6.5, 10.0, 8.5],
    rimColor: [246, 174, 102],
    rimIntensity: 1.35,
    ambientColor: [142, 162, 194],
    ambientIntensity: 1.0,
    envSky: [86, 112, 136],
    envGround: [28, 36, 42],
    envIntensity: 0.6,
    nightWarmth: 1.0,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgbToHex(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): number {
  const r = Math.max(0, Math.min(255, Math.round(lerp(a[0], b[0], t))));
  const g = Math.max(0, Math.min(255, Math.round(lerp(a[1], b[1], t))));
  const bl = Math.max(0, Math.min(255, Math.round(lerp(a[2], b[2], t))));
  return (r << 16) | (g << 8) | bl;
}

export function computeDioramaLighting(rawPhase: number): DioramaLightingState {
  const phase01 = Math.max(0, Math.min(1, Number.isFinite(rawPhase) ? rawPhase : 0.65));
  let k0 = LIGHTING_KEYFRAMES[0];
  let k1 = LIGHTING_KEYFRAMES[LIGHTING_KEYFRAMES.length - 1];
  for (let i = 0; i < LIGHTING_KEYFRAMES.length - 1; i++) {
    if (phase01 >= LIGHTING_KEYFRAMES[i].t && phase01 <= LIGHTING_KEYFRAMES[i + 1].t) {
      k0 = LIGHTING_KEYFRAMES[i];
      k1 = LIGHTING_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(1e-5, k1.t - k0.t);
  const u = Math.max(0, Math.min(1, (phase01 - k0.t) / span));

  let phaseName: LightingPhaseName = 'Midday';
  if (phase01 < 0.18) phaseName = 'Dawn';
  else if (phase01 < 0.52) phaseName = 'Midday';
  else if (phase01 < 0.84) phaseName = 'Golden Hour';
  else phaseName = 'Night';

  return {
    phase01,
    phaseName,
    sunColorHex: lerpRgbToHex(k0.sunColor, k1.sunColor, u),
    sunIntensity: Number(lerp(k0.sunIntensity, k1.sunIntensity, u).toFixed(3)),
    sunPosition: {
      x: Number(lerp(k0.sunPos[0], k1.sunPos[0], u).toFixed(2)),
      y: Number(lerp(k0.sunPos[1], k1.sunPos[1], u).toFixed(2)),
      z: Number(lerp(k0.sunPos[2], k1.sunPos[2], u).toFixed(2)),
    },
    rimColorHex: lerpRgbToHex(k0.rimColor, k1.rimColor, u),
    rimIntensity: Number(lerp(k0.rimIntensity, k1.rimIntensity, u).toFixed(3)),
    ambientColorHex: lerpRgbToHex(k0.ambientColor, k1.ambientColor, u),
    ambientIntensity: Number(lerp(k0.ambientIntensity, k1.ambientIntensity, u).toFixed(3)),
    envSkyColorHex: lerpRgbToHex(k0.envSky, k1.envSky, u),
    envGroundColorHex: lerpRgbToHex(k0.envGround, k1.envGround, u),
    envIntensity: Number(lerp(k0.envIntensity, k1.envIntensity, u).toFixed(3)),
    nightWarmth: Number(lerp(k0.nightWarmth, k1.nightWarmth, u).toFixed(3)),
  };
}

// ============================================================================
// 2. Room & Building Specimen Catalog + Compilation
// ============================================================================

export type RoomSpecimenPresetId =
  | 'brew_hall'
  | 'pantry_boh'
  | 'glasshouse'
  | 'stone_patio'
  | 'hearth_lounge'
  | 'entry_courtyard'
  | 'connector_timber'
  | 'connector_glass'
  | 'composite_full_cafe'
  | 'composite_brew_glasshouse'
  | 'composite_pantry_hearth';

export type RoomFootprintPreset = '4x4' | '6x6' | '8x8';

export interface RoomSpecimenOption {
  id: RoomSpecimenPresetId;
  archetypeId: LotArchetypeId;
  connectorStyle?: ConnectorStyle;
  label: string;
  subtitle: string;
  description: string;
  wallStructureLabel: string;
  supportsCustomFootprint: boolean;
  isComposite?: boolean;
  roomCount?: number;
}

export const ROOM_SPECIMEN_OPTIONS: readonly RoomSpecimenOption[] = [
  {
    id: 'brew_hall',
    archetypeId: 'brew_hall',
    label: 'Brew Hall',
    subtitle: 'Plaster & Honey Oak',
    description: 'Primary espresso & service room with timber-framed butter-cream plaster walls, arched windows, and geometric sconces.',
    wallStructureLabel: 'Masonry Plaster (0.45T · 4.0T)',
    supportsCustomFootprint: true,
  },
  {
    id: 'glasshouse',
    archetypeId: 'glasshouse',
    label: 'Glasshouse',
    subtitle: 'Masonry Piers & Barrel Vault',
    description: 'Sunlit conservatory anchored in 0.62T masonry corner piers & 0.54T eave headers with a dynamic 4-quadrant cutaway collar.',
    wallStructureLabel: 'Glazed Conservatory Vault',
    supportsCustomFootprint: true,
  },
  {
    id: 'pantry_boh',
    archetypeId: 'pantry_boh',
    label: 'Pantry & Prep',
    subtitle: 'Cream Checker & Brick',
    description: 'Back-of-house supply and wash room featuring cream checker floor tiles, brick dado base, wall rails, and module blanking plugs.',
    wallStructureLabel: 'Plaster & Brick Dado (4.0T)',
    supportsCustomFootprint: true,
  },
  {
    id: 'hearth_lounge',
    archetypeId: 'hearth_lounge',
    label: 'Hearth Lounge',
    subtitle: 'Terracotta & Warm Timber',
    description: 'Cozy fireside guest seating room with terracotta pavers, deep roasted-oak headers, and warm acoustic plaster.',
    wallStructureLabel: 'Masonry Plaster (0.45T · 4.0T)',
    supportsCustomFootprint: true,
  },
  {
    id: 'stone_patio',
    archetypeId: 'stone_patio',
    label: 'Stone Patio',
    subtitle: 'Flagstone & Low Railings',
    description: 'Open-air courtyard terrace with irregular flagstones, cut-stone plinth, and low timber-and-stone perimeter railings.',
    wallStructureLabel: 'Low Courtyard Parapet (0.85T)',
    supportsCustomFootprint: true,
  },
  {
    id: 'entry_courtyard',
    archetypeId: 'entry_courtyard',
    label: 'Entry Courtyard',
    subtitle: 'Flagstone & Front Archway',
    description: 'Street-facing entrance hub with stepped stone stairs, wide threshold apron, and welcoming courtyard framing.',
    wallStructureLabel: 'Stepped Entry Courtyard',
    supportsCustomFootprint: true,
  },
  {
    id: 'connector_timber',
    archetypeId: 'connector',
    connectorStyle: 'timber',
    label: 'Timber Connector',
    subtitle: '2×4 Oak Breezeway',
    description: 'Flexible enclosed timber-framed corridor joining adjoining rooms with unified masonry piers and warm floorboards.',
    wallStructureLabel: 'Timber Corridor (2×4)',
    supportsCustomFootprint: false,
  },
  {
    id: 'connector_glass',
    archetypeId: 'connector',
    connectorStyle: 'glass',
    label: 'Glass Connector',
    subtitle: '2×4 Sunlit Gallery',
    description: 'Translucent sage-iron conservatory walkway with overhead glass ribs and cutaway collar linking sunlit wings.',
    wallStructureLabel: 'Glazed Conservatory Span',
    supportsCustomFootprint: false,
  },
  // Multi-Room Composite Presets (Pass 2)
  {
    id: 'composite_full_cafe',
    archetypeId: 'brew_hall',
    label: 'Full Café Composite',
    subtitle: 'Entry · Brew · Pantry · Hearth · Glasshouse',
    description: 'Complete 5-room café wing auditing T-junction piers, shared dado partitions, open-zone floor inlays, portal arches, vault bulkheads, and dynamic glasshouse cutaway collars.',
    wallStructureLabel: '5-Room Multi-Wing Composite',
    supportsCustomFootprint: false,
    isComposite: true,
    roomCount: 5,
  },
  {
    id: 'composite_brew_glasshouse',
    archetypeId: 'brew_hall',
    label: 'Brew Hall + Glasshouse',
    subtitle: 'Vault Bulkheads · Cutaway Collar · Portal',
    description: 'Two-room conservatory suite validating Roof-to-Wall Vault Bulkheads (#15), Dynamic Glasshouse Cutaway Collar (#19), shared Portal Doorway Arch (#11), and Threshold Strip (#5).',
    wallStructureLabel: '2-Room Conservatory Composite',
    supportsCustomFootprint: false,
    isComposite: true,
    roomCount: 2,
  },
  {
    id: 'composite_pantry_hearth',
    archetypeId: 'pantry_boh',
    label: 'Pantry & Hearth Suite',
    subtitle: 'T-Junctions · Dado Partitions · Inlays · Plugs',
    description: 'Three-room masonry suite validating T-junction piers (#10), double-faced dado partitions (#12), open-zone floor inlay borders (#6), and module blanking plugs (#22).',
    wallStructureLabel: '3-Room Partition Composite',
    supportsCustomFootprint: false,
    isComposite: true,
    roomCount: 3,
  },
] as const;

export const MATERIAL_SLOT_LABELS: Record<MaterialSlotId, { label: string; pack: string }> = {
  butter_cream_plaster: { label: 'Mottled Plaster', pack: 'Pack 01 · Plaster & Terracotta' },
  plaster_cap: { label: 'Plaster Wall Cap', pack: 'Pack 01 · Plaster & Terracotta' },
  terracotta_brick: { label: 'Terracotta Brick', pack: 'Pack 01 · Plaster & Terracotta' },
  terracotta_pavers: { label: 'Terracotta Pavers', pack: 'Pack 01 · Plaster & Terracotta' },
  oak_floorboards: { label: 'Honey Oak Planks', pack: 'Pack 02 · Timber & Oak' },
  umber_timber: { label: 'Umber Structural Timber', pack: 'Pack 02 · Timber & Oak' },
  cream_checker_tile: { label: 'Cream Checker Tile', pack: 'Pack 03 · Stone & Tiles' },
  flagstone: { label: 'Courtyard Flagstone', pack: 'Pack 03 · Stone & Tiles' },
  cut_stone: { label: 'Cut Stone Footing', pack: 'Pack 03 · Stone & Tiles' },
  sage_metal: { label: 'Sage Wrought Iron', pack: 'Pack 04 · Iron & Glass' },
  tinted_glass: { label: 'Conservatory Glass', pack: 'Pack 04 · Iron & Glass' },
};

export interface RoomSpecimenConfig {
  presetId: RoomSpecimenPresetId;
  footprint: RoomFootprintPreset;
  cameraAngle: CameraAngle;
  cutawayEnabled: boolean;
  showSubGrid: boolean;
  showSemanticBands: boolean;
  showOccupancyReserves: boolean;
  showBaseboardHighlight: boolean;
  textureConfig: Required<TexturePackConfig>;
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
}

export interface CompiledRoomSpecimen {
  option: RoomSpecimenOption;
  lot: PlacedLot;
  lots: PlacedLot[];
  geometry: SolvedWorldGeometry;
  scene: CompiledCompositeScene;
  meshes: Compiled3DWorldMeshes;
  canonicalWalls: CanonicalWallSegmentDescriptor[];
  visibleWallFaces: Map<string, VisibleWallFaceInfo>;
  activeMaterialSlots: MaterialSlotId[];
  metrics: {
    floorTiles: number;
    wallSegments: number;
    fullWallSegments: number;
    cutawayWallSegments: number;
    windows: number;
    sconces: number;
    archways: number;
    barrelVaults: number;
    cutawayCollars: number;
    blankingPlugs: number;
    stationRails: number;
    floorInlays: number;
    thresholdSaddles: number;
    triangles: number;
    vertices: number;
    inkSegments: number;
    boundsWidth: number;
    boundsHeight: number;
  };
}

export function getRoomSpecimenOption(presetId: RoomSpecimenPresetId): RoomSpecimenOption {
  return ROOM_SPECIMEN_OPTIONS.find((opt) => opt.id === presetId) ?? ROOM_SPECIMEN_OPTIONS[0];
}

export function createRoomSpecimenLots(
  presetId: RoomSpecimenPresetId,
  footprint: RoomFootprintPreset
): PlacedLot[] {
  if (presetId === 'composite_full_cafe') {
    return [
      { id: 'comp-full-entry', archetypeId: 'entry_courtyard', x: 3, y: 11, rotation: 0, isEntranceHub: true },
      { id: 'comp-full-pantry', archetypeId: 'pantry_boh', x: 0, y: 0, rotation: 0 },
      { id: 'comp-full-hearth', archetypeId: 'hearth_lounge', x: 8, y: 0, rotation: 0 },
      { id: 'comp-full-brew', archetypeId: 'brew_hall', x: 8, y: 8, rotation: 0 },
      { id: 'comp-full-glass', archetypeId: 'glasshouse', x: 16, y: 8, rotation: 0 },
    ];
  }
  if (presetId === 'composite_brew_glasshouse') {
    return [
      { id: 'comp-bg-brew', archetypeId: 'brew_hall', x: 0, y: 0, rotation: 0 },
      { id: 'comp-bg-glass', archetypeId: 'glasshouse', x: 8, y: 0, rotation: 0 },
    ];
  }
  if (presetId === 'composite_pantry_hearth') {
    return [
      { id: 'comp-ph-pantry', archetypeId: 'pantry_boh', x: 0, y: 0, rotation: 0 },
      { id: 'comp-ph-hearth', archetypeId: 'hearth_lounge', x: 8, y: 0, rotation: 0 },
      { id: 'comp-ph-brew', archetypeId: 'brew_hall', x: 8, y: 8, rotation: 0 },
    ];
  }

  const option = getRoomSpecimenOption(presetId);
  const lot: PlacedLot = {
    id: `specimen-${option.id}`,
    archetypeId: option.archetypeId,
    x: 0,
    y: 0,
    rotation: 0,
    isEntranceHub: option.archetypeId === 'entry_courtyard',
    connectorStyle: option.connectorStyle,
    spanLength: option.archetypeId === 'connector' ? 4 : undefined,
  };

  if (option.supportsCustomFootprint && footprint !== '8x8') {
    const size = footprint === '4x4' ? 4 : 6;
    const paintedTiles: GridCoord[] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        paintedTiles.push({ x, y });
      }
    }
    lot.paintedTiles = paintedTiles;
  }

  return [lot];
}

export function createRoomSpecimenLot(
  presetId: RoomSpecimenPresetId,
  footprint: RoomFootprintPreset
): PlacedLot {
  return createRoomSpecimenLots(presetId, footprint)[0];
}

/**
 * Compiles a standalone room or multi-room composite specimen directly through
 * `diorama-core`'s `solveWorldGeometry` -> `compileCompositeScene` -> `buildCafe3DMeshBatches`.
 */
export function compileRoomSpecimen(
  presetId: RoomSpecimenPresetId,
  footprint: RoomFootprintPreset,
  cameraAngle: CameraAngle,
  cutawayEnabled = true
): CompiledRoomSpecimen {
  const option = getRoomSpecimenOption(presetId);
  const lots = createRoomSpecimenLots(presetId, footprint);
  const lot = lots[0];
  const geometry = dioramaGrid.solveWorldGeometry(lots);
  const rawScene = compileCompositeScene(geometry, cameraAngle);

  // If user requests Full Enclosure preview, elevate cutaway walls, cropped piers & glasshouse vaults cleanly
  let scene = rawScene;
  if (!cutawayEnabled && option.archetypeId !== 'stone_patio') {
    const isOutdoorArch = (archId: string) =>
      archId === 'stone_patio' || archId === 'entry_courtyard';

    const elevatedWalls = rawScene.z2.walls.map((w) => {
      if (!w.isCutaway || w.dividerStyle === 'low_railing') {
        return w;
      }
      // Keep outdoor patio / courtyard front perimeters as low timber railings (0.85T),
      // never elevating open-air patio edges into 4.0T solid interior walls.
      if (isOutdoorArch(w.archetypeId)) {
        const railH = 0.85;
        return {
          ...w,
          isCutaway: false,
          dividerStyle: 'low_railing' as const,
          heightA: railH,
          heightB: railH,
          baseHeight: railH,
          rampAtA: 'none' as const,
          rampAtB: 'none' as const,
          headerBeam: null,
        };
      }
      return {
        ...w,
        isCutaway: false,
        dividerStyle: 'solid' as const,
        heightA: 4.0,
        heightB: 4.0,
        baseHeight: 4.0,
        rampAtA: 'none' as const,
        rampAtB: 'none' as const,
      };
    });
    const elevatedJunctions = rawScene.z2.capGraph.junctions.map((j) =>
      j.height < 3.5 && !j.isLowRailingOnly ? { ...j, height: 4.0, isCutaway: false } : j
    );
    const elevatedCornerPosts = rawScene.z4.cornerPosts.map((p) =>
      p.isCroppedCutaway || p.height < 3.5
        ? { ...p, height: 4.0, isCroppedCutaway: false }
        : p
    );
    const elevatedArchways = rawScene.z3.archways.map((a) => {
      if (isOutdoorArch(a.archetypeId) || a.dividerStyle === 'low_railing') {
        return a;
      }
      if (a.isCutaway || a.dividerStyle === 'open_slab') {
        return {
          ...a,
          isCutaway: false,
          dividerStyle: 'solid' as const,
          wallHeight: 4.0,
        };
      }
      return a;
    });
    const elevatedVaults = rawScene.z4.barrelVaults.map((v) => ({
      ...v,
      cutawayEnabled: false,
    }));
    scene = {
      ...rawScene,
      z2: {
        ...rawScene.z2,
        walls: elevatedWalls,
        capJunctions: elevatedJunctions,
        capGraph: {
          ...rawScene.z2.capGraph,
          junctions: elevatedJunctions,
        },
      },
      z3: {
        ...rawScene.z3,
        archways: elevatedArchways,
      },
      z4: {
        ...rawScene.z4,
        cornerPosts: elevatedCornerPosts,
        barrelVaults: elevatedVaults,
      },
    };
  }

  const meshes = buildCafe3DMeshBatches(scene);
  const { allSegments: canonicalWalls, visibleFaces: visibleWallFaces } =
    dioramaProps.extractCanonicalWallsFromScene(scene, geometry, cameraAngle);

  const slotSet = new Set<MaterialSlotId>();
  for (const batch of meshes.batches) {
    if (batch.triangleCount > 0) {
      slotSet.add(batch.slotId);
    }
  }
  const preset = dioramaMaterials.getRoomPreset(option.archetypeId, option.connectorStyle);
  slotSet.add(preset.slots.floorSurface);
  slotSet.add(preset.slots.wallBody);
  slotSet.add(preset.slots.structuralFrame);
  slotSet.add(preset.slots.foundationPlinth);

  let fullWallSegments = 0;
  let cutawayWallSegments = 0;
  for (const w of scene.z2.walls) {
    if (w.isCutaway) cutawayWallSegments++;
    else fullWallSegments++;
  }

  return {
    option,
    lot,
    lots,
    geometry,
    scene,
    meshes,
    canonicalWalls,
    visibleWallFaces,
    activeMaterialSlots: Array.from(slotSet),
    metrics: {
      floorTiles: scene.z1.floorTiles.length,
      wallSegments: scene.z2.walls.length,
      fullWallSegments,
      cutawayWallSegments,
      windows: scene.z3.windows.length,
      sconces: meshes.sconceAnchors.length,
      archways: scene.z3.archways.length,
      barrelVaults: scene.z4.barrelVaults.length,
      cutawayCollars: meshes.fixtureMetrics.cutawayCollars,
      blankingPlugs: meshes.fixtureMetrics.blankingPlugs,
      stationRails: meshes.fixtureMetrics.stationRails,
      floorInlays: scene.z1.floorInlays.length,
      thresholdSaddles: scene.z1.thresholdSaddles.length,
      triangles: meshes.totalTriangles,
      vertices: meshes.totalVertices,
      inkSegments: meshes.inkLines.segmentCount,
      boundsWidth: Math.max(1, Math.round(geometry.bounds.maxX - geometry.bounds.minX)),
      boundsHeight: Math.max(1, Math.round(geometry.bounds.maxY - geometry.bounds.minY)),
    },
  };
}

export function buildRoomConfigJson(
  config: RoomSpecimenConfig,
  lighting: EvaluatedLightingRig,
  specimen: CompiledRoomSpecimen,
  blueprintSlots?: readonly BlueprintMaterialSlot[]
): string {
  const payload = {
    schema: 'hearth-roast-room-specimen-v2',
    archetypeId: specimen.option.archetypeId,
    presetId: config.presetId,
    connectorStyle: specimen.option.connectorStyle ?? null,
    footprint: config.footprint,
    cameraAngle: config.cameraAngle,
    cutawayEnabled: config.cutawayEnabled,
    overlays: {
      wallSubGrid05T: config.showSubGrid,
      semanticBands: config.showSemanticBands,
      occupancyReserves: config.showOccupancyReserves,
      baseboardHighlight: config.showBaseboardHighlight,
    },
    texturePack: config.textureConfig,
    lightingAndShader: {
      preset: lighting.presetId,
      shaderMode: lighting.shaderMode,
      toneMapping: lighting.toneMapping,
      exposure: lighting.exposure,
      keyIntensity: lighting.keyIntensity,
      ambientIntensity: lighting.ambientIntensity,
      rimIntensity: lighting.rimIntensity,
      warmLampIntensity: lighting.warmLampIntensity,
      showInkLines: lighting.showInkLines,
      shadowsEnabled: lighting.shadowsEnabled,
    },
    artStyle: dioramaStyles.createStylePresetMetadata({
      styleId: config.styleId ?? dioramaStyles.DEFAULT_STYLE_PRESET_ID,
      styleOverride: config.styleOverride,
    }),
    styleId: config.styleId ?? dioramaStyles.DEFAULT_STYLE_PRESET_ID,
    ...(config.styleOverride ? { styleOverride: config.styleOverride } : {}),
    compositeMetrics: specimen.metrics,
    activeMaterialSlots: specimen.activeMaterialSlots,
    ...(blueprintSlots && blueprintSlots.length > 0
      ? { blueprintMaterialComposite: serializeBlueprintComposite(blueprintSlots) }
      : {}),
  };
  return JSON.stringify(payload, null, 2);
}

// ============================================================================
// 3. Unified Prop Catalog (SmartProps + DecorProps) & Adaptive Staging Pedestals
// ============================================================================

export type PropCatalogCategory = 'all' | 'smart' | 'decor' | 'foliage';
export type PropDomainFilter = 'ALL' | MountDomain;
export type PedestalKind =
  | 'floor_plinth'
  | 'wall_swatch'
  | 'surface_counter'
  | 'overhead_beam';

export interface UnifiedPropItem {
  uid: string;
  source: 'smart' | 'decor';
  id: SmartPropArchetypeId | DecorPropId;
  name: string;
  shortLabel: string;
  description: string;
  mountDomain: MountDomain;
  renderMode: RenderMode;
  isFoliage: boolean;
  animationKind: 'none' | 'foliage_sway' | 'steam' | 'candle_flicker' | 'clock' | 'cat_breathe';
  windSwayScale: number;
  materials: readonly PropMaterialId[];
  footprint: { width: number; height: number };
  wallSizeCells?: { cols: number; rows: number };
  allowedWallBands?: readonly WallBandId[];
  overhangDownCells?: number;
  wallOffsetT?: number;
  surfaceTag?: string;
  emissiveAtNight?: boolean;
  cost: number;
  smartCategory?: string;
  styleId: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
}

const SMART_PROP_MATERIALS: Record<SmartPropArchetypeId, readonly PropMaterialId[]> = {
  order_register: ['oak_top', 'oak_dark', 'prop_brass', 'cream_panel'],
  service_counter: ['oak_top', 'oak_dark', 'cream_panel'],
  work_counter: ['oak_top', 'oak_dark', 'cream_panel'],
  coffee_block: ['oak_top', 'prop_brass', 'prop_copper', 'prop_ceramic'],
  keg: ['oak_dark', 'prop_copper', 'prop_brass'],
  pour_over_bar: ['oak_top', 'prop_copper', 'prop_ceramic', 'prop_glass'],
  pastry_display: ['oak_top', 'prop_glass', 'prop_ceramic', 'highlight_amber'],
  bean_crate: ['oak_dark', 'prop_burlap'],
  wash_sink: ['oak_dark', 'prop_ceramic', 'prop_brass'],
  break_nook: ['oak_dark', 'oak_top', 'sage_fabric', 'terracotta_felt'],
  lounge_seat: ['oak_dark', 'oak_top', 'terracotta_felt', 'cream_panel', 'prop_brass'],
};

let cachedUnifiedCatalog: readonly UnifiedPropItem[] | null = null;

export function buildUnifiedPropCatalog(): readonly UnifiedPropItem[] {
  if (cachedUnifiedCatalog) return cachedUnifiedCatalog;

  const items: UnifiedPropItem[] = [];

  for (const smartId of dioramaPlacement.PLACEABLE_SMART_PROPS) {
    const def = dioramaPlacement.SMART_PROP_CATALOG[smartId];
    items.push({
      uid: `smart:${smartId}`,
      source: 'smart',
      id: smartId,
      name: def.label,
      shortLabel: def.label,
      description: `${def.category.replace('_', ' ')} station (${def.interactionMode} interaction, ${def.connectsCounter ? 'counter-fusing' : 'freestanding'}).`,
      mountDomain: 'FLOOR_CELL',
      renderMode: 'mesh_3d',
      isFoliage: false,
      animationKind: smartId === 'coffee_block' || smartId === 'pour_over_bar' ? 'steam' : 'none',
      windSwayScale: 0,
      materials: SMART_PROP_MATERIALS[smartId] ?? ['oak_top', 'oak_dark'],
      footprint: def.footprint ? { ...def.footprint } : { width: 1, height: 1 },
      cost: dioramaPlacement.PROP_COIN_COSTS[smartId] ?? 100,
      smartCategory: def.category,
      styleId: def.styleId ?? dioramaStyles.DEFAULT_STYLE_PRESET_ID,
      ...(def.styleOverride ? { styleOverride: def.styleOverride } : {}),
    });
  }

  for (const decorId of dioramaPlacement.ALL_DECOR_PROP_IDS) {
    const entry = dioramaPlacement.DECOR_PROP_CATALOG[decorId];
    const isFoliage =
      entry.animationKind === 'foliage_sway' ||
      entry.materials.includes('prop_foliage_card');
    items.push({
      uid: `decor:${decorId}`,
      source: 'decor',
      id: decorId,
      name: entry.name,
      shortLabel: entry.shortLabel,
      description: entry.description,
      mountDomain: entry.mountDomain,
      renderMode: entry.renderMode,
      isFoliage,
      animationKind: entry.animationKind ?? 'none',
      windSwayScale: entry.windSwayScale ?? 0,
      materials: entry.materials,
      footprint: entry.footprint,
      wallSizeCells: entry.wallSizeCells,
      allowedWallBands: entry.allowedWallBands,
      overhangDownCells: entry.overhangDownCells,
      wallOffsetT: entry.wallOffsetT,
      surfaceTag: entry.surfaceTag,
      emissiveAtNight: entry.emissiveAtNight,
      cost: entry.cost,
      styleId:
        entry.styleId ??
        (isFoliage
          ? dioramaStyles.DEFAULT_FOLIAGE_STYLE_ID
          : dioramaStyles.DEFAULT_STYLE_PRESET_ID),
      ...(entry.styleOverride ? { styleOverride: entry.styleOverride } : {}),
    });
  }

  cachedUnifiedCatalog = items;
  return items;
}

export function filterPropCatalog(
  catalog: readonly UnifiedPropItem[],
  category: PropCatalogCategory,
  domain: PropDomainFilter,
  query = ''
): UnifiedPropItem[] {
  const q = query.trim().toLowerCase();
  return catalog.filter((item) => {
    if (category === 'smart' && item.source !== 'smart') return false;
    if (category === 'decor' && item.source !== 'decor') return false;
    if (category === 'foliage' && !item.isFoliage) return false;
    if (domain !== 'ALL' && item.mountDomain !== domain) return false;
    if (q.length > 0) {
      const hay = `${item.name} ${item.shortLabel} ${item.id} ${item.mountDomain} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getPedestalKindForDomain(domain: MountDomain): PedestalKind {
  switch (domain) {
    case 'WALL_CELL':
      return 'wall_swatch';
    case 'SURFACE_SLOT':
      return 'surface_counter';
    case 'BEAM_OR_RIB':
      return 'overhead_beam';
    case 'FLOOR_DECAL':
    case 'FLOOR_CELL':
    default:
      return 'floor_plinth';
  }
}

export type SurfacePedestalMode = 'compact_plinth' | 'host_counter';

export interface PropSpecimenSceneInputs {
  item: UnifiedPropItem;
  pedestalKind: PedestalKind;
  surfacePedestalMode: SurfacePedestalMode;
  windZone: WindZoneId;
  /** Effective rotation-adjusted footprint `(width, height)` on the stage grid */
  effectiveFootprint: { width: number; height: number };
  geometry: SolvedWorldGeometry;
  smartProps: SmartProp[];
  decorProps: PlacedDecorProp[];
  visibleWallFaces: Map<string, VisibleWallFaceInfo>;
  /** Target world point `(wx, wy, wz)` to center the camera smoothly on this specimen */
  cameraFocusWorld: { wx: number; wy: number; wz: number };
  /** Ideal baseline tileHalfW for tight hero framing of this specimen */
  heroTileHalfW: number;
  /** Host smart prop ID when inspecting a `SURFACE_SLOT` decor prop */
  surfaceHostLabel: string | null;
}

function resolveHeroTileHalfW(
  item: UnifiedPropItem,
  surfacePedestalMode: SurfacePedestalMode
): number {
  if (item.source === 'smart') {
    if (item.footprint.width >= 2 && item.footprint.height >= 2) return 76;
    if (Math.max(item.footprint.width, item.footprint.height) >= 2) return 88;
    return item.id === 'keg' || item.id === 'coffee_block' ? 112 : 108;
  }
  if (item.mountDomain === 'SURFACE_SLOT') {
    if (surfacePedestalMode === 'host_counter') {
      return item.surfaceTag === 'cat' ? 82 : 112;
    }
    if (item.id === 'tabletop_candle') return 268;
    if (item.id === 'artisan_espresso_unit') return 218;
    return 228;
  }
  if (item.mountDomain === 'WALL_CELL') {
    if (item.id === 'cafe_wall_clock' || item.id === 'brass_mug_rail' || item.id === 'floating_oak_shelf') {
      return 88;
    }
    return 82;
  }
  if (item.mountDomain === 'BEAM_OR_RIB') {
    return item.id === 'glasshouse_string_lights' ? 86 : 94;
  }
  if (
    item.id === 'courtyard_olive_tree' ||
    item.id === 'potted_fiddle_leaf' ||
    item.id === 'woven_lounge_rug' ||
    item.id === 'bistro_chair_cushion'
  ) {
    return 90;
  }
  return 118;
}

function windZoneToArchetype(windZone: WindZoneId): LotArchetypeId {
  switch (windZone) {
    case 'glasshouse':
      return 'glasshouse';
    case 'patio':
      return 'stone_patio';
    case 'indoor':
    default:
      return 'brew_hall';
  }
}

function selectSurfaceHostArchetype(surfaceTag?: string): {
  archetypeId: SmartPropArchetypeId;
  slotId: string;
  label: string;
} {
  if (surfaceTag === 'pastry') {
    return { archetypeId: 'pastry_display', slotId: 'counter_center', label: 'Pastry Counter' };
  }
  if (surfaceTag === 'cat') {
    return { archetypeId: 'lounge_seat', slotId: 'table_center', label: 'Bean Nest Low Table' };
  }
  return { archetypeId: 'work_counter', slotId: 'counter_center', label: 'Oak Work Counter' };
}

/**
 * Builds deterministic `diorama-core` simulation & geometry inputs to stage any
 * SmartProp or DecorProp cleanly on its adaptive mount-domain pedestal.
 */
export function buildPropSpecimenInputs(
  item: UnifiedPropItem,
  windZone: WindZoneId,
  rotation: LotRotation,
  surfacePedestalMode: SurfacePedestalMode = 'compact_plinth',
  styleOverrideChoice?: {
    styleId?: dioramaStyles.StudioArtStyleId;
    styleOverride?: dioramaStyles.StyleOverridePatch;
  }
): PropSpecimenSceneInputs {
  const effectiveStyleId = styleOverrideChoice?.styleId ?? item.styleId;
  const effectiveStylePatch = styleOverrideChoice?.styleOverride ?? item.styleOverride;
  const pedestalKind = getPedestalKindForDomain(item.mountDomain);
  const windArchetype = windZoneToArchetype(windZone);
  const heroTileHalfW = resolveHeroTileHalfW(item, surfacePedestalMode);

  // 4x4 specimen lot covering [-1..2] x [-1..2] so 1x1, 2x1, and 2x2 props resolve windZone cleanly.
  const paintedTiles: GridCoord[] = [];
  for (let y = -1; y <= 2; y++) {
    for (let x = -1; x <= 2; x++) {
      paintedTiles.push({ x, y });
    }
  }
  const specimenLot: PlacedLot = {
    id: 'prop-stage-lot',
    archetypeId: windArchetype,
    x: -1,
    y: -1,
    rotation: 0,
    paintedTiles,
    styleId: effectiveStyleId,
    ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
  };
  const geometry = dioramaGrid.solveWorldGeometry([specimenLot]);
  const visibleWallFaces = new Map<string, VisibleWallFaceInfo>();
  const isQuarterSwapped = rotation === 1 || rotation === 3;
  const rotatedItemFootprint = isQuarterSwapped
    ? { width: item.footprint.height, height: item.footprint.width }
    : { width: item.footprint.width, height: item.footprint.height };

  if (item.source === 'smart') {
    const smartProp = dioramaPlacement.createSmartProp(
      `specimen-smart-${item.id}`,
      item.id as SmartPropArchetypeId,
      specimenLot.id,
      { x: 0, y: 0 },
      { rotation }
    );
    smartProp.styleId = effectiveStyleId;
    if (effectiveStylePatch) smartProp.styleOverride = effectiveStylePatch;
    const effFp = dioramaPlacement.getSmartPropFootprint(smartProp.archetypeId, rotation);
    return {
      item,
      pedestalKind,
      surfacePedestalMode,
      windZone,
      effectiveFootprint: effFp,
      geometry,
      smartProps: [smartProp],
      decorProps: [],
      visibleWallFaces,
      cameraFocusWorld: {
        wx: effFp.width * 0.5,
        wy: effFp.height * 0.5,
        wz: item.id === 'lounge_seat' || item.id === 'break_nook' ? 0.42 : 0.68,
      },
      heroTileHalfW,
      surfaceHostLabel: null,
    };
  }

  const decorId = item.id as DecorPropId;
  const rotDeg = ((rotation % 4) * 90) as 0 | 90 | 180 | 270;

  if (item.mountDomain === 'WALL_CELL') {
    // Stage on North inner face (edge at y = 0, axis = 'N', side = 'A', normal = +Y)
    const edge = { x: 0, y: 0, axis: 'N' as const, side: 'A' as const };
    const edgeKey = dioramaPlacement.canonicalEdgeKey(edge);
    visibleWallFaces.set(edgeKey, {
      edge,
      planeCoord: dioramaArchitecture.CANONICAL_WALL_HALF_T,
      nx: 0,
      ny: 1,
      visible: true,
      facingRoomArchetype: windZone === 'glasshouse' ? 'glasshouse' : windZone === 'patio' ? 'patio' : 'brew_hall',
    });

    const preferredV =
      item.allowedWallBands && item.allowedWallBands.length > 0
        ? Math.min(4, Math.max(2, item.allowedWallBands[0]))
        : 3;

    const placed: PlacedDecorProp = {
      instanceId: `specimen-decor-${decorId}`,
      catalogId: decorId,
      mountDomain: 'WALL_CELL',
      tileX: 0,
      tileY: 0,
      rotation: 0,
      wallAnchor: { edge, u: 0, v: preferredV },
      styleId: effectiveStyleId,
      ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
    };

    const cols = item.wallSizeCells?.cols ?? 1;
    return {
      item,
      pedestalKind,
      surfacePedestalMode,
      windZone,
      effectiveFootprint: { width: item.footprint.width, height: item.footprint.height },
      geometry,
      smartProps: [],
      decorProps: [placed],
      visibleWallFaces,
      cameraFocusWorld: {
        wx: Math.max(0.48, cols * 0.28),
        wy: 0.2,
        wz: 1.62,
      },
      heroTileHalfW,
      surfaceHostLabel: null,
    };
  }

  if (item.mountDomain === 'SURFACE_SLOT') {
    const hostInfo = selectSurfaceHostArchetype(item.surfaceTag);
    if (surfacePedestalMode === 'compact_plinth') {
      // Stage directly centered on the sculpted walnut tabletop display plinth so small
      // tabletop hero props fill the viewport instead of being dwarfed by a full counter!
      const placed: PlacedDecorProp = {
        instanceId: `specimen-decor-${decorId}`,
        catalogId: decorId,
        mountDomain: 'SURFACE_SLOT',
        tileX: 0,
        tileY: 0,
        rotation: rotDeg,
        styleId: effectiveStyleId,
        ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
      };
      return {
        item,
        pedestalKind,
        surfacePedestalMode,
        windZone,
        effectiveFootprint: { width: item.footprint.width, height: item.footprint.height },
        geometry,
        smartProps: [],
        decorProps: [placed],
        visibleWallFaces,
        cameraFocusWorld: {
          wx: item.footprint.width * 0.5,
          wy: item.footprint.height * 0.5,
          wz: decorId === 'artisan_espresso_unit' ? 0.26 : 0.18,
        },
        heroTileHalfW,
        surfaceHostLabel: hostInfo.label,
      };
    }

    const hostSmartProp = dioramaPlacement.createSmartProp(
      'specimen-surface-host',
      hostInfo.archetypeId,
      specimenLot.id,
      { x: 0, y: 0 },
      { rotation }
    );
    const hostFp = dioramaPlacement.getSmartPropFootprint(hostInfo.archetypeId, rotation);
    const placed: PlacedDecorProp = {
      instanceId: `specimen-decor-${decorId}`,
      catalogId: decorId,
      mountDomain: 'SURFACE_SLOT',
      tileX: 0,
      tileY: 0,
      rotation: rotDeg,
      surfaceAnchor: {
        parentInstanceId: hostSmartProp.id,
        parentKind: 'smart_prop',
        slotId: hostInfo.slotId,
      },
      styleId: effectiveStyleId,
      ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
    };
    return {
      item,
      pedestalKind,
      surfacePedestalMode,
      windZone,
      effectiveFootprint: hostFp,
      geometry,
      smartProps: [hostSmartProp],
      decorProps: [placed],
      visibleWallFaces,
      cameraFocusWorld: {
        wx: hostFp.width * 0.5,
        wy: hostFp.height * 0.5,
        wz: hostInfo.archetypeId === 'lounge_seat' ? 0.58 : 0.92,
      },
      heroTileHalfW,
      surfaceHostLabel: hostInfo.label,
    };
  }

  if (item.mountDomain === 'BEAM_OR_RIB') {
    const placed: PlacedDecorProp = {
      instanceId: `specimen-decor-${decorId}`,
      catalogId: decorId,
      mountDomain: 'BEAM_OR_RIB',
      tileX: 0,
      tileY: 0,
      rotation: rotDeg,
      beamHeightZ: 2.35,
      styleId: effectiveStyleId,
      ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
    };
    return {
      item,
      pedestalKind,
      surfacePedestalMode,
      windZone,
      effectiveFootprint: rotatedItemFootprint,
      geometry,
      smartProps: [],
      decorProps: [placed],
      visibleWallFaces,
      cameraFocusWorld: {
        wx: rotatedItemFootprint.width * 0.5,
        wy: rotatedItemFootprint.height * 0.5,
        wz: 1.38,
      },
      heroTileHalfW,
      surfaceHostLabel: null,
    };
  }

  // FLOOR_CELL or FLOOR_DECAL
  const placed: PlacedDecorProp = {
    instanceId: `specimen-decor-${decorId}`,
    catalogId: decorId,
    mountDomain: item.mountDomain,
    tileX: 0,
    tileY: 0,
    rotation: rotDeg,
    styleId: effectiveStyleId,
    ...(effectiveStylePatch ? { styleOverride: effectiveStylePatch } : {}),
  };
  return {
    item,
    pedestalKind,
    surfacePedestalMode,
    windZone,
    effectiveFootprint: rotatedItemFootprint,
    geometry,
    smartProps: [],
    decorProps: [placed],
    visibleWallFaces,
    cameraFocusWorld: {
      wx: rotatedItemFootprint.width * 0.5,
      wy: rotatedItemFootprint.height * 0.5,
      wz:
        item.mountDomain === 'FLOOR_DECAL'
          ? 0.14
          : decorId === 'bistro_chair_cushion'
            ? 0.4
            : 0.62,
    },
    heroTileHalfW,
    surfaceHostLabel: null,
  };
}

export function buildPropConfigJson(params: {
  item: UnifiedPropItem;
  pedestalKind: PedestalKind;
  windZone: WindZoneId;
  cameraAngle: CameraAngle;
  propRotation: LotRotation;
  lighting: EvaluatedLightingRig;
  activeSwatchId: string;
  blueprintSlots?: readonly BlueprintMaterialSlot[];
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
}): string {
  const {
    item,
    pedestalKind,
    windZone,
    cameraAngle,
    propRotation,
    lighting,
    activeSwatchId,
    blueprintSlots,
    styleId,
    styleOverride,
  } = params;
  const effectiveStyleId = styleId ?? item.styleId;
  const effectiveOverride = styleOverride ?? item.styleOverride;
  const payload = {
    schema: 'hearth-roast-prop-specimen-v2',
    uid: item.uid,
    source: item.source,
    id: item.id,
    name: item.name,
    mountDomain: item.mountDomain,
    pedestal: pedestalKind,
    renderMode: item.renderMode,
    footprint: item.footprint,
    wallSizeCells: item.wallSizeCells ?? null,
    wallOffsetT: item.wallOffsetT ?? null,
    overhangDownCells: item.overhangDownCells ?? null,
    surfaceTag: item.surfaceTag ?? null,
    styleId: effectiveStyleId,
    ...(effectiveOverride ? { styleOverride: effectiveOverride } : {}),
    artStyle: dioramaStyles.createStylePresetMetadata({
      styleId: effectiveStyleId,
      styleOverride: effectiveOverride,
      isFoliage: item.isFoliage,
    }),
    animation: {
      kind: item.animationKind,
      windZone,
      windMultiplier: dioramaPlacement.WIND_ZONE_MULTIPLIERS[windZone],
      windSwayScale: item.windSwayScale,
      emissiveAtNight: Boolean(item.emissiveAtNight),
    },
    stage: {
      cameraAngle,
      propRotationDeg: (propRotation % 4) * 90,
      lightingPreset: lighting.presetId,
      shaderMode: lighting.shaderMode,
      toneMapping: lighting.toneMapping,
      exposure: lighting.exposure,
    },
    materials: item.materials,
    inspectedSwatch: activeSwatchId,
    ...(blueprintSlots && blueprintSlots.length > 0
      ? { blueprintMaterialComposite: serializeBlueprintComposite(blueprintSlots) }
      : {}),
  };
  return JSON.stringify(payload, null, 2);
}
