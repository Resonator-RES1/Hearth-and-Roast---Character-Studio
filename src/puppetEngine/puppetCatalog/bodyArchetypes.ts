/**
 * Hearth & Roast — Body Archetypes, Wardrobe Categories & Cast Groups
 */

import { DEFAULT_PROPORTIONS } from './palettesAndDefaults';
import type {
  BodyArchetypeId,
  CapsuleProportionsConfig,
  CastPresetGroupId,
  StyleOptionDef,
  WardrobeCategoryId,
  WardrobeSlotId,
} from '../types';

export interface BodyArchetypeDef {
  id: BodyArchetypeId;
  label: string;
  desc: string;
  proportions: CapsuleProportionsConfig;
}

export const BODY_ARCHETYPES: BodyArchetypeDef[] = [
  {
    id: 'classic_bean',
    label: 'Classic Bean',
    desc: 'Signature Hearth & Roast 1.30H mochi-bean capsule',
    proportions: { ...DEFAULT_PROPORTIONS },
  },
  {
    id: 'petite_mochi',
    label: 'Petite Mochi',
    desc: 'Sweet compact teardrop with plush rosy cheeks',
    proportions: {
      capsuleHeight: 1.18,
      capsuleWidth: 1.08,
      headScale: 1.06,
      cheekPlushness: 0.82,
      neckSink: 2,
      nubArmLength: 0.86,
      armRestSplay: 20,
      stubFeetScale: 0.94,
      stanceWidth: 1.04,
      faceParallax: 1.05,
    },
  },
  {
    id: 'tall_barista',
    label: 'Tall Barista',
    desc: 'Poised, slightly leaner café height',
    proportions: {
      capsuleHeight: 1.44,
      capsuleWidth: 0.92,
      headScale: 0.94,
      cheekPlushness: 0.42,
      neckSink: -2,
      nubArmLength: 1.14,
      armRestSplay: 14,
      stubFeetScale: 1.02,
      stanceWidth: 0.96,
      faceParallax: 1.0,
    },
  },
  {
    id: 'plush_round',
    label: 'Plush Round',
    desc: 'Generous, squishy marshmallow build',
    proportions: {
      capsuleHeight: 1.24,
      capsuleWidth: 1.22,
      headScale: 1.03,
      cheekPlushness: 0.92,
      neckSink: 1.5,
      nubArmLength: 0.92,
      armRestSplay: 22,
      stubFeetScale: 1.06,
      stanceWidth: 1.18,
      faceParallax: 1.08,
    },
  },
  {
    id: 'broad_baker',
    label: 'Broad Baker',
    desc: 'Sturdy, grounded dough-kneader stance',
    proportions: {
      capsuleHeight: 1.32,
      capsuleWidth: 1.16,
      headScale: 0.96,
      cheekPlushness: 0.62,
      neckSink: 0.5,
      nubArmLength: 1.1,
      armRestSplay: 19,
      stubFeetScale: 1.16,
      stanceWidth: 1.2,
      faceParallax: 0.95,
    },
  },
  {
    id: 'slim_commuter',
    label: 'Slim Commuter',
    desc: 'Sleek vertical silhouette for swift walks',
    proportions: {
      capsuleHeight: 1.38,
      capsuleWidth: 0.84,
      headScale: 0.93,
      cheekPlushness: 0.34,
      neckSink: -2.5,
      nubArmLength: 1.08,
      armRestSplay: 13,
      stubFeetScale: 0.92,
      stanceWidth: 0.88,
      faceParallax: 1.0,
    },
  },
  {
    id: 'pear_cozy',
    label: 'Pear Cozy',
    desc: 'Tapered crown with warm, rooted base',
    proportions: {
      capsuleHeight: 1.29,
      capsuleWidth: 1.12,
      headScale: 0.88,
      cheekPlushness: 0.68,
      neckSink: 1,
      nubArmLength: 0.98,
      armRestSplay: 21,
      stubFeetScale: 1.08,
      stanceWidth: 1.14,
      faceParallax: 0.96,
    },
  },
  {
    id: 'compact_sprite',
    label: 'Compact Sprite',
    desc: 'Tiny nimble frame with tucked nubs',
    proportions: {
      capsuleHeight: 1.15,
      capsuleWidth: 0.9,
      headScale: 1.05,
      cheekPlushness: 0.72,
      neckSink: 1.5,
      nubArmLength: 0.82,
      armRestSplay: 16,
      stubFeetScale: 0.84,
      stanceWidth: 0.92,
      faceParallax: 1.1,
    },
  },
  {
    id: 'big_head_chibi',
    label: 'Storybook Chibi',
    desc: 'Expressive oversized head for close-ups',
    proportions: {
      capsuleHeight: 1.21,
      capsuleWidth: 0.94,
      headScale: 1.15,
      cheekPlushness: 0.85,
      neckSink: 2.5,
      nubArmLength: 0.88,
      armRestSplay: 18,
      stubFeetScale: 0.96,
      stanceWidth: 0.98,
      faceParallax: 1.22,
    },
  },
  {
    id: 'athletic_roaster',
    label: 'Lively Roaster',
    desc: 'Upright, wide-reaching expressive rig',
    proportions: {
      capsuleHeight: 1.37,
      capsuleWidth: 1.04,
      headScale: 0.95,
      cheekPlushness: 0.4,
      neckSink: -1,
      nubArmLength: 1.22,
      armRestSplay: 17,
      stubFeetScale: 1.1,
      stanceWidth: 1.12,
      faceParallax: 1.02,
    },
  },
];

export const BODY_ARCHETYPE_BY_ID: Record<BodyArchetypeId, BodyArchetypeDef> = Object.fromEntries(
  BODY_ARCHETYPES.map((a) => [a.id, a])
) as Record<BodyArchetypeId, BodyArchetypeDef>;

export const BODY_ARCHETYPE_STYLES: StyleOptionDef[] = BODY_ARCHETYPES.map((a) => ({
  id: a.id,
  label: a.label,
}));

export const WARDROBE_CATEGORIES: {
  id: WardrobeCategoryId;
  label: string;
  slots: { id: WardrobeSlotId; label: string }[];
}[] = [
  {
    id: 'ARCHETYPE',
    label: 'Body',
    slots: [{ id: 'bodyArchetype', label: 'Body Archetype (L06)' }],
  },
  {
    id: 'HAIR',
    label: 'Hair',
    slots: [
      { id: 'hairCrown', label: 'Base Crown (L10)' },
      { id: 'hairFront', label: 'Front Fringe (L12)' },
      { id: 'hairBack', label: 'Back Hair (L03)' },
      { id: 'hairExtension', label: 'Hair Extension (L13)' },
    ],
  },
  {
    id: 'HEAD_ACC',
    label: 'Head Acc',
    slots: [
      { id: 'headwear', label: 'Headwear (L14)' },
      { id: 'eyewear', label: 'Eyewear (L11)' },
    ],
  },
  {
    id: 'FACE',
    label: 'Face',
    slots: [{ id: 'face', label: 'Expression (L11)' }],
  },
  {
    id: 'UPPER',
    label: 'Tops',
    slots: [{ id: 'garment', label: 'Upper Body (L07b)' }],
  },
  {
    id: 'LOWER',
    label: 'Bottoms',
    slots: [{ id: 'bottom', label: 'Lower Body (L07a)' }],
  },
  {
    id: 'BODY_ACC',
    label: 'Body Acc',
    slots: [
      { id: 'apron', label: 'Apron Overlay (L08)' },
      { id: 'scarfOrBag', label: 'Scarf / Satchel (L09)' },
    ],
  },
  {
    id: 'FOOTWEAR',
    label: 'Footwear',
    slots: [{ id: 'footwear', label: 'Shoes & Socks (L02)' }],
  },
  {
    id: 'BASE_NUBS',
    label: 'Base',
    slots: [
      { id: 'woolBase', label: 'Base Capsule Wool (L06)' },
      { id: 'feet', label: 'Stub Feet Tint (L02)' },
    ],
  },
  {
    id: 'PROPS',
    label: 'Props',
    slots: [
      { id: 'mainProp', label: 'Main-Hand Prop (L16)' },
      { id: 'offHandProp', label: 'Off-Hand Prop (L04)' },
    ],
  },
];

export const CAST_PRESET_GROUPS: { id: CastPresetGroupId; label: string }[] = [
  { id: 'staff', label: 'Café Staff' },
  { id: 'morning', label: 'Morning' },
  { id: 'midday', label: 'Midday' },
  { id: 'evening', label: 'Evening' },
  { id: 'rush_hour', label: 'Rush Hour' },
  { id: 'late_night', label: 'Late Night' },
  { id: 'blank', label: 'Blank' },
  { id: 'custom', label: 'Saved Looks' },
];
