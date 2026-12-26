/**
 * Hearth & Roast — 3+1 Modular Hair System Renderer (L03 / L10 / L12 / L13)
 */

import { clamp, type CapsuleGeometryMetrics } from '../capsuleEngine';
import { INNER_SEAM_ALPHA } from '../constants';
import {
  drawCurvedCrescentShadow,
  shadeHexColor,
  strokeDetailMark,
  strokeInk,
} from './drawHelpers';
import type {
  HairBackStyleId,
  HairCrownStyleId,
  HairExtensionStyleId,
  HairFrontStyleId,
  WardrobeLayerFitContext,
} from '../types';

/** L03 Back Hair — trailing volume behind torso/shoulders, anchored to crownTop & napeLine */
export function drawCuratedHairBack(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: HairBackStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const topY = (fit ? fit.anchors.crownTop.y : m.crownLocalY) - 3.6;
  const cheekW = (fit ? fit.anchors.headWidth * 0.5 : m.cheekHalfW) + 4.4;
  const napeY = fit ? fit.anchors.napeLine.y : m.faceLocalY + 23;
  const hemY =
    style === 'short_nape'
      ? napeY + 2
      : style === 'long_flow'
        ? (fit ? fit.anchors.hipLine.y : m.bottomLocalY - 22)
        : (fit ? fit.anchors.shoulderLine.y + (fit.anchors.waistLine.y - fit.anchors.shoulderLine.y) * 0.55 : m.faceLocalY + 35);
  const shadowHex = shadeHexColor(primaryHex, -22);

  ctx.save();
  if (style === 'low_ponytail') {
    const tx = isFront ? -cheekW * 0.78 : -cheekW * 0.44;
    const ty = napeY + 2;

    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.bezierCurveTo(cheekW * 0.84, topY, cheekW * 1.05, topY + (napeY - topY) * 0.34, cheekW * 0.96, napeY - 4);
    ctx.quadraticCurveTo(cheekW * 0.32, napeY + 5, tx + 4, napeY + 3);
    ctx.quadraticCurveTo(-cheekW * 0.68, napeY + 4, -cheekW * 0.98, napeY - 5);
    ctx.bezierCurveTo(-cheekW * 1.06, topY + (napeY - topY) * 0.34, -cheekW * 0.84, topY, 0, topY);
    ctx.closePath();
    ctx.fillStyle = isFront ? shadowHex : primaryHex;
    ctx.fill();

    if (!isFront) {
      ctx.save();
      ctx.clip();
      drawCurvedCrescentShadow(ctx, -2, (topY + napeY) * 0.5, cheekW * 0.92, (napeY - topY) * 0.54, shadowHex, -cheekW * 0.30, -6);
      ctx.restore();
    }
    strokeInk(ctx, inkHex, sw);

    if (!isFront) {
      ctx.beginPath();
      ctx.moveTo(cheekW * 0.38, napeY - 11);
      ctx.quadraticCurveTo(cheekW * 0.08, napeY - 2, tx + 7, ty - 3);
      ctx.moveTo(-cheekW * 0.58, topY + (napeY - topY) * 0.32);
      ctx.quadraticCurveTo(-cheekW * 0.64, napeY - 8, tx - 5, ty - 2);
      strokeDetailMark(ctx, inkHex, sw);
    }

    const tailScale = clamp(cheekW / 44, 0.84, 1.16);
    const swing = (isFront ? -5.0 : -3.5) * tailScale;
    ctx.beginPath();
    ctx.moveTo(tx - 5.5 * tailScale, ty - 2);
    ctx.bezierCurveTo(
      tx - 14.5 * tailScale + swing * 0.4,
      ty + 12 * tailScale,
      tx - 12.5 * tailScale + swing,
      ty + 25 * tailScale,
      tx + swing * 0.5,
      ty + 29 * tailScale
    );
    ctx.bezierCurveTo(
      tx + 12.5 * tailScale + swing * 0.3,
      ty + 25 * tailScale,
      tx + 13.5 * tailScale,
      ty + 12 * tailScale,
      tx + 5.5 * tailScale,
      ty - 2
    );
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, tx + swing * 0.3, ty + 14 * tailScale, 12.5 * tailScale, 16 * tailScale, shadowHex, -4.5, -2.5);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    ctx.beginPath();
    ctx.ellipse(tx, ty + 0.5, 6.8 * tailScale, 3.4 * tailScale, isFront ? -0.18 : 0.14, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
  } else {
    const flowShift = isFront ? -cheekW * 0.088 : -cheekW * 0.10;
    const lowerW = style === 'long_flow' ? cheekW * 0.84 : cheekW * 0.96;
    const upperMidY = topY + Math.max(18, (hemY - topY) * 0.34);

    ctx.beginPath();
    ctx.moveTo(flowShift * 0.25, topY);
    ctx.bezierCurveTo(cheekW * 0.82, topY, cheekW * 1.05, upperMidY, lowerW * 0.98 + flowShift * 0.35, hemY - 7);
    ctx.quadraticCurveTo(lowerW * 0.72 + flowShift * 0.4, hemY + 5, lowerW * 0.34 + flowShift * 0.5, hemY + 2);
    ctx.quadraticCurveTo(flowShift * 0.65, hemY + 8, -lowerW * 0.44 + flowShift * 0.45, hemY + 2);
    ctx.quadraticCurveTo(-lowerW * 0.86 + flowShift * 0.25, hemY + 5, -lowerW * 1.02 + flowShift * 0.2, hemY - 7);
    ctx.bezierCurveTo(-cheekW * 1.08, upperMidY, -cheekW * 0.84, topY, flowShift * 0.25, topY);
    ctx.closePath();
    ctx.fillStyle = isFront ? shadowHex : primaryHex;
    ctx.fill();

    if (!isFront) {
      ctx.save();
      ctx.clip();
      drawCurvedCrescentShadow(ctx, flowShift * 0.2, (topY + hemY) * 0.5, cheekW * 0.92, (hemY - topY) * 0.55, shadowHex, -cheekW * 0.30, -6);
      ctx.restore();
    }
    strokeInk(ctx, inkHex, sw);

    if (!isFront) {
      ctx.beginPath();
      ctx.moveTo(-lowerW * 0.44 + flowShift * 0.3, hemY - 12);
      ctx.quadraticCurveTo(-lowerW * 0.48 + flowShift * 0.4, hemY - 5, -lowerW * 0.46 + flowShift * 0.5, hemY + 1);
      ctx.moveTo(flowShift * 0.4, hemY - 14);
      ctx.quadraticCurveTo(flowShift * 0.55, hemY - 5, flowShift * 0.7, hemY + 4);
      ctx.moveTo(lowerW * 0.38 + flowShift * 0.3, hemY - 11);
      ctx.quadraticCurveTo(lowerW * 0.42 + flowShift * 0.35, hemY - 4, lowerW * 0.44 + flowShift * 0.4, hemY + 1);
      strokeDetailMark(ctx, inkHex, sw);
    }
  }
  ctx.restore();
}

/** L10 Base Crown / Side Cap — wraps top dome & temples behind bangs and under headwear */
export function drawCuratedHairCrown(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: HairCrownStyleId | undefined,
  primaryHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  hasHat: boolean,
  hasBackHair = false,
  fit?: WardrobeLayerFitContext
): void {
  if (!style || style === 'none') return;
  const crownTopY = fit ? fit.anchors.crownTop.y : m.crownLocalY;
  const faceY = fit ? fit.anchors.faceCenter.y : m.faceLocalY;
  const browY = fit ? fit.anchors.browLine.y : m.faceLocalY - 11.2;
  const headH = fit ? fit.anchors.headHeight : Math.max(40, faceY - crownTopY + 22);
  const topY = crownTopY - (hasHat ? 0.5 : 4.0);
  const w = (fit ? fit.anchors.headWidth * 0.5 : m.cheekHalfW) + (hasHat ? 2.4 : 4.2);
  const sideDrop = style === 'short_crop' ? faceY + headH * 0.1 : faceY + headH * 0.28;
  const shadowHex = shadeHexColor(primaryHex, -22);
  const partX = fit ? -Math.abs(fit.anchors.faceYawOffsetX) * 0.75 : -5.5;

  ctx.save();
  if (!isFront) {
    if (hasBackHair) {
      if (!hasHat) {
        ctx.beginPath();
        ctx.moveTo(partX - 6, topY + headH * 0.18);
        ctx.quadraticCurveTo(partX - 11, topY + headH * 0.32, partX - 9, topY + headH * 0.44);
        ctx.moveTo(partX + 11, topY + headH * 0.18);
        ctx.quadraticCurveTo(partX + 16, topY + headH * 0.32, partX + 14, topY + headH * 0.42);
        strokeDetailMark(ctx, inkHex, sw);
      }
      ctx.restore();
      return;
    }

    const backHem =
      style === 'short_crop'
        ? faceY + headH * 0.24
        : style === 'cozy_bob'
          ? faceY + headH * 0.42
          : faceY + headH * 0.35;
    const rearShift = -w * 0.085;
    ctx.beginPath();
    ctx.moveTo(rearShift * 0.2, topY);
    ctx.bezierCurveTo(w * 0.85, topY, w * 1.05, topY + headH * 0.32, w * 1.0, backHem - 4);
    if (style === 'curly_puff') {
      ctx.quadraticCurveTo(w * 0.52 + rearShift * 0.3, backHem + 6, rearShift * 0.5, backHem + 3);
      ctx.quadraticCurveTo(-w * 0.55 + rearShift * 0.3, backHem + 6, -w * 1.02, backHem - 4);
    } else if (style === 'wavy_shag') {
      ctx.quadraticCurveTo(w * 0.6 + rearShift * 0.3, backHem + 8, w * 0.22 + rearShift * 0.4, backHem);
      ctx.quadraticCurveTo(rearShift * 0.5, backHem + 9, -w * 0.28 + rearShift * 0.4, backHem);
      ctx.quadraticCurveTo(-w * 0.64 + rearShift * 0.2, backHem + 8, -w * 1.02, backHem - 4);
    } else {
      ctx.quadraticCurveTo(rearShift * 0.4, backHem + 7, -w * 1.02, backHem - 4);
    }
    ctx.bezierCurveTo(-w * 1.06, topY + headH * 0.32, -w * 0.85, topY, rearShift * 0.2, topY);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, rearShift * 0.2, (topY + backHem) * 0.5, w * 0.92, (backHem - topY) * 0.54, shadowHex, -w * 0.30, -5);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    if (!hasHat) {
      ctx.beginPath();
      ctx.moveTo(partX - 6, topY + headH * 0.17);
      ctx.quadraticCurveTo(partX - 10, topY + headH * 0.30, partX - 8, topY + headH * 0.40);
      ctx.moveTo(partX + 12, topY + headH * 0.18);
      ctx.quadraticCurveTo(partX + 17, topY + headH * 0.32, partX + 15, topY + headH * 0.42);
      strokeDetailMark(ctx, inkHex, sw);
    }
  } else {
    const archShift = fit ? fit.anchors.faceYawOffsetX * 0.95 : 7.2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.96, sideDrop + 2);
    ctx.bezierCurveTo(-w * 1.08, topY + headH * 0.30, -w * 0.80, topY, 0, topY);
    ctx.bezierCurveTo(w * 0.78, topY, w * 1.06, topY + headH * 0.28, w * 0.94, sideDrop - 4);
    ctx.quadraticCurveTo(w * 0.84, sideDrop + 1, w * 0.82, faceY - 3);
    ctx.quadraticCurveTo(w * 0.58, browY - 4, archShift, browY - 6);
    ctx.quadraticCurveTo(-w * 0.44, browY - 3, -w * 0.68, faceY - 1);
    ctx.quadraticCurveTo(-w * 0.74, sideDrop + 6, -w * 0.96, sideDrop + 2);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, (topY + sideDrop) * 0.48, w * 0.92, (sideDrop - topY) * 0.58, shadowHex, -w * 0.32, -4);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
  }
  ctx.restore();
}

/** L12 Front Fringe / Bangs — SE/SW only */
export function drawCuratedHairFront(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: HairFrontStyleId,
  primaryHex: string,
  inkHex: string,
  sw: number,
  hasHat: boolean,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const crownTopY = fit ? fit.anchors.crownTop.y : m.crownLocalY;
  const hatRimY = fit ? fit.anchors.hatRim.y : m.crownLocalY + 10;
  const topY = hasHat ? hatRimY - 4 : crownTopY;
  const w = (fit ? fit.anchors.headWidth * 0.5 : m.cheekHalfW) + 2.8;
  const browY = fit ? fit.anchors.browLine.y : m.faceLocalY - 11.2;
  const partX = fit ? fit.anchors.faceYawOffsetX * 0.9 : 6.8;
  const shadowHex = shadeHexColor(primaryHex, -22);

  ctx.save();
  ctx.fillStyle = 'rgba(43, 27, 23, 0.14)';
  ctx.beginPath();
  ctx.ellipse(partX * 0.45, browY + 3.0, w * 0.70, 5.2, 0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  if (style === 'curtain_bangs') {
    ctx.moveTo(-w * 0.88, browY + 10.5);
    ctx.quadraticCurveTo(-w * 0.86, topY + 5, partX * 0.35, topY + 3.5);
    ctx.quadraticCurveTo(w * 0.84, topY + 5, w * 0.86, browY + 6.5);
    ctx.quadraticCurveTo(w * 0.46, browY + 4.5, partX, browY - 4.5);
    ctx.quadraticCurveTo(-w * 0.24, browY + 6.5, -w * 0.88, browY + 10.5);
  } else if (style === 'blunt_fringe') {
    ctx.moveTo(-w * 0.86, browY + 2.5);
    ctx.quadraticCurveTo(-w * 0.84, topY + 4, partX * 0.35, topY + 3);
    ctx.quadraticCurveTo(w * 0.84, topY + 4, w * 0.85, browY + 1.2);
    ctx.quadraticCurveTo(partX * 0.5, browY + 4.8, -w * 0.86, browY + 2.5);
  } else if (style === 'side_swept') {
    ctx.moveTo(-w * 0.88, browY + 8.5);
    ctx.quadraticCurveTo(-w * 0.82, topY + 4, partX * 0.3, topY + 3);
    ctx.quadraticCurveTo(w * 0.84, topY + 4, w * 0.86, browY + 4.2);
    ctx.quadraticCurveTo(w * 0.38, browY + 3.8, -w * 0.06, browY - 4.2);
    ctx.quadraticCurveTo(-w * 0.46, browY + 7, -w * 0.88, browY + 8.5);
  } else {
    ctx.moveTo(-w * 0.85, browY + 6.0);
    ctx.quadraticCurveTo(-w * 0.82, topY + 4, partX * 0.35, topY + 3);
    ctx.quadraticCurveTo(w * 0.82, topY + 4, w * 0.84, browY + 3.8);
    ctx.quadraticCurveTo(w * 0.48, browY + 3.2, partX + 4.5, browY - 3.2);
    ctx.lineTo(partX - 1.2, browY + 3.8);
    ctx.lineTo(partX - 7.5, browY - 3.2);
    ctx.quadraticCurveTo(-w * 0.36, browY + 4.8, -w * 0.85, browY + 6.0);
  }
  ctx.closePath();
  ctx.fillStyle = primaryHex;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawCurvedCrescentShadow(ctx, 0, (topY + browY) * 0.5, w * 0.88, Math.max(12, browY - topY + 8), shadowHex, -w * 0.30, -3);
  ctx.restore();
  strokeDetailMark(ctx, inkHex, sw * 1.2, INNER_SEAM_ALPHA * 1.2);

  if (!hasHat) {
    ctx.beginPath();
    ctx.moveTo(partX - w * 0.34, topY + 9);
    ctx.quadraticCurveTo(partX - w * 0.42, browY - 4, partX - w * 0.44, browY + 2);
    ctx.moveTo(partX + w * 0.14, topY + 9);
    ctx.quadraticCurveTo(partX + w * 0.21, browY - 4, partX + w * 0.23, browY + 1);
    strokeDetailMark(ctx, inkHex, sw, INNER_SEAM_ALPHA * 0.85);
  }
  ctx.restore();
}

/** L13 Hair Extension — top bun, high ponytail, twin puffs, or ahoge tuft */
export function drawCuratedHairExtension(
  ctx: CanvasRenderingContext2D,
  style: HairExtensionStyleId | undefined,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  fit?: WardrobeLayerFitContext
): void {
  if (!style || style === 'none') return;
  const shadowHex = shadeHexColor(primaryHex, -22);
  const s = fit ? clamp(fit.anchors.headWidth / 82, 0.84, 1.18) : 1;

  ctx.save();
  ctx.scale(s, s);
  if (style === 'top_messy_bun') {
    const bx = isFront ? -5.5 : -6.5;
    ctx.beginPath();
    ctx.ellipse(bx, 1, 10.2, 4.2, isFront ? -0.1 : 0.1, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    ctx.beginPath();
    ctx.arc(bx, -10.2, 13.2, 0, Math.PI * 2);
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, bx, -10.2, 13.2, 13.2, shadowHex, -4.6, -2.0);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.arc(bx - 1.5, -10.8, 5.0, 0.3, Math.PI * 1.4);
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'high_ponytail') {
    const px = isFront ? -20 : -11;
    ctx.beginPath();
    ctx.moveTo(px, -4);
    ctx.bezierCurveTo(px - 22, -12, px - 28, 12, px - 14, 24);
    ctx.quadraticCurveTo(px - 6, 16, px + 4, 2);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, px - 10, 8, 16, 18, shadowHex, -6, -3);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.arc(px, -2, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
  } else if (style === 'twin_puffs') {
    const puffs = isFront
      ? [
          { x: -25, y: 2.5, r: 11.2, tx: -16.5 },
          { x: 19.5, y: 1.5, r: 10.2, tx: 12.5 },
        ]
      : [
          { x: -25.5, y: 2.2, r: 11.2, tx: -17.0 },
          { x: 18.0, y: 1.8, r: 10.0, tx: 11.5 },
        ];
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = primaryHex;
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCurvedCrescentShadow(ctx, p.x, p.y, p.r, p.r, shadowHex, -3.8, -1.6);
      ctx.restore();
      strokeInk(ctx, inkHex, sw);
      ctx.beginPath();
      ctx.arc(p.tx, p.y + 4, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.05, INNER_SEAM_ALPHA * 1.15);
    }
  } else if (style === 'ahoge_tuft') {
    const ax = isFront ? 4.0 : -5.0;
    ctx.beginPath();
    ctx.moveTo(ax - 2, 2);
    ctx.bezierCurveTo(ax - 12, -16, ax + 6, -24, ax + 14, -12);
    ctx.bezierCurveTo(ax + 4, -14, ax - 1, -7, ax + 4, 2);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    strokeInk(ctx, inkHex, sw);
  }
  ctx.restore();
}
