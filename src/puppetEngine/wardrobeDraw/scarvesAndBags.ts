/**
 * Hearth & Roast — Neckwear, Scarf & Crossbody Satchel Renderer (L09)
 */

import {
  clamp,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from '../capsuleEngine';
import { INNER_SEAM_ALPHA, INNER_SEAM_WIDTH_RATIO } from '../constants';
import { offsetSeamSplineY, scaleSeamSplineSpanX } from '../outfitSeams';
import {
  drawCurvedCrescentShadow,
  shadeHexColor,
  spineOffsetAtY,
  strokeDetailMark,
  strokeInk,
  traceSeamSpline,
} from './drawHelpers';
import type { ScarfOrBagStyleId, WardrobeLayerFitContext } from '../types';

export function drawCuratedScarfOrBag(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: ScarfOrBagStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  spineBend: number,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const yNeck = fit ? fit.anchors.neckCollar.y + 2 : m.chestLocalY - 10;
  const cxNeck = fit
    ? fit.anchors.neckCollar.x - fit.anchors.torsoYawOffsetX * 0.72
    : spineOffsetAtY(m, yNeck, spineBend);
  const hwNeck = fit ? fit.neckWrapHalfW : sampleCapsuleHalfWidth(m, yNeck) + 4.5;
  const hScale = fit ? fit.anchors.heightScale : 1;
  const shadowHex = shadeHexColor(primaryHex, -22);
  const underLayerShadow =
    fit && (fit.hasGarment || fit.hasAnyApron) ? 'rgba(43, 27, 23, 0.22)' : 'rgba(43, 27, 23, 0.16)';

  ctx.save();
  if (style === 'chunky_knit_scarf') {
    const dirShift = fit ? fit.anchors.torsoYawOffsetX * 0.72 : isFront ? 5.5 : -5.5;
    const bandH = clamp(12.2 * hScale, 10.5, 14.5);

    ctx.beginPath();
    ctx.roundRect(cxNeck - hwNeck * 0.96, yNeck - 2.5, hwNeck * 1.92, bandH + 7.5, 9.0);
    ctx.fillStyle = underLayerShadow;
    ctx.fill();

    if (isFront) {
      const tailW = clamp(hwNeck * 0.30, 11.5, 16.5);
      const tailLen = clamp(27 * hScale, 22, 34);
      const tx = cxNeck + hwNeck * 0.24;
      ctx.beginPath();
      ctx.moveTo(tx, yNeck + bandH * 0.42);
      ctx.quadraticCurveTo(tx + tailW * 0.96, yNeck + bandH * 0.42, tx + tailW, yNeck + bandH * 0.42 + tailLen);
      ctx.quadraticCurveTo(tx + tailW * 0.48, yNeck + bandH * 0.42 + tailLen + 3, tx + 1, yNeck + bandH * 0.42 + tailLen);
      ctx.quadraticCurveTo(tx - 1, yNeck + bandH * 0.42 + tailLen * 0.5, tx, yNeck + bandH * 0.42);
      ctx.closePath();
      ctx.fillStyle = shadeHexColor(primaryHex, -10);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.2);
      ctx.beginPath();
      for (const f of [0.28, 0.52, 0.76]) {
        const fx = tx + tailW * f;
        ctx.moveTo(fx, yNeck + bandH * 0.42 + tailLen + 1.4);
        ctx.lineTo(fx, yNeck + bandH * 0.42 + tailLen + 6.0);
      }
      strokeDetailMark(ctx, inkHex, sw);
    }

    const scarfCollar = fit?.seamAnchors.collarAnchor;
    if (scarfCollar) {
      const sTop = offsetSeamSplineY(scaleSeamSplineSpanX(scarfCollar, Math.max(2, hwNeck - scarfCollar.p2.x + cxNeck)), -3.0);
      const sBot = offsetSeamSplineY(scaleSeamSplineSpanX(scarfCollar, Math.max(2, hwNeck - scarfCollar.p2.x + cxNeck)), bandH - 3.0);
      ctx.beginPath();
      traceSeamSpline(ctx, sTop, true);
      ctx.lineTo(sBot.p2.x, sBot.p2.y);
      ctx.quadraticCurveTo(sBot.p1.x, sBot.p1.y, sBot.p0.x, sBot.p0.y);
      ctx.closePath();
    } else {
      const polar = isFront ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(cxNeck - hwNeck * 0.95, yNeck - 3);
      ctx.quadraticCurveTo(cxNeck + dirShift * 0.5, yNeck - 3 + polar * 5, cxNeck + hwNeck * 0.95, yNeck - 3);
      ctx.lineTo(cxNeck + hwNeck * 0.99, yNeck + bandH - 3);
      ctx.quadraticCurveTo(cxNeck + dirShift * 0.5, yNeck + bandH - 3 + polar * 7, cxNeck - hwNeck * 0.99, yNeck + bandH - 3);
      ctx.closePath();
    }
    ctx.fillStyle = primaryHex;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, cxNeck, yNeck + 3, hwNeck, bandH + 4, shadowHex, -hwNeck * 0.34, -3);
    const stW = clamp(hwNeck * 0.34, 12, 20);
    ctx.fillStyle = accentHex;
    ctx.fillRect(cxNeck + dirShift - stW * 1.1, yNeck + bandH * 0.44, stW, 4.8);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    ctx.beginPath();
    for (const frac of [-0.34, 0.02, 0.34]) {
      const fx = cxNeck + dirShift * 0.65 + hwNeck * frac;
      ctx.moveTo(fx - 1.5, yNeck - 2);
      ctx.lineTo(fx + 1.2, yNeck + bandH - 4);
    }
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'cafe_neckerchief') {
    const polar = fit ? fit.seamAnchors.curvePolarity : isFront ? 1 : -1;
    const knotX = cxNeck + (fit ? fit.anchors.torsoYawOffsetX * (isFront ? 1.1 : 0.9) : isFront ? 11.0 : -7.0);
    ctx.beginPath();
    ctx.moveTo(cxNeck - hwNeck * 0.90, yNeck - 2.5);
    ctx.quadraticCurveTo(knotX, yNeck + 14 * polar, cxNeck + hwNeck * 0.90, yNeck - 2.5);
    ctx.lineTo(cxNeck + hwNeck * 0.88, yNeck + 5.5);
    ctx.quadraticCurveTo(knotX, yNeck + 5.5 + 14 * polar, cxNeck - hwNeck * 0.88, yNeck + 5.5);
    ctx.closePath();
    ctx.fillStyle = underLayerShadow;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cxNeck - hwNeck * 0.90, yNeck - 4);
    ctx.quadraticCurveTo(knotX, yNeck + 10 * polar, cxNeck + hwNeck * 0.90, yNeck - 4);
    ctx.lineTo(cxNeck + hwNeck * 0.88, yNeck + 3.5);
    ctx.quadraticCurveTo(knotX, yNeck + 3.5 + 12 * polar, cxNeck - hwNeck * 0.88, yNeck + 3.5);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    strokeInk(ctx, inkHex, sw);

    const kScale = clamp(hwNeck / 48, 0.82, 1.18);
    if (isFront) {
      ctx.beginPath();
      ctx.moveTo(knotX - 2 * kScale, yNeck + 9);
      ctx.lineTo(knotX - 9 * kScale, yNeck + 22 * kScale);
      ctx.lineTo(knotX - 1.5 * kScale, yNeck + 20 * kScale);
      ctx.lineTo(knotX + 1.5 * kScale, yNeck + 12 * kScale);
      ctx.lineTo(knotX + 7 * kScale, yNeck + 23 * kScale);
      ctx.lineTo(knotX + 12 * kScale, yNeck + 19 * kScale);
      ctx.lineTo(knotX + 3 * kScale, yNeck + 9);
      ctx.closePath();
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
      ctx.beginPath();
      ctx.arc(knotX, yNeck + 9, 4.4 * kScale, 0, Math.PI * 2);
      ctx.fillStyle = primaryHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    } else {
      const flapHW = clamp(hwNeck * 0.44, 16, 26);
      ctx.beginPath();
      ctx.moveTo(knotX - flapHW, yNeck - 1);
      ctx.lineTo(knotX + flapHW, yNeck - 1);
      ctx.lineTo(knotX - 1, yNeck + 22 * kScale);
      ctx.closePath();
      ctx.fillStyle = primaryHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
      ctx.beginPath();
      ctx.arc(knotX - 0.5, yNeck + 12 * kScale, 2.2 * kScale, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
    }
  } else if (style === 'crossbody_satchel') {
    const yHip = fit ? fit.anchors.hipLine.y : m.bottomLocalY - 22;
    const cxHip = fit ? fit.anchors.hipLine.x - fit.anchors.torsoYawOffsetX * 0.75 : spineOffsetAtY(m, yHip, spineBend);
    const hipWrapHW = fit ? fit.hipWrapHalfW : sampleCapsuleHalfWidth(m, yHip);
    const pScale = clamp(hipWrapHW / 48, 0.82, 1.18);

    ctx.beginPath();
    ctx.moveTo(cxNeck - hwNeck * 0.72 + 1.4, yNeck - 4.5);
    ctx.lineTo(cxHip + hipWrapHW * 0.74 + 1.4, yHip - 2.5);
    ctx.strokeStyle = underLayerShadow;
    ctx.lineWidth = 5.6 + sw * 1.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cxNeck - hwNeck * 0.72, yNeck - 6);
    ctx.lineTo(cxHip + hipWrapHW * 0.74, yHip - 4);
    ctx.save();
    ctx.globalAlpha *= INNER_SEAM_ALPHA * 1.15;
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = 5.6 + Math.max(1.4, sw * INNER_SEAM_WIDTH_RATIO * 2);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = shadeHexColor(primaryHex, -12);
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    const pouchW = 23 * pScale;
    const pouchH = 19 * pScale;
    const pouchX = cxHip + (isFront ? hipWrapHW * 0.64 : hipWrapHW * 0.50);
    ctx.beginPath();
    ctx.roundRect(pouchX - pouchW * 0.5, yHip - 6, pouchW, pouchH, 4.5);
    ctx.fillStyle = primaryHex;
    ctx.fill();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.roundRect(pouchX - pouchW * 0.5, yHip - 6, pouchW, pouchH * 0.53, 3.5);
    ctx.fillStyle = shadeHexColor(primaryHex, 10);
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    ctx.beginPath();
    ctx.roundRect(pouchX - 2.6 * pScale, yHip + pouchH * 0.08, 5.2 * pScale, 4.6 * pScale, 1.0);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw);
  }
  ctx.restore();
}
