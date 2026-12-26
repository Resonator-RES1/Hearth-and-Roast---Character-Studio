/**
 * Hearth & Roast — Headwear (L14), Face Fallback, Eyewear (L11) & Held Props (L04/L16)
 */

import { clamp } from '../capsuleEngine';
import { INNER_SEAM_ALPHA } from '../constants';
import {
  drawCurvedCrescentShadow,
  shadeHexColor,
  strokeDetailMark,
  strokeInk,
} from './drawHelpers';
import type {
  EyewearStyleId,
  FaceStyleId,
  HatStyleId,
  PropStyleId,
  WardrobeLayerFitContext,
} from '../types';

export function drawCuratedHeadwear(
  ctx: CanvasRenderingContext2D,
  style: HatStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  crownHalfW: number,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const hw = fit ? fit.hatRimHalfW : crownHalfW + 8.5;
  const hScale = fit ? clamp(fit.anchors.headHeight / 58, 0.85, 1.18) : 1;
  const shadowHex = shadeHexColor(primaryHex, -22);
  const dirShift = isFront ? hw * 0.13 : -hw * 0.13;
  const rimShadowAlpha = fit?.hasHairUnderHat ? 0.2 : 0.15;

  ctx.save();
  ctx.fillStyle = `rgba(43, 27, 23, ${rimShadowAlpha})`;
  ctx.beginPath();
  ctx.ellipse(dirShift * 0.25, 17 * hScale, hw * 0.96, 6.2 * hScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'pom_beanie') {
    const domeTop = -22 * hScale;
    const cuffY = 5 * hScale;
    const cuffH = 13.5 * hScale;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.88, 12 * hScale);
    ctx.bezierCurveTo(-hw * 0.96, domeTop, hw * 0.96, domeTop, hw * 0.88, 12 * hScale);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, -4 * hScale, hw * 0.88, 20 * hScale, shadowHex, -hw * 0.28, -4);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    const peakX = isFront ? -hw * 0.11 : -hw * 0.14;
    ctx.beginPath();
    ctx.moveTo(peakX - hw * 0.24, -10 * hScale);
    ctx.quadraticCurveTo(peakX - hw * 0.38, -1 * hScale, -hw * 0.48, 8 * hScale);
    ctx.moveTo(peakX + 1, -13 * hScale);
    ctx.quadraticCurveTo(peakX + dirShift * 0.45, -3 * hScale, dirShift * 0.6, 7 * hScale);
    ctx.moveTo(peakX + hw * 0.28, -10 * hScale);
    ctx.quadraticCurveTo(peakX + hw * 0.44, -1 * hScale, hw * 0.52, 8 * hScale);
    strokeDetailMark(ctx, inkHex, sw);

    ctx.beginPath();
    ctx.roundRect(-hw * 0.98, cuffY, hw * 1.96, cuffH, 6.5);
    ctx.fillStyle = shadeHexColor(primaryHex, -6);
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, cuffY + cuffH * 0.5, hw * 0.96, cuffH * 0.82, shadowHex, -hw * 0.30, -2);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    ctx.beginPath();
    for (const rx of [-hw * 0.46 + dirShift * 0.35, dirShift * 0.65, hw * 0.50 + dirShift * 0.35]) {
      ctx.moveTo(rx, cuffY + 2.2);
      ctx.lineTo(rx, cuffY + cuffH - 2.0);
    }
    strokeDetailMark(ctx, inkHex, sw);

    const pomX = isFront ? -hw * 0.12 : -hw * 0.15;
    const pomR = clamp(hw * 0.21, 7.6, 10.6);
    ctx.beginPath();
    ctx.arc(pomX, -18.5 * hScale, pomR, 0, Math.PI * 2);
    const pomHex = accentHex === primaryHex ? '#F2E6D5' : accentHex;
    ctx.fillStyle = pomHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, pomX, -18.5 * hScale, pomR, pomR, shadeHexColor(pomHex, -20), -pomR * 0.36, -pomR * 0.18);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
  } else if (style === 'newsboy_cap') {
    if (isFront) {
      ctx.beginPath();
      ctx.ellipse(hw * 0.24, 16.5 * hScale, hw * 0.80, 7.0 * hScale, 0.10, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeInk(ctx, inkHex, sw);
    } else {
      ctx.beginPath();
      ctx.ellipse(hw * 0.30, 13.5 * hScale, hw * 0.56, 5.2 * hScale, -0.14, 0, Math.PI * 2);
      ctx.fillStyle = shadeHexColor(accentHex, -12);
      ctx.fill();
      strokeInk(ctx, inkHex, sw);
    }
    ctx.beginPath();
    ctx.moveTo(-hw * 0.96, 14 * hScale);
    ctx.bezierCurveTo(-hw * 1.12, -16 * hScale, hw * 1.12, -16 * hScale, hw * 0.96, 14 * hScale);
    ctx.quadraticCurveTo(dirShift * 0.4, (isFront ? 19 : 16) * hScale, -hw * 0.96, 14 * hScale);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, 2 * hScale, hw * 0.96, 18 * hScale, shadowHex, -hw * 0.28, -4);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    const btnX = dirShift * 0.65;
    ctx.beginPath();
    ctx.moveTo(btnX - hw * 0.26, -5 * hScale);
    ctx.quadraticCurveTo(btnX - hw * 0.42, 4 * hScale, btnX - hw * 0.46, 14 * hScale);
    ctx.moveTo(btnX + hw * 0.26, -5 * hScale);
    ctx.quadraticCurveTo(btnX + hw * 0.40, 4 * hScale, btnX + hw * 0.44, 14 * hScale);
    strokeDetailMark(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.arc(btnX, -6.5 * hScale, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'bucket_hat') {
    const brimShift = isFront ? hw * 0.10 : -hw * 0.085;
    ctx.beginPath();
    ctx.moveTo(-hw * 1.20 + brimShift * 0.4, 18.5 * hScale);
    ctx.quadraticCurveTo(brimShift, 26 * hScale, hw * 1.22 + brimShift * 0.5, 19 * hScale);
    ctx.lineTo(hw * 0.82, 7 * hScale);
    ctx.lineTo(-hw * 0.82, 7 * hScale);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, brimShift * 0.3, 16 * hScale, hw * 1.05, 12 * hScale, shadowHex, -hw * 0.30, -2);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    ctx.beginPath();
    ctx.moveTo(-hw * 0.84, 10 * hScale);
    ctx.lineTo(-hw * 0.72, -10 * hScale);
    ctx.quadraticCurveTo(brimShift * 0.3, -16 * hScale, hw * 0.72, -10 * hScale);
    ctx.lineTo(hw * 0.84, 10 * hScale);
    ctx.quadraticCurveTo(brimShift * 0.3, 14 * hScale, -hw * 0.84, 10 * hScale);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, -2 * hScale, hw * 0.82, 16 * hScale, shadowHex, -hw * 0.28, -3);
    ctx.fillStyle = accentHex;
    ctx.fillRect(-hw, 5.5 * hScale, hw * 2, 4.8 * hScale);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
  } else if (style === 'baker_beret') {
    ctx.save();
    ctx.translate(isFront ? -2.8 : -2.2, 2 * hScale);
    ctx.rotate(isFront ? -0.12 : 0.12);
    ctx.beginPath();
    ctx.ellipse(0, 2 * hScale, hw * 1.06, 13.5 * hScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(ctx, 0, 2 * hScale, hw * 1.02, 13.5 * hScale, shadowHex, -hw * 0.30, -3);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    const stemX = isFront ? 2.5 : -2.5;
    ctx.beginPath();
    ctx.moveTo(stemX, -11 * hScale);
    ctx.lineTo(stemX + (isFront ? 2.5 : -2.5), -16 * hScale);
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.moveTo(-hw * 0.78, 12 * hScale);
    ctx.quadraticCurveTo(0, 16 * hScale, hw * 0.78, 12 * hScale);
    strokeDetailMark(ctx, inkHex, sw);
    ctx.restore();
  }
  ctx.restore();
}

export function drawCuratedFaceFallback(
  ctx: CanvasRenderingContext2D,
  style: FaceStyleId,
  inkHex: string
): void {
  if (style === 'none') return;
  const nearX = -11.4;
  const farX = 9.6;
  const mouthX = 0.8;

  ctx.save();
  ctx.fillStyle = 'rgba(224, 132, 118, 0.42)';
  ctx.beginPath();
  ctx.ellipse(nearX - 4.2, 6.4, 5.4, 3.0, 0, 0, Math.PI * 2);
  ctx.ellipse(farX + 4.0, 6.4, 4.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = inkHex;
  ctx.strokeStyle = inkHex;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (style === 'happy_beam') {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(nearX, 0.5, 3.9, Math.PI * 1.12, Math.PI * 1.88);
    ctx.moveTo(farX - 3.6, 0.5);
    ctx.arc(farX, 0.5, 3.6, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else if (style === 'sleepy_rest') {
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(nearX - 3.8, 0.2);
    ctx.quadraticCurveTo(nearX, 2.6, nearX + 3.8, 0.2);
    ctx.moveTo(farX - 3.4, 0.2);
    ctx.quadraticCurveTo(farX, 2.6, farX + 3.4, 0.2);
    ctx.stroke();
  } else if (style === 'wink_cheer') {
    ctx.beginPath();
    ctx.ellipse(nearX, -0.5, 2.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(farX, 0.5, 3.6, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(nearX, -0.5, 2.6, 3.3, 0, 0, Math.PI * 2);
    ctx.ellipse(farX, -0.5, 2.3, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(nearX - 3.6, -7.8);
  ctx.lineTo(nearX + 2.8, -8.5);
  ctx.moveTo(farX - 2.6, -8.5);
  ctx.lineTo(farX + 3.2, -7.8);
  ctx.stroke();

  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (style === 'sip_o') {
    ctx.arc(mouthX, 7.2, 2.5, 0, Math.PI * 2);
  } else if (style === 'calm_focus' || style === 'blush_shy') {
    ctx.moveTo(mouthX - 3.6, 6.8);
    ctx.quadraticCurveTo(mouthX, 8.5, mouthX + 3.6, 6.8);
  } else {
    ctx.moveTo(mouthX - 4.6, 5.8);
    ctx.quadraticCurveTo(mouthX, 10.2, mouthX + 4.6, 5.8);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawCuratedEyewear(
  ctx: CanvasRenderingContext2D,
  style: EyewearStyleId,
  primaryHex: string,
  accentHex: string,
  sw: number
): void {
  if (style === 'none') return;
  const nearX = -11.4;
  const farX = 9.6;
  const cy = -1.6;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (style === 'round_wireframes') {
    const nearRx = 6.1;
    const nearRy = 5.7;
    const farRx = 5.3;
    const farRy = 5.5;

    ctx.beginPath();
    ctx.ellipse(nearX, cy, nearRx, nearRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(242, 230, 213, 0.16)';
    ctx.fill();
    strokeInk(ctx, primaryHex, Math.max(1.7, sw * 0.74));

    ctx.beginPath();
    ctx.ellipse(farX, cy, farRx, farRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(242, 230, 213, 0.16)';
    ctx.fill();
    strokeInk(ctx, primaryHex, Math.max(1.7, sw * 0.74));

    ctx.beginPath();
    ctx.moveTo(nearX + nearRx, cy - 0.6);
    ctx.quadraticCurveTo((nearX + farX) * 0.5, cy - 2.6, farX - farRx, cy - 0.6);
    ctx.moveTo(nearX - nearRx, cy - 0.9);
    ctx.lineTo(nearX - nearRx - 6.0, cy - 1.8);
    ctx.moveTo(farX + farRx, cy - 0.9);
    ctx.lineTo(farX + farRx + 3.2, cy - 1.5);
    strokeInk(ctx, primaryHex, Math.max(1.5, sw * 0.68));
  } else if (style === 'tortoiseshell_frames') {
    const lenses = [
      { cx: nearX, w: 13.4, h: 10.2 },
      { cx: farX, w: 11.6, h: 9.8 },
    ];
    for (const l of lenses) {
      ctx.beginPath();
      ctx.roundRect(l.cx - l.w * 0.5, cy - l.h * 0.5, l.w, l.h, 3.6);
      ctx.fillStyle = 'rgba(242, 230, 213, 0.14)';
      ctx.fill();
      strokeInk(ctx, primaryHex, Math.max(2.3, sw * 0.98));
    }
    ctx.beginPath();
    ctx.moveTo(nearX + 6.7, cy - 1.2);
    ctx.lineTo(farX - 5.8, cy - 1.2);
    ctx.moveTo(nearX - 6.7, cy - 1.4);
    ctx.lineTo(nearX - 12.2, cy - 2.2);
    strokeInk(ctx, primaryHex, Math.max(2.0, sw * 0.86));
    ctx.fillStyle = accentHex;
    ctx.fillRect(nearX - 5.8, cy - 3.6, 1.9, 1.9);
    ctx.fillRect(farX + 3.6, cy - 3.4, 1.9, 1.9);
  } else if (style === 'half_rim_reading') {
    const lenses = [
      { cx: nearX, w: 13.0, h: 8.8 },
      { cx: farX, w: 11.2, h: 8.6 },
    ];
    for (const l of lenses) {
      ctx.beginPath();
      ctx.roundRect(l.cx - l.w * 0.5, cy - l.h * 0.45, l.w, l.h, 3.2);
      ctx.fillStyle = 'rgba(242, 230, 213, 0.18)';
      ctx.fill();
      strokeInk(ctx, accentHex, 1.15);
      ctx.beginPath();
      ctx.moveTo(l.cx - l.w * 0.52, cy - l.h * 0.44);
      ctx.lineTo(l.cx + l.w * 0.52, cy - l.h * 0.44);
      strokeInk(ctx, primaryHex, Math.max(2.2, sw * 0.92));
    }
    ctx.beginPath();
    ctx.moveTo(nearX + 6.5, cy - 1.6);
    ctx.lineTo(farX - 5.6, cy - 1.6);
    ctx.moveTo(nearX - 6.5, cy - 1.8);
    ctx.lineTo(nearX - 11.8, cy - 2.4);
    strokeInk(ctx, primaryHex, Math.max(1.7, sw * 0.74));
  }
  ctx.restore();
}

export function drawCuratedProp(
  ctx: CanvasRenderingContext2D,
  style: PropStyleId,
  inkHex: string,
  sw: number
): void {
  if (style === 'none') return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (style === 'ceramic_latte_mug') {
    ctx.beginPath();
    ctx.arc(8.5, -5.5, 4.8, -Math.PI * 0.45, Math.PI * 0.45);
    strokeInk(ctx, inkHex, sw + 1.6);
    ctx.strokeStyle = '#F2E6D5';
    ctx.lineWidth = Math.max(1.6, sw * 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-8.5, -13, 17, 15.5, 3.8);
    ctx.fillStyle = '#F2E6D5';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#DBCAB4';
    ctx.fillRect(2.5, -14, 10, 20);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.ellipse(0, -12.6, 8.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7A5442';
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.2);
    ctx.beginPath();
    ctx.moveTo(-2.5, -17);
    ctx.quadraticCurveTo(-5.5, -21, -2.5, -25);
    ctx.moveTo(2.8, -16.5);
    ctx.quadraticCurveTo(5.8, -20.5, 2.8, -24.5);
    ctx.strokeStyle = '#F2E6D5';
    ctx.lineWidth = Math.max(1.4, sw * 0.68);
    ctx.stroke();
  } else if (style === 'wooden_serving_tray') {
    ctx.beginPath();
    ctx.roundRect(-24, -5.5, 48, 9.5, 3.2);
    ctx.fillStyle = '#B88454';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#996A3F';
    ctx.fillRect(-24, 0.2, 48, 6);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.moveTo(-20, -2.0);
    ctx.lineTo(20, -2.0);
    strokeDetailMark(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.roundRect(-5, -14.5, 10.5, 9.2, 2.2);
    ctx.fillStyle = '#F2E6D5';
    ctx.fill();
    strokeInk(ctx, inkHex, sw * 0.82);
  } else if (style === 'espresso_pitcher') {
    ctx.beginPath();
    ctx.arc(8.5, -6, 4.5, -Math.PI * 0.45, Math.PI * 0.45);
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(8, -14);
    ctx.lineTo(9.5, 2);
    ctx.lineTo(-9, 2);
    ctx.closePath();
    ctx.fillStyle = '#C9D2D6';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#9BA8AE';
    ctx.fillRect(2, -16, 10, 22);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
  } else if (style === 'paper_pastry_bag') {
    ctx.beginPath();
    ctx.moveTo(-8.5, -19);
    ctx.lineTo(-5.5, -23);
    ctx.lineTo(-2, -19);
    ctx.lineTo(2, -23);
    ctx.lineTo(6, -19);
    ctx.lineTo(8.5, -23);
    ctx.lineTo(10, 2.5);
    ctx.lineTo(-10, 2.5);
    ctx.closePath();
    ctx.fillStyle = '#E0B98C';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#C6996A';
    ctx.fillRect(3, -24, 10, 30);
    ctx.restore();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    ctx.ellipse(0, -8, 4.2, 2.8, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#C85A3A';
    ctx.fill();
  } else if (style === 'order_notepad') {
    ctx.beginPath();
    ctx.roundRect(-8.5, -18, 17, 21, 2.5);
    ctx.fillStyle = '#F2E6D5';
    ctx.fill();
    strokeInk(ctx, inkHex, sw);
    ctx.beginPath();
    for (const rx of [-5, 0, 5]) {
      ctx.moveTo(rx, -19.5);
      ctx.lineTo(rx, -16.5);
    }
    ctx.moveTo(-5, -10.5);
    ctx.lineTo(5, -10.5);
    ctx.moveTo(-5, -6.5);
    ctx.lineTo(4, -6.5);
    ctx.moveTo(-5, -2.5);
    ctx.lineTo(2, -2.5);
    strokeDetailMark(ctx, inkHex, sw);
  }
  ctx.restore();
}
