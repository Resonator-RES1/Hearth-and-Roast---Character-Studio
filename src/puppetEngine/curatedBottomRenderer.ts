/**
 * Hearth & Roast — Hand-Crafted Ligne Claire Lower-Body Renderer (L07a, 9 Curated Pieces)
 *
 * Clipped strictly inside L06 (Base Capsule Body) with NO leg bifurcation or inseam split.
 * Shares masterWaistSeam and lowerBeanHem 3-point quadratic Bézier splines with L07b & L08:
 *   - Front views (SW/SE): curvePolarity = +1 (P1.y arches DOWNWARD)
 *   - Back views  (NW/NE): curvePolarity = -1 (P1.y arches UPWARD)
 *
 * Seam Bleed & Stroke Suppression:
 *   - Untucked (tucked === false): extends top edge LOWER_WAIST_BLEED_PX (8px) ABOVE
 *     masterWaistSeam underneath L07b, and suppresses L07a's top-edge stroke so zero
 *     double outlines stack across the waist.
 *   - Tucked (tucked === true): sits directly on masterWaistSeam (above L07b) and enables
 *     crisp top waistband stroke along masterWaistSeam.
 */

import {
  clamp,
  getBottomLayerSpec,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from './capsuleEngine';
import { INNER_SEAM_ALPHA, INNER_SEAM_WIDTH_RATIO } from './constants';
import {
  computeOutfitSeamAnchors,
  evalQuadraticSeamPoint,
  LOWER_WAIST_BLEED_PX,
  offsetSeamSplineY,
  scaleSeamSplineSpanX,
} from './outfitSeams';
import type { BottomStyleId, QuadraticSeamSpline, WardrobeLayerFitContext } from './types';

function shadeHexLocal(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = clamp(((num >> 16) & 255) + delta, 0, 255);
  const g = clamp(((num >> 8) & 255) + delta, 0, 255);
  const b = clamp((num & 255) + delta, 0, 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function spineOffsetAtY(m: CapsuleGeometryMetrics, y: number, spineBend: number): number {
  const u = clamp((m.bottomLocalY - y) / Math.max(1, m.bodyHeight), 0, 1);
  return spineBend * 13.5 * u * u;
}

function strokeDetailMark(ctx: CanvasRenderingContext2D, ink: string, sw: number, alpha = INNER_SEAM_ALPHA): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(0.85, sw * INNER_SEAM_WIDTH_RATIO);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function traceSeamCurve(
  ctx: CanvasRenderingContext2D,
  spline: QuadraticSeamSpline,
  moveFirst = true
): void {
  if (moveFirst) ctx.moveTo(spline.p0.x, spline.p0.y);
  ctx.quadraticCurveTo(spline.p1.x, spline.p1.y, spline.p2.x, spline.p2.y);
}

/** Isolated Path2D crescent shadow so caller's path stays intact */
function drawCrescentCelShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  shadowHex: string,
  litShiftX = -rx * 0.3,
  litShiftY = -ry * 0.08
): void {
  if (typeof Path2D === 'undefined') return;
  ctx.save();
  const crescent = new Path2D();
  crescent.rect(cx - rx * 3.4, cy - ry * 3.4, rx * 6.8, ry * 6.8);
  crescent.ellipse(cx + litShiftX, cy + litShiftY, rx, ry * 1.04, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = shadowHex;
  ctx.fill(crescent, 'evenodd');
  ctx.restore();
}

/** Builds a unified single-bean lower garment band clipped smoothly inside L06 (no split legs!). */
function buildClippedBeanLowerPath(
  ctx: CanvasRenderingContext2D,
  topSpline: QuadraticSeamSpline,
  bottomY: number,
  padX = 12
): void {
  const leftX = topSpline.p0.x - padX;
  const rightX = topSpline.p2.x + padX;
  const midP = { x: topSpline.p1.x, y: topSpline.p1.y };
  ctx.beginPath();
  ctx.moveTo(leftX, topSpline.p0.y);
  ctx.quadraticCurveTo(midP.x, midP.y, rightX, topSpline.p2.y);
  ctx.lineTo(rightX, bottomY + 24);
  ctx.lineTo(leftX, bottomY + 24);
  ctx.closePath();
}

/** Builds a fallback seam rig if called directly without a WardrobeLayerFitContext. */
function resolveSeams(
  m: CapsuleGeometryMetrics,
  isFront: boolean,
  spineBend: number,
  fit?: WardrobeLayerFitContext
) {
  if (fit?.seamAnchors) {
    return {
      seamAnchors: fit.seamAnchors,
      tucked: fit.tucked,
    };
  }
  const dirSign = isFront ? 1 : -1;
  const waistY = m.chestLocalY + m.bodyHeight * 0.11;
  const hemY = m.bottomLocalY - Math.max(4, 10);
  const waistHw = sampleCapsuleHalfWidth(m, waistY);
  const hemHw = m.baseHalfW;
  const seamAnchors = computeOutfitSeamAnchors({
    isFront,
    anchors: {
      crownTop: { x: spineOffsetAtY(m, m.crownLocalY, spineBend), y: m.crownLocalY, halfW: m.topHalfW },
      hatRim: { x: 0, y: m.crownLocalY + m.bodyHeight * 0.145, halfW: m.topHalfW },
      browLine: { x: 0, y: m.faceLocalY - m.bodyHeight * 0.098, halfW: m.cheekHalfW },
      faceCenter: { x: 0, y: m.faceLocalY, halfW: m.cheekHalfW },
      napeLine: { x: 0, y: m.chestLocalY - m.bodyHeight * 0.135, halfW: m.midHalfW },
      neckCollar: { x: 0, y: m.chestLocalY - m.bodyHeight * 0.105, halfW: m.midHalfW },
      shoulderLine: { x: 0, y: m.chestLocalY - m.bodyHeight * 0.055, halfW: m.shoulderHalfW },
      chestCenter: { x: 0, y: m.chestLocalY + m.bodyHeight * 0.025, halfW: m.midHalfW },
      waistLine: { x: spineOffsetAtY(m, waistY, spineBend), y: waistY, halfW: waistHw },
      hipLine: { x: 0, y: m.bottomLocalY - m.bodyHeight * 0.19, halfW: m.baseHalfW },
      garmentHem: { x: 0, y: m.bottomLocalY - m.bodyHeight * 0.082, halfW: m.baseHalfW },
      apronHem: { x: 0, y: m.bottomLocalY - m.bodyHeight * 0.054, halfW: m.baseHalfW },
      bellyBottom: { x: 0, y: hemY + 10, halfW: hemHw },
      widthScale: 1,
      heightScale: 1,
      headScale: 1,
      headWidth: m.cheekHalfW * 2,
      headHeight: m.bodyHeight * 0.45,
      faceYawOffsetX: dirSign * m.cheekHalfW * 0.18,
      torsoYawOffsetX: dirSign * m.midHalfW * 0.18,
      armDiam: 15,
    },
  });
  return { seamAnchors, tucked: false };
}

export function drawCuratedBottom(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  style: BottomStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  spineBend: number,
  fit?: WardrobeLayerFitContext
): void {
  if (style === 'none') return;
  const spec = getBottomLayerSpec(style);
  const { seamAnchors, tucked } = resolveSeams(m, isFront, spineBend, fit);
  const polarity = seamAnchors.curvePolarity;

  // Shared master waist spline — untucked bleeds 8px ABOVE masterWaistSeam underneath L07b!
  const masterWaist = scaleSeamSplineSpanX(seamAnchors.masterWaistSeam, 10);
  const topFillSpline = tucked
    ? masterWaist
    : offsetSeamSplineY(masterWaist, -LOWER_WAIST_BLEED_PX);
  const lowerHem = scaleSeamSplineSpanX(seamAnchors.lowerBeanHem, 10);

  const yTop = seamAnchors.masterWaistSeam.p0.y;
  const yBot = m.bottomLocalY;
  const span = Math.max(18, yBot - yTop);

  const topCx = (masterWaist.p0.x + masterWaist.p2.x) * 0.5;
  const botCx = (lowerHem.p0.x + lowerHem.p2.x) * 0.5;
  const topHw = sampleCapsuleHalfWidth(m, yTop) + spec.topFlare;
  const botHw = sampleCapsuleHalfWidth(m, m.bottomLocalY - 8) + spec.botFlare;
  const dirShift = fit
    ? fit.anchors.torsoYawOffsetX
    : isFront
      ? topHw * 0.18
      : -topHw * 0.14;
  const shadowHex = shadeHexLocal(primaryHex, -22);
  const darkHemHex = shadeHexLocal(primaryHex, -14);

  const wbH = clamp(span * 0.17, 5.2, 7.2);
  const wbBottomSpline = offsetSeamSplineY(masterWaist, wbH);
  const seamTopPt = evalQuadraticSeamPoint(masterWaist, 0.5 + clamp(dirShift / (topHw * 2.4), -0.18, 0.18));
  const seamTopX = seamTopPt.x;
  const seamMidX = botCx + dirShift * 0.42;

  ctx.save();

  // Base flat fill extending strictly across the single-bean lower zone (no leg split!)
  buildClippedBeanLowerPath(ctx, topFillSpline, yBot, 14);
  ctx.fillStyle = primaryHex;
  ctx.fill();

  // Clipped interior 2-tone cel shadow + style-specific seams, pleats, cuffs & pocket marks
  ctx.save();
  ctx.clip();

  drawCrescentCelShadow(
    ctx,
    botCx,
    (yTop + yBot) * 0.52,
    botHw + 4,
    span * 0.85,
    shadowHex,
    -(botHw * 0.36),
    -2
  );

  // Subtle top waistband trim band anchored strictly to masterWaistSeam
  if (style === 'corduroy_trousers' || style === 'straight_chinos' || style === 'overalls_skirt') {
    ctx.beginPath();
    traceSeamCurve(ctx, offsetSeamSplineY(masterWaist, -2), true);
    ctx.lineTo(wbBottomSpline.p2.x, wbBottomSpline.p2.y);
    ctx.quadraticCurveTo(wbBottomSpline.p1.x, wbBottomSpline.p1.y, wbBottomSpline.p0.x, wbBottomSpline.p0.y);
    ctx.closePath();
    ctx.fillStyle = shadeHexLocal(primaryHex, -10);
    ctx.fill();

    ctx.beginPath();
    traceSeamCurve(ctx, wbBottomSpline, true);
    strokeDetailMark(ctx, inkHex, sw);
  }

  // Helper for curved lower cuff/hem bands hugging lowerBeanHem polarity
  const drawHemCuffBand = (cuffH: number, fillHex: string) => {
    const cuffTopSpline = offsetSeamSplineY(lowerHem, -cuffH);
    ctx.beginPath();
    traceSeamCurve(ctx, cuffTopSpline, true);
    ctx.lineTo(cuffTopSpline.p2.x, yBot + 24);
    ctx.lineTo(cuffTopSpline.p0.x, yBot + 24);
    ctx.closePath();
    ctx.fillStyle = fillHex;
    ctx.fill();

    ctx.beginPath();
    traceSeamCurve(ctx, cuffTopSpline, true);
    strokeDetailMark(ctx, inkHex, sw);
  };

  // Internal crisp leg-divider stitch for trousers (keeps single-bean silhouette intact!)
  const drawInternalLegDivider = (startYFrac: number, endOffsetFromBot = 2) => {
    ctx.beginPath();
    ctx.moveTo(seamMidX, yTop + span * startYFrac);
    ctx.lineTo(seamMidX, yBot - endOffsetFromBot);
    strokeDetailMark(ctx, inkHex, sw);
  };

  switch (style) {
    case 'straight_chinos': {
      drawHemCuffBand(clamp(span * 0.16, 5.0, 6.8), darkHemHex);
      drawInternalLegDivider(0.56);

      if (isFront) {
        ctx.beginPath();
        // Front fly J-stitch
        ctx.moveTo(seamTopX, seamTopPt.y + wbH * 0.8);
        ctx.lineTo(seamTopX, yTop + span * 0.48);
        // Slanted slash pockets (2-mark)
        ctx.moveTo(topCx - topHw * 0.72, yTop + wbH + polarity * 1);
        ctx.lineTo(topCx - topHw * 0.46, yTop + span * 0.42);
        ctx.moveTo(topCx + topHw * 0.78, yTop + wbH + polarity * 1);
        ctx.lineTo(topCx + topHw * 0.54, yTop + span * 0.38);
        strokeDetailMark(ctx, inkHex, sw);
        // Belt buckle accent centered on facing curve
        ctx.beginPath();
        ctx.rect(seamTopX - 3.6, seamTopPt.y + 1.0, 7.2, wbH - 1.8);
        ctx.fillStyle = accentHex;
        ctx.fill();
        strokeDetailMark(ctx, inkHex, sw);
      } else {
        const pkY = yTop + span * 0.36;
        ctx.beginPath();
        ctx.moveTo(topCx - topHw * 0.62, pkY);
        ctx.lineTo(topCx - topHw * 0.22, pkY + polarity * 1.2);
        ctx.moveTo(topCx + topHw * 0.16, pkY + polarity * 1.0);
        ctx.lineTo(topCx + topHw * 0.58, pkY - polarity * 0.6);
        ctx.moveTo(seamTopX, seamTopPt.y + wbH);
        ctx.lineTo(seamMidX, yTop + span * 0.56);
        strokeDetailMark(ctx, inkHex, sw);
      }
      break;
    }

    case 'rolled_denim': {
      drawHemCuffBand(clamp(span * 0.2, 6.0, 8.2), accentHex);
      drawInternalLegDivider(0.54);

      if (isFront) {
        ctx.beginPath();
        ctx.arc(seamTopX, seamTopPt.y + 4.4, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#D9A13B';
        ctx.fill();
        strokeDetailMark(ctx, inkHex, sw * 0.85);

        ctx.beginPath();
        ctx.moveTo(seamTopX, seamTopPt.y + 7.2);
        ctx.lineTo(seamTopX, yTop + span * 0.48);
        ctx.quadraticCurveTo(seamTopX + 4, yTop + span * 0.53, seamTopX + 1.5, yTop + span * 0.54);
        ctx.moveTo(topCx - topHw * 0.82, yTop + span * 0.34);
        ctx.quadraticCurveTo(topCx - topHw * 0.48, yTop + span * 0.32, topCx - topHw * 0.42, yTop + 4);
        ctx.moveTo(topCx + topHw * 0.82, yTop + span * 0.32);
        ctx.quadraticCurveTo(topCx + topHw * 0.52, yTop + span * 0.3, topCx + topHw * 0.48, yTop + 4);
        strokeDetailMark(ctx, inkHex, sw);
      } else {
        const yokeSpline = offsetSeamSplineY(masterWaist, span * 0.24);
        ctx.beginPath();
        traceSeamCurve(ctx, yokeSpline, true);
        strokeDetailMark(ctx, inkHex, sw);

        for (const side of [-1, 1]) {
          const px = topCx + dirShift * 0.35 + side * topHw * 0.4;
          const py = yTop + span * 0.32;
          ctx.beginPath();
          ctx.moveTo(px - 8.5, py);
          ctx.lineTo(px + 8.5, py);
          ctx.lineTo(px + 7.6, py + 10.2);
          ctx.lineTo(px, py + 12.6);
          ctx.lineTo(px - 7.6, py + 10.2);
          ctx.closePath();
          ctx.fillStyle = shadeHexLocal(primaryHex, -8);
          ctx.fill();
          strokeDetailMark(ctx, inkHex, sw);
        }
      }
      break;
    }

    case 'pleated_skirt': {
      const pleatFracs = [-0.58, -0.22, 0.16, 0.52];
      ctx.fillStyle = shadeHexLocal(primaryHex, -18);
      for (let i = 0; i < pleatFracs.length; i++) {
        const f = pleatFracs[i];
        const x0 = topCx + dirShift * 0.45 + f * topHw * 0.85;
        const x1 = botCx + dirShift * 0.35 + f * botHw * 0.92;
        if (i % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(x0, yTop + wbH * 0.8);
          ctx.lineTo(x0 + 5.8, yTop + wbH * 0.8);
          ctx.lineTo(x1 + 8.2, yBot + 10);
          ctx.lineTo(x1, yBot + 10);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.beginPath();
      for (const f of pleatFracs) {
        ctx.moveTo(topCx + dirShift * 0.45 + f * topHw * 0.85, yTop + wbH * 0.8);
        ctx.lineTo(botCx + dirShift * 0.35 + f * botHw * 0.92, yBot + 10);
      }
      traceSeamCurve(ctx, wbBottomSpline, true);
      strokeDetailMark(ctx, inkHex, sw);
      break;
    }

    case 'aline_mini_skirt': {
      ctx.beginPath();
      traceSeamCurve(ctx, wbBottomSpline, true);
      if (isFront) {
        const wrapTopX = topCx + dirShift * 0.35 - topHw * 0.14;
        const wrapBotX = botCx + dirShift * 0.55 + botHw * 0.16;
        ctx.moveTo(wrapTopX, seamTopPt.y + wbH * 0.8);
        ctx.quadraticCurveTo((wrapTopX + wrapBotX) * 0.5 + 3, (yTop + yBot) * 0.5, wrapBotX, yBot + 10);
        strokeDetailMark(ctx, inkHex, sw);
        for (const frac of [0.34, 0.62]) {
          const bx = wrapTopX + (wrapBotX - wrapTopX) * frac - 4.2;
          const by = yTop + span * frac;
          ctx.beginPath();
          ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = accentHex;
          ctx.fill();
          strokeDetailMark(ctx, inkHex, sw * 0.8);
        }
      } else {
        ctx.moveTo(seamTopX, seamTopPt.y + wbH * 0.8);
        ctx.lineTo(seamMidX, yBot + 8);
        strokeDetailMark(ctx, inkHex, sw);
      }
      break;
    }

    case 'cuffed_shorts': {
      drawHemCuffBand(clamp(span * 0.22, 6.2, 8.6), accentHex);
      drawInternalLegDivider(0.58);

      ctx.beginPath();
      if (isFront) {
        ctx.moveTo(seamTopX, seamTopPt.y + 4.5);
        ctx.lineTo(seamTopX, yTop + span * 0.48);
        ctx.moveTo(topCx - topHw * 0.68, yTop + 6);
        ctx.lineTo(topCx - topHw * 0.46, yTop + span * 0.42);
      } else {
        ctx.moveTo(topCx + dirShift * 0.4 + topHw * 0.2, yTop + span * 0.34);
        ctx.lineTo(topCx + dirShift * 0.4 + topHw * 0.56, yTop + span * 0.32);
      }
      strokeDetailMark(ctx, inkHex, sw);
      break;
    }

    case 'wide_culottes': {
      drawHemCuffBand(clamp(span * 0.14, 4.5, 6.2), shadeHexLocal(primaryHex, -10));
      drawInternalLegDivider(0.46);

      ctx.beginPath();
      for (const f of [-0.36, 0.34]) {
        ctx.moveTo(topCx + dirShift * 0.45 + f * topHw * 0.75, yTop + wbH * 0.8);
        ctx.lineTo(botCx + dirShift * 0.35 + f * botHw * 0.65, yBot - 8);
      }
      strokeDetailMark(ctx, inkHex, sw);
      break;
    }

    case 'cozy_joggers': {
      drawHemCuffBand(clamp(span * 0.18, 5.6, 7.6), shadeHexLocal(primaryHex, 14));
      drawInternalLegDivider(0.56);

      ctx.beginPath();
      traceSeamCurve(ctx, wbBottomSpline, true);
      strokeDetailMark(ctx, inkHex, sw);

      if (isFront) {
        ctx.beginPath();
        ctx.moveTo(seamTopX, seamTopPt.y + wbH * 0.82);
        ctx.quadraticCurveTo(seamTopX - 6.5, seamTopPt.y + wbH + 4.5, seamTopX - 4.2, seamTopPt.y + wbH + 11.2);
        ctx.moveTo(seamTopX, seamTopPt.y + wbH * 0.82);
        ctx.quadraticCurveTo(seamTopX + 6.5, seamTopPt.y + wbH + 4.2, seamTopX + 4.8, seamTopPt.y + wbH + 10.2);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = Math.max(1.8, sw * 0.88);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      break;
    }

    case 'corduroy_trousers': {
      const cuffH = clamp(span * 0.15, 4.8, 6.6);
      drawHemCuffBand(cuffH, darkHemHex);
      drawInternalLegDivider(0.56);

      ctx.beginPath();
      for (const f of [-0.62, -0.26, 0.22, 0.58]) {
        ctx.moveTo(topCx + dirShift * 0.45 + f * topHw * 0.88, yTop + wbH + 1);
        ctx.lineTo(botCx + dirShift * 0.35 + f * botHw * 0.86, yBot - cuffH);
      }
      strokeDetailMark(ctx, inkHex, sw, INNER_SEAM_ALPHA * 0.78);

      if (isFront) {
        ctx.beginPath();
        ctx.rect(seamTopX - 4.0, seamTopPt.y + 1.0, 8.0, wbH - 1.6);
        ctx.fillStyle = accentHex;
        ctx.fill();
        strokeDetailMark(ctx, inkHex, sw);
      } else {
        ctx.beginPath();
        for (const f of [-0.42, 0.4]) {
          const lx = topCx + dirShift * 0.4 + f * topHw;
          ctx.moveTo(lx, yTop + 0.5);
          ctx.lineTo(lx, yTop + wbH + 1.0);
        }
        strokeDetailMark(ctx, inkHex, sw);
      }
      break;
    }

    case 'overalls_skirt': {
      const tierSpline = offsetSeamSplineY(masterWaist, span * 0.52);
      ctx.beginPath();
      traceSeamCurve(ctx, tierSpline, true);
      strokeDetailMark(ctx, inkHex, sw);

      drawHemCuffBand(6.2, accentHex);

      ctx.beginPath();
      for (const f of [-0.48, -0.06, 0.36]) {
        const pt = evalQuadraticSeamPoint(tierSpline, 0.5 + f * 0.42);
        ctx.moveTo(pt.x, pt.y + 2.5);
        ctx.lineTo(pt.x, pt.y + 7.2);
      }
      strokeDetailMark(ctx, inkHex, sw);
      break;
    }
  }

  ctx.restore();

  // Stroke Suppression Rule + Outer-Only Outline Rule:
  // - Untucked (default): SUPPRESS L07a's top-edge stroke so zero double outlines stack at the waist.
  // - Tucked: ENABLE a soft inner waistband seam along masterWaistSeam (thick ink stays strictly on L06 outer silhouette).
  if (tucked) {
    ctx.beginPath();
    traceSeamCurve(ctx, masterWaist, true);
    strokeDetailMark(ctx, inkHex, sw * 1.15, INNER_SEAM_ALPHA * 1.15);
  }

  // Rear waist sash bow for Tiered Jumper Skirt on NE/NW (interior garment detail -> soft seam)
  if (!isFront && style === 'overalls_skirt') {
    const bowPt = evalQuadraticSeamPoint(masterWaist, 0.52);
    const bx = bowPt.x + dirShift * 0.25;
    const by = bowPt.y + wbH * 0.68;
    ctx.beginPath();
    ctx.ellipse(bx - 7.5, by, 7.2, 4.2, -0.22, 0, Math.PI * 2);
    ctx.ellipse(bx + 7.5, by, 7.2, 4.2, 0.22, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);

    ctx.beginPath();
    ctx.arc(bx, by, 3.0, 0, Math.PI * 2);
    ctx.fillStyle = shadeHexLocal(accentHex, -12);
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw * 1.1, INNER_SEAM_ALPHA * 1.15);
  }

  ctx.restore();
}
