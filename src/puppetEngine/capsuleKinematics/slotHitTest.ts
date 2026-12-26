/**
 * Hearth & Roast — Deterministic Stage Click Hit-Testing for Wardrobe Slots
 */

import { computeCapsuleMetrics } from './capsuleMetrics';
import type { CapsuleEvaluatedFrame, CapsuleRigPreset, WardrobeSlotId } from '../types';

/** Deterministic stage click hit-testing mapping pointer coordinates to a WardrobeSlotId */
export function hitTestCapsuleWardrobeSlot(
  lx: number,
  ly: number,
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset
): WardrobeSlotId | null {
  const { wardrobe, proportions } = preset;
  const m = computeCapsuleMetrics(proportions);
  const isFront = frame.orientation === 'FRONT_34';

  // Main-Hand Prop (L16) & Off-Hand Prop (L04)
  if (wardrobe.mainPropStyle !== 'none') {
    const p = frame.layers.L16;
    if (Math.hypot(lx - p.x, ly - p.y) < 24) return 'mainProp';
  }
  if (wardrobe.offHandPropStyle !== 'none') {
    const fh = frame.layers.L04;
    if (Math.hypot(lx - fh.x, ly - fh.y) < 22) return 'offHandProp';
  }

  // Headwear (L14)
  const crown = frame.nodes.crownAnchor;
  if (wardrobe.hatStyle !== 'none' && Math.hypot(lx - crown.x, ly - (crown.y + 8)) < 36) {
    return 'headwear';
  }

  // Hair Extension (L13) when hatless
  if (
    !frame.hairExtensionHiddenByHat &&
    wardrobe.hairExtensionStyle &&
    wardrobe.hairExtensionStyle !== 'none' &&
    Math.hypot(lx - crown.x, ly - (crown.y - 6)) < 26
  ) {
    return 'hairExtension';
  }

  // Face & Eyewear (L11) in front views
  const head = frame.nodes.headFace;
  if (isFront && Math.hypot(lx - head.x, ly - head.y) < 26) {
    return wardrobe.eyewearStyle !== 'none' ? 'eyewear' : 'face';
  }

  // Stub Feet / Footwear (L02)
  if (
    Math.hypot(lx - frame.nodes.nearFoot.x, ly - frame.nodes.nearFoot.y) < 16 ||
    Math.hypot(lx - frame.nodes.farFoot.x, ly - frame.nodes.farFoot.y) < 16
  ) {
    return wardrobe.footwearStyle !== 'none' ? 'footwear' : 'feet';
  }

  // Capsule Body / Apron / Scarf / Garment
  const com = frame.nodes.bodyCom;
  const dx = (lx - com.x) / (m.baseHalfW * 1.15);
  const dy = (ly - com.y) / (m.bodyHeight * 0.56);
  if (dx * dx + dy * dy <= 1.05) {
    if (wardrobe.scarfOrBagStyle !== 'none' && Math.abs(ly - frame.nodes.chestCrossbar.y) < 14) {
      return 'scarfOrBag';
    }
    if (ly > com.y - 6 && wardrobe.apronStyle !== 'none') return 'apron';
    if (wardrobe.bottomStyle && wardrobe.bottomStyle !== 'none' && ly > com.y + 22) return 'bottom';
    if (wardrobe.garmentStyle !== 'none' && ly > com.y - 16) return 'garment';
    if (!isFront && wardrobe.hairBackStyle !== 'none' && ly < com.y + 12) return 'hairBack';
    if (wardrobe.hairCrownStyle && wardrobe.hairCrownStyle !== 'none' && ly < com.y - 12) {
      return 'hairCrown';
    }
    return 'woolBase';
  }

  return null;
}
