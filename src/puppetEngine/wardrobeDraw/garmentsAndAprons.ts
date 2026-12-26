/**
 * Hearth & Roast — Torso Garments Renderer (L07b)
 */

import {
  clamp,
  getGarmentLayerFlares,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from '../capsuleEngine';
import { INNER_SEAM_ALPHA } from '../constants';
import { offsetSeamSplineY, scaleSeamSplineSpanX } from '../outfitSeams';
import {
  buildSeamLockedBandPath,
  buildTorsoBandPath,
  drawCurvedCrescentShadow,
  shadeHexColor,
  spineOffsetAtY,
  strokeDetailMark,
  traceSeamSpline,
} from './drawHelpers';
import type { GarmentStyleId, WardrobeLayerFitContext } from '../types';

export function drawCuratedGarment(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: GarmentStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  spineBend: number,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const yNeck = fit ? fit.anchors.neckCollar.y : m.chestLocalY - 12;
  const yHem = fit ? fit.topHemY : m.bottomLocalY - 9;
  const cxNeck = fit ? fit.anchors.neckCollar.x - fit.anchors.torsoYawOffsetX * 0.72 : spineOffsetAtY(m, yNeck, spineBend);
  const cxHem = fit ? fit.anchors.garmentHem.x - fit.anchors.torsoYawOffsetX * 0.65 : spineOffsetAtY(m, yHem, spineBend);
  const gFlares = getGarmentLayerFlares(style);
  const flareTop = fit ? fit.garmentFlareTop : gFlares.top;
  const flareBot = fit ? fit.garmentFlareBot : gFlares.bot;
  const neckHW = (fit ? fit.anchors.neckCollar.halfW : sampleCapsuleHalfWidth(m, yNeck)) + flareTop;
  const hemHW = sampleCapsuleHalfWidth(m, yHem) + flareBot;
  const gHeight = Math.max(20, yHem - yNeck);
  const shadowHex = shadeHexColor(primaryHex, -22);

  const dirShift = fit
    ? fit.anchors.torsoYawOffsetX
    : isFront
      ? neckHW * 0.2
      : -neckHW * 0.15;

  const polarity: 1 | -1 = fit ? fit.seamAnchors.curvePolarity : isFront ? 1 : -1;
  const tucked = Boolean(fit?.tucked);
  const collarSeam = fit ? scaleSeamSplineSpanX(fit.seamAnchors.collarAnchor, 12) : null;
  const waistSeam = fit
    ? scaleSeamSplineSpanX(
        fit.hasBottom
          ? fit.seamAnchors.masterWaistSeam
          : offsetSeamSplineY(fit.seamAnchors.masterWaistSeam, yHem - fit.seamAnchors.masterWaistSeam.p0.y),
        12
      )
    : null;

  ctx.save();
  if (!tucked && waistSeam) {
    const shBot = offsetSeamSplineY(waistSeam, 4.8);
    const shTop = offsetSeamSplineY(waistSeam, -2.5);
    buildSeamLockedBandPath(ctx, shTop, shBot, 14);
    ctx.fillStyle = fit?.hasBottom ? 'rgba(43, 27, 23, 0.22)' : 'rgba(43, 27, 23, 0.16)';
    ctx.fill();
  }

  if (collarSeam && waistSeam) {
    buildSeamLockedBandPath(ctx, collarSeam, waistSeam, 14);
  } else {
    buildTorsoBandPath(ctx, m, yNeck, yHem, flareTop, flareBot, spineBend, 5.5 * polarity, 3.6 * polarity);
  }
  ctx.fillStyle = primaryHex;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const midY = (yNeck + yHem) * 0.5;
  drawCurvedCrescentShadow(
    ctx,
    cxHem,
    midY,
    hemHW + 4,
    gHeight * 0.72,
    shadowHex,
    -(hemHW * 0.34),
    -4
  );

  if (style === 'knit_sweater') {
    const ribH = clamp(gHeight * 0.17, 6.2, 9.5);
    ctx.fillStyle = accentHex;
    ctx.fillRect(cxHem - hemHW - 8, yHem - ribH, (hemHW + 8) * 2, ribH + 8);
    ctx.beginPath();
    ctx.moveTo(cxHem - hemHW - 4, yHem - ribH);
    ctx.quadraticCurveTo(cxHem + dirShift * 0.5, yHem - ribH * 0.3, cxHem + hemHW + 4, yHem - ribH);
    strokeDetailMark(ctx, inkHex, sw);

    const colRx = clamp(neckHW * 0.48, 15, 27);
    const colRy = clamp(gHeight * 0.145, 5.2, 8.2);
    ctx.beginPath();
    ctx.ellipse(cxNeck + dirShift * 0.85, yNeck + colRy * 0.38, colRx, colRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.15);

    ctx.beginPath();
    for (const frac of [-0.36, 0.02, 0.38]) {
      const rx = cxHem + dirShift * 0.45 + hemHW * frac;
      ctx.moveTo(rx, yHem - ribH * 0.72);
      ctx.lineTo(rx, yHem + 1.8);
    }
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'cafe_shirt') {
    if (isFront) {
      const placketTopX = cxNeck + dirShift * 1.05;
      const placketBotX = cxHem + dirShift * 0.96;
      ctx.beginPath();
      ctx.moveTo(placketTopX, yNeck + 5.5);
      ctx.lineTo(placketBotX, yHem + 3.5);
      strokeDetailMark(ctx, inkHex, sw);
      for (const frac of [0.34, 0.64]) {
        const bx = placketTopX + (placketBotX - placketTopX) * frac;
        const by = yNeck + gHeight * frac;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = accentHex;
        ctx.fill();
        strokeDetailMark(ctx, inkHex, sw);
      }
      const flapOutL = neckHW * 0.42;
      const flapOutR = neckHW * 0.36;
      const flapDrop = clamp(gHeight * 0.25, 9.5, 14.5);
      ctx.beginPath();
      ctx.moveTo(placketTopX - flapOutL * 0.85, yNeck + 1);
      ctx.lineTo(placketTopX, yNeck + flapDrop * 0.54);
      ctx.lineTo(placketTopX - flapOutL * 0.46, yNeck + flapDrop);
      ctx.lineTo(placketTopX - flapOutL * 1.25, yNeck + flapDrop * 0.38);
      ctx.closePath();
      ctx.fillStyle = shadeHexColor(primaryHex, 6);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);

      ctx.beginPath();
      ctx.moveTo(placketTopX + flapOutR * 0.8, yNeck + 1);
      ctx.lineTo(placketTopX, yNeck + flapDrop * 0.54);
      ctx.lineTo(placketTopX + flapOutR * 0.48, yNeck + flapDrop);
      ctx.lineTo(placketTopX + flapOutR * 1.15, yNeck + flapDrop * 0.38);
      ctx.closePath();
      ctx.fillStyle = shadeHexColor(primaryHex, 6);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    } else {
      const yokeY = yNeck + gHeight * 0.27;
      ctx.beginPath();
      ctx.moveTo(cxNeck - neckHW * 1.04, yokeY);
      ctx.quadraticCurveTo(cxNeck + dirShift * 0.85, yokeY + 4.2, cxNeck + neckHW * 1.04, yokeY - 0.8);
      strokeDetailMark(ctx, inkHex, sw);
    }
  } else if (style === 'open_cardigan') {
    if (isFront) {
      const teeHalfW = clamp(neckHW * 0.23, 8.2, 13.5);
      const teeCenterTopX = cxNeck + dirShift * 1.05;
      const teeCenterBotX = cxHem + dirShift * 0.96;
      ctx.beginPath();
      ctx.moveTo(teeCenterTopX - teeHalfW, yNeck - 2);
      ctx.lineTo(teeCenterTopX + teeHalfW, yNeck - 2);
      ctx.lineTo(teeCenterBotX + teeHalfW * 0.98, yHem + 10);
      ctx.lineTo(teeCenterBotX - teeHalfW * 1.02, yHem + 10);
      ctx.closePath();
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
      for (const frac of [0.42, 0.72]) {
        const by = yNeck + gHeight * frac;
        ctx.beginPath();
        ctx.arc(teeCenterTopX + teeHalfW + 4.2, by, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = '#3B2621';
        ctx.fill();
      }
      const pkW = clamp(hemHW * 0.30, 10, 18);
      const pkLeft = Math.max(cxHem - hemHW * 0.80, teeCenterBotX - teeHalfW - pkW - 5.5);
      ctx.beginPath();
      ctx.moveTo(pkLeft, yHem - gHeight * 0.34);
      ctx.lineTo(pkLeft + pkW, yHem - gHeight * 0.34);
      strokeDetailMark(ctx, inkHex, sw);
    } else {
      const ribH = clamp(gHeight * 0.14, 5.5, 8.2);
      ctx.fillStyle = shadeHexColor(primaryHex, -12);
      ctx.fillRect(cxHem - hemHW - 6, yHem - ribH, (hemHW + 6) * 2, ribH + 8);
      ctx.beginPath();
      ctx.moveTo(cxHem - hemHW - 3, yHem - ribH);
      ctx.quadraticCurveTo(cxHem + dirShift * 0.85, yHem - ribH * 0.5, cxHem + hemHW + 3, yHem - ribH);
      strokeDetailMark(ctx, inkHex, sw);
    }
  } else if (style === 'chore_jacket') {
    if (isFront) {
      const seamTopX = cxNeck + dirShift * 1.05;
      const seamBotX = cxHem + dirShift * 0.96;
      ctx.beginPath();
      ctx.moveTo(seamTopX, yNeck + 5);
      ctx.lineTo(seamBotX, yHem + 6);
      strokeDetailMark(ctx, inkHex, sw);
      for (const frac of [0.28, 0.54, 0.78]) {
        const bx = seamTopX + (seamBotX - seamTopX) * frac;
        const by = yNeck + gHeight * frac;
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = '#3B2621';
        ctx.fill();
      }
      const nearPkW = clamp(hemHW * 0.31, 11.5, 18.5);
      const farPkW = nearPkW * 0.80;
      const pkH = clamp(gHeight * 0.28, 10.5, 15.5);
      const pkY = yHem - pkH - clamp(gHeight * 0.14, 5, 8);
      const nearPkX = Math.max(cxHem - hemHW * 0.80, seamBotX - nearPkW - clamp(hemHW * 0.28, 10, 16));
      const farPkX = Math.min(cxHem + hemHW * 0.76 - farPkW, seamBotX + clamp(hemHW * 0.13, 5.5, 8.5));

      ctx.beginPath();
      ctx.roundRect(nearPkX, pkY, nearPkW, pkH, 2.4);
      ctx.fillStyle = shadeHexColor(primaryHex, -10);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw);

      ctx.beginPath();
      ctx.roundRect(farPkX, pkY, farPkW, pkH, 2.4);
      ctx.fillStyle = shadeHexColor(primaryHex, -14);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw);

      const colW = clamp(neckHW * 0.96, 30, 52);
      const colH = clamp(gHeight * 0.22, 8.5, 12);
      ctx.beginPath();
      ctx.roundRect(seamTopX - colW * 0.5, yNeck - 2, colW, colH, 3.2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    } else {
      const yokeY = yNeck + gHeight * 0.29;
      ctx.beginPath();
      ctx.moveTo(cxNeck - neckHW * 1.04, yokeY);
      ctx.quadraticCurveTo(cxNeck + dirShift * 0.85, yokeY + 3.5, cxNeck + neckHW * 1.04, yokeY - 0.8);
      ctx.moveTo(cxHem + dirShift * 0.9, yHem - gHeight * 0.25);
      ctx.lineTo(cxHem + dirShift * 0.9, yHem + 4);
      strokeDetailMark(ctx, inkHex, sw);
    }
  }
  ctx.restore();

  if (collarSeam && waistSeam) {
    ctx.beginPath();
    traceSeamSpline(ctx, collarSeam, true);
    strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.15);
    if (!tucked || !fit?.hasBottom) {
      ctx.beginPath();
      traceSeamSpline(ctx, waistSeam, true);
      strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.15);
    }
  } else {
    buildTorsoBandPath(ctx, m, yNeck, yHem, flareTop, flareBot, spineBend, 5.5 * polarity, 3.6 * polarity);
    strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.15);
  }
  ctx.restore();
}
