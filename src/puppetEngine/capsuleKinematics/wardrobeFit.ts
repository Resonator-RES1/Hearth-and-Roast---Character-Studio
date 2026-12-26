/**
 * Hearth & Roast — Layer-Aware Wardrobe Clearance & Fit Solver
 */

import { resolveSleeveRule } from '../constants';
import { computeOutfitSeamAnchors, LOWER_WAIST_BLEED_PX } from '../outfitSeams';
import {
  computeCapsuleAnchors,
  getBottomLayerSpec,
  getGarmentLayerFlares,
  type CapsuleGeometryMetrics,
} from './capsuleMetrics';
import { clamp } from './mathAndDepth';
import type {
  BottomStyleId,
  CapsuleProportionsConfig,
  CapsuleWardrobeConfig,
  WardrobeLayerFitContext,
} from '../types';

/**
 * Computes layer-aware radial clearances so every over-garment physically wraps outside
 * whatever is worn beneath it (Apron > Garment, Scarf/Satchel > Apron + Garment, Hat > Hair).
 */
export function computeWardrobeLayerFit(
  m: CapsuleGeometryMetrics,
  p: CapsuleProportionsConfig,
  wardrobe: CapsuleWardrobeConfig,
  spineBend = 0,
  chestPuff = 0,
  isFront = true
): WardrobeLayerFitContext {
  const anchors = computeCapsuleAnchors(m, p, spineBend, chestPuff, isFront);
  const bottomStyle: BottomStyleId = wardrobe.bottomStyle ?? 'none';
  const hasGarment = wardrobe.garmentStyle !== 'none';
  const hasBottom = bottomStyle !== 'none';
  const hasAnyApron = wardrobe.apronStyle !== 'none';
  const hasBibApron =
    wardrobe.apronStyle === 'full_bib_apron' || wardrobe.apronStyle === 'pinafore_cross_back';
  const hasScarf = wardrobe.scarfOrBagStyle !== 'none';
  const hasBackHair = wardrobe.hairBackStyle !== 'none';
  const hasHat = wardrobe.hatStyle !== 'none';
  const hasHairUnderHat =
    hasBackHair ||
    Boolean(wardrobe.hairCrownStyle && wardrobe.hairCrownStyle !== 'none') ||
    wardrobe.hairFrontStyle !== 'none';

  const bSpec = getBottomLayerSpec(bottomStyle);
  const tucked = Boolean(wardrobe.tucked);
  // Untucked L07a bleeds 8px above masterWaistSeam underneath L07b so bobbing never exposes bare skin
  const bottomTopY = tucked
    ? anchors.waistLine.y
    : anchors.waistLine.y - LOWER_WAIST_BLEED_PX;
  const bottomHemY = anchors.bellyBottom.y - Math.max(4, 10 * anchors.heightScale);
  const bottomFlareTop = bSpec.topFlare;
  const bottomFlareBot = bSpec.botFlare;

  // When a lower-body piece is worn, top garment hem anchors cleanly to masterWaistSeam
  const topHemY = hasBottom ? anchors.waistLine.y : anchors.garmentHem.y;

  const seamAnchors = computeOutfitSeamAnchors({
    anchors,
    isFront,
    sleeveRule: resolveSleeveRule(wardrobe.garmentStyle),
  });

  const gFlares = getGarmentLayerFlares(wardrobe.garmentStyle);
  const spanG = Math.max(1, topHemY - anchors.neckCollar.y);
  const lerpFlareAt = (y: number) => {
    const u = clamp((y - anchors.neckCollar.y) / spanG, 0, 1);
    return gFlares.top + (gFlares.bot - gFlares.top) * u;
  };

  const garmentFlareTop = gFlares.top;
  const garmentWaistFlare = hasGarment ? lerpFlareAt(anchors.waistLine.y) : 0;
  const garmentHipFlare = hasGarment ? lerpFlareAt(anchors.hipLine.y) : 0;
  const garmentFlareBot = gFlares.bot;

  // Apron strictly wraps OUTSIDE the active garment AND active lower-body volume
  const innerWaistFlare = Math.max(hasGarment ? garmentWaistFlare : 0, hasBottom ? bottomFlareTop : 0);
  const innerBotFlare = Math.max(
    hasGarment && !hasBottom ? garmentFlareBot : 0,
    hasBottom ? bottomFlareBot * (bSpec.isSkirt ? 0.85 : 1.0) : 0
  );
  const apronSkirtTopFlare = hasGarment || hasBottom ? innerWaistFlare + 2.8 : 3.4;
  const apronSkirtBotFlare = hasGarment || hasBottom ? innerBotFlare + 3.0 : 4.8;
  const apronBibHalfW = clamp(
    (anchors.chestCenter.halfW + (hasGarment ? garmentWaistFlare : 0)) * 0.56,
    14,
    30
  );

  // Scarf/collar strictly clears garment top flare + apron bib/straps
  const scarfClearance = garmentFlareTop + (hasBibApron ? 2.6 : 0) + 4.4;
  const neckWrapHalfW = anchors.neckCollar.halfW + scarfClearance;

  // Crossbody satchel strap/pouch clears garment + bottom + apron skirt cleanly
  const hipWrapHalfW =
    anchors.hipLine.halfW +
    Math.max(garmentHipFlare, hasBottom ? (bottomFlareTop + bottomFlareBot) * 0.5 : 0) +
    (hasAnyApron ? 3.2 : 0) +
    2.2;

  // Hat rim expands gracefully over underlying hair crown/back hair/fringe
  const hatBaseHalfW = Math.max(anchors.hatRim.halfW, anchors.crownTop.halfW * 1.04);
  const hatRimHalfW = hatBaseHalfW + (hasHairUnderHat ? 5.6 : 2.8) + 2.2;

  return {
    anchors,
    garmentStyle: wardrobe.garmentStyle,
    bottomStyle,
    apronStyle: wardrobe.apronStyle,
    scarfOrBagStyle: wardrobe.scarfOrBagStyle,
    hasGarment,
    hasBottom,
    hasAnyApron,
    hasBibApron,
    hasScarf,
    hasHairUnderHat,
    hasBackHair,
    hasHat,
    garmentFlareTop,
    garmentWaistFlare,
    garmentHipFlare,
    garmentFlareBot,
    topHemY,
    bottomTopY,
    bottomHemY,
    bottomFlareTop,
    bottomFlareBot,
    apronSkirtTopFlare,
    apronSkirtBotFlare,
    apronBibHalfW,
    neckWrapHalfW,
    hipWrapHalfW,
    hatRimHalfW,
    tucked,
    seamAnchors,
    isFront,
    spineBend,
  };
}
