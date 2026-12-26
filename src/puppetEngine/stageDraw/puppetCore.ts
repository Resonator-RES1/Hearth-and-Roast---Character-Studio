import {
  buildCapsuleSvgPath,
  computeCapsuleMetrics,
  computeWardrobeLayerFit,
} from '../capsuleEngine';
import { LIGNE_CLAIRE_INK } from '../constants';
import { drawExpressionTell } from '../expressionRenderer';
import {
  getPieceUvBounds,
  resolvePaintedPieceForWardrobe,
  type PieceUvBounds,
} from '../paintedAssets';
import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
  PaintableWardrobeSlotId,
  VectorPathShape,
} from '../types';
import { drawLowerPuppetLayer, type PuppetLayerDrawContext } from './puppetLowerLayers';
import { drawUpperPuppetLayer } from './puppetUpperLayers';
import { hiddenWithNoShadow, type StageViewSlot, type StickerScratchBuffer } from './stageTypes';
import { applyMediumToHex } from './stickerBuffers';

/**
 * Core 16-Layer Ligne Claire Puppet Renderer (Zero soft gradients, uniform #2B1B17 ink).
 * Draws directly in puppet local space where (0, 0) is the grounded Master Root on Y = 0.
 */
export function drawCapsulePuppetCore(
  ctx: CanvasRenderingContext2D,
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  hiddenLayers: Set<CapsuleLayerId>,
  soloLayers: Set<CapsuleLayerId>,
  layerOpacity: Record<CapsuleLayerId, number>
): void {
  const { wardrobe, proportions, finish } = preset;
  const m = computeCapsuleMetrics(proportions);
  const isFront = frame.orientation === 'FRONT_34';
  const isGrey = finish === 'GREYSCALE_STUDY';
  const med = wardrobe.colorMedium ?? 'felted_wool';

  const ink = isGrey ? '#2A3136' : LIGNE_CLAIRE_INK;
  const sw = wardrobe.inkWidth || 2.5;
  const hasHat = wardrobe.hatStyle !== 'none';

  const tone = (hex: string | undefined, fallback: string) =>
    applyMediumToHex(hex ?? fallback, med);

  const capsuleSvgPath = buildCapsuleSvgPath(m, frame.spineBend, frame.chestPuff);
  const capsulePath2D = new Path2D(capsuleSvgPath);
  const fit = computeWardrobeLayerFit(
    m,
    proportions,
    wardrobe,
    frame.spineBend,
    frame.chestPuff,
    isFront
  );

  const resolvePaintedVectors = (
    slotId: PaintableWardrobeSlotId
  ): { shapes: VectorPathShape[]; bounds: PieceUvBounds } | null => {
    if (isGrey) return null;
    const piece = resolvePaintedPieceForWardrobe(wardrobe, slotId);
    if (!piece) return null;
    const shapes = isFront ? piece.frontVectors : piece.backVectors;
    if (!shapes || shapes.length === 0) return null;
    return { shapes, bounds: getPieceUvBounds(slotId, m, fit) };
  };

  const isVisible = (id: CapsuleLayerId) =>
    soloLayers.size > 0 ? soloLayers.has(id) : !hiddenLayers.has(id);

  const withOpacity = (id: CapsuleLayerId, fn: () => void) => {
    if (!isVisible(id)) return;
    const op = layerOpacity[id] ?? 1;
    if (op <= 0.01) return;
    ctx.save();
    if (op < 0.999) ctx.globalAlpha *= op;
    fn();
    ctx.restore();
  };

  const dc: PuppetLayerDrawContext = {
    ctx,
    frame,
    preset,
    m,
    fit,
    capsulePath2D,
    isFront,
    hasHat,
    ink,
    sw,
    woolHex: isGrey ? '#D6DADE' : tone(wardrobe.woolBaseHex, '#F2E6D5'),
    feetHex: isGrey ? '#BFC5CB' : tone(wardrobe.feetTintHex, '#DECDB6'),
    footwearHex: isGrey ? '#8A939B' : tone(wardrobe.footwearHex, '#7A5442'),
    footwearAccentHex: isGrey ? '#C8CFD6' : tone(wardrobe.footwearAccentHex, '#F2E6D5'),
    garmentHex: isGrey ? '#B3BAC1' : tone(wardrobe.garmentHex, '#F2E6D5'),
    garmentAccentHex: isGrey ? '#929AA3' : tone(wardrobe.garmentAccentHex, '#D9A13B'),
    bottomHex: isGrey ? '#7D858E' : tone(wardrobe.bottomHex, '#4B636E'),
    bottomAccentHex: isGrey ? '#B9C0C8' : tone(wardrobe.bottomAccentHex, '#F2E6D5'),
    apronHex: isGrey ? '#89929B' : tone(wardrobe.apronHex, '#C85A3A'),
    apronAccentHex: isGrey ? '#5F6770' : tone(wardrobe.apronAccentHex, '#3B2621'),
    scarfHex: isGrey ? '#7A838C' : tone(wardrobe.scarfOrBagHex, '#C85A3A'),
    scarfAccentHex: isGrey ? '#C8CFD6' : tone(wardrobe.scarfOrBagAccentHex, '#F2E6D5'),
    hairHex: isGrey ? '#69727B' : tone(wardrobe.hairHex, '#593A2B'),
    hairAccentHex: isGrey ? '#8F98A1' : tone(wardrobe.hairAccentHex, '#C85A3A'),
    eyewearHex: isGrey ? '#454C54' : tone(wardrobe.eyewearHex, '#3B2621'),
    eyewearAccentHex: isGrey ? '#BAC1C8' : tone(wardrobe.eyewearAccentHex, '#D9A13B'),
    hatHex: isGrey ? '#9DA6AF' : tone(wardrobe.hatHex, '#F2E6D5'),
    hatAccentHex: isGrey ? '#6F7780' : tone(wardrobe.hatAccentHex, '#7A5442'),
    resolvePaintedVectors,
    withOpacity,
  };

  for (const layerId of frame.drawOrder) {
    if (!drawLowerPuppetLayer(dc, layerId)) {
      drawUpperPuppetLayer(dc, layerId);
    }
  }

  // Diegetic acting tells float cleanly near upper dome on front views
  if (isFront && frame.expression.tellId !== 'none') {
    drawExpressionTell(
      ctx,
      frame.expression,
      m,
      isFront,
      finish,
      frame.nodes.headFace,
      frame.nodes.crownAnchor,
      ink
    );
  }
}

export function drawTintedOnionGhost(
  ctx: CanvasRenderingContext2D,
  onionBuffer: StickerScratchBuffer,
  view: StageViewSlot,
  gFrame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  hiddenLayers: Set<CapsuleLayerId>,
  soloLayers: Set<CapsuleLayerId>,
  layerOpacity: Record<CapsuleLayerId, number>,
  dpr: number,
  tintHex: string,
  alpha: number
): void {
  const sCtx = onionBuffer.ctx;
  const sz = onionBuffer.sizePx;
  const sc = onionBuffer.pxScale;
  const originX = sz * 0.5;
  const originY = sz * 0.78;

  sCtx.setTransform(1, 0, 0, 1, 0, 0);
  sCtx.clearRect(0, 0, sz, sz);
  sCtx.setTransform(sc * view.mirror, 0, 0, sc, originX, originY);
  drawCapsulePuppetCore(
    sCtx,
    gFrame,
    preset,
    hiddenWithNoShadow(hiddenLayers),
    soloLayers,
    layerOpacity
  );
  sCtx.setTransform(1, 0, 0, 1, 0, 0);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = tintHex;
  sCtx.fillRect(0, 0, sz, sz);
  sCtx.globalCompositeOperation = 'source-over';

  const drawW = (sz / sc) * view.scale;
  const drawH = (sz / sc) * view.scale;
  const drawX = view.cx - (originX / sc) * view.scale;
  const drawY = view.floorY - (originY / sc) * view.scale;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(onionBuffer.canvas, drawX, drawY, drawW, drawH);
  ctx.restore();
}

export function drawPaperCutoutHalo(
  ctx: CanvasRenderingContext2D,
  sb: StickerScratchBuffer,
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  silhouetteHidden: Set<CapsuleLayerId>,
  silhouetteSolo: Set<CapsuleLayerId>,
  layerOpacity: Record<CapsuleLayerId, number>,
  opts: {
    originX: number;
    originY: number;
    scale: number;
    mirror: 1 | -1;
    dpr: number;
    color: string;
    radius: number;
  }
): void {
  const sCtx = sb.ctx;
  const dCtx = sb.dilatedCtx;
  const sz = sb.sizePx;
  const sc = sb.pxScale;
  const sOriginX = sz * 0.5;
  const sOriginY = sz * 0.78;

  sCtx.setTransform(1, 0, 0, 1, 0, 0);
  sCtx.clearRect(0, 0, sz, sz);
  sCtx.setTransform(sc * opts.mirror, 0, 0, sc, sOriginX, sOriginY);
  drawCapsulePuppetCore(
    sCtx,
    frame,
    preset,
    silhouetteHidden,
    silhouetteSolo,
    layerOpacity
  );

  dCtx.setTransform(1, 0, 0, 1, 0, 0);
  dCtx.clearRect(0, 0, sz, sz);
  dCtx.drawImage(sb.canvas, 0, 0);
  dCtx.globalCompositeOperation = 'source-in';
  dCtx.fillStyle = opts.color;
  dCtx.fillRect(0, 0, sz, sz);
  dCtx.globalCompositeOperation = 'source-over';

  const drawW = (sz / sc) * opts.scale;
  const drawH = (sz / sc) * opts.scale;
  const drawX = opts.originX - (sOriginX / sc) * opts.scale;
  const drawY = opts.originY - (sOriginY / sc) * opts.scale;
  const r = opts.radius * opts.scale;

  ctx.save();
  ctx.setTransform(opts.dpr, 0, 0, opts.dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const taps = 16;
  for (let k = 0; k < taps; k++) {
    const ang = (k / taps) * Math.PI * 2;
    ctx.drawImage(
      sb.dilatedCanvas,
      drawX + Math.cos(ang) * r,
      drawY + Math.sin(ang) * r,
      drawW,
      drawH
    );
  }
  ctx.restore();
}
