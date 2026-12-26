/**
 * Hearth & Roast — Wardrobe ID Validation Sets & Config Sanitizer
 */

import { LIGNE_CLAIRE_INK } from './layerManifest';
import { UNCLAD_WARDROBE, VECTOR_PATTERNS } from './palettesAndDefaults';
import {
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
} from './styleCatalogs';
import type { CapsuleWardrobeConfig } from '../types';

/** Safe wardrobe sanitizers so legacy localStorage/JSON presets hydrate cleanly to starter items */
export const VALID_GARMENT_IDS = new Set<string>(GARMENT_STYLES.map((s) => s.id));
export const VALID_BOTTOM_IDS = new Set<string>(BOTTOM_STYLES.map((s) => s.id));
export const VALID_APRON_IDS = new Set<string>(APRON_STYLES.map((s) => s.id));
export const VALID_SCARF_BAG_IDS = new Set<string>(SCARF_BAG_STYLES.map((s) => s.id));
export const VALID_HAIR_CROWN_IDS = new Set<string>(HAIR_CROWN_STYLES.map((s) => s.id));
export const VALID_HAIR_FRONT_IDS = new Set<string>(HAIR_FRONT_STYLES.map((s) => s.id));
export const VALID_HAIR_BACK_IDS = new Set<string>(HAIR_BACK_STYLES.map((s) => s.id));
export const VALID_HAIR_EXT_IDS = new Set<string>(HAIR_EXTENSION_STYLES.map((s) => s.id));
export const VALID_FACE_IDS = new Set<string>(FACE_STYLES.map((s) => s.id));
export const VALID_EYEWEAR_IDS = new Set<string>(EYEWEAR_STYLES.map((s) => s.id));
export const VALID_HAT_IDS = new Set<string>(HAT_STYLES.map((s) => s.id));
export const VALID_FOOTWEAR_IDS = new Set<string>(FOOTWEAR_STYLES.map((s) => s.id));
export const VALID_PROP_IDS = new Set<string>(PROP_STYLES.map((s) => s.id));
export const VALID_PATTERN_IDS = new Set<string>(VECTOR_PATTERNS.map((s) => s.id));

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

function sanitizeOptionalHexColor(val: unknown, fallback?: string): string | undefined {
  if (val === undefined || val === null) return fallback;
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

export function sanitizeWardrobeConfig(
  raw: Partial<CapsuleWardrobeConfig> | undefined | null
): CapsuleWardrobeConfig {
  const base = { ...UNCLAD_WARDROBE, ...(raw ?? {}) };
  const safeInkWidth =
    typeof base.inkWidth === 'number' && Number.isFinite(base.inkWidth)
      ? Math.max(0.5, Math.min(6, base.inkWidth))
      : UNCLAD_WARDROBE.inkWidth;

  return {
    ...base,
    inkHex: LIGNE_CLAIRE_INK,
    inkWidth: safeInkWidth,
    woolBaseHex: sanitizeHexColor(base.woolBaseHex, UNCLAD_WARDROBE.woolBaseHex),
    feetTintHex: sanitizeHexColor(base.feetTintHex, UNCLAD_WARDROBE.feetTintHex),
    footwearHex: sanitizeHexColor(base.footwearHex, UNCLAD_WARDROBE.footwearHex),
    footwearAccentHex: sanitizeOptionalHexColor(
      base.footwearAccentHex,
      UNCLAD_WARDROBE.footwearAccentHex
    ),
    garmentHex: sanitizeHexColor(base.garmentHex, UNCLAD_WARDROBE.garmentHex),
    garmentAccentHex: sanitizeOptionalHexColor(
      base.garmentAccentHex,
      UNCLAD_WARDROBE.garmentAccentHex
    ),
    bottomHex: sanitizeOptionalHexColor(base.bottomHex, UNCLAD_WARDROBE.bottomHex),
    bottomAccentHex: sanitizeOptionalHexColor(
      base.bottomAccentHex,
      UNCLAD_WARDROBE.bottomAccentHex
    ),
    apronHex: sanitizeHexColor(base.apronHex, UNCLAD_WARDROBE.apronHex),
    apronAccentHex: sanitizeOptionalHexColor(
      base.apronAccentHex,
      UNCLAD_WARDROBE.apronAccentHex
    ),
    scarfOrBagHex: sanitizeHexColor(base.scarfOrBagHex, UNCLAD_WARDROBE.scarfOrBagHex),
    scarfOrBagAccentHex: sanitizeOptionalHexColor(
      base.scarfOrBagAccentHex,
      UNCLAD_WARDROBE.scarfOrBagAccentHex
    ),
    hairHex: sanitizeHexColor(base.hairHex, UNCLAD_WARDROBE.hairHex),
    hairAccentHex: sanitizeOptionalHexColor(base.hairAccentHex, UNCLAD_WARDROBE.hairAccentHex),
    eyewearHex: sanitizeHexColor(base.eyewearHex, UNCLAD_WARDROBE.eyewearHex),
    eyewearAccentHex: sanitizeOptionalHexColor(
      base.eyewearAccentHex,
      UNCLAD_WARDROBE.eyewearAccentHex
    ),
    hatHex: sanitizeHexColor(base.hatHex, UNCLAD_WARDROBE.hatHex),
    hatAccentHex: sanitizeOptionalHexColor(base.hatAccentHex, UNCLAD_WARDROBE.hatAccentHex),
    garmentStyle: VALID_GARMENT_IDS.has(base.garmentStyle) ? base.garmentStyle : 'none',
    bottomStyle:
      base.bottomStyle && VALID_BOTTOM_IDS.has(base.bottomStyle) ? base.bottomStyle : 'none',
    apronStyle: VALID_APRON_IDS.has(base.apronStyle) ? base.apronStyle : 'none',
    scarfOrBagStyle: VALID_SCARF_BAG_IDS.has(base.scarfOrBagStyle) ? base.scarfOrBagStyle : 'none',
    hairCrownStyle:
      base.hairCrownStyle && VALID_HAIR_CROWN_IDS.has(base.hairCrownStyle)
        ? base.hairCrownStyle
        : 'none',
    hairFrontStyle: VALID_HAIR_FRONT_IDS.has(base.hairFrontStyle) ? base.hairFrontStyle : 'none',
    hairBackStyle: VALID_HAIR_BACK_IDS.has(base.hairBackStyle) ? base.hairBackStyle : 'none',
    hairExtensionStyle:
      base.hairExtensionStyle && VALID_HAIR_EXT_IDS.has(base.hairExtensionStyle)
        ? base.hairExtensionStyle
        : 'none',
    faceStyle: VALID_FACE_IDS.has(base.faceStyle) ? base.faceStyle : 'cozy_smile',
    eyewearStyle: VALID_EYEWEAR_IDS.has(base.eyewearStyle) ? base.eyewearStyle : 'none',
    hatStyle: VALID_HAT_IDS.has(base.hatStyle) ? base.hatStyle : 'none',
    footwearStyle: VALID_FOOTWEAR_IDS.has(base.footwearStyle) ? base.footwearStyle : 'none',
    mainPropStyle: VALID_PROP_IDS.has(base.mainPropStyle) ? base.mainPropStyle : 'none',
    offHandPropStyle: VALID_PROP_IDS.has(base.offHandPropStyle) ? base.offHandPropStyle : 'none',
    garmentPattern: VALID_PATTERN_IDS.has(base.garmentPattern) ? base.garmentPattern : 'flat_matte',
    bottomPattern:
      base.bottomPattern && VALID_PATTERN_IDS.has(base.bottomPattern)
        ? base.bottomPattern
        : 'flat_matte',
    tucked: Boolean(base.tucked),
    apronPattern: VALID_PATTERN_IDS.has(base.apronPattern) ? base.apronPattern : 'flat_matte',
    hatPattern: VALID_PATTERN_IDS.has(base.hatPattern) ? base.hatPattern : 'flat_matte',
    footwearPattern: VALID_PATTERN_IDS.has(base.footwearPattern) ? base.footwearPattern : 'flat_matte',
    ...(base.paintedPieces && typeof base.paintedPieces === 'object'
      ? { paintedPieces: { ...base.paintedPieces } }
      : {}),
    ...(base.paintedAssetSnapshots && typeof base.paintedAssetSnapshots === 'object'
      ? { paintedAssetSnapshots: { ...base.paintedAssetSnapshots } }
      : {}),
  };
}
