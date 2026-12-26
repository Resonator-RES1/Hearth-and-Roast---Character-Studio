import { clamp, type CapsuleGeometryMetrics } from '../capsuleEngine';
import { sampleCapsuleHalfWidth, shadeHexColor } from '../curatedWardrobeRenderer';
import type { PieceUvBounds } from '../paintedAssets';
import type { ColorMediumId, VectorPathShape } from '../types';
import type { StickerScratchBuffer } from './stageTypes';

export function shadeHex(hex: string, delta: number): string {
  return shadeHexColor(hex, delta);
}

export function getCapsuleHalfWidthAtY(m: CapsuleGeometryMetrics, y: number): number {
  return sampleCapsuleHalfWidth(m, y);
}

export function applyMediumToHex(hex: string, medium: ColorMediumId): string {
  if (medium === 'felted_wool') return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;

  if (medium === 'pastel_chalk') {
    r = Math.round(r * 0.78 + 248 * 0.22);
    g = Math.round(g * 0.78 + 242 * 0.22);
    b = Math.round(b * 0.78 + 234 * 0.22);
  } else if (medium === 'watercolor') {
    r = Math.round(r * 0.88 + 250 * 0.12);
    g = Math.round(g * 0.88 + 246 * 0.12);
    b = Math.round(b * 0.88 + 240 * 0.12);
  } else if (medium === 'oil_painting') {
    r = Math.round(r * 0.88);
    g = Math.round(g * 0.86);
    b = Math.round(b * 0.84);
  } else if (medium === 'copic_marker') {
    const avg = (r + g + b) / 3;
    r = clamp(Math.round(avg + (r - avg) * 1.18), 0, 255);
    g = clamp(Math.round(avg + (g - avg) * 1.18), 0, 255);
    b = clamp(Math.round(avg + (b - avg) * 1.18), 0, 255);
  }
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function ensureStickerBuffer(
  existing: StickerScratchBuffer | null,
  pxScale: number
): StickerScratchBuffer {
  const quantized =
    pxScale <= 1.5
      ? 1.5
      : pxScale <= 2.25
        ? 2.25
        : pxScale <= 3.0
          ? 3.0
          : pxScale <= 3.75
            ? 3.75
            : 4.5;
  const sizePx = Math.round(280 * quantized);
  if (existing && existing.sizePx === sizePx) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d')!;

  const dilatedCanvas = document.createElement('canvas');
  dilatedCanvas.width = sizePx;
  dilatedCanvas.height = sizePx;
  const dilatedCtx = dilatedCanvas.getContext('2d')!;

  return { canvas, ctx, dilatedCanvas, dilatedCtx, sizePx, pxScale: quantized };
}

let fallbackPaperCutoutBuffer: StickerScratchBuffer | null = null;

export function getDefaultPaperCutoutBuffer(pxScale = 1.5): StickerScratchBuffer | null {
  if (typeof document === 'undefined') return null;
  fallbackPaperCutoutBuffer = ensureStickerBuffer(fallbackPaperCutoutBuffer, pxScale);
  return fallbackPaperCutoutBuffer;
}

// ── Native-HiDPI Pure Vector Painted-Piece Compositor ────────────────────────

const vectorPath2DCache = new Map<string, Path2D>();

function getCachedVectorPath2D(d: string): Path2D {
  let cached = vectorPath2DCache.get(d);
  if (cached) return cached;
  if (vectorPath2DCache.size > 600) {
    vectorPath2DCache.clear();
  }
  cached = new Path2D(d);
  vectorPath2DCache.set(d, cached);
  return cached;
}

interface PieceVectorScratch {
  workCanvas: HTMLCanvasElement;
  workCtx: CanvasRenderingContext2D;
  inkCanvas: HTMLCanvasElement;
  inkCtx: CanvasRenderingContext2D;
}

let sharedPieceVectorScratch: PieceVectorScratch | null = null;

function ensurePieceVectorScratch(pxW: number, pxH: number): PieceVectorScratch | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(8, Math.min(1024, Math.ceil(pxW)));
  const h = Math.max(8, Math.min(1024, Math.ceil(pxH)));
  if (!sharedPieceVectorScratch) {
    const workCanvas = document.createElement('canvas');
    workCanvas.width = w;
    workCanvas.height = h;
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = w;
    inkCanvas.height = h;
    sharedPieceVectorScratch = {
      workCanvas,
      workCtx: workCanvas.getContext('2d')!,
      inkCanvas,
      inkCtx: inkCanvas.getContext('2d')!,
    };
    return sharedPieceVectorScratch;
  }
  if (sharedPieceVectorScratch.workCanvas.width < w || sharedPieceVectorScratch.workCanvas.height < h) {
    const nextW = Math.max(sharedPieceVectorScratch.workCanvas.width, w);
    const nextH = Math.max(sharedPieceVectorScratch.workCanvas.height, h);
    sharedPieceVectorScratch.workCanvas.width = nextW;
    sharedPieceVectorScratch.workCanvas.height = nextH;
    sharedPieceVectorScratch.inkCanvas.width = nextW;
    sharedPieceVectorScratch.inkCanvas.height = nextH;
  }
  return sharedPieceVectorScratch;
}

function drawCompiledVectorShapes(
  ctx: CanvasRenderingContext2D,
  shapes: readonly VectorPathShape[],
  bounds: PieceUvBounds
): void {
  if (shapes.length === 0) return;
  ctx.save();
  ctx.translate(bounds.x, bounds.y);
  ctx.scale(bounds.w, bounds.h);
  for (const shape of shapes) {
    ctx.fillStyle = shape.color;
    ctx.fill(getCachedVectorPath2D(shape.d), 'evenodd');
  }
  ctx.restore();
}

/**
 * Renders a wardrobe piece with its compiled resolution-independent vector overlay
 * strictly masked inside the piece's exact vector silhouette while keeping the
 * outer #2B1B17 espresso ink and subtle 2-tone cel shading 100% crisp at native DPR.
 */
export function renderPieceWithPaintedVectors(
  ctx: CanvasRenderingContext2D,
  bounds: PieceUvBounds,
  shapes: readonly VectorPathShape[] | null,
  drawNormal: (targetCtx: CanvasRenderingContext2D) => void,
  drawWhiteInk: (targetCtx: CanvasRenderingContext2D) => void
): void {
  if (!shapes || shapes.length === 0) {
    drawNormal(ctx);
    return;
  }

  const tf = ctx.getTransform();
  const nativeScale = clamp(Math.max(Math.hypot(tf.a, tf.b), Math.hypot(tf.c, tf.d)), 2.0, 5.5);
  const pad = 16;
  const localW = bounds.w + pad * 2;
  const localH = bounds.h + pad * 2;
  const pxW = Math.max(16, Math.min(1024, Math.ceil(localW * nativeScale)));
  const pxH = Math.max(16, Math.min(1024, Math.ceil(localH * nativeScale)));
  const actualScaleX = pxW / localW;
  const actualScaleY = pxH / localH;

  const scratch = ensurePieceVectorScratch(pxW, pxH);
  if (!scratch) {
    drawNormal(ctx);
    return;
  }

  const { workCanvas, workCtx, inkCanvas, inkCtx } = scratch;
  const originX = -(bounds.x - pad) * actualScaleX;
  const originY = -(bounds.y - pad) * actualScaleY;

  // Pass 1: Draw normal base piece (provides silhouette alpha + base fabric dye for unpainted regions)
  workCtx.setTransform(1, 0, 0, 1, 0, 0);
  workCtx.clearRect(0, 0, pxW, pxH);
  workCtx.globalCompositeOperation = 'source-over';
  workCtx.setTransform(actualScaleX, 0, 0, actualScaleY, originX, originY);
  drawNormal(workCtx);

  // Pass 2: Composite compiled resolution-independent vector paths strictly inside the piece silhouette
  workCtx.globalCompositeOperation = 'source-atop';
  drawCompiledVectorShapes(workCtx, shapes, bounds);

  // Pass 3: Multiply a pure-white-fill + #2B1B17-ink pass so outer ink & subtle cel shading stay razor-sharp
  inkCtx.setTransform(1, 0, 0, 1, 0, 0);
  inkCtx.clearRect(0, 0, pxW, pxH);
  inkCtx.globalCompositeOperation = 'source-over';
  inkCtx.setTransform(actualScaleX, 0, 0, actualScaleY, originX, originY);
  drawWhiteInk(inkCtx);

  workCtx.setTransform(1, 0, 0, 1, 0, 0);
  workCtx.globalCompositeOperation = 'multiply';
  workCtx.drawImage(inkCanvas, 0, 0, pxW, pxH, 0, 0, pxW, pxH);
  workCtx.globalCompositeOperation = 'source-over';

  // Blit native-resolution composited piece onto the main canvas
  ctx.drawImage(workCanvas, 0, 0, pxW, pxH, bounds.x - pad, bounds.y - pad, localW, localH);
}
