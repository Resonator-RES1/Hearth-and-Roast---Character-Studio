/**
 * Single-source-of-truth silhouette mask & crisp vector thumbnail helpers
 * for the Asset Maker Wardrobe Component Painter.
 */

import {
  buildCapsuleSvgPath,
  computeCapsuleMetrics,
  computeWardrobeLayerFit,
} from '../../puppetEngine/capsuleEngine';
import { renderSingleWardrobePieceSilhouette } from '../../puppetEngine/capsuleRenderer';
import {
  DEFAULT_PROPORTIONS,
  LIGNE_CLAIRE_INK,
  UNCLAD_WARDROBE,
} from '../../puppetEngine/constants';
import {
  getPieceUvBounds,
  PAINTABLE_SLOT_MAP,
  type PieceUvBounds,
} from '../../puppetEngine/paintedAssets';
import type {
  CapsuleWardrobeConfig,
  PaintableWardrobeSlotId,
  PaintedCanvasSide,
  PaintedGridResolution,
  PaintedPieceDesign,
} from '../../puppetEngine/types';

export interface PieceSilhouetteGuide {
  bounds: PieceUvBounds;
  mask: boolean[];
  maskResolution: PaintedGridResolution;
  guideCanvas: HTMLCanvasElement;
}

const DEFAULT_METRICS = computeCapsuleMetrics(DEFAULT_PROPORTIONS);
const DEFAULT_CAPSULE_PATH_D = buildCapsuleSvgPath(DEFAULT_METRICS, 0, 0);

function buildPreviewWardrobe(
  slotId: PaintableWardrobeSlotId,
  baseStyleId: string,
  tintHex: string
): CapsuleWardrobeConfig {
  const slotDef = PAINTABLE_SLOT_MAP[slotId];
  return {
    ...UNCLAD_WARDROBE,
    [slotDef.styleKey]: baseStyleId,
    [slotDef.colorKey]: tintHex,
  };
}

/**
 * Generates an exact silhouette hit-mask (at `resolution x resolution`) and
 * high-resolution vector guide canvas directly from the live puppet renderer.
 */
export function buildPieceSilhouetteGuide(params: {
  slotId: PaintableWardrobeSlotId;
  baseStyleId: string;
  side: PaintedCanvasSide;
  resolution: PaintedGridResolution;
  baseTintHex: string;
}): PieceSilhouetteGuide {
  const { slotId, baseStyleId, side, resolution, baseTintHex } = params;
  const isFront = side === 'front';
  const wardrobe = buildPreviewWardrobe(slotId, baseStyleId, baseTintHex);
  const fit = computeWardrobeLayerFit(
    DEFAULT_METRICS,
    DEFAULT_PROPORTIONS,
    wardrobe,
    0,
    0,
    isFront
  );
  const bounds = getPieceUvBounds(slotId, DEFAULT_METRICS, fit);
  const capsulePath2D = new Path2D(DEFAULT_CAPSULE_PATH_D);

  // 1. Sample exact boolean silhouette mask at grid resolution
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = resolution;
  maskCanvas.height = resolution;
  const mCtx = maskCanvas.getContext('2d')!;
  mCtx.clearRect(0, 0, resolution, resolution);
  mCtx.setTransform(
    resolution / bounds.w,
    0,
    0,
    resolution / bounds.h,
    (-bounds.x * resolution) / bounds.w,
    (-bounds.y * resolution) / bounds.h
  );
  renderSingleWardrobePieceSilhouette(mCtx, {
    slotId,
    baseStyleId,
    isFront,
    m: DEFAULT_METRICS,
    fit,
    capsulePath2D,
    baseHex: '#FFFFFF',
    accentHex: '#FFFFFF',
    inkHex: '#FFFFFF',
    sw: 2.0,
  });

  const imgData = mCtx.getImageData(0, 0, resolution, resolution).data;
  const mask = new Array<boolean>(resolution * resolution);
  let activeCount = 0;
  for (let i = 0; i < mask.length; i++) {
    const inside = imgData[i * 4 + 3] > 28;
    mask[i] = inside;
    if (inside) activeCount++;
  }
  // Safety fallback if a tiny accent piece has sparse coverage
  if (activeCount < 4) {
    mask.fill(true);
  }

  // 2. Render crisp high-resolution vector guide silhouette for canvas underlay
  const guidePx = 384;
  const guideCanvas = document.createElement('canvas');
  guideCanvas.width = guidePx;
  guideCanvas.height = guidePx;
  const gCtx = guideCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, guidePx, guidePx);
  gCtx.setTransform(
    guidePx / bounds.w,
    0,
    0,
    guidePx / bounds.h,
    (-bounds.x * guidePx) / bounds.w,
    (-bounds.y * guidePx) / bounds.h
  );
  renderSingleWardrobePieceSilhouette(gCtx, {
    slotId,
    baseStyleId,
    isFront,
    m: DEFAULT_METRICS,
    fit,
    capsulePath2D,
    baseHex: baseTintHex,
    accentHex: baseTintHex,
    inkHex: LIGNE_CLAIRE_INK,
    sw: 2.2,
  });

  return {
    bounds,
    mask,
    maskResolution: resolution,
    guideCanvas,
  };
}

/**
 * Renders a razor-sharp vector thumbnail of a PaintedPieceDesign into a canvas,
 * clipping compiled vector paths strictly inside the piece silhouette with crisp outer ink.
 */
export function renderPaintedPieceThumbnail(
  canvas: HTMLCanvasElement,
  piece: PaintedPieceDesign,
  side: PaintedCanvasSide = 'front'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const isFront = side === 'front';
  const tint = piece.baseTintHex ?? PAINTABLE_SLOT_MAP[piece.slotId].defaultTintHex;
  const wardrobe = buildPreviewWardrobe(piece.slotId, piece.baseStyleId, tint);
  const fit = computeWardrobeLayerFit(
    DEFAULT_METRICS,
    DEFAULT_PROPORTIONS,
    wardrobe,
    0,
    0,
    isFront
  );
  const bounds = getPieceUvBounds(piece.slotId, DEFAULT_METRICS, fit);
  const capsulePath2D = new Path2D(DEFAULT_CAPSULE_PATH_D);

  const pad = Math.round(Math.min(w, h) * 0.1);
  const availW = w - pad * 2;
  const availH = h - pad * 2;
  const fitScale = Math.min(availW / bounds.w, availH / bounds.h);
  const drawW = bounds.w * fitScale;
  const drawH = bounds.h * fitScale;
  const offX = (w - drawW) * 0.5 - bounds.x * fitScale;
  const offY = (h - drawH) * 0.5 - bounds.y * fitScale;

  // Work buffer for silhouette mask + vector overlay + ink preservation
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d')!;
  wCtx.setTransform(fitScale, 0, 0, fitScale, offX, offY);
  renderSingleWardrobePieceSilhouette(wCtx, {
    slotId: piece.slotId,
    baseStyleId: piece.baseStyleId,
    isFront,
    m: DEFAULT_METRICS,
    fit,
    capsulePath2D,
    baseHex: tint,
    accentHex: tint,
    inkHex: LIGNE_CLAIRE_INK,
    sw: 2.3,
  });

  const shapes = isFront ? piece.frontVectors : piece.backVectors;
  if (shapes.length > 0) {
    wCtx.globalCompositeOperation = 'source-atop';
    wCtx.save();
    wCtx.translate(bounds.x, bounds.y);
    wCtx.scale(bounds.w, bounds.h);
    for (const shape of shapes) {
      wCtx.fillStyle = shape.color;
      wCtx.fill(new Path2D(shape.d), 'evenodd');
    }
    wCtx.restore();

    const inkBuf = document.createElement('canvas');
    inkBuf.width = w;
    inkBuf.height = h;
    const iCtx = inkBuf.getContext('2d')!;
    iCtx.setTransform(fitScale, 0, 0, fitScale, offX, offY);
    renderSingleWardrobePieceSilhouette(iCtx, {
      slotId: piece.slotId,
      baseStyleId: piece.baseStyleId,
      isFront,
      m: DEFAULT_METRICS,
      fit,
      capsulePath2D,
      baseHex: '#FFFFFF',
      accentHex: '#FFFFFF',
      inkHex: LIGNE_CLAIRE_INK,
      sw: 2.3,
    });
    wCtx.setTransform(1, 0, 0, 1, 0, 0);
    wCtx.globalCompositeOperation = 'multiply';
    wCtx.drawImage(inkBuf, 0, 0);
    wCtx.globalCompositeOperation = 'source-over';
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(work, 0, 0);
}
