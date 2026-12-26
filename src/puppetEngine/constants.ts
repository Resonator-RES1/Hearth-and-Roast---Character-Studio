/**
 * Hearth & Roast — Puppet Engine Constants & Catalog Facade
 *
 * Backward-compatible facade combining focused sub-modules from
 * `./puppetCatalog/`.
 */

import { CAST_ROSTER_STAFF_DAY } from './puppetCatalog/castRosterA';
import { CAST_ROSTER_EVENING_NIGHT } from './puppetCatalog/castRosterB';
import type { CapsuleRigPreset } from './types';

export {
  BACK_AUTO_DEPTH_ORDER,
  DIRECTION_META,
  DIRECTIONS,
  FRONT_AUTO_DEPTH_ORDER,
  INNER_SEAM_ALPHA,
  INNER_SEAM_WIDTH_RATIO,
  LAYER_BY_ID,
  LAYER_GROUPS,
  LAYER_MANIFEST,
  LIGNE_CLAIRE_INK,
  PAPER_CUTOUT_COLOR,
  PAPER_CUTOUT_COLOR_HEX,
  PAPER_CUTOUT_DEFAULT_ENABLED,
  PAPER_CUTOUT_RADIUS_PX,
  RIG_VERSION,
  ROAST_AND_GLOW_SWATCHES,
  SIMULATION_ANIM_PRESETS,
} from './puppetCatalog/layerManifest';

export {
  ARTIST_COLOR_PALETTES,
  COLOR_MEDIUMS,
  DEFAULT_PHYSICS,
  DEFAULT_POSE,
  DEFAULT_PROPORTIONS,
  GARMENT_SLEEVE_RULES,
  QUICK_POSE_PRESETS,
  resolveSleeveRule,
  UNCLAD_WARDROBE,
  VECTOR_PATTERNS,
  WOOL_BASE_SWATCHES,
} from './puppetCatalog/palettesAndDefaults';

export {
  APRON_STYLES,
  BOTTOM_STYLES,
  EYEWEAR_STYLES,
  FACE_STYLES,
  FOOTWEAR_STYLES,
  GARMENT_STYLES,
  HAIR_BACK_STYLES,
  HAIR_CROWN_STYLES,
  HAIR_EXTENSION_STYLES,
  HAIR_FRONT_STYLES,
  HAT_STYLES,
  PROP_STYLES,
  SCARF_BAG_STYLES,
} from './puppetCatalog/styleCatalogs';

export {
  BODY_ARCHETYPE_BY_ID,
  BODY_ARCHETYPE_STYLES,
  BODY_ARCHETYPES,
  CAST_PRESET_GROUPS,
  WARDROBE_CATEGORIES,
  type BodyArchetypeDef,
} from './puppetCatalog/bodyArchetypes';

export {
  sanitizeWardrobeConfig,
  VALID_APRON_IDS,
  VALID_BOTTOM_IDS,
  VALID_EYEWEAR_IDS,
  VALID_FACE_IDS,
  VALID_FOOTWEAR_IDS,
  VALID_GARMENT_IDS,
  VALID_HAIR_BACK_IDS,
  VALID_HAIR_CROWN_IDS,
  VALID_HAIR_EXT_IDS,
  VALID_HAIR_FRONT_IDS,
  VALID_HAT_IDS,
  VALID_PATTERN_IDS,
  VALID_PROP_IDS,
  VALID_SCARF_BAG_IDS,
} from './puppetCatalog/wardrobeSanitizer';

/** Hearth & Roast Cast Roster — 5 Staff, 15 Shift Patrons (3 per shift) + Bare Mochi Bean */
export const CAST_PRESETS: CapsuleRigPreset[] = [
  ...CAST_ROSTER_STAFF_DAY,
  ...CAST_ROSTER_EVENING_NIGHT,
];

export const DEFAULT_PRESET: CapsuleRigPreset = CAST_PRESETS[0];
