export {
  renderCapsulePuppetToContext,
  renderCapsuleStageFrame,
} from './stageDraw/frameOrchestrator';
export { renderSingleWardrobePieceSilhouette } from './stageDraw/silhouetteGuide';
export { createStageStaticBackdrop } from './stageDraw/stageOverlays';
export type {
  RenderCapsulePuppetOptions,
  RenderCapsuleStageParams,
  StageViewSlot,
  StickerScratchBuffer,
} from './stageDraw/stageTypes';
export {
  ensureStickerBuffer,
  getCapsuleHalfWidthAtY,
  shadeHex,
} from './stageDraw/stickerBuffers';
