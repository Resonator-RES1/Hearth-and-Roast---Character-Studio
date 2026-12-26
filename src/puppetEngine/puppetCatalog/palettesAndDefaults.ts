/**
 * Hearth & Roast — Default Rig Params, Color Mediums & Artist Palettes
 */

import { LIGNE_CLAIRE_INK, ROAST_AND_GLOW_SWATCHES } from './layerManifest';
import type {
  CapsulePhysicsConfig,
  CapsulePoseConfig,
  CapsuleProportionsConfig,
  CapsuleWardrobeConfig,
  ColorMediumId,
  ColorPaletteCollection,
  GarmentStyleId,
  SleeveRule,
  StyleOptionDef,
  VectorPatternId,
} from '../types';

export const DEFAULT_PROPORTIONS: CapsuleProportionsConfig = {
  capsuleHeight: 1.3,
  capsuleWidth: 1.0,
  headScale: 1.0,
  cheekPlushness: 0.55,
  neckSink: 0,
  nubArmLength: 1.0,
  armRestSplay: 16,
  stubFeetScale: 1.0,
  stanceWidth: 1.0,
  faceParallax: 1.0,
};

export const DEFAULT_PHYSICS: CapsulePhysicsConfig = {
  springStiffness: 165,
  springDamping: 14,
  hairBounce: 1.0,
  apronSway: 1.0,
  waddleTilt: 1.0,
  hopBounce: 1.0,
  propSocketX: 0,
  propSocketY: 0,
  propAutoLevel: true,
};

export const DEFAULT_POSE: CapsulePoseConfig = {
  headLookX: 0,
  headLookY: 0,
  headTilt: 0,
  bodyRoll: 0,
  bodyPitch: 0,
  armSwing: 0,
  armReach: 0,
};

export const QUICK_POSE_PRESETS: { id: string; label: string; pose: CapsulePoseConfig }[] = [
  { id: 'center', label: 'Neutral', pose: { ...DEFAULT_POSE } },
  {
    id: 'greet',
    label: 'Greet',
    pose: { ...DEFAULT_POSE, headLookX: 0.35, headLookY: -0.15, headTilt: 7, armReach: 28, armSwing: 16 },
  },
  {
    id: 'serve',
    label: 'Serve',
    pose: { ...DEFAULT_POSE, bodyPitch: 6, armReach: 44, armSwing: 8, headLookX: 0.25 },
  },
  {
    id: 'peek',
    label: 'Peek',
    pose: { ...DEFAULT_POSE, bodyRoll: -10, headTilt: 11, headLookX: 0.6, headLookY: -0.1 },
  },
];

export const UNCLAD_WARDROBE: CapsuleWardrobeConfig = {
  bodyArchetype: 'classic_bean',
  colorMedium: 'felted_wool',
  woolBaseHex: '#F2E6D5',
  inkHex: LIGNE_CLAIRE_INK,
  inkWidth: 2.5,
  feetTintHex: '#E0CFBA',
  footwearStyle: 'none',
  footwearHex: '#7A5442',
  footwearAccentHex: '#F2E6D5',
  footwearPattern: 'flat_matte',
  garmentStyle: 'none',
  garmentHex: '#F2E6D5',
  garmentAccentHex: '#D9A13B',
  garmentPattern: 'flat_matte',
  bottomStyle: 'none',
  bottomHex: '#4B636E',
  bottomAccentHex: '#F2E6D5',
  bottomPattern: 'flat_matte',
  tucked: false,
  apronStyle: 'none',
  apronHex: '#C85A3A',
  apronAccentHex: '#3B2621',
  apronPattern: 'flat_matte',
  scarfOrBagStyle: 'none',
  scarfOrBagHex: '#C85A3A',
  scarfOrBagAccentHex: '#F2E6D5',
  hairCrownStyle: 'none',
  hairBackStyle: 'none',
  hairFrontStyle: 'none',
  hairExtensionStyle: 'none',
  hairHex: '#593A2B',
  hairAccentHex: '#7A5442',
  faceStyle: 'cozy_smile',
  eyewearStyle: 'none',
  eyewearHex: '#3B2621',
  eyewearAccentHex: '#D9A13B',
  hatStyle: 'none',
  hatHex: '#F2E6D5',
  hatAccentHex: '#7A5442',
  hatPattern: 'flat_matte',
  mainPropStyle: 'none',
  offHandPropStyle: 'none',
};

export const GARMENT_SLEEVE_RULES: Record<GarmentStyleId, SleeveRule> = {
  none: 'bare',
  knit_sweater: 'cuffed',
  cafe_shirt: 'short',
  open_cardigan: 'long',
  chore_jacket: 'cuffed',
};

export function resolveSleeveRule(garmentStyle: GarmentStyleId): SleeveRule {
  return GARMENT_SLEEVE_RULES[garmentStyle] ?? 'bare';
}

export const COLOR_MEDIUMS: {
  id: ColorMediumId;
  label: string;
  shortLabel: string;
  desc: string;
  swatchHex: string;
}[] = [
  {
    id: 'felted_wool',
    label: 'Ligne Claire Cel',
    shortLabel: 'Cel',
    desc: 'Flat base fills with crisp 2-tone cel shadows and uniform #2B1B17 ink',
    swatchHex: '#F2E6D5',
  },
  {
    id: 'pastel_chalk',
    label: 'Pastel Chalk',
    shortLabel: 'Pastel',
    desc: 'Powdery soft-tinted fills with lifted chalk highlights',
    swatchHex: '#EED6C4',
  },
  {
    id: 'watercolor',
    label: 'Watercolor Wash',
    shortLabel: 'Wash',
    desc: 'Warm luminous wash tints staying crisp inside ink bounds',
    swatchHex: '#DCE9E2',
  },
  {
    id: 'oil_painting',
    label: 'Warm Roast',
    shortLabel: 'Roast',
    desc: 'Deepened espresso-toasted pigment values',
    swatchHex: '#C85A3A',
  },
  {
    id: 'copic_marker',
    label: 'Crisp Marker',
    shortLabel: 'Marker',
    desc: 'Clean high-contrast drafting marker saturation',
    swatchHex: '#D9A13B',
  },
];

export const ARTIST_COLOR_PALETTES: ColorPaletteCollection[] = [
  {
    id: 'roast_and_glow',
    label: 'Roast & Glow',
    shortLabel: 'Roast & Glow',
    recommendedMedium: 'felted_wool',
    desc: 'Official 8-color Hearth & Roast Ligne Claire wardrobe dye palette',
    swatches: ROAST_AND_GLOW_SWATCHES,
  },
  {
    id: 'hearth_roast',
    label: 'Bakery & Tea Tints',
    shortLabel: 'Bakery',
    recommendedMedium: 'felted_wool',
    desc: 'Extended warm oat, cocoa, berry, and matcha café tints',
    swatches: [
      { name: 'Warm Cream', hex: '#F2E6D5' },
      { name: 'Latte Oat', hex: '#E6D2B8' },
      { name: 'Caramel', hex: '#C68C58' },
      { name: 'Terracotta', hex: '#C85A3A' },
      { name: 'Matcha Leaf', hex: '#6F8F72' },
      { name: 'Harbor Slate', hex: '#4B636E' },
      { name: 'Mulberry', hex: '#9E4758' },
      { name: 'Roast Ink', hex: '#3B2621' },
    ],
  },
  {
    id: 'earth_wool',
    label: 'Hair & Leather',
    shortLabel: 'Hair',
    recommendedMedium: 'felted_wool',
    desc: 'Natural coffee-bean hair, leather, and wool tones',
    swatches: [
      { name: 'Dark Roast', hex: '#3B2621' },
      { name: 'Chestnut', hex: '#593A2B' },
      { name: 'Cocoa', hex: '#7A5442' },
      { name: 'Cinnamon', hex: '#9E6846' },
      { name: 'Honey Flax', hex: '#C99B66' },
      { name: 'Mustard', hex: '#D9A13B' },
      { name: 'Ash Taupe', hex: '#8A7B70' },
      { name: 'Oat Milk', hex: '#EFE3D1' },
    ],
  },
];

export const WOOL_BASE_SWATCHES: { name: string; hex: string; feetHex: string }[] = [
  { name: 'Oat Cream', hex: '#F2E6D5', feetHex: '#DECDB6' },
  { name: 'Milk Foam', hex: '#F7F1E5', feetHex: '#E5DAC8' },
  { name: 'Warm Bisque', hex: '#EED8C0', feetHex: '#D8BDA0' },
  { name: 'Latte Tan', hex: '#DFC09C', feetHex: '#C5A27B' },
  { name: 'Honey Peach', hex: '#E8C5AA', feetHex: '#CFA688' },
  { name: 'Soft Cocoa', hex: '#BE9678', feetHex: '#9E765A' },
  { name: 'Toasted Almond', hex: '#A57B5E', feetHex: '#876045' },
  { name: 'Rich Espresso', hex: '#7A5442', feetHex: '#5E3E30' },
];

export const VECTOR_PATTERNS: StyleOptionDef<VectorPatternId>[] = [
  { id: 'flat_matte', label: 'Flat Cel', shortLabel: 'Flat', desc: 'Clean flat 2-tone Ligne Claire fill' },
  { id: 'felted_wool', label: 'Soft Wool', shortLabel: 'Wool', desc: 'Warm subtle woolen contour tone' },
  { id: 'ribbed_knit', label: 'Knit Ribs', shortLabel: 'Knit', desc: '3-mark vertical knit cuff ticks' },
  { id: 'striped_cotton', label: 'Cafe Stripe', shortLabel: 'Stripe', desc: 'Classic bistro cotton striping' },
  { id: 'woven_canvas', label: 'Canvas', shortLabel: 'Canvas', desc: 'Sturdy apron weave accents' },
];
