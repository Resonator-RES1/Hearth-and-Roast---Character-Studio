/**
 * Hearth & Roast — Unified World Prop, Station & Foliage Registry
 *
 * Consolidates declarative metadata for all 11 SmartProps (footprint, walkability,
 * 4-bit counter fusing, interaction dots, emitter hooks, and material bindings)
 * alongside conservatory & courtyard foliage prop hooks.
 */

import type { PropMaterialId } from '../dioramaMaterials/feltedProps';
import {
  FUTURE_SMART_PROP_HOOKS,
  PLACEABLE_SMART_PROPS,
  PROP_COIN_COSTS,
  PROPS_BY_CATEGORY,
  SMART_PROP_CATALOG,
  createSmartProp,
  getSmartPropFootprint,
  getSmartPropOccupiedTiles,
  isCounterConnectable,
  isSplitSideStation,
  resolveArchetypeFrontOffset,
  resolveArchetypeStandTiles,
  resolvePropInteractionNodes,
  resolvePropQueueStandoffTiles,
  resolvePropStandTile,
  resolveSmartPropSeatAnchor,
  rotateGridOffset,
} from '../dioramaSim/dioramaPlacement/smartPropCatalog';
import type {
  PropInteractionMode,
  SimActorRole,
  SmartPropArchetypeDef,
  SmartPropArchetypeId,
  SmartPropCategory,
} from '../dioramaSim/dioramaSimTypes';
import type { GridCoord } from '../dioramaSpatial/types';
import {
  DEFAULT_FOLIAGE_STYLE_ID,
  DEFAULT_STYLE_PRESET_ID,
  type StudioArtStyleId,
  type StyleOverridePatch,
} from '../dioramaStyles/stylePresets';

export {
  FUTURE_SMART_PROP_HOOKS,
  PLACEABLE_SMART_PROPS,
  PROP_COIN_COSTS,
  PROPS_BY_CATEGORY,
  SMART_PROP_CATALOG,
  createSmartProp,
  getSmartPropFootprint,
  getSmartPropOccupiedTiles,
  isCounterConnectable,
  isSplitSideStation,
  resolveArchetypeFrontOffset,
  resolveArchetypeStandTiles,
  resolvePropInteractionNodes,
  resolvePropQueueStandoffTiles,
  resolvePropStandTile,
  resolveSmartPropSeatAnchor,
  rotateGridOffset,
};

export interface PropEmitterProfile {
  readonly steam: boolean;
  readonly coldMist: boolean;
  readonly glowPoolColor?: number;
  readonly glowPoolRadius?: number;
}

export interface WorldPropDescriptor {
  readonly id: SmartPropArchetypeId;
  readonly shortCode: string;
  readonly label: string;
  readonly category: SmartPropCategory;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly seatLocalOffset?: { readonly x: number; readonly y: number; readonly z: number };
  readonly walkable: false;
  readonly connectsCounter: boolean;
  readonly interactionMode: PropInteractionMode;
  readonly interactionDotCount: 0 | 1 | 2;
  readonly frontOffset: GridCoord;
  readonly roleStandOffsets?: Partial<Record<SimActorRole, GridCoord>>;
  readonly emitters: PropEmitterProfile;
  readonly materialBindings: readonly PropMaterialId[];
  readonly simDef: SmartPropArchetypeDef;
  readonly defaultStyleId: StudioArtStyleId;
  readonly styleId?: StudioArtStyleId;
  readonly styleOverride?: StyleOverridePatch;
}

const PROP_MATERIAL_BINDINGS: Record<SmartPropArchetypeId, readonly PropMaterialId[]> = {
  order_register: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'espresso_metal', 'brass_accent', 'ceramic_white'],
  service_counter: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'brass_accent', 'ceramic_white', 'coffee_liquid'],
  work_counter: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top'],
  coffee_block: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'espresso_metal', 'brass_accent', 'coffee_liquid', 'prop_glass'],
  pour_over_bar: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'espresso_metal', 'brass_accent', 'ceramic_white', 'coffee_liquid', 'prop_glass'],
  pastry_display: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'pastry_gold', 'prop_glass'],
  wash_sink: ['toe_kick', 'cream_panel', 'oak_dark', 'oak_top', 'espresso_metal', 'water_basin', 'brass_accent', 'ceramic_white'],
  bean_crate: ['oak_dark', 'oak_top', 'coffee_liquid'],
  keg: ['oak_dark', 'oak_top', 'espresso_metal', 'brass_accent', 'ceramic_white', 'coffee_liquid'],
  break_nook: ['oak_dark', 'oak_top', 'sage_fabric', 'terracotta_felt', 'ceramic_white'],
  lounge_seat: ['oak_dark', 'oak_top', 'terracotta_felt', 'cream_panel', 'espresso_metal', 'prop_brass', 'ceramic_white'],
};

const PROP_EMITTER_PROFILES: Record<SmartPropArchetypeId, PropEmitterProfile> = {
  order_register: { steam: false, coldMist: false },
  service_counter: { steam: true, coldMist: false, glowPoolColor: 0xf4b66a, glowPoolRadius: 0.7 },
  work_counter: { steam: false, coldMist: false },
  coffee_block: { steam: true, coldMist: false, glowPoolColor: 0xf5ab5c, glowPoolRadius: 1.1 },
  pour_over_bar: { steam: true, coldMist: false, glowPoolColor: 0xf4b66a, glowPoolRadius: 0.85 },
  pastry_display: { steam: false, coldMist: false, glowPoolColor: 0xffd18a, glowPoolRadius: 0.9 },
  wash_sink: { steam: true, coldMist: false },
  bean_crate: { steam: false, coldMist: false },
  keg: { steam: false, coldMist: true },
  break_nook: { steam: false, coldMist: false },
  lounge_seat: { steam: false, coldMist: false },
};

function interactionDotCountFor(mode: PropInteractionMode): 0 | 1 | 2 {
  if (mode === 'passthrough') return 2;
  if (mode === 'single') return 1;
  return 0;
}

function buildWorldPropDescriptor(id: SmartPropArchetypeId): WorldPropDescriptor {
  const simDef = SMART_PROP_CATALOG[id];
  return {
    id,
    shortCode: simDef.shortCode,
    label: simDef.label,
    category: simDef.category,
    footprint: simDef.footprint
      ? { width: simDef.footprint.width, height: simDef.footprint.height }
      : { width: 1, height: 1 },
    ...(simDef.seatLocalOffset ? { seatLocalOffset: { ...simDef.seatLocalOffset } } : {}),
    walkable: false,
    connectsCounter: simDef.connectsCounter,
    interactionMode: simDef.interactionMode,
    interactionDotCount: interactionDotCountFor(simDef.interactionMode),
    frontOffset: { ...simDef.frontOffset },
    roleStandOffsets: simDef.roleStandOffsets,
    emitters: PROP_EMITTER_PROFILES[id],
    materialBindings: PROP_MATERIAL_BINDINGS[id],
    simDef,
    defaultStyleId: simDef.styleId ?? DEFAULT_STYLE_PRESET_ID,
    ...(simDef.styleId ? { styleId: simDef.styleId } : {}),
    ...(simDef.styleOverride ? { styleOverride: simDef.styleOverride } : {}),
  };
}

export const WORLD_PROP_CATALOG: Record<SmartPropArchetypeId, WorldPropDescriptor> = {
  order_register: buildWorldPropDescriptor('order_register'),
  service_counter: buildWorldPropDescriptor('service_counter'),
  work_counter: buildWorldPropDescriptor('work_counter'),
  coffee_block: buildWorldPropDescriptor('coffee_block'),
  pour_over_bar: buildWorldPropDescriptor('pour_over_bar'),
  pastry_display: buildWorldPropDescriptor('pastry_display'),
  wash_sink: buildWorldPropDescriptor('wash_sink'),
  bean_crate: buildWorldPropDescriptor('bean_crate'),
  keg: buildWorldPropDescriptor('keg'),
  break_nook: buildWorldPropDescriptor('break_nook'),
  lounge_seat: buildWorldPropDescriptor('lounge_seat'),
};

export function getWorldPropDescriptor(id: SmartPropArchetypeId): WorldPropDescriptor {
  return WORLD_PROP_CATALOG[id];
}

export function listWorldPropDescriptors(): readonly WorldPropDescriptor[] {
  return PLACEABLE_SMART_PROPS.map((id) => WORLD_PROP_CATALOG[id]);
}

export type FoliagePropId = 'terracotta_fern' | 'potted_olive_tree' | 'herb_planter_box';

export interface FoliagePropDescriptor {
  readonly id: FoliagePropId;
  readonly label: string;
  readonly footprint: { readonly width: 1; readonly height: 1 };
  readonly preferredZones: readonly ('glasshouse' | 'stone_patio' | 'entry_courtyard')[];
  readonly canopyColorHex: number;
  readonly planterMaterial: PropMaterialId;
  readonly heightTiles: number;
  readonly styleId: StudioArtStyleId;
  readonly styleOverride?: StyleOverridePatch;
}

export const FOLIAGE_PROP_CATALOG: Record<FoliagePropId, FoliagePropDescriptor> = {
  terracotta_fern: {
    id: 'terracotta_fern',
    label: 'Terracotta Fern',
    footprint: { width: 1, height: 1 },
    preferredZones: ['glasshouse', 'entry_courtyard'],
    canopyColorHex: 0x5c7d57,
    planterMaterial: 'terracotta_felt',
    heightTiles: 0.95,
    styleId: DEFAULT_FOLIAGE_STYLE_ID,
  },
  potted_olive_tree: {
    id: 'potted_olive_tree',
    label: 'Potted Olive Tree',
    footprint: { width: 1, height: 1 },
    preferredZones: ['glasshouse', 'stone_patio'],
    canopyColorHex: 0x6f8b67,
    planterMaterial: 'terracotta_felt',
    heightTiles: 1.65,
    styleId: DEFAULT_FOLIAGE_STYLE_ID,
  },
  herb_planter_box: {
    id: 'herb_planter_box',
    label: 'Cedar Herb Box',
    footprint: { width: 1, height: 1 },
    preferredZones: ['stone_patio', 'entry_courtyard'],
    canopyColorHex: 0x61815a,
    planterMaterial: 'oak_dark',
    heightTiles: 0.72,
    styleId: DEFAULT_FOLIAGE_STYLE_ID,
  },
};
