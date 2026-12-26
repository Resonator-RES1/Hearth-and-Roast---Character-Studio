/**
 * Hearth & Roast — Puppet Layer Manifest, Directions & Roast Palette Constants
 */

import type {
  AnimPresetId,
  CapsuleLayerId,
  ColorSwatchDef,
  Direction4,
  LayerGroupId,
  LayerManifestEntry,
  ViewOrientation,
} from '../types';

export const RIG_VERSION = 'style4-capsule-v1' as const;

/** Rule 2 — Uniform Ligne Claire warm espresso ink reserved for outer silhouettes */
export const LIGNE_CLAIRE_INK = '#2B1B17' as const;

/** Outer-only outline rule: interior garment/hair/accessory seams use soft thin strokes */
export const INNER_SEAM_WIDTH_RATIO = 0.42;
export const INNER_SEAM_ALPHA = 0.34;

/** Default subtle white paper cutout edge applied to every character silhouette */
export const PAPER_CUTOUT_DEFAULT_ENABLED = true;
export const PAPER_CUTOUT_COLOR = '#FCFAF5' as const;
export const PAPER_CUTOUT_COLOR_HEX = 0xfcfaf5;
export const PAPER_CUTOUT_RADIUS_PX = 2.4;

export const DIRECTIONS: Direction4[] = ['NE', 'NW', 'SE', 'SW'];

export const DIRECTION_META: Record<
  Direction4,
  {
    code: string;
    shortLabel: string;
    subtitle: string;
    orientation: ViewOrientation;
    mirror: boolean;
    headingVec: { x: number; y: number };
    accentHex: string;
  }
> = {
  NE: {
    code: '01 · NE',
    shortLabel: 'NE Back',
    subtitle: 'Rear-Right (Facing Away)',
    orientation: 'BACK_34',
    mirror: false,
    headingVec: { x: 0.88, y: -0.44 },
    accentHex: '#52B3A6',
  },
  NW: {
    code: '02 · NW',
    shortLabel: 'NW Back',
    subtitle: 'Rear-Left (Facing Away)',
    orientation: 'BACK_34',
    mirror: true,
    headingVec: { x: -0.88, y: -0.44 },
    accentHex: '#E3B261',
  },
  SE: {
    code: '03 · SE',
    shortLabel: 'SE Front',
    subtitle: 'Front-Right (Facing Forward)',
    orientation: 'FRONT_34',
    mirror: false,
    headingVec: { x: 0.88, y: 0.42 },
    accentHex: '#52B3A6',
  },
  SW: {
    code: '04 · SW',
    shortLabel: 'SW Front',
    subtitle: 'Front-Left (Facing Forward)',
    orientation: 'FRONT_34',
    mirror: true,
    headingVec: { x: -0.88, y: 0.42 },
    accentHex: '#E3B261',
  },
};

export const SIMULATION_ANIM_PRESETS: {
  id: AnimPresetId;
  shortLabel: string;
  desc: string;
}[] = [
  { id: 'Idle', shortLabel: 'Idle', desc: 'Cozy breathing squash & relaxed 5°–10° elbow rest' },
  { id: 'Walk Waddle', shortLabel: 'Walk Waddle', desc: 'Grounded stride with shoulder-driven arm swing' },
  { id: 'Hop Turn', shortLabel: 'Hop Turn', desc: 'Snappy 90° pivot micro-hop with landing squash' },
  { id: 'Carry Serve', shortLabel: 'Carry Serve', desc: 'Forward tray/mug carry with 45° elbow cradle' },
  { id: 'Wash Sink', shortLabel: 'Wash Sink', desc: 'Forward counter lean with 60°–75° scrub arc' },
  { id: 'Sit & Sip', shortLabel: 'Sit & Sip', desc: 'Seated cushion drop & cozy cup lift toward face' },
  { id: 'Break Rest', shortLabel: 'Break Rest', desc: 'Relaxed low-energy rest squash & slow breath' },
];

export const LAYER_GROUPS: { id: LayerGroupId; label: string }[] = [
  { id: 'BASE', label: 'Base & Grounding' },
  { id: 'BACKSTAGE', label: 'Backstage & Far Arm' },
  { id: 'TORSO', label: 'Torso & Garments' },
  { id: 'HEAD_HAIR', label: 'Head & Hair' },
  { id: 'FOREGROUND', label: 'Foreground & Main Props' },
];

/** Canonical 16-Layer Auto-Depth Stack (Spec 2.0) */
export const LAYER_MANIFEST: LayerManifestEntry[] = [
  {
    id: 'L01',
    label: 'Floor Contact Shadow',
    group: 'BASE',
    attachedNode: 'root',
    physicsHook: 'Inverse-scales with Y-Hop height inside 1×1 tile',
    frontZ: 1,
    backZ: 1,
  },
  {
    id: 'L02',
    label: 'Stub Feet & Footwear',
    group: 'BASE',
    attachedNode: 'root',
    physicsHook: 'Grounded at 0.00H; alternating walk stride',
    frontZ: 2,
    backZ: 2,
  },
  {
    id: 'L03',
    label: 'Back Hair',
    group: 'BACKSTAGE',
    attachedNode: 'headFace',
    physicsHook: 'Trailing shoulder drape across all 4 angles',
    frontZ: 3,
    backZ: 9,
  },
  {
    id: 'L04',
    label: 'Off-Hand Prop',
    group: 'BACKSTAGE',
    attachedNode: 'farHand',
    physicsHook: 'Bound to far arm L05 behind torso',
    frontZ: 4,
    backZ: 3,
  },
  {
    id: 'L05',
    label: 'Far Arm & Sleeve',
    group: 'BACKSTAGE',
    attachedNode: 'farElbow',
    physicsHook: 'Unified Bézier curve; inherits sleeve from L07b',
    frontZ: 5,
    backZ: 4,
  },
  {
    id: 'L06',
    label: 'Base Capsule Body',
    group: 'TORSO',
    attachedNode: 'bodyCom',
    physicsHook: 'Single-bean master clip mask + 2-tone cel shadow',
    frontZ: 6,
    backZ: 5,
  },
  {
    id: 'L07a',
    label: 'Lower Body Garment',
    group: 'TORSO',
    attachedNode: 'bodyCom',
    physicsHook: 'Clipped to L06; waist seam bleed & tuck swap with L07b',
    frontZ: 7,
    backZ: 6,
  },
  {
    id: 'L07b',
    label: 'Upper Body Garment',
    group: 'TORSO',
    attachedNode: 'bodyCom',
    physicsHook: 'Clipped to L06; collar-to-waist & sleeveRule on L05/L15',
    frontZ: 8,
    backZ: 7,
  },
  {
    id: 'L08',
    label: 'Apron Overlay',
    group: 'TORSO',
    attachedNode: 'chestCrossbar',
    physicsHook: 'Anchored to masterWaistSeam over L07a/L07b',
    frontZ: 9,
    backZ: 8,
  },
  {
    id: 'L09',
    label: 'Neckwear / Scarf',
    group: 'TORSO',
    attachedNode: 'chestCrossbar',
    physicsHook: 'Anchored to collarAnchor over L07b and L08 straps',
    frontZ: 10,
    backZ: 9,
  },
  {
    id: 'L10',
    label: 'Base Crown / Side Cap',
    group: 'HEAD_HAIR',
    attachedNode: 'headFace',
    physicsHook: 'Full dome & temples; stays visible under headwear',
    frontZ: 10,
    backZ: 10,
  },
  {
    id: 'L11',
    label: 'Face & Eyewear',
    group: 'HEAD_HAIR',
    attachedNode: 'headFace',
    physicsHook: 'SE/SW only; eyewear over live expressions',
    frontZ: 11,
    backZ: null,
  },
  {
    id: 'L12',
    label: 'Front Fringe / Bangs',
    group: 'HEAD_HAIR',
    attachedNode: 'headFace',
    physicsHook: 'SE/SW only; overlaps brow line under hats',
    frontZ: 12,
    backZ: null,
  },
  {
    id: 'L13',
    label: 'Hair Extension',
    group: 'HEAD_HAIR',
    attachedNode: 'crownAnchor',
    physicsHook: 'Auto-hides automatically when L14 Headwear equipped',
    frontZ: 13,
    backZ: 11,
  },
  {
    id: 'L14',
    label: 'Headwear',
    group: 'HEAD_HAIR',
    attachedNode: 'crownAnchor',
    physicsHook: 'Crown socket over L10/L12; suppresses L13 only',
    frontZ: 14,
    backZ: 12,
  },
  {
    id: 'L15',
    label: 'Near Arm & Sleeve',
    group: 'FOREGROUND',
    attachedNode: 'nearElbow',
    physicsHook: 'Unified Bézier curve; inherits sleeve from L07b',
    frontZ: 15,
    backZ: 13,
  },
  {
    id: 'L16',
    label: 'Main-Hand Prop',
    group: 'FOREGROUND',
    attachedNode: 'nearHand',
    physicsHook: 'Bound to near arm L15 with auto-level lock',
    frontZ: 16,
    backZ: 14,
  },
];

export const LAYER_BY_ID: Record<CapsuleLayerId, LayerManifestEntry> = Object.fromEntries(
  LAYER_MANIFEST.map((entry) => [entry.id, entry])
) as Record<CapsuleLayerId, LayerManifestEntry>;

export const FRONT_AUTO_DEPTH_ORDER: CapsuleLayerId[] = [
  'L01',
  'L02',
  'L03',
  'L04',
  'L05',
  'L06',
  'L07a',
  'L07b',
  'L08',
  'L09',
  'L10',
  'L11',
  'L12',
  'L13',
  'L14',
  'L15',
  'L16',
];

/** Rear depth order keeps L08 crossed ties & L09 scarf crisp; L03/L10/L13/L14 cap the back head; L11/L12 culled */
export const BACK_AUTO_DEPTH_ORDER: CapsuleLayerId[] = [
  'L01',
  'L02',
  'L04',
  'L05',
  'L06',
  'L07a',
  'L07b',
  'L08',
  'L09',
  'L03',
  'L10',
  'L13',
  'L14',
  'L15',
  'L16',
];

/** Curated Roast & Glow Dye Swatch Palette (Rule 5) */
export const ROAST_AND_GLOW_SWATCHES: ColorSwatchDef[] = [
  { name: 'Espresso', hex: '#3B2621', code: 'RG01' },
  { name: 'Oat Cream', hex: '#F2E6D5', code: 'RG02' },
  { name: 'Terracotta', hex: '#C85A3A', code: 'RG03' },
  { name: 'Sage', hex: '#6F8F72', code: 'RG04' },
  { name: 'Mustard', hex: '#D9A13B', code: 'RG05' },
  { name: 'Slate', hex: '#4B636E', code: 'RG06' },
  { name: 'Cocoa', hex: '#7A5442', code: 'RG07' },
  { name: 'Berry', hex: '#9E4758', code: 'RG08' },
];
