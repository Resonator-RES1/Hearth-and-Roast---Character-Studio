/**
 * Hearth & Roast — Hand-Crafted Ligne Claire Wardrobe & Soft-Bend Bézier Arm Renderer
 *
 * Backward-compatible facade re-exporting focused sub-modules from
 * `./wardrobeDraw/`.
 */

export {
  sampleCapsuleHalfWidth,
  shadeHexColor,
} from './wardrobeDraw/drawHelpers';

export {
  drawCuratedBezierArm,
  drawCuratedFootwear,
  type DrawBezierArmParams,
} from './wardrobeDraw/armsAndFootwear';

export { drawCuratedGarment } from './wardrobeDraw/garmentsAndAprons';
export { drawCuratedApron } from './wardrobeDraw/apronsOverlay';
export { drawCuratedScarfOrBag } from './wardrobeDraw/scarvesAndBags';

export {
  drawCuratedHairBack,
  drawCuratedHairCrown,
  drawCuratedHairExtension,
  drawCuratedHairFront,
} from './wardrobeDraw/hairLayers';

export {
  drawCuratedEyewear,
  drawCuratedFaceFallback,
  drawCuratedHeadwear,
  drawCuratedProp,
} from './wardrobeDraw/headwearFaceProps';
