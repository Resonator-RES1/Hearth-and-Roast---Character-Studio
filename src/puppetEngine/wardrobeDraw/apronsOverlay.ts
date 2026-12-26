/**
 * Hearth & Roast — Apron Overlay Renderer (L08)
 */

import {
  clamp,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from '../capsuleEngine';
import { INNER_SEAM_ALPHA, INNER_SEAM_WIDTH_RATIO } from '../constants';
import {
  evalQuadraticSeamPoint,
  offsetSeamSplineY,
  scaleSeamSplineSpanX,
} from '../outfitSeams';
import {
  drawCurvedCrescentShadow,
  shadeHexColor,
  spineOffsetAtY,
  strokeDetailMark,
  strokeInk,
  traceSeamSpline,
} from './drawHelpers';
import type { ApronStyleId, WardrobeLayerFitContext } from '../types';

export function drawCuratedApron(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: ApronStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  spineBend: number,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const yShoulder = fit ? fit.anchors.shoulderLine.y : m.chestLocalY - 12;
  const yBib = fit
    ? fit.anchors.chestCenter.y - (fit.anchors.waistLine.y - fit.anchors.chestCenter.y) * 0.82
    : m.chestLocalY - 5;
  const yWaist = fit ? fit.anchors.waistLine.y : m.chestLocalY + 12;
  const yHem = fit ? fit.anchors.apronHem.y : m.bottomLocalY - 6;

  const cxWaist = fit
    ? fit.anchors.waistLine.x - fit.anchors.torsoYawOffsetX * 0.9
    : spineOffsetAtY(m, yWaist, spineBend);
  const cxHem = fit
    ? fit.anchors.apronHem.x - fit.anchors.torsoYawOffsetX * 0.7
    : spineOffsetAtY(m, yHem, spineBend);
  const topFlare = fit ? fit.apronSkirtTopFlare : 4.8;
  const botFlare = fit ? fit.apronSkirtBotFlare : 6.4;
  const bibHalfW = fit ? fit.apronBibHalfW : 21.5;
  const hasGarment = fit ? fit.hasGarment : false;
  const shadowHex = shadeHexColor(primaryHex, -22);
  const skirtSpan = Math.max(14, yHem - yWaist);

  ctx.save();

  if (isFront) {
    const frontShift = fit ? fit.anchors.torsoYawOffsetX : 7.5;
    const skirtTop = style === 'waist_bistro_apron' ? yWaist : yWaist - 2;
    const skirtTopW = (fit ? fit.anchors.waistLine.halfW : sampleCapsuleHalfWidth(m, skirtTop)) + topFlare;
    const skirtBotW = (fit ? fit.anchors.apronHem.halfW : sampleCapsuleHalfWidth(m, yHem)) + botFlare;

    ctx.beginPath();
    ctx.moveTo(cxWaist - skirtTopW * 0.70, skirtTop + 2);
    ctx.lineTo(cxWaist + skirtTopW * 0.98, skirtTop + 2);
    ctx.lineTo(cxHem + skirtBotW * 0.98, yHem + 6.5);
    ctx.quadraticCurveTo(cxHem + frontShift, yHem + 11.2, cxHem - skirtBotW * 0.70, yHem + 6.5);
    ctx.closePath();
    ctx.fillStyle = hasGarment ? 'rgba(43, 27, 23, 0.22)' : 'rgba(43, 27, 23, 0.16)';
    ctx.fill();

    const bibCenterX = cxWaist + frontShift * 0.92;
    const bibLeft = Math.max(cxWaist - skirtTopW * 0.62, bibCenterX - bibHalfW);
    const bibRight = Math.min(cxWaist + skirtTopW * 0.88, bibCenterX + bibHalfW);
    const bibW = Math.max(20, bibRight - bibLeft);

    if (style === 'full_bib_apron' || style === 'pinafore_cross_back') {
      const strapW = style === 'pinafore_cross_back' ? 4.8 : 3.6;
      const strapColor = style === 'pinafore_cross_back' ? primaryHex : accentHex;
      const nearAnchorX = bibLeft + strapW * 1.1;
      const farAnchorX = bibRight - strapW * 1.1;
      const shoulderSpread = (fit ? fit.anchors.shoulderLine.halfW + fit.garmentFlareTop : 28) * 0.56;
      const nearShoulderX = cxWaist - shoulderSpread;
      const farShoulderX = cxWaist + shoulderSpread + frontShift * 0.55;

      if (hasGarment) {
        ctx.beginPath();
        ctx.moveTo(nearAnchorX + 1.2, yBib + 4);
        ctx.quadraticCurveTo(nearShoulderX + 0.5, yBib - 4, nearShoulderX + 1.2, yShoulder - 4);
        ctx.moveTo(farAnchorX + 1.2, yBib + 4);
        ctx.quadraticCurveTo(farShoulderX + 0.5, yBib - 4, farShoulderX + 1.2, yShoulder - 4);
        ctx.strokeStyle = 'rgba(43, 27, 23, 0.18)';
        ctx.lineWidth = strapW + sw * 1.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(nearAnchorX, yBib + 3);
      ctx.quadraticCurveTo((nearAnchorX + nearShoulderX) * 0.5 - 3, yBib - 4.5, nearShoulderX, yShoulder - 4.5);
      ctx.moveTo(farAnchorX, yBib + 3);
      ctx.quadraticCurveTo((farAnchorX + farShoulderX) * 0.5 + 2, yBib - 4.5, farShoulderX, yShoulder - 4.5);
      ctx.save();
      ctx.globalAlpha *= INNER_SEAM_ALPHA * 1.15;
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = strapW + Math.max(1.4, sw * INNER_SEAM_WIDTH_RATIO * 2);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = strapColor;
      ctx.lineWidth = strapW;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if (style !== 'waist_bistro_apron') {
      if (hasGarment) {
        ctx.beginPath();
        ctx.roundRect(bibLeft - 1.5, yBib + 1.8, bibW + 3, yWaist - yBib + 6.5, 5.0);
        ctx.fillStyle = 'rgba(43, 27, 23, 0.16)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.roundRect(bibLeft, yBib, bibW, yWaist - yBib + 6, 4.5);
      ctx.fillStyle = primaryHex;
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCurvedCrescentShadow(
        ctx,
        bibCenterX,
        (yBib + yWaist) * 0.5,
        bibW * 0.56,
        Math.max(14, (yWaist - yBib) * 1.1),
        shadowHex,
        -bibW * 0.24,
        -2
      );
      ctx.restore();
      strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.2);
    }

    ctx.beginPath();
    ctx.moveTo(cxWaist - skirtTopW * 0.70, skirtTop);
    ctx.lineTo(cxWaist + skirtTopW * 0.98, skirtTop);
    ctx.lineTo(cxHem + skirtBotW * 0.98, yHem + 2.5);
    ctx.quadraticCurveTo(cxHem + frontShift, yHem + 8.5, cxHem - skirtBotW * 0.70, yHem + 2.5);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(
      ctx,
      cxHem + frontShift * 0.45,
      (skirtTop + yHem) * 0.5,
      skirtBotW * 0.95,
      skirtSpan * 0.95,
      shadowHex,
      -skirtBotW * 0.34,
      -3
    );
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    const waistSeam = fit?.seamAnchors.masterWaistSeam;
    if (waistSeam) {
      const bandTop = offsetSeamSplineY(scaleSeamSplineSpanX(waistSeam, 3.2), -2.6);
      const bandBot = offsetSeamSplineY(scaleSeamSplineSpanX(waistSeam, 3.2), 3.2);
      ctx.beginPath();
      traceSeamSpline(ctx, bandTop, true);
      ctx.lineTo(bandBot.p2.x, bandBot.p2.y);
      ctx.quadraticCurveTo(bandBot.p1.x, bandBot.p1.y, bandBot.p0.x, bandBot.p0.y);
      ctx.closePath();
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    } else {
      ctx.beginPath();
      ctx.roundRect(cxWaist - skirtTopW * 0.72, skirtTop - 3, skirtTopW * 1.72, 5.8, 2.5);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    }

    const pkW = clamp(bibW * 0.56, 17, 27);
    const pkH = clamp(skirtSpan * 0.44, 11.5, 17.5);
    const pkX = bibCenterX - pkW * 0.45;
    const pkY = skirtTop + clamp(skirtSpan * 0.24, 6.5, 10.5);
    ctx.fillStyle = 'rgba(43, 27, 23, 0.14)';
    ctx.beginPath();
    ctx.roundRect(pkX + 1.5, pkY + 2.2, pkW, pkH, 3.0);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(pkX, pkY, pkW, pkH, 3.0);
    ctx.fillStyle = shadeHexColor(primaryHex, -8);
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);

    ctx.beginPath();
    ctx.moveTo(pkX + pkW * 0.16, pkY + pkH * 0.22);
    ctx.lineTo(pkX + pkW * 0.84, pkY + pkH * 0.22);
    ctx.moveTo(pkX + pkW * 0.5, pkY + pkH * 0.22);
    ctx.lineTo(pkX + pkW * 0.5, pkY + pkH * 0.82);
    strokeDetailMark(ctx, inkHex, sw);

    if (style !== 'waist_bistro_apron') {
      ctx.beginPath();
      ctx.arc(bibLeft + 4.4, yBib + 4, 2.0, 0, Math.PI * 2);
      ctx.arc(bibRight - 4.4, yBib + 4, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw);
    }
  } else {
    const hwWaist = (fit ? fit.anchors.waistLine.halfW : sampleCapsuleHalfWidth(m, yWaist)) + topFlare * 0.86;
    const hwHem = (fit ? fit.anchors.apronHem.halfW : sampleCapsuleHalfWidth(m, yHem)) + botFlare * 0.9;
    const rearAxisX = cxWaist + (fit ? fit.anchors.torsoYawOffsetX * 0.92 : -8.5);
    const strapSpanX = (fit ? fit.anchors.shoulderLine.halfW + fit.garmentFlareTop : hwWaist) * 0.62;

    if (style !== 'waist_bistro_apron') {
      ctx.lineCap = 'round';
      if (hasGarment) {
        ctx.beginPath();
        ctx.moveTo(cxWaist - strapSpanX + 1.2, yShoulder - 2.5);
        ctx.quadraticCurveTo(rearAxisX + 5, (yShoulder + yWaist) * 0.55, cxWaist + hwWaist * 0.48, yWaist + 2.2);
        ctx.moveTo(cxWaist + strapSpanX + 1.2, yShoulder - 2.5);
        ctx.quadraticCurveTo(rearAxisX - 1, (yShoulder + yWaist) * 0.55, cxWaist - hwWaist * 0.62, yWaist + 2.2);
        ctx.strokeStyle = 'rgba(43, 27, 23, 0.18)';
        ctx.lineWidth = 4.8 + sw * 1.45;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(cxWaist - strapSpanX, yShoulder - 3.5);
      ctx.quadraticCurveTo(rearAxisX + 4, (yShoulder + yWaist) * 0.55, cxWaist + hwWaist * 0.46, yWaist + 1);
      ctx.moveTo(cxWaist + strapSpanX, yShoulder - 3.5);
      ctx.quadraticCurveTo(rearAxisX - 2, (yShoulder + yWaist) * 0.55, cxWaist - hwWaist * 0.62, yWaist + 1);
      ctx.save();
      ctx.globalAlpha *= INNER_SEAM_ALPHA * 1.15;
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = 4.8 + Math.max(1.4, sw * INNER_SEAM_WIDTH_RATIO * 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = style === 'pinafore_cross_back' ? primaryHex : accentHex;
      ctx.lineWidth = 4.8;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(cxWaist - hwWaist * 0.96, yWaist);
    ctx.lineTo(cxWaist + hwWaist * 0.96, yWaist);
    ctx.lineTo(cxHem + hwHem * 0.96, yHem + 2.5);
    ctx.quadraticCurveTo(rearAxisX, yHem + 7.5, cxHem - hwHem * 0.96, yHem + 2.5);
    ctx.closePath();
    ctx.fillStyle = primaryHex;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCurvedCrescentShadow(
      ctx,
      cxHem,
      (yWaist + yHem) * 0.5,
      hwHem,
      skirtSpan * 0.9,
      shadowHex,
      -hwHem * 0.32,
      -3
    );
    ctx.restore();
    strokeInk(ctx, inkHex, sw);

    const rearWaistSeam = fit?.seamAnchors.masterWaistSeam;
    const bowAnchor = rearWaistSeam ? evalQuadraticSeamPoint(rearWaistSeam, 0.48) : null;
    if (rearWaistSeam) {
      const rTop = offsetSeamSplineY(scaleSeamSplineSpanX(rearWaistSeam, 3.0), -2.8);
      const rBot = offsetSeamSplineY(scaleSeamSplineSpanX(rearWaistSeam, 3.0), 3.2);
      ctx.beginPath();
      traceSeamSpline(ctx, rTop, true);
      ctx.lineTo(rBot.p2.x, rBot.p2.y);
      ctx.quadraticCurveTo(rBot.p1.x, rBot.p1.y, rBot.p0.x, rBot.p0.y);
      ctx.closePath();
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    } else {
      ctx.beginPath();
      ctx.roundRect(cxWaist - hwWaist * 0.98, yWaist - 3.0, hwWaist * 1.96, 6.0, 2.5);
      ctx.fillStyle = accentHex;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    }

    const bowScale = clamp(hwWaist / 44, 0.78, 1.18);
    const bx = bowAnchor ? bowAnchor.x : rearAxisX;
    const by = bowAnchor ? bowAnchor.y + 0.5 : yWaist + 0.5;
    ctx.beginPath();
    ctx.moveTo(bx - 2 * bowScale, by + 1);
    ctx.quadraticCurveTo(bx - 10 * bowScale, by + 10 * bowScale, bx - 13 * bowScale, by + 18 * bowScale);
    ctx.lineTo(bx - 6.5 * bowScale, by + 17 * bowScale);
    ctx.quadraticCurveTo(bx - 3.5 * bowScale, by + 9 * bowScale, bx, by + 3);
    ctx.moveTo(bx + 2 * bowScale, by + 1);
    ctx.quadraticCurveTo(bx + 10 * bowScale, by + 10 * bowScale, bx + 13 * bowScale, by + 18 * bowScale);
    ctx.lineTo(bx + 6.5 * bowScale, by + 17 * bowScale);
    ctx.quadraticCurveTo(bx + 3.5 * bowScale, by + 9 * bowScale, bx, by + 3);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);

    ctx.beginPath();
    ctx.ellipse(bx - 8.8 * bowScale, by - 1, 8.2 * bowScale, 4.5 * bowScale, -0.26, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    ctx.beginPath();
    ctx.ellipse(bx + 8.8 * bowScale, by - 1, 8.2 * bowScale, 4.5 * bowScale, 0.26, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
    ctx.beginPath();
    ctx.roundRect(bx - 4.0 * bowScale, by - 4.0 * bowScale, 8.0 * bowScale, 8.0 * bowScale, 2.8);
    ctx.fillStyle = shadeHexColor(accentHex, -12);
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
  }
  ctx.restore();
}
