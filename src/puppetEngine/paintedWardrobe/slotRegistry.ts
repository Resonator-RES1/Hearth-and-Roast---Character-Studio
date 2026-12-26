/**
 * Hearth & Roast — Painted Wardrobe Slot Registry & UV Bounds
 *
 * Single-source-of-truth schema constants, paintable wardrobe category/slot
 * mappings, and piece-local normalized [0, 1] UV bounding boxes.
 */

import {
  APRON_STYLES,
  BOTTOM_STYLES,
  EYEWEAR_STYLES,
  FOOTWEAR_STYLES,
  GARMENT_STYLES,
  HAIR_BACK_STYLES,
  HAIR_CROWN_STYLES,
  HAIR_EXTENSION_STYLES,
  HAIR_FRONT_STYLES,
  HAT_STYLES,
  SCARF_BAG_STYLES,
} from '../constants';
import type { CapsuleGeometryMetrics } from '../capsuleEngine';
import type {
  CapsuleWardrobeConfig,
  PaintableWardrobeSlotId,
  PaintedCategoryId,
  StyleOptionDef,
  VectorizeSettings,
  WardrobeLayerFitContext,
} from '../types';

export const PAINTED_ASSETS_SCHEMA_VERSION = 'style4-painted-assets-v1' as const;
export const PAINTED_ASSETS_STORAGE_KEY = 'hearth-roast-style4-painted-assets-v1';
export const PAINTED_HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_VECTORIZE_SETTINGS: VectorizeSettings = {
  mode: 'smooth',
  smoothness: 0.65,
};

export interface PaintedCategoryDef {
  id: PaintedCategoryId;
  label: string;
  shortLabel: string;
  slots: PaintableWardrobeSlotId[];
}

export const PAINTABLE_WARDROBE_CATEGORIES: readonly PaintedCategoryDef[] = [
  {
    id: 'upper_lower',
    label: 'Upper & Lower',
    shortLabel: 'Tops & Bottoms',
    slots: ['garment', 'bottom'],
  },
  {
    id: 'aprons_acc',
    label: 'Aprons & Accessories',
    shortLabel: 'Aprons & Acc',
    slots: ['apron', 'scarfOrBag'],
  },
  {
    id: 'head_eye',
    label: 'Headwear & Eyewear',
    shortLabel: 'Hats & Glasses',
    slots: ['headwear', 'eyewear'],
  },
  {
    id: 'hair',
    label: 'Hair (3+1)',
    shortLabel: 'Hair',
    slots: ['hairCrown', 'hairFront', 'hairBack', 'hairExtension'],
  },
  {
    id: 'footwear',
    label: 'Footwear',
    shortLabel: 'Shoes',
    slots: ['footwear'],
  },
];

export interface PaintableSlotDef {
  slotId: PaintableWardrobeSlotId;
  categoryId: PaintedCategoryId;
  label: string;
  shortLabel: string;
  styleKey: keyof CapsuleWardrobeConfig;
  colorKey: keyof CapsuleWardrobeConfig;
  accentColorKey?: keyof CapsuleWardrobeConfig;
  styles: StyleOptionDef[];
  supportsBackSide: boolean;
  defaultTintHex: string;
}

const nonEmptyStyles = (list: StyleOptionDef[]): StyleOptionDef[] =>
  list.filter((s) => s.id !== 'none');

export const PAINTABLE_SLOT_DEFS: readonly PaintableSlotDef[] = [
  {
    slotId: 'garment',
    categoryId: 'upper_lower',
    label: 'Upper Garment',
    shortLabel: 'Tops',
    styleKey: 'garmentStyle',
    colorKey: 'garmentHex',
    accentColorKey: 'garmentAccentHex',
    styles: nonEmptyStyles(GARMENT_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#D2A679',
  },
  {
    slotId: 'bottom',
    categoryId: 'upper_lower',
    label: 'Lower Garment',
    shortLabel: 'Bottoms',
    styleKey: 'bottomStyle',
    colorKey: 'bottomHex',
    accentColorKey: 'bottomAccentHex',
    styles: nonEmptyStyles(BOTTOM_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#4B636E',
  },
  {
    slotId: 'apron',
    categoryId: 'aprons_acc',
    label: 'Apron',
    shortLabel: 'Apron',
    styleKey: 'apronStyle',
    colorKey: 'apronHex',
    accentColorKey: 'apronAccentHex',
    styles: nonEmptyStyles(APRON_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#6B7D5C',
  },
  {
    slotId: 'scarfOrBag',
    categoryId: 'aprons_acc',
    label: 'Scarf & Satchel',
    shortLabel: 'Scarf/Bag',
    styleKey: 'scarfOrBagStyle',
    colorKey: 'scarfOrBagHex',
    accentColorKey: 'scarfOrBagAccentHex',
    styles: nonEmptyStyles(SCARF_BAG_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#C85A3A',
  },
  {
    slotId: 'headwear',
    categoryId: 'head_eye',
    label: 'Headwear',
    shortLabel: 'Hat',
    styleKey: 'hatStyle',
    colorKey: 'hatHex',
    accentColorKey: 'hatAccentHex',
    styles: nonEmptyStyles(HAT_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#5E4B41',
  },
  {
    slotId: 'eyewear',
    categoryId: 'head_eye',
    label: 'Eyewear',
    shortLabel: 'Eyewear',
    styleKey: 'eyewearStyle',
    colorKey: 'eyewearHex',
    accentColorKey: 'eyewearAccentHex',
    styles: nonEmptyStyles(EYEWEAR_STYLES),
    supportsBackSide: false,
    defaultTintHex: '#3B2621',
  },
  {
    slotId: 'hairCrown',
    categoryId: 'hair',
    label: 'Hair Crown',
    shortLabel: 'Crown',
    styleKey: 'hairCrownStyle',
    colorKey: 'hairHex',
    accentColorKey: 'hairAccentHex',
    styles: nonEmptyStyles(HAIR_CROWN_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#593A2B',
  },
  {
    slotId: 'hairFront',
    categoryId: 'hair',
    label: 'Hair Fringe',
    shortLabel: 'Fringe',
    styleKey: 'hairFrontStyle',
    colorKey: 'hairHex',
    accentColorKey: 'hairAccentHex',
    styles: nonEmptyStyles(HAIR_FRONT_STYLES),
    supportsBackSide: false,
    defaultTintHex: '#593A2B',
  },
  {
    slotId: 'hairBack',
    categoryId: 'hair',
    label: 'Back Hair',
    shortLabel: 'Back Hair',
    styleKey: 'hairBackStyle',
    colorKey: 'hairHex',
    accentColorKey: 'hairAccentHex',
    styles: nonEmptyStyles(HAIR_BACK_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#593A2B',
  },
  {
    slotId: 'hairExtension',
    categoryId: 'hair',
    label: 'Hair Extension',
    shortLabel: 'Extension',
    styleKey: 'hairExtensionStyle',
    colorKey: 'hairHex',
    accentColorKey: 'hairAccentHex',
    styles: nonEmptyStyles(HAIR_EXTENSION_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#593A2B',
  },
  {
    slotId: 'footwear',
    categoryId: 'footwear',
    label: 'Footwear',
    shortLabel: 'Shoes',
    styleKey: 'footwearStyle',
    colorKey: 'footwearHex',
    accentColorKey: 'footwearAccentHex',
    styles: nonEmptyStyles(FOOTWEAR_STYLES),
    supportsBackSide: true,
    defaultTintHex: '#7A5442',
  },
];

export const PAINTABLE_SLOT_MAP: Record<PaintableWardrobeSlotId, PaintableSlotDef> =
  Object.fromEntries(
    PAINTABLE_SLOT_DEFS.map((def) => [def.slotId, def])
  ) as Record<PaintableWardrobeSlotId, PaintableSlotDef>;

export function isPaintableWardrobeSlot(slotId: string): slotId is PaintableWardrobeSlotId {
  return slotId in PAINTABLE_SLOT_MAP;
}

export function getPaintableSlotDef(slotId: PaintableWardrobeSlotId): PaintableSlotDef {
  return PAINTABLE_SLOT_MAP[slotId];
}

export function getStyleLabelForSlot(slotId: PaintableWardrobeSlotId, styleId: string): string {
  const def = PAINTABLE_SLOT_MAP[slotId];
  return def.styles.find((s) => s.id === styleId)?.label ?? styleId;
}

/** Local piece UV bounding box in the same coordinate space the piece is drawn in */
export interface PieceUvBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Computes deterministic piece-local UV bounds mapping normalized [0, 1] x [0, 1]
 * painted vector paths tightly over each curated wardrobe piece's silhouette.
 */
export function getPieceUvBounds(
  slotId: PaintableWardrobeSlotId,
  m: CapsuleGeometryMetrics,
  fit: WardrobeLayerFitContext
): PieceUvBounds {
  switch (slotId) {
    case 'garment': {
      const halfW = m.baseHalfW + 6;
      const topY = fit.anchors.neckCollar.y - 6;
      const botY = fit.anchors.waistLine.y + 12;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(20, botY - topY) };
    }
    case 'bottom': {
      const halfW = m.baseHalfW + 6;
      const topY = fit.anchors.waistLine.y - 10;
      const botY = m.bottomLocalY + 6;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(18, botY - topY) };
    }
    case 'apron': {
      const halfW = m.baseHalfW + 8;
      const topY = fit.anchors.neckCollar.y - 4;
      const botY = m.bottomLocalY + 6;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(24, botY - topY) };
    }
    case 'scarfOrBag': {
      const halfW = m.baseHalfW + 12;
      const topY = fit.anchors.neckCollar.y - 14;
      const botY = m.bottomLocalY + 4;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(24, botY - topY) };
    }
    case 'headwear': {
      const halfW = m.topHalfW + 18;
      return { x: -halfW, y: -56, w: halfW * 2, h: 66 };
    }
    case 'eyewear': {
      return { x: -30, y: -16, w: 60, h: 32 };
    }
    case 'footwear': {
      return { x: -16, y: -16, w: 34, h: 24 };
    }
    case 'hairCrown': {
      const halfW = fit.anchors.headWidth * 0.5 + 12;
      const topY = fit.anchors.crownTop.y - 12;
      const botY = fit.anchors.napeLine.y + 16;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(24, botY - topY) };
    }
    case 'hairFront': {
      const halfW = fit.anchors.headWidth * 0.5 + 10;
      const topY = fit.anchors.crownTop.y - 6;
      const botY = fit.anchors.faceCenter.y + 14;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(20, botY - topY) };
    }
    case 'hairBack': {
      const halfW = fit.anchors.headWidth * 0.5 + 16;
      const topY = fit.anchors.crownTop.y - 8;
      const botY = m.bottomLocalY + 8;
      return { x: -halfW, y: topY, w: halfW * 2, h: Math.max(28, botY - topY) };
    }
    case 'hairExtension': {
      return { x: -34, y: -38, w: 68, h: 52 };
    }
  }
}
