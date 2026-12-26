/**
 * Hearth & Roast — Shared Exploded-View Blueprint Material Slot Contract
 *
 * Pure headless TypeScript schema (zero React, DOM, or PixiJS dependencies) shared
 * across BOTH Buildings & Rooms and Props & Assets workbenches for inspecting and
 * swapping material swatches on named 3D sub-mesh groups without mutating geometry.
 */

import type { MaterialSlotId, PropMaterialId } from '../../diorama-core/dioramaMaterials';
import { getSwatch } from '../../diorama-core/swatches';

export type BlueprintDomain = 'room' | 'prop';

export interface BlueprintProceduralOverride {
  brushGrain?: number;
  seamContrast?: number;
  roughness?: number;
}

export interface BlueprintMaterialSlot {
  /** Stable semantic identifier for the sub-mesh group (e.g. 'walls', 'floor', 'boiler_casing') */
  slotId: string;
  /** Underlying compiled mesh-batch material key in diorama-core */
  sourceMaterialKey: string;
  /** Human-readable display label shown on blueprint callouts and inspector */
  label: string;
  /** 3D separation vector [x, y, z] in Pixi3D scene space (y = up) at 100% explode */
  explodeOffset: readonly [number, number, number];
  /** Default swatch ID bound by the room/prop archetype */
  defaultSwatchId: string;
  /** Currently active swatch ID (either default or user-overridden) */
  swatchId: string;
  /** Optional per-slot procedural texture / surface response overrides */
  proceduralOverride?: BlueprintProceduralOverride;
}

export interface BlueprintSlotOverrideEntry {
  swatchId: string;
  proceduralOverride?: BlueprintProceduralOverride;
}

export type BlueprintSlotOverridesMap = Record<string, BlueprintSlotOverrideEntry>;

export interface ProjectedBlueprintAnchor {
  slotId: string;
  anchorX: number;
  anchorY: number;
  visible: boolean;
}

// ============================================================================
// 1. Buildings & Rooms Slot Metadata (Mapped to Architectural Batch Keys)
// ============================================================================

export type RoomBlueprintSourceKey = MaterialSlotId | 'sconce_brass' | 'window_glass';

interface RoomSlotMeta {
  slotId: string;
  label: string;
  explodeOffset: readonly [number, number, number];
}

export const ROOM_BLUEPRINT_SLOT_META: Record<RoomBlueprintSourceKey, RoomSlotMeta> = {
  cut_stone: {
    slotId: 'foundation',
    label: 'Plinth, Apron & Steps',
    explodeOffset: [0, -0.76, 0],
  },
  oak_floorboards: {
    slotId: 'floor',
    label: 'Honey Oak Floor',
    explodeOffset: [0, -0.24, 0],
  },
  cream_checker_tile: {
    slotId: 'floor',
    label: 'Cream Checker Floor',
    explodeOffset: [0, -0.24, 0],
  },
  terracotta_pavers: {
    slotId: 'floor',
    label: 'Terracotta Pavers',
    explodeOffset: [0, -0.24, 0],
  },
  flagstone: {
    slotId: 'floor',
    label: 'Courtyard Flagstone',
    explodeOffset: [0, -0.24, 0],
  },
  terracotta_brick: {
    slotId: 'dado_trim',
    label: 'Lower Dado & Partitions',
    explodeOffset: [0, 0.14, 0],
  },
  butter_cream_plaster: {
    slotId: 'walls',
    label: 'Plaster Walls, Piers & Bulkheads',
    explodeOffset: [0, 0.68, 0],
  },
  plaster_cap: {
    slotId: 'wall_cap',
    label: 'Cutaway Caps, Coping & Plugs',
    explodeOffset: [0, 1.38, 0],
  },
  umber_timber: {
    slotId: 'timber_framing',
    label: 'Eave Headers, Frames & Toe-Kicks',
    explodeOffset: [0, 1.24, 0],
  },
  sage_metal: {
    slotId: 'iron_framing',
    label: 'Vault Ribs & Cutaway Collar',
    explodeOffset: [0, 1.12, 0],
  },
  tinted_glass: {
    slotId: 'conservatory_glass',
    label: 'Canopy & Wall Glazing',
    explodeOffset: [0, 0.72, 0],
  },
  window_glass: {
    slotId: 'window_glazing',
    label: 'Arched Window Glazing',
    explodeOffset: [0.16, 0.88, 0.16],
  },
  sconce_brass: {
    slotId: 'windows_sconces',
    label: 'Geometric Sconces & Wall Rails',
    explodeOffset: [0.46, 0.96, 0.46],
  },
};

export const ROOM_SWATCH_LABELS: Record<RoomBlueprintSourceKey, { label: string; pack: string }> = {
  butter_cream_plaster: { label: 'Mottled Plaster', pack: 'Pack 01 · Plaster' },
  plaster_cap: { label: 'Plaster Wall Cap', pack: 'Pack 01 · Plaster' },
  terracotta_brick: { label: 'Terracotta Brick', pack: 'Pack 01 · Plaster' },
  terracotta_pavers: { label: 'Terracotta Pavers', pack: 'Pack 01 · Plaster' },
  oak_floorboards: { label: 'Honey Oak Planks', pack: 'Pack 02 · Timber' },
  umber_timber: { label: 'Umber Structural Timber', pack: 'Pack 02 · Timber' },
  cream_checker_tile: { label: 'Cream Checker Tile', pack: 'Pack 03 · Stone' },
  flagstone: { label: 'Courtyard Flagstone', pack: 'Pack 03 · Stone' },
  cut_stone: { label: 'Cut Stone Footing', pack: 'Pack 03 · Stone' },
  sage_metal: { label: 'Sage Wrought Iron', pack: 'Pack 04 · Iron & Glass' },
  tinted_glass: { label: 'Conservatory Glass', pack: 'Pack 04 · Iron & Glass' },
  sconce_brass: { label: 'Antique Brass', pack: 'Pack 04 · Fixtures' },
  window_glass: { label: 'Leaded Window Glass', pack: 'Pack 04 · Iron & Glass' },
};

export const ALL_ROOM_BLUEPRINT_SWATCHES: readonly RoomBlueprintSourceKey[] = [
  'butter_cream_plaster',
  'plaster_cap',
  'terracotta_brick',
  'terracotta_pavers',
  'oak_floorboards',
  'umber_timber',
  'cream_checker_tile',
  'flagstone',
  'cut_stone',
  'sage_metal',
  'sconce_brass',
  'tinted_glass',
  'window_glass',
] as const;

// ============================================================================
// 2. Props & Assets Slot Metadata (Universal + Hero Prop Semantic Mapping)
// ============================================================================

interface PropSlotMeta {
  slotId: string;
  label: string;
  /** Default vertical & radial explode bias [x, y, z] */
  explodeOffset: readonly [number, number, number];
}

export const PROP_SWATCH_DISPLAY_LABELS: Record<PropMaterialId, string> = {
  oak_top: 'Honey Oak',
  oak_dark: 'Roasted Oak',
  cream_panel: 'Butter Cream',
  toe_kick: 'Dark Toe Kick',
  espresso_metal: 'Espresso Iron',
  brass_accent: 'Satin Brass',
  ceramic_white: 'Ivory Ceramic',
  coffee_liquid: 'Espresso Roast',
  pastry_gold: 'Baked Pastry',
  sage_fabric: 'Sage Fabric',
  terracotta_felt: 'Terracotta Felt',
  water_basin: 'Clear Water',
  prop_glass: 'Blown Glass',
  highlight_amber: 'Amber Glow',
  prop_brass: 'Burnished Brass',
  prop_copper: 'Aged Copper',
  prop_burlap: 'Coarse Burlap',
  prop_chalkboard: 'Slate Chalkboard',
  prop_ceramic: 'Glazed Ceramic',
  prop_terracotta_pot: 'Terracotta Clay',
  prop_rug: 'Woven Tapestry',
  prop_foliage_card: 'Feathered Foliage',
};

const DEFAULT_PROP_SLOT_META: Record<PropMaterialId, PropSlotMeta> = {
  toe_kick: { slotId: 'base_plinth', label: 'Base Plinth', explodeOffset: [0, -0.22, 0] },
  oak_dark: { slotId: 'wood_frame', label: 'Roasted Oak Frame', explodeOffset: [-0.28, -0.06, 0.16] },
  oak_top: { slotId: 'counter_top', label: 'Honey Oak Deck', explodeOffset: [0, 0.28, 0] },
  cream_panel: { slotId: 'cabinet_panels', label: 'Cabinet Panels', explodeOffset: [0.28, 0.04, 0.2] },
  espresso_metal: { slotId: 'iron_chassis', label: 'Iron Chassis', explodeOffset: [0, -0.14, 0.24] },
  brass_accent: { slotId: 'brass_hardware', label: 'Brass Hardware', explodeOffset: [0.24, 0.26, 0.22] },
  prop_brass: { slotId: 'brass_body', label: 'Brass Assembly', explodeOffset: [0, 0.24, 0] },
  prop_copper: { slotId: 'copper_trim', label: 'Aged Copper Trim', explodeOffset: [0.34, 0.16, -0.12] },
  ceramic_white: { slotId: 'ceramic_ware', label: 'Ivory Ceramic', explodeOffset: [-0.26, 0.28, 0.26] },
  prop_ceramic: { slotId: 'glazed_vessels', label: 'Glazed Vessels', explodeOffset: [-0.28, 0.34, -0.14] },
  prop_glass: { slotId: 'glass_dome', label: 'Blown Glass', explodeOffset: [0.16, 0.44, -0.16] },
  coffee_liquid: { slotId: 'roast_fill', label: 'Espresso & Beans', explodeOffset: [0.18, 0.32, 0.18] },
  pastry_gold: { slotId: 'pastry_goods', label: 'Baked Goods', explodeOffset: [0, 0.34, 0.24] },
  sage_fabric: { slotId: 'sage_cushion', label: 'Sage Upholstery', explodeOffset: [0, 0.24, 0.2] },
  terracotta_felt: { slotId: 'felt_accent', label: 'Terracotta Cushion', explodeOffset: [-0.22, 0.26, 0.18] },
  water_basin: { slotId: 'water_basin', label: 'Basin Water', explodeOffset: [0, 0.22, 0.14] },
  highlight_amber: { slotId: 'warm_glow', label: 'Warm Lantern Glow', explodeOffset: [0, 0.38, 0.12] },
  prop_burlap: { slotId: 'burlap_sack', label: 'Burlap Sack', explodeOffset: [0, 0.16, 0] },
  prop_chalkboard: { slotId: 'slate_board', label: 'Chalkboard Slate', explodeOffset: [0, 0.18, 0.24] },
  prop_terracotta_pot: { slotId: 'terracotta_vessel', label: 'Terracotta Vessel', explodeOffset: [0, -0.18, 0] },
  prop_rug: { slotId: 'woven_rug', label: 'Woven Tapestry', explodeOffset: [0, 0.12, 0] },
  prop_foliage_card: { slotId: 'foliage_canopy', label: 'Botanical Canopy', explodeOffset: [0, 0.42, 0] },
};

/** Hero prop semantic slot overrides matching natural café component names */
const HERO_PROP_SLOT_OVERRIDES: Partial<
  Record<string, Partial<Record<PropMaterialId, PropSlotMeta>>>
> = {
  artisan_espresso_unit: {
    prop_brass: { slotId: 'boiler_casing', label: 'Boiler & Top Rail', explodeOffset: [0, 0.28, 0] },
    prop_copper: { slotId: 'copper_panels', label: 'Copper Side Panels', explodeOffset: [0.32, 0.24, -0.06] },
    espresso_metal: { slotId: 'drip_chassis', label: 'Base & Drip Chassis', explodeOffset: [0, 0.03, 0.18] },
    toe_kick: { slotId: 'drip_tray', label: 'Drip Tray Grate', explodeOffset: [0, 0.08, 0.34] },
    oak_dark: { slotId: 'portafilter', label: 'Portafilter & Knobs', explodeOffset: [-0.26, 0.14, 0.26] },
    ceramic_white: { slotId: 'gauge_dial', label: 'Gauge Dial & Cup', explodeOffset: [-0.24, 0.26, 0.22] },
    prop_ceramic: { slotId: 'warmed_cup', label: 'Top Ceramic Cup', explodeOffset: [-0.22, 0.46, -0.1] },
    prop_glass: { slotId: 'glass_hopper', label: 'Glass Bean Hopper', explodeOffset: [0.22, 0.5, -0.14] },
    coffee_liquid: { slotId: 'roast_beans', label: 'Espresso & Beans', explodeOffset: [0.22, 0.36, 0.16] },
  },
  copper_pourover_set: {
    oak_dark: { slotId: 'walnut_tray', label: 'Walnut Base Tray', explodeOffset: [0, -0.16, 0] },
    oak_top: { slotId: 'tray_inlay', label: 'Honey Oak Inlay', explodeOffset: [0, -0.04, 0.16] },
    prop_copper: { slotId: 'copper_kettle', label: 'Gooseneck Kettle', explodeOffset: [-0.32, 0.18, 0.08] },
    prop_brass: { slotId: 'stand_arm', label: 'Brass Pour Stand', explodeOffset: [0.3, 0.26, -0.14] },
    prop_ceramic: { slotId: 'v60_dripper', label: 'Ceramic Dripper', explodeOffset: [0.18, 0.42, 0.08] },
    prop_glass: { slotId: 'glass_carafe', label: 'Glass Carafe', explodeOffset: [0.18, 0.12, 0.26] },
    coffee_liquid: { slotId: 'brewed_coffee', label: 'Brewed Pour-Over', explodeOffset: [0.12, 0.24, 0.22] },
  },
  cafe_wall_clock: {
    prop_brass: { slotId: 'brass_bezel', label: 'Brass Bezel & Crown', explodeOffset: [0, 0.14, 0.2] },
    cream_panel: { slotId: 'clock_face', label: 'Enamel Clock Dial', explodeOffset: [0, 0.02, 0.36] },
    oak_dark: { slotId: 'clock_hands', label: 'Hands & Hour Ticks', explodeOffset: [0, -0.06, 0.52] },
  },
  coffee_block: {
    toe_kick: { slotId: 'base_plinth', label: 'Base Toe Kick', explodeOffset: [0, -0.26, 0] },
    oak_dark: { slotId: 'cabinet_frame', label: 'Cabinet Frame', explodeOffset: [-0.32, -0.06, 0.14] },
    cream_panel: { slotId: 'shaker_panels', label: 'Shaker Front Panels', explodeOffset: [0.28, 0.0, 0.28] },
    oak_top: { slotId: 'counter_slab', label: 'Oak Countertop', explodeOffset: [0, 0.22, 0] },
    prop_brass: { slotId: 'espresso_boiler', label: 'Espresso Housing', explodeOffset: [0.14, 0.46, -0.08] },
    prop_copper: { slotId: 'copper_piping', label: 'Copper Boiler & Steam', explodeOffset: [0.38, 0.42, 0.12] },
    espresso_metal: { slotId: 'drip_chassis', label: 'Group Head & Tray', explodeOffset: [-0.14, 0.38, 0.3] },
    prop_ceramic: { slotId: 'ceramic_cups', label: 'Espresso Cups', explodeOffset: [-0.32, 0.52, 0.2] },
  },
  tabletop_candle: {
    prop_brass: { slotId: 'candle_holder', label: 'Brass Saucer & Handle', explodeOffset: [0, -0.16, 0] },
    prop_copper: { slotId: 'candle_cup', label: 'Copper Cup Collar', explodeOffset: [0.2, 0.02, 0.14] },
    cream_panel: { slotId: 'wax_pillar', label: 'Beeswax Pillar', explodeOffset: [0, 0.22, 0] },
    oak_dark: { slotId: 'candle_wick', label: 'Cotton Wick', explodeOffset: [0, 0.38, 0] },
  },
  glasshouse_hanging_basket: {
    prop_brass: { slotId: 'brass_chains', label: 'Suspension Chains', explodeOffset: [0, 0.34, 0] },
    prop_terracotta_pot: { slotId: 'terracotta_bowl', label: 'Ribbed Clay Bowl', explodeOffset: [0, -0.26, 0] },
    oak_dark: { slotId: 'potting_soil', label: 'Potting Soil Bed', explodeOffset: [0, 0.08, 0] },
  },
  lounge_seat: {
    espresso_metal: { slotId: 'table_foot', label: 'Weighted Iron Base', explodeOffset: [0, -0.24, 0.22] },
    prop_brass: { slotId: 'brass_fillet', label: 'Brass Collar & Rim', explodeOffset: [0.22, 0.06, 0.24] },
    oak_dark: { slotId: 'cradle_shell', label: 'Oak Cradle & Pedestal', explodeOffset: [-0.26, -0.06, -0.14] },
    oak_top: { slotId: 'low_tabletop', label: 'Low Tabletop & Rim', explodeOffset: [0, 0.26, 0.16] },
    terracotta_felt: { slotId: 'bean_pouf', label: 'Terracotta Mochi Pouf', explodeOffset: [0, 0.16, -0.28] },
    cream_panel: { slotId: 'crescent_bolster', label: 'Crescent Back Bolster', explodeOffset: [-0.24, 0.3, -0.22] },
    ceramic_white: { slotId: 'latte_cups', label: 'Saucer Latte Cups', explodeOffset: [0.24, 0.42, 0.22] },
  },
  bistro_chair_cushion: {
    oak_dark: { slotId: 'cradle_bowl', label: 'Oak Nest Bowl & Feet', explodeOffset: [0, -0.22, 0] },
    oak_top: { slotId: 'crescent_rim', label: 'Curved Honey-Oak Rim', explodeOffset: [0, 0.22, -0.22] },
    terracotta_felt: { slotId: 'mochi_cushion', label: 'Cupped Mochi Cushion', explodeOffset: [0, 0.14, 0.2] },
    cream_panel: { slotId: 'nest_bolster', label: 'Wrap-Around Bolster', explodeOffset: [-0.22, 0.32, -0.18] },
  },
  break_nook: {
    oak_dark: { slotId: 'tatami_plinth', label: 'Oak Floor Plinth & Cove', explodeOffset: [0, -0.22, 0] },
    oak_top: { slotId: 'deck_ledge', label: 'Tatami Deck & Tea Ledge', explodeOffset: [0.24, 0.12, 0] },
    sage_fabric: { slotId: 'sage_poufs', label: 'Twin Sage Mochi Poufs', explodeOffset: [0, 0.24, 0.22] },
    terracotta_felt: { slotId: 'accent_mochi', label: 'Terracotta Mochi Pillow', explodeOffset: [-0.28, 0.34, -0.12] },
    ceramic_white: { slotId: 'barista_mug', label: 'Barista Breather Mug', explodeOffset: [0.32, 0.36, 0.18] },
  },
};

export function resolveRoomBlueprintSlots(
  presentSourceKeys: readonly RoomBlueprintSourceKey[],
  overrides: BlueprintSlotOverridesMap
): BlueprintMaterialSlot[] {
  const seenSlotIds = new Set<string>();
  const slots: BlueprintMaterialSlot[] = [];

  for (const sourceKey of presentSourceKeys) {
    const meta = ROOM_BLUEPRINT_SLOT_META[sourceKey];
    if (!meta) continue;
    const slotId = seenSlotIds.has(meta.slotId) ? `${meta.slotId}_${sourceKey}` : meta.slotId;
    seenSlotIds.add(slotId);
    const override = overrides[slotId];
    slots.push({
      slotId,
      sourceMaterialKey: sourceKey,
      label: meta.label,
      explodeOffset: meta.explodeOffset,
      defaultSwatchId: sourceKey,
      swatchId: override?.swatchId ?? sourceKey,
      proceduralOverride: override?.proceduralOverride,
    });
  }

  return slots;
}

export function resolvePropBlueprintSlots(
  propId: string,
  presentMaterials: readonly PropMaterialId[],
  overrides: BlueprintSlotOverridesMap
): BlueprintMaterialSlot[] {
  const heroMap = HERO_PROP_SLOT_OVERRIDES[propId];
  const seen = new Set<string>();
  const slots: BlueprintMaterialSlot[] = [];

  for (const matId of presentMaterials) {
    const meta = heroMap?.[matId] ?? DEFAULT_PROP_SLOT_META[matId];
    if (!meta) continue;
    const slotId = seen.has(meta.slotId) ? `${meta.slotId}_${matId}` : meta.slotId;
    seen.add(slotId);
    const override = overrides[slotId];
    slots.push({
      slotId,
      sourceMaterialKey: matId,
      label: meta.label,
      explodeOffset: meta.explodeOffset,
      defaultSwatchId: matId,
      swatchId: override?.swatchId ?? matId,
      proceduralOverride: override?.proceduralOverride,
    });
  }

  return slots;
}

/**
 * Pure immutable update helper for applying a swatch (and optional procedural
 * override) to either a single slot or all slots currently bound to the same swatch.
 */
export function applySlotSwatchOverride(
  slots: readonly BlueprintMaterialSlot[],
  currentOverrides: BlueprintSlotOverridesMap,
  targetSlotId: string,
  nextSwatchId: string,
  options?: {
    applyToAllMatching?: boolean;
    proceduralOverride?: BlueprintProceduralOverride;
  }
): BlueprintSlotOverridesMap {
  const targetSlot = slots.find((s) => s.slotId === targetSlotId);
  if (!targetSlot) return currentOverrides;

  const next: BlueprintSlotOverridesMap = { ...currentOverrides };
  const affectedSlots = options?.applyToAllMatching
    ? slots.filter((s) => s.swatchId === targetSlot.swatchId)
    : [targetSlot];

  for (const slot of affectedSlots) {
    const existingProc =
      options?.proceduralOverride !== undefined
        ? options.proceduralOverride
        : next[slot.slotId]?.proceduralOverride;

    const hasProcedural =
      existingProc !== undefined &&
      (existingProc.brushGrain !== undefined ||
        existingProc.seamContrast !== undefined ||
        existingProc.roughness !== undefined);

    if (nextSwatchId === slot.defaultSwatchId && !hasProcedural) {
      delete next[slot.slotId];
    } else {
      next[slot.slotId] = {
        swatchId: nextSwatchId,
        ...(hasProcedural ? { proceduralOverride: existingProc } : {}),
      };
    }
  }

  return next;
}

export function resetBlueprintSlot(
  currentOverrides: BlueprintSlotOverridesMap,
  targetSlotId: string
): BlueprintSlotOverridesMap {
  if (!(targetSlotId in currentOverrides)) return currentOverrides;
  const next: BlueprintSlotOverridesMap = { ...currentOverrides };
  delete next[targetSlotId];
  return next;
}

export function countModifiedBlueprintSlots(
  slots: readonly BlueprintMaterialSlot[]
): number {
  let count = 0;
  for (const s of slots) {
    const hasProc =
      s.proceduralOverride !== undefined &&
      (s.proceduralOverride.brushGrain !== undefined ||
        s.proceduralOverride.seamContrast !== undefined ||
        s.proceduralOverride.roughness !== undefined);
    if (s.swatchId !== s.defaultSwatchId || hasProc) {
      count++;
    }
  }
  return count;
}

export function serializeBlueprintComposite(
  slots: readonly BlueprintMaterialSlot[]
): Array<{
  slotId: string;
  label: string;
  defaultSwatchId: string;
  swatchId: string;
  modified: boolean;
  proceduralOverride?: BlueprintProceduralOverride;
}> {
  return slots.map((s) => {
    const hasProc =
      s.proceduralOverride !== undefined &&
      (s.proceduralOverride.brushGrain !== undefined ||
        s.proceduralOverride.seamContrast !== undefined ||
        s.proceduralOverride.roughness !== undefined);
    return {
      slotId: s.slotId,
      label: s.label,
      defaultSwatchId: s.defaultSwatchId,
      swatchId: s.swatchId,
      modified: s.swatchId !== s.defaultSwatchId || hasProc,
      ...(hasProc ? { proceduralOverride: s.proceduralOverride } : {}),
    };
  });
}

export function getBlueprintSwatchDisplayName(
  domain: BlueprintDomain,
  swatchId: string,
  activePackId?: Parameters<typeof getSwatch>[1]
): string {
  if (swatchId.includes('.')) {
    const sw = getSwatch(swatchId, activePackId);
    if (sw) return sw.label;
  }
  if (domain === 'room') {
    return ROOM_SWATCH_LABELS[swatchId as RoomBlueprintSourceKey]?.label ?? swatchId;
  }
  return PROP_SWATCH_DISPLAY_LABELS[swatchId as PropMaterialId] ?? swatchId;
}

export function serializeBlueprintSlotJson(
  domain: BlueprintDomain,
  slot: BlueprintMaterialSlot
): string {
  const hasProc =
    slot.proceduralOverride !== undefined &&
    (slot.proceduralOverride.brushGrain !== undefined ||
      slot.proceduralOverride.seamContrast !== undefined ||
      slot.proceduralOverride.roughness !== undefined);

  return JSON.stringify(
    {
      schema: 'hearth-roast-blueprint-slot-v1',
      domain,
      slotId: slot.slotId,
      label: slot.label,
      sourceMaterialKey: slot.sourceMaterialKey,
      defaultSwatchId: slot.defaultSwatchId,
      swatchId: slot.swatchId,
      swatchLabel: getBlueprintSwatchDisplayName(domain, slot.swatchId),
      modified: slot.swatchId !== slot.defaultSwatchId || hasProc,
      ...(hasProc ? { proceduralOverride: slot.proceduralOverride } : {}),
    },
    null,
    2
  );
}

