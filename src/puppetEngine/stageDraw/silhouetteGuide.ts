import type { CapsuleGeometryMetrics } from '../capsuleEngine';
import { drawCuratedBottom } from '../curatedBottomRenderer';
import {
  drawCuratedApron,
  drawCuratedEyewear,
  drawCuratedFootwear,
  drawCuratedGarment,
  drawCuratedHairBack,
  drawCuratedHairCrown,
  drawCuratedHairExtension,
  drawCuratedHairFront,
  drawCuratedHeadwear,
  drawCuratedScarfOrBag,
} from '../curatedWardrobeRenderer';
import type {
  ApronStyleId,
  BottomStyleId,
  EyewearStyleId,
  FootwearStyleId,
  GarmentStyleId,
  HairBackStyleId,
  HairCrownStyleId,
  HairExtensionStyleId,
  HairFrontStyleId,
  HatStyleId,
  PaintableWardrobeSlotId,
  ScarfOrBagStyleId,
  WardrobeLayerFitContext,
} from '../types';

/**
 * Single-source-of-truth silhouette renderer used by the Asset Maker Painter Canvas
 * to draw the exact vector garment guide and compute exact silhouette hit-masks.
 */
export function renderSingleWardrobePieceSilhouette(
  ctx: CanvasRenderingContext2D,
  params: {
    slotId: PaintableWardrobeSlotId;
    baseStyleId: string;
    isFront: boolean;
    m: CapsuleGeometryMetrics;
    fit: WardrobeLayerFitContext;
    capsulePath2D: Path2D;
    baseHex: string;
    accentHex: string;
    inkHex: string;
    sw: number;
  }
): void {
  const { slotId, baseStyleId, isFront, m, fit, capsulePath2D, baseHex, accentHex, inkHex, sw } = params;
  ctx.save();
  switch (slotId) {
    case 'garment':
      ctx.clip(capsulePath2D);
      drawCuratedGarment(ctx, m, baseStyleId as GarmentStyleId, baseHex, accentHex, inkHex, sw, isFront, 0, fit);
      break;
    case 'bottom':
      ctx.clip(capsulePath2D);
      drawCuratedBottom(ctx, m, baseStyleId as BottomStyleId, baseHex, accentHex, inkHex, sw, isFront, 0, fit);
      break;
    case 'apron':
      drawCuratedApron(ctx, m, baseStyleId as ApronStyleId, baseHex, accentHex, inkHex, sw, isFront, 0, fit);
      break;
    case 'scarfOrBag':
      drawCuratedScarfOrBag(ctx, m, baseStyleId as ScarfOrBagStyleId, baseHex, accentHex, inkHex, sw, isFront, 0, fit);
      break;
    case 'headwear':
      drawCuratedHeadwear(ctx, baseStyleId as HatStyleId, baseHex, accentHex, inkHex, sw, isFront, m.topHalfW, fit);
      break;
    case 'eyewear':
      drawCuratedEyewear(ctx, baseStyleId as EyewearStyleId, baseHex, accentHex, sw);
      break;
    case 'footwear':
      drawCuratedFootwear(ctx, baseStyleId as FootwearStyleId, baseHex, accentHex, inkHex, sw, isFront, false);
      break;
    case 'hairCrown':
      drawCuratedHairCrown(ctx, m, baseStyleId as HairCrownStyleId, baseHex, inkHex, sw, isFront, false, false, fit);
      break;
    case 'hairFront':
      drawCuratedHairFront(ctx, m, baseStyleId as HairFrontStyleId, baseHex, inkHex, sw, false, fit);
      break;
    case 'hairBack':
      drawCuratedHairBack(ctx, m, baseStyleId as HairBackStyleId, baseHex, accentHex, inkHex, sw, isFront, fit);
      break;
    case 'hairExtension':
      drawCuratedHairExtension(ctx, baseStyleId as HairExtensionStyleId, baseHex, accentHex, inkHex, sw, isFront, fit);
      break;
  }
  ctx.restore();
}
