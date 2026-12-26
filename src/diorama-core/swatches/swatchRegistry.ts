/**
 * Hearth & Roast — Unified Swatch Registry & Backward-Compatible Alias Resolver
 *
 * Single source of truth across Buildings & Rooms, Props & Assets, and the
 * Swatches Studio tab. Supports Packs 01–07, category filtering, search,
 * live procedural override merging, "Used By" cross-reference lookup, and
 * seamless resolution of all legacy room & prop material IDs.
 */

import type {
  StylePack,
  StylePackId,
  SwatchCategory,
  SwatchDefinition,
  SwatchProceduralParams,
  SwatchUsageReference,
} from './types';
import { PACK_01_CORE_HYBRID } from './packs/pack_01_core_hybrid';
import { PACK_02_DREAMY_WORKSHOP } from './packs/pack_02_dreamy_workshop';
import { PACK_03_FOGGY_COAST } from './packs/pack_03_foggy_coast';
import { PACK_04_ALPINE_HEARTH } from './packs/pack_04_alpine_hearth';
import { PACK_05_VICTORIAN_GLASSHOUSE } from './packs/pack_05_victorian_glasshouse';
import { PACK_06_ESPRESSO_STEAM } from './packs/pack_06_espresso_steam';
import { PACK_07_MED_TERRACOTTA } from './packs/pack_07_med_terracotta';
import { PACK_08_PASTEL_CONFECTIONERY } from './packs/pack_08_pastel_confectionery';
import { PACK_09_NORDIC_HYGGE } from './packs/pack_09_nordic_hygge';
import { PACK_10_MIDNIGHT_JAZZ } from './packs/pack_10_midnight_jazz';
import { PACK_11_WATERCOLOR_INK } from './packs/pack_11_watercolor_ink';
import { PACK_12_RISO_PASTEL } from './packs/pack_12_riso_pastel';
import { PACK_13_PENCIL_SKETCH } from './packs/pack_13_pencil_sketch';
import { PACK_14_CUT_PAPER } from './packs/pack_14_cut_paper';
import { PACK_15_CHALK_MILK_PAINT } from './packs/pack_15_chalk_milk_paint';

export const DEFAULT_STYLE_PACK_ID: StylePackId = 'pack_01_core_hybrid';

const STYLE_PACK_LIST: readonly StylePack[] = [
  PACK_01_CORE_HYBRID,
  PACK_02_DREAMY_WORKSHOP,
  PACK_03_FOGGY_COAST,
  PACK_04_ALPINE_HEARTH,
  PACK_05_VICTORIAN_GLASSHOUSE,
  PACK_06_ESPRESSO_STEAM,
  PACK_07_MED_TERRACOTTA,
  PACK_08_PASTEL_CONFECTIONERY,
  PACK_09_NORDIC_HYGGE,
  PACK_10_MIDNIGHT_JAZZ,
  PACK_11_WATERCOLOR_INK,
  PACK_12_RISO_PASTEL,
  PACK_13_PENCIL_SKETCH,
  PACK_14_CUT_PAPER,
  PACK_15_CHALK_MILK_PAINT,
] as const;

const STYLE_PACK_MAP: Record<StylePackId, StylePack> = STYLE_PACK_LIST.reduce(
  (acc, pack) => {
    acc[pack.id] = pack;
    return acc;
  },
  {} as Record<StylePackId, StylePack>
);

/**
 * Backward-compatible legacy room & prop material IDs mapped cleanly into
 * canonical swatch IDs inside Pack 01 / Pack 02 (and pack-aware equivalents
 * below so switching Style Packs re-skins legacy slots gracefully).
 */
export const LEGACY_SWATCH_ALIASES: Record<string, string> = {
  // Architectural Room Slots (Packs 01–04)
  butter_cream_plaster: 'plaster.mottled_cream',
  plaster_cap: 'plaster.wall_cap',
  terracotta_brick: 'masonry.terracotta_brick',
  terracotta_pavers: 'masonry.terracotta_pavers',
  oak_floorboards: 'timber.oak_honey',
  umber_timber: 'timber.umber_structural',
  cream_checker_tile: 'ceramic.glazed_ivory',
  flagstone: 'masonry.flagstone',
  cut_stone: 'masonry.cut_stone',
  sage_metal: 'metal.verdigris_iron',
  tinted_glass: 'glass.conservatory_glass',
  sconce_brass: 'metal.brass_antique',
  window_glass: 'glass.leaded_window',

  // Prop Material Slots (Pack 05A & Counters)
  prop_brass: 'metal.burnished_brass',
  prop_copper: 'metal.copper_aged',
  prop_burlap: 'textile.coffee_sack_burlap',
  prop_chalkboard: 'masonry.slate_chalkboard',
  prop_ceramic: 'ceramic.glazed_ivory',
  prop_terracotta_pot: 'masonry.terracotta_brick',
  prop_rug: 'textile.terracotta_felt',
  prop_foliage_card: 'textile.feathered_foliage',
  oak_top: 'timber.oak_honey',
  oak_dark: 'timber.umber_structural',
  cream_panel: 'plaster.mottled_cream',
  toe_kick: 'timber.dark_toe_kick',
  espresso_metal: 'metal.iron_espresso',
  brass_accent: 'metal.brass_accent',
  ceramic_white: 'ceramic.ivory_ceramic',
  coffee_liquid: 'textile.espresso_roast',
  pastry_gold: 'textile.pastry_gold',
  sage_fabric: 'textile.sage_fabric',
  terracotta_felt: 'textile.terracotta_felt',
  water_basin: 'glass.blown_glass',
  prop_glass: 'glass.blown_glass',
  highlight_amber: 'ceramic.amber_glow',
};

/**
 * Pack-specific fallback mapping so legacy architectural/prop IDs resolve to an
 * authentic swatch inside whichever Style Pack is currently active.
 */
const PACK_LEGACY_ROLE_MAP: Record<StylePackId, Partial<Record<string, string>>> = {
  pack_01_core_hybrid: {
    butter_cream_plaster: 'plaster.mottled_cream',
    plaster_cap: 'plaster.wall_cap',
    terracotta_brick: 'masonry.terracotta_brick',
    terracotta_pavers: 'masonry.terracotta_pavers',
    oak_floorboards: 'timber.oak_honey',
    umber_timber: 'timber.umber_structural',
    cream_checker_tile: 'ceramic.glazed_ivory',
    flagstone: 'masonry.flagstone',
    cut_stone: 'masonry.cut_stone',
    sage_metal: 'metal.iron_espresso',
    tinted_glass: 'glass.leaded_window',
    sconce_brass: 'metal.brass_antique',
    window_glass: 'glass.leaded_window',
    prop_brass: 'metal.brass_antique',
    prop_copper: 'metal.copper_aged',
    espresso_metal: 'metal.iron_espresso',
    oak_top: 'timber.oak_honey',
    oak_dark: 'timber.umber_structural',
    toe_kick: 'timber.dark_toe_kick',
    cream_panel: 'plaster.mottled_cream',
    prop_ceramic: 'ceramic.glazed_ivory',
    ceramic_white: 'ceramic.glazed_ivory',
    prop_glass: 'glass.leaded_window',
    coffee_liquid: 'textile.espresso_roast',
    sage_fabric: 'textile.sage_fabric',
  },
  pack_02_dreamy_workshop: {
    butter_cream_plaster: 'plaster.butter_cream',
    plaster_cap: 'plaster.butter_cream',
    oak_floorboards: 'timber.honey_oak',
    umber_timber: 'timber.roasted_oak',
    sconce_brass: 'metal.burnished_brass',
    window_glass: 'glass.blown_glass',
    tinted_glass: 'glass.blown_glass',
    prop_brass: 'metal.burnished_brass',
    prop_copper: 'metal.polished_copper',
    brass_accent: 'metal.brass_accent',
    espresso_metal: 'metal.espresso_metal',
    oak_top: 'timber.honey_oak',
    oak_dark: 'timber.roasted_oak',
    toe_kick: 'timber.dark_toe_kick_pbr',
    cream_panel: 'plaster.butter_cream',
    ceramic_white: 'ceramic.ivory_ceramic',
    prop_ceramic: 'ceramic.ivory_ceramic',
    coffee_liquid: 'ceramic.coffee_liquid',
    pastry_gold: 'textile.pastry_gold',
    prop_glass: 'glass.blown_glass',
    highlight_amber: 'ceramic.amber_glow',
    terracotta_felt: 'textile.terracotta_felt',
    prop_chalkboard: 'masonry.slate_chalkboard',
    prop_foliage_card: 'textile.feathered_foliage',
  },
  pack_03_foggy_coast: {
    butter_cream_plaster: 'plaster.foggy_whitewash',
    plaster_cap: 'plaster.foggy_whitewash',
    terracotta_brick: 'masonry.lobster_brick',
    terracotta_pavers: 'masonry.maritime_slate',
    oak_floorboards: 'timber.weathered_driftwood',
    umber_timber: 'timber.coastal_pier_oak',
    flagstone: 'masonry.sea_salt_flagstone',
    cut_stone: 'masonry.maritime_slate',
    sage_metal: 'metal.verdigris_copper',
    tinted_glass: 'glass.misty_glass',
    window_glass: 'glass.misty_glass',
    sconce_brass: 'metal.barnacle_brass',
    prop_brass: 'metal.barnacle_brass',
    prop_copper: 'metal.verdigris_copper',
    espresso_metal: 'metal.deep_abyssal_iron',
    oak_top: 'timber.weathered_driftwood',
    oak_dark: 'timber.salted_cedar',
    prop_burlap: 'textile.canvas_tarpaulin',
    prop_foliage_card: 'textile.seaweed_kelp',
  },
  pack_04_alpine_hearth: {
    butter_cream_plaster: 'plaster.hearth_ash_mortar',
    plaster_cap: 'plaster.hearth_ash_mortar',
    terracotta_brick: 'masonry.alpine_splitstone',
    terracotta_pavers: 'masonry.flint_river_rock',
    oak_floorboards: 'timber.aged_larch_wood',
    umber_timber: 'timber.rough_hewn_cedar',
    cut_stone: 'masonry.alpine_splitstone',
    flagstone: 'masonry.mountain_slate',
    sage_metal: 'metal.oiled_forge_steel',
    sconce_brass: 'metal.copper_kettle',
    prop_brass: 'metal.copper_kettle',
    prop_copper: 'metal.copper_kettle',
    espresso_metal: 'metal.cast_iron_skillet',
    oak_top: 'timber.aged_larch_wood',
    oak_dark: 'timber.smoked_pine',
    toe_kick: 'timber.charred_log',
    sage_fabric: 'textile.highland_wool_plaid',
    terracotta_felt: 'textile.lodge_felt',
    highlight_amber: 'ceramic.warm_honeycomb',
  },
  pack_05_victorian_glasshouse: {
    butter_cream_plaster: 'ceramic.crackle_glaze',
    plaster_cap: 'plaster.fern_green_paint',
    terracotta_brick: 'masonry.victorian_terracotta',
    terracotta_pavers: 'masonry.conservatory_pavers',
    oak_floorboards: 'timber.greenhouse_woodwork',
    umber_timber: 'metal.forged_iron_rib',
    flagstone: 'masonry.damp_flagstone',
    cut_stone: 'masonry.charcoal_grouting',
    sage_metal: 'metal.verdigris_iron',
    tinted_glass: 'glass.conservatory_glass',
    window_glass: 'glass.leaded_zinc',
    sconce_brass: 'metal.patina_brass',
    prop_brass: 'metal.patina_brass',
    prop_copper: 'metal.verdigris_iron',
    prop_ceramic: 'ceramic.crackle_glaze',
    sage_fabric: 'textile.sage_velvet',
    prop_terracotta_pot: 'plaster.botanical_terra',
  },
  pack_06_espresso_steam: {
    butter_cream_plaster: 'plaster.smoked_plaster',
    plaster_cap: 'plaster.smoked_plaster',
    terracotta_brick: 'masonry.dark_espresso_brick',
    terracotta_pavers: 'masonry.carbon_slate_counter',
    oak_floorboards: 'timber.roasted_walnut',
    umber_timber: 'timber.burnt_umber_trim',
    cut_stone: 'masonry.soot_mortar_stone',
    flagstone: 'masonry.carbon_slate_counter',
    sage_metal: 'metal.riveted_steel_plate',
    sconce_brass: 'metal.brass_steam_valve',
    window_glass: 'glass.pressure_gauge_glass',
    prop_brass: 'metal.brass_steam_valve',
    prop_copper: 'metal.steam_pipe_copper',
    espresso_metal: 'metal.blackened_boiler_iron',
    brass_accent: 'metal.oil_rubbed_bronze',
    oak_top: 'timber.roasted_walnut',
    oak_dark: 'timber.charred_roaster_oak',
    prop_burlap: 'textile.coffee_sack_burlap',
    prop_ceramic: 'ceramic.crema_glaze',
    prop_glass: 'glass.pressure_gauge_glass',
  },
  pack_07_med_terracotta: {
    butter_cream_plaster: 'plaster.sun_bleached_limewash',
    plaster_cap: 'plaster.hand_troweled_mortar',
    terracotta_brick: 'masonry.amalfi_terracotta',
    terracotta_pavers: 'masonry.terracotta_roof_tile',
    oak_floorboards: 'timber.olivewood',
    umber_timber: 'timber.weathered_cypress',
    cut_stone: 'masonry.sunlit_limestone',
    flagstone: 'masonry.warm_travertine',
    sage_metal: 'metal.verdigris_balcony_iron',
    tinted_glass: 'glass.sea_breeze_glass',
    window_glass: 'glass.sea_breeze_glass',
    sconce_brass: 'metal.sun_warmed_brass',
    prop_brass: 'metal.sun_warmed_brass',
    prop_copper: 'masonry.amalfi_terracotta',
    prop_ceramic: 'ceramic.majolica_ceramic',
    oak_top: 'timber.olivewood',
    oak_dark: 'timber.weathered_cypress',
    prop_foliage_card: 'textile.olive_leaf_foliage',
    terracotta_felt: 'textile.striped_awning_linen',
  },
  pack_08_pastel_confectionery: {
    butter_cream_plaster: 'plaster.rose_blush_plaster',
    plaster_cap: 'plaster.buttercream_glaze',
    terracotta_brick: 'masonry.confectionery_tile',
    terracotta_pavers: 'masonry.flour_sift_stone',
    oak_floorboards: 'timber.warm_milk_oak',
    umber_timber: 'timber.toasted_hazelnut',
    cut_stone: 'masonry.flour_sift_stone',
    flagstone: 'masonry.confectionery_tile',
    cream_checker_tile: 'ceramic.glazed_ceramic_pink',
    sage_metal: 'metal.pastry_brass',
    sconce_brass: 'metal.pastry_brass',
    prop_brass: 'metal.pastry_brass',
    prop_copper: 'metal.candied_copper',
    espresso_metal: 'masonry.powdered_chalkboard',
    oak_top: 'timber.warm_milk_oak',
    oak_dark: 'timber.toasted_crust_trim',
    prop_ceramic: 'ceramic.glazed_ceramic_pink',
    prop_burlap: 'textile.woven_wicker',
    sage_fabric: 'textile.sage_macaron',
    terracotta_felt: 'textile.linen_cafe_curtain',
  },
  pack_09_nordic_hygge: {
    butter_cream_plaster: 'plaster.chalky_nord_plaster',
    plaster_cap: 'plaster.nordic_blue_spruce',
    terracotta_brick: 'masonry.hearth_ash_brick',
    terracotta_pavers: 'masonry.tumbled_slate',
    oak_floorboards: 'timber.bleached_birch',
    umber_timber: 'timber.alder_root_trim',
    cut_stone: 'masonry.river_pebble_granite',
    flagstone: 'masonry.tumbled_slate',
    sage_metal: 'metal.matt_zinc_trim',
    sconce_brass: 'metal.raw_pewter',
    prop_brass: 'metal.raw_pewter',
    prop_copper: 'metal.matt_zinc_trim',
    espresso_metal: 'metal.matt_zinc_trim',
    oak_top: 'timber.pale_ash_timber',
    oak_dark: 'timber.alder_root_trim',
    prop_ceramic: 'ceramic.unglazed_stoneware',
    prop_foliage_card: 'textile.dark_juniper',
    sage_fabric: 'textile.nordic_lichen_green',
    terracotta_felt: 'textile.soft_wool_felt',
    prop_burlap: 'textile.linen_scrim',
  },
  pack_10_midnight_jazz: {
    butter_cream_plaster: 'plaster.charcoal_plaster',
    plaster_cap: 'plaster.midnight_indigo_lacquer',
    terracotta_brick: 'masonry.black_marble_rib',
    terracotta_pavers: 'masonry.midnight_terrazzo',
    oak_floorboards: 'timber.burnt_umber_timber',
    umber_timber: 'timber.dark_walnut_burl',
    cut_stone: 'masonry.midnight_terrazzo',
    flagstone: 'masonry.black_marble_rib',
    sage_metal: 'metal.oil_polished_brass',
    tinted_glass: 'glass.fluted_lounge_glass',
    window_glass: 'glass.fluted_lounge_glass',
    sconce_brass: 'metal.lounge_brass_sconce',
    prop_brass: 'metal.burnished_jazz_gold',
    prop_copper: 'metal.brass_inlay_trim',
    espresso_metal: 'timber.dark_baseboard_plinth',
    oak_top: 'timber.dark_walnut_burl',
    oak_dark: 'timber.dark_baseboard_plinth',
    prop_glass: 'glass.smoked_mirror',
    sage_fabric: 'textile.emerald_velvet',
    terracotta_felt: 'textile.cabaret_velvet_red',
    prop_burlap: 'textile.toasted_cane_webb',
  },
  pack_11_watercolor_ink: {
    butter_cream_plaster: 'plaster.chamomile_cream',
    plaster_cap: 'plaster.paper_white_plaster',
    terracotta_brick: 'masonry.crushed_brick_wash',
    terracotta_pavers: 'masonry.thinned_slate_wash',
    oak_floorboards: 'timber.biscuit_dough',
    umber_timber: 'timber.diluted_bark_brown',
    cut_stone: 'masonry.thinned_slate_wash',
    flagstone: 'masonry.thinned_slate_wash',
    sage_metal: 'metal.diluted_sepia_ink',
    tinted_glass: 'glass.pale_sky_wash',
    window_glass: 'glass.pale_sky_wash',
    sconce_brass: 'metal.diluted_sepia_ink',
    prop_brass: 'metal.diluted_sepia_ink',
    prop_copper: 'masonry.crushed_brick_wash',
    espresso_metal: 'metal.faded_charcoal_ink',
    oak_top: 'timber.faded_wood_wash',
    oak_dark: 'timber.diluted_bark_brown',
    prop_ceramic: 'ceramic.mint_tea_glaze',
    prop_glass: 'glass.pale_sky_wash',
    prop_foliage_card: 'textile.dry_brush_moss',
    sage_fabric: 'textile.washed_pistachio',
    prop_burlap: 'textile.spun_straw',
  },
  pack_12_riso_pastel: {
    butter_cream_plaster: 'plaster.peach_cream_ink',
    plaster_cap: 'plaster.oatmeal_cardstock',
    terracotta_brick: 'masonry.clay_brick_stamp',
    terracotta_pavers: 'masonry.rust_orange_stamp',
    oak_floorboards: 'timber.woodblock_honey',
    umber_timber: 'timber.smoked_umber_riso',
    cut_stone: 'plaster.oatmeal_cardstock',
    flagstone: 'masonry.clay_brick_stamp',
    sage_metal: 'metal.dusty_teal_stamp',
    tinted_glass: 'glass.pale_blue_riso',
    window_glass: 'glass.pale_blue_riso',
    sconce_brass: 'metal.dusty_teal_stamp',
    prop_brass: 'plaster.pastel_butter_riso',
    prop_copper: 'masonry.rust_orange_stamp',
    espresso_metal: 'metal.charcoal_linocut',
    oak_top: 'timber.woodblock_honey',
    oak_dark: 'timber.smoked_umber_riso',
    prop_ceramic: 'ceramic.spearmint_screen',
    prop_glass: 'glass.pale_blue_riso',
    prop_foliage_card: 'textile.wheat_grass_ink',
    sage_fabric: 'textile.seafoam_block',
    terracotta_felt: 'textile.lilac_ink_wash',
  },
  pack_13_pencil_sketch: {
    butter_cream_plaster: 'plaster.cream_cardstock',
    plaster_cap: 'plaster.buttercup_yellow_pencil',
    terracotta_brick: 'masonry.terracotta_pencil',
    terracotta_pavers: 'masonry.slate_pebble_pencil',
    oak_floorboards: 'timber.honey_wax_wood',
    umber_timber: 'timber.smoked_umber_pencil',
    cut_stone: 'masonry.slate_pebble_pencil',
    flagstone: 'masonry.slate_pebble_pencil',
    sage_metal: 'metal.deep_slate_pencil',
    tinted_glass: 'glass.chalky_sky_blue',
    window_glass: 'glass.chalky_sky_blue',
    sconce_brass: 'timber.honey_wax_wood',
    prop_brass: 'timber.honey_wax_wood',
    prop_copper: 'plaster.apricot_crayon',
    espresso_metal: 'metal.deep_slate_pencil',
    oak_top: 'timber.ginger_wood_pencil',
    oak_dark: 'timber.smoked_umber_pencil',
    prop_ceramic: 'ceramic.lavender_pencil',
    prop_glass: 'glass.chalky_sky_blue',
    prop_foliage_card: 'textile.pencil_pine_green',
    sage_fabric: 'textile.pale_celery_green',
    prop_burlap: 'timber.cardboard_kraft',
  },
  pack_14_cut_paper: {
    butter_cream_plaster: 'plaster.vanilla_cream_paper',
    plaster_cap: 'plaster.pastel_apricot_paper',
    terracotta_brick: 'masonry.terracotta_construction',
    terracotta_pavers: 'masonry.slate_blue_paper',
    oak_floorboards: 'timber.ginger_wood_cutout',
    umber_timber: 'timber.nutmeg_brown_paper',
    cut_stone: 'masonry.slate_blue_paper',
    flagstone: 'masonry.slate_blue_paper',
    sage_metal: 'metal.charcoal_construction',
    tinted_glass: 'glass.sky_blue_paper',
    window_glass: 'glass.sky_blue_paper',
    sconce_brass: 'plaster.buttercup_paper',
    prop_brass: 'plaster.buttercup_paper',
    prop_copper: 'masonry.terracotta_construction',
    espresso_metal: 'metal.charcoal_construction',
    oak_top: 'timber.oatmeal_fibered_paper',
    oak_dark: 'timber.nutmeg_brown_paper',
    prop_ceramic: 'ceramic.mint_cream_cutout',
    prop_glass: 'glass.sky_blue_paper',
    prop_foliage_card: 'textile.fern_green_paper',
    sage_fabric: 'textile.dusty_sage_cutout',
    terracotta_felt: 'textile.lavender_paper',
  },
  pack_15_chalk_milk_paint: {
    butter_cream_plaster: 'plaster.cream_milk_paint',
    plaster_cap: 'plaster.oatmeal_chalkwash',
    terracotta_brick: 'masonry.muted_brick_pastel',
    terracotta_pavers: 'masonry.folk_red_oxide',
    oak_floorboards: 'timber.honey_biscuit_chalk',
    umber_timber: 'timber.folk_walnut_stain',
    cut_stone: 'plaster.oatmeal_chalkwash',
    flagstone: 'masonry.muted_brick_pastel',
    sage_metal: 'metal.chalkboard_sage',
    tinted_glass: 'glass.robins_egg_milk',
    window_glass: 'glass.robins_egg_milk',
    sconce_brass: 'plaster.pale_primrose_chalk',
    prop_brass: 'plaster.pale_primrose_chalk',
    prop_copper: 'masonry.folk_red_oxide',
    espresso_metal: 'metal.charcoal_chalk_dust',
    oak_top: 'timber.acorn_brown_milk',
    oak_dark: 'timber.folk_walnut_stain',
    prop_ceramic: 'ceramic.bluebell_chalk',
    prop_glass: 'glass.robins_egg_milk',
    prop_foliage_card: 'textile.dried_thyme_milk',
    sage_fabric: 'textile.chalky_lavender',
    prop_burlap: 'textile.stenciled_lace_cream',
  },
};

/** Cross-references tying swatches & legacy slots back to Rooms and Props */
const SWATCH_USAGE_TABLE: readonly SwatchUsageReference[] = [
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Plaster Wall Bays', legacyKey: 'butter_cream_plaster' },
  { domain: 'room', assetLabel: 'Pantry & Prep', slotLabel: 'Upper Plaster Walls', legacyKey: 'butter_cream_plaster' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Plaster Wall Coping', legacyKey: 'plaster_cap' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Dado & Brick Plinth', legacyKey: 'terracotta_brick' },
  { domain: 'room', assetLabel: 'Hearth Lounge', slotLabel: 'Terracotta Pavers', legacyKey: 'terracotta_pavers' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Honey Oak Floor', legacyKey: 'oak_floorboards' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Timber Posts & Trim', legacyKey: 'umber_timber' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Stone Footing & Steps', legacyKey: 'cut_stone' },
  { domain: 'room', assetLabel: 'Entry Courtyard', slotLabel: 'Courtyard Flagstone', legacyKey: 'flagstone' },
  { domain: 'room', assetLabel: 'Pantry & Prep', slotLabel: 'Cream Checker Floor', legacyKey: 'cream_checker_tile' },
  { domain: 'room', assetLabel: 'Glasshouse', slotLabel: 'Wrought-Iron Frame', legacyKey: 'sage_metal' },
  { domain: 'room', assetLabel: 'Glasshouse', slotLabel: 'Conservatory Glazing', legacyKey: 'tinted_glass' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Arched Window Panes', legacyKey: 'window_glass' },
  { domain: 'room', assetLabel: 'Brew Hall', slotLabel: 'Brass Wall Sconces', legacyKey: 'sconce_brass' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Boiler & Top Rail', legacyKey: 'prop_brass' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Copper Side Panels', legacyKey: 'prop_copper' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Base & Drip Chassis', legacyKey: 'espresso_metal' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Drip Tray Grate', legacyKey: 'toe_kick' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Portafilter & Knobs', legacyKey: 'oak_dark' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Glass Bean Hopper', legacyKey: 'prop_glass' },
  { domain: 'prop', assetLabel: 'Brass Espresso Machine', slotLabel: 'Top Ceramic Cup', legacyKey: 'prop_ceramic' },
  { domain: 'prop', assetLabel: 'Coffee Block Counter', slotLabel: 'Oak Countertop', legacyKey: 'oak_top' },
  { domain: 'prop', assetLabel: 'Coffee Block Counter', slotLabel: 'Shaker Front Panels', legacyKey: 'cream_panel' },
  { domain: 'prop', assetLabel: 'Copper Pour-Over Set', slotLabel: 'Gooseneck Kettle', legacyKey: 'prop_copper' },
  { domain: 'prop', assetLabel: 'Roasted Bean Sacks', slotLabel: 'Burlap Sack', legacyKey: 'prop_burlap' },
  { domain: 'prop', assetLabel: 'Sidewalk A-Frame Board', slotLabel: 'Chalkboard Slate', legacyKey: 'prop_chalkboard' },
  { domain: 'prop', assetLabel: 'Hanging Fern Basket', slotLabel: 'Botanical Canopy', legacyKey: 'prop_foliage_card' },
  { domain: 'prop', assetLabel: 'Staff Rest Nest', slotLabel: 'Sage Mochi Pouf', legacyKey: 'sage_fabric' },
  { domain: 'prop', assetLabel: 'Cozy Bean Nest Pod', slotLabel: 'Terracotta Bean Pouf', legacyKey: 'terracotta_felt' },
];

export type SwatchOverridesRecord = Record<
  string,
  {
    roughness?: number;
    metalness?: number;
    proceduralParams?: Partial<SwatchProceduralParams>;
  }
>;

export function makeSwatchOverrideKey(packId: StylePackId, swatchId: string): string {
  return `${packId}::${swatchId}`;
}

export function getStylePacks(): readonly StylePack[] {
  return STYLE_PACK_LIST;
}

export function getStylePack(packId: StylePackId = DEFAULT_STYLE_PACK_ID): StylePack {
  return STYLE_PACK_MAP[packId] ?? PACK_01_CORE_HYBRID;
}

/**
 * Resolves a canonical or legacy swatch ID into a canonical swatch ID inside the
 * requested pack (or globally across packs if the ID belongs to another pack).
 */
export function resolveLegacySwatchId(
  id: string,
  packId: StylePackId = DEFAULT_STYLE_PACK_ID
): string {
  const pack = getStylePack(packId);
  if (Object.hasOwn(pack.swatches, id)) return id;

  // Check pack-specific legacy role mapping first
  const roleMap = Object.hasOwn(PACK_LEGACY_ROLE_MAP, pack.id)
    ? PACK_LEGACY_ROLE_MAP[pack.id]
    : undefined;
  const packMapped = roleMap && Object.hasOwn(roleMap, id) ? roleMap[id] : undefined;
  if (packMapped && Object.hasOwn(pack.swatches, packMapped)) {
    return packMapped;
  }

  // Check global legacy alias
  const globalAlias = Object.hasOwn(LEGACY_SWATCH_ALIASES, id)
    ? LEGACY_SWATCH_ALIASES[id]
    : undefined;
  if (globalAlias) {
    return globalAlias;
  }

  return id;
}

/**
 * Retrieves a `SwatchDefinition` by canonical ID or backward-compatible legacy ID.
 * Searches the requested pack first, then falls back across all registered packs
 * so saved JSON presets referencing any pack or legacy key never break.
 */
export function getSwatch(
  id: string,
  packId: StylePackId = DEFAULT_STYLE_PACK_ID,
  overrides?: SwatchOverridesRecord
): SwatchDefinition | undefined {
  const pack = getStylePack(packId);
  const resolvedId = resolveLegacySwatchId(id, packId);

  let found: SwatchDefinition | undefined = Object.hasOwn(pack.swatches, resolvedId)
    ? pack.swatches[resolvedId]
    : Object.hasOwn(pack.swatches, id)
      ? pack.swatches[id]
      : undefined;
  let foundPackId: StylePackId = pack.id;

  if (!found) {
    for (const candidatePack of STYLE_PACK_LIST) {
      if (Object.hasOwn(candidatePack.swatches, resolvedId)) {
        found = candidatePack.swatches[resolvedId];
        foundPackId = candidatePack.id;
        break;
      }
      if (Object.hasOwn(candidatePack.swatches, id)) {
        found = candidatePack.swatches[id];
        foundPackId = candidatePack.id;
        break;
      }
    }
  }

  if (!found) return undefined;

  if (!overrides) return found;
  const ov = overrides[makeSwatchOverrideKey(foundPackId, found.id)];
  if (!ov) return found;

  return {
    ...found,
    roughness: ov.roughness ?? found.roughness,
    metalness: ov.metalness ?? found.metalness,
    proceduralParams: {
      ...found.proceduralParams,
      ...(ov.proceduralParams ?? {}),
    },
  };
}

/** Returns all swatches in a pack, optionally filtered by category, with overrides applied. */
export function getSwatchesByCategory(
  category: SwatchCategory | 'all',
  packId: StylePackId = DEFAULT_STYLE_PACK_ID,
  overrides?: SwatchOverridesRecord
): SwatchDefinition[] {
  const pack = getStylePack(packId);
  const list = Object.values(pack.swatches).map(
    (s) => getSwatch(s.id, pack.id, overrides) ?? s
  );
  if (category === 'all') return list;
  return list.filter((s) => s.category === category);
}

/** Filters swatches by category and free-text query across label, ID, tags, and description. */
export function searchSwatches(
  query: string,
  category: SwatchCategory | 'all',
  packId: StylePackId = DEFAULT_STYLE_PACK_ID,
  overrides?: SwatchOverridesRecord
): SwatchDefinition[] {
  const items = getSwatchesByCategory(category, packId, overrides);
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (s) =>
      s.label.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q)) ||
      (s.description?.toLowerCase().includes(q) ?? false)
  );
}

/** Finds all Building & Prop component slots referencing the selected swatch (directly or via pack alias). */
export function getSwatchUsageReferences(
  swatchId: string,
  packId: StylePackId = DEFAULT_STYLE_PACK_ID
): SwatchUsageReference[] {
  const target = getSwatch(swatchId, packId);
  if (!target) return [];

  const matchedLegacyKeys = new Set<string>();

  // Match explicit pack role aliases
  const packMap = PACK_LEGACY_ROLE_MAP[packId];
  if (packMap) {
    for (const [legacyKey, mappedId] of Object.entries(packMap)) {
      if (mappedId === target.id) matchedLegacyKeys.add(legacyKey);
    }
  }

  // Match global legacy aliases
  for (const [legacyKey, mappedId] of Object.entries(LEGACY_SWATCH_ALIASES)) {
    if (mappedId === target.id) matchedLegacyKeys.add(legacyKey);
  }

  const directMatches = SWATCH_USAGE_TABLE.filter((ref) =>
    matchedLegacyKeys.has(ref.legacyKey)
  );
  if (directMatches.length > 0) return directMatches;

  // Category-level fallback so every swatch across Packs 03–07 shows relevant architectural/prop slots
  const categoryFallbackKeys: Record<SwatchCategory, string[]> = {
    plaster: ['butter_cream_plaster', 'plaster_cap'],
    timber: ['oak_floorboards', 'umber_timber', 'oak_top'],
    masonry: ['terracotta_brick', 'cut_stone', 'flagstone'],
    metals: ['prop_brass', 'prop_copper', 'sconce_brass'],
    ceramic_glass: ['window_glass', 'prop_glass', 'prop_ceramic'],
    textiles_foliage: ['sage_fabric', 'terracotta_felt', 'prop_burlap'],
  };
  const fallbackSet = new Set(categoryFallbackKeys[target.category]);
  return SWATCH_USAGE_TABLE.filter((ref) => fallbackSet.has(ref.legacyKey)).slice(0, 4);
}
