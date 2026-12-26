/**
 * Hearth & Roast — Soft-Bend Unified Quadratic Bézier Arm & Grounded Footwear Renderers
 */

import { INNER_SEAM_ALPHA } from '../constants';
import {
  buildBezierSleevePath,
  evalQuad,
  evalQuadAngle,
  shadeHexColor,
  splitQuad,
  strokeDetailMark,
  strokeInk,
  traceSeamSpline,
} from './drawHelpers';
import type {
  ArmSleeveSeamAnchor,
  BezierArmGeometry,
  FootwearStyleId,
  SleeveRule,
} from '../types';

export interface DrawBezierArmParams {
  curve: BezierArmGeometry;
  sleeveRule: SleeveRule;
  garmentHex: string;
  garmentAccentHex: string;
  woolHex: string;
  inkHex: string;
  inkWidth: number;
  isFar: boolean;
  armDiam?: number;
  armSleeve?: ArmSleeveSeamAnchor;
}

/**
 * Renders an entire arm as ONE continuous quadratic Bézier capsule (zero elbow seams!)
 * with hard 2-tone cel shadow and automatic Torso Garment sleeve inheritance.
 */
export function drawCuratedBezierArm(
  ctx: CanvasRenderingContext2D,
  p: DrawBezierArmParams
): void {
  const { curve, sleeveRule, inkHex, inkWidth, isFar } = p;
  const { shoulder: S, elbow: C, hand: H } = curve;
  const armDiam = p.armDiam ?? 15.0;
  const shadeDelta = isFar ? -20 : 0;
  const baseWool = shadeHexColor(p.woolHex, shadeDelta);
  const woolShadow = shadeHexColor(baseWool, -20);
  const sleeveFill = shadeHexColor(p.garmentHex, shadeDelta);
  const sleeveShadow = shadeHexColor(sleeveFill, -22);
  const cuffFill = shadeHexColor(p.garmentAccentHex, shadeDelta);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Single unified outer ink silhouette
  ctx.beginPath();
  ctx.moveTo(S.x, S.y);
  ctx.quadraticCurveTo(C.x, C.y, H.x, H.y);
  ctx.strokeStyle = inkHex;
  ctx.lineWidth = armDiam + inkWidth * 2;
  ctx.stroke();

  // Base continuous bare wool fill
  ctx.beginPath();
  ctx.moveTo(S.x, S.y);
  ctx.quadraticCurveTo(C.x, C.y, H.x, H.y);
  ctx.strokeStyle = baseWool;
  ctx.lineWidth = armDiam;
  ctx.stroke();

  // Subtle hard 2-tone cel underside shadow strictly inset within arm width
  ctx.beginPath();
  ctx.moveTo(S.x + 1.4, S.y + 1.5);
  ctx.quadraticCurveTo(C.x + 1.4, C.y + 1.5, H.x + 1.4, H.y + 1.5);
  ctx.strokeStyle = woolShadow;
  ctx.lineWidth = armDiam * 0.42;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(S.x - 1.4, S.y - 1.0);
  ctx.quadraticCurveTo(C.x - 1.4, C.y - 1.0, H.x - 1.4, H.y - 1.0);
  ctx.strokeStyle = baseWool;
  ctx.lineWidth = armDiam * 0.64;
  ctx.stroke();

  if (sleeveRule !== 'bare') {
    const splitT = sleeveRule === 'short' ? 0.5 : sleeveRule === 'cuffed' ? 0.74 : 0.76;
    const sub = splitQuad(S.x, S.y, C.x, C.y, H.x, H.y, splitT);
    const sleeveHalfW = (sleeveRule === 'short' ? armDiam + 2.4 : armDiam + 1.6) * 0.5;
    const endAng = evalQuadAngle(S.x, S.y, C.x, C.y, H.x, H.y, splitT);

    const shadowPt = evalQuad(S.x, S.y, C.x, C.y, H.x, H.y, Math.min(0.92, splitT + 0.045));
    ctx.save();
    ctx.translate(shadowPt.x, shadowPt.y);
    ctx.rotate(endAng - Math.PI * 0.5);
    ctx.fillStyle = shadeHexColor(baseWool, -28);
    ctx.fillRect(-armDiam * 0.42, -1.2, armDiam * 0.84, 2.8);
    ctx.restore();

    buildBezierSleevePath(
      ctx,
      sub.left.sx,
      sub.left.sy,
      sub.left.cx,
      sub.left.cy,
      sub.left.hx,
      sub.left.hy,
      sleeveHalfW
    );
    ctx.fillStyle = sleeveFill;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(sub.left.sx + 2.2, sub.left.sy + 2.0);
    ctx.quadraticCurveTo(sub.left.cx + 2.2, sub.left.cy + 2.0, sub.left.hx + 2.2, sub.left.hy + 2.0);
    ctx.strokeStyle = sleeveShadow;
    ctx.lineWidth = sleeveHalfW * 0.9;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sub.left.sx - 1.5, sub.left.sy - 1.2);
    ctx.quadraticCurveTo(sub.left.cx - 1.5, sub.left.cy - 1.2, sub.left.hx - 1.5, sub.left.hy - 1.2);
    ctx.strokeStyle = sleeveFill;
    ctx.lineWidth = sleeveHalfW * 1.15;
    ctx.stroke();
    ctx.restore();

    if (p.armSleeve) {
      const { cuff, socket } = p.armSleeve;
      ctx.beginPath();
      ctx.ellipse(socket.cx, socket.cy, socket.rx * 0.85, socket.ry * 0.72, socket.rotation, 0, Math.PI * 2);
      strokeDetailMark(ctx, inkHex, inkWidth, INNER_SEAM_ALPHA * 0.6);

      ctx.beginPath();
      traceSeamSpline(ctx, cuff, true);
      strokeDetailMark(ctx, inkHex, inkWidth);
    }

    ctx.save();
    ctx.translate(sub.mid.x, sub.mid.y);
    ctx.rotate(endAng - Math.PI * 0.5);
    if (sleeveRule === 'short') {
      const cw = sleeveHalfW * 1.02;
      ctx.beginPath();
      ctx.roundRect(-cw, -2.2, cw * 2, 4.4, 2.0);
      ctx.fillStyle = shadeHexColor(sleeveFill, -10);
      ctx.fill();
      strokeDetailMark(ctx, inkHex, inkWidth * 1.1, INNER_SEAM_ALPHA * 1.1);
    } else if (sleeveRule === 'cuffed') {
      const cw = sleeveHalfW * 1.06;
      ctx.beginPath();
      ctx.roundRect(-cw, -3.2, cw * 2, 6.4, 2.6);
      ctx.fillStyle = cuffFill;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, inkWidth * 1.1, INNER_SEAM_ALPHA * 1.1);
      ctx.beginPath();
      ctx.moveTo(-cw * 0.42, -1.8);
      ctx.lineTo(-cw * 0.42, 1.8);
      ctx.moveTo(cw * 0.42, -1.8);
      ctx.lineTo(cw * 0.42, 1.8);
      strokeDetailMark(ctx, inkHex, inkWidth, INNER_SEAM_ALPHA * 0.8);
    } else {
      const cw = sleeveHalfW * 1.0;
      ctx.beginPath();
      ctx.roundRect(-cw, -1.9, cw * 2, 3.8, 1.8);
      ctx.fillStyle = sleeveShadow;
      ctx.fill();
      strokeDetailMark(ctx, inkHex, inkWidth, INNER_SEAM_ALPHA);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function drawCuratedFootwear(
  ctx: CanvasRenderingContext2D,
  style: FootwearStyleId,
  primaryHex: string,
  accentHex: string,
  inkHex: string,
  sw: number,
  isFront: boolean,
  isFar: boolean
): void {
  if (style === 'none') return;
  const fill = shadeHexColor(primaryHex, isFar ? -20 : 0);
  const accent = shadeHexColor(accentHex, isFar ? -18 : 0);
  const toePull = isFront ? 13.8 : 12.6;
  const heelPull = isFront ? -9.6 : -10.2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(heelPull, -1.6);
  ctx.bezierCurveTo(heelPull - 1.0, -12.6, toePull - 2.6, -12.0, toePull - 0.2, -3.0);
  ctx.quadraticCurveTo(toePull + 2.2, 2.2, toePull - 2.6, 4.6);
  ctx.lineTo(heelPull + 2.2, 4.6);
  ctx.quadraticCurveTo(heelPull - 1.0, 4.2, heelPull, -1.6);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = shadeHexColor(fill, -26);
  ctx.fillRect(heelPull - 4, 0.8, toePull - heelPull + 10, 5.2);

  if (style === 'canvas_sneakers') {
    ctx.fillStyle = '#F2E6D5';
    ctx.fillRect(heelPull - 4, 1.4, toePull - heelPull + 10, 4.4);
    ctx.beginPath();
    ctx.arc(toePull - 1.2, 0.4, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = '#F2E6D5';
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw);
    ctx.fillStyle = accent;
    ctx.fillRect(heelPull + 2.5, -2.5, 9.0, 2.4);
  } else if (style === 'leather_loafers') {
    ctx.fillStyle = accent;
    ctx.fillRect(heelPull - 4, 1.8, toePull - heelPull + 10, 4.0);
    ctx.beginPath();
    ctx.roundRect(heelPull + 5.5, -8.5, 9.5, 3.6, 1.4);
    ctx.fillStyle = shadeHexColor(fill, -22);
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'cozy_ankle_boots') {
    ctx.fillStyle = shadeHexColor(fill, -30);
    ctx.fillRect(heelPull - 4, 1.5, toePull - heelPull + 10, 4.2);
    ctx.beginPath();
    ctx.roundRect(heelPull + 0.5, -12.6, 16.5, 5.2, 2.4);
    ctx.fillStyle = accent;
    ctx.fill();
    strokeDetailMark(ctx, inkHex, sw);
  } else if (style === 'bare_wool_nubs') {
    ctx.fillStyle = accent;
    ctx.fillRect(heelPull + 0.5, -11.4, 15.5, 3.4);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(heelPull, -1.6);
  ctx.bezierCurveTo(heelPull - 1.0, -12.6, toePull - 2.6, -12.0, toePull - 0.2, -3.0);
  ctx.quadraticCurveTo(toePull + 2.2, 2.2, toePull - 2.6, 4.6);
  ctx.lineTo(heelPull + 2.2, 4.6);
  ctx.quadraticCurveTo(heelPull - 1.0, 4.2, heelPull, -1.6);
  ctx.closePath();
  strokeInk(ctx, inkHex, sw);

  if (style === 'canvas_sneakers' || style === 'cozy_ankle_boots') {
    ctx.beginPath();
    ctx.moveTo(2.0, -6.5);
    ctx.lineTo(5.6, -5.2);
    ctx.moveTo(4.2, -4.0);
    ctx.lineTo(7.4, -2.8);
    strokeDetailMark(ctx, inkHex, sw);
  }
  ctx.restore();
}
