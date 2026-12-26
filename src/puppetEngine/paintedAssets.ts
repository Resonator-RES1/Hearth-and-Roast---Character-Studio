/**
 * Hearth & Roast — Headless Pixel-to-Vector Painted Asset Engine & Repository
 *
 * Backward-compatible facade re-exporting focused sub-modules from
 * `./paintedWardrobe/`.
 */

export {
  DEFAULT_VECTORIZE_SETTINGS,
  getPaintableSlotDef,
  getPieceUvBounds,
  getStyleLabelForSlot,
  isPaintableWardrobeSlot,
  PAINTABLE_SLOT_DEFS,
  PAINTABLE_SLOT_MAP,
  PAINTABLE_WARDROBE_CATEGORIES,
  PAINTED_ASSETS_SCHEMA_VERSION,
  type PaintableSlotDef,
  type PaintedCategoryDef,
  type PieceUvBounds,
} from './paintedWardrobe/slotRegistry';

export {
  compilePieceVectors,
  tracePixelGridToVectors,
} from './paintedWardrobe/vectorTracer';

export {
  compactPiecePalette,
  createBlankPixels,
  drawLinePixels,
  drawRectPixels,
  ensurePaletteColor,
  flipPixelsHorizontal,
  floodFillPixels,
  normalizeHex,
  paintBrushStroke,
  paintPixelCell,
  resamplePixels,
} from './paintedWardrobe/pixelCanvasOps';

export { createDefaultPaintedAssetLibrary } from './paintedWardrobe/starterDesigns';

export {
  addCustomPainterSwatch,
  buildEquipPaintedPiecePatch,
  buildEquipPaintedSetPatch,
  collectWardrobePaintedSnapshots,
  createNewPaintedPiece,
  deletePaintedAssetSet,
  deletePaintedPiece,
  duplicatePaintedPiece,
  getPaintedPieceById,
  loadPaintedAssetLibrary,
  removeCustomPainterSwatch,
  resolvePaintedPieceForWardrobe,
  sanitizePaintedPiece,
  savePaintedAssetLibrary,
  subscribePaintedAssetLibrary,
  upsertPaintedAssetSet,
  upsertPaintedPiece,
} from './paintedWardrobe/libraryStore';

export {
  buildPaintedAssetPackJson,
  buildStandalonePieceSvg,
  parsePaintedAssetPackJson,
} from './paintedWardrobe/packCodecs';
