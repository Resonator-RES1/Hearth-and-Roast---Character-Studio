/**
 * Hearth & Roast — Shared Ligne Claire Vector Drawing Helpers
 *
 * Pure Canvas2D path/stroke/cel-shading utilities shared by all wardrobe draw
 * sub-modules.
 */

import {
  clamp,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from '../capsuleEngine';
import { INNER_SEAM_ALPHA, INNER_SEAM_WIDTH_RATIO } from '../constants';
import type { QuadraticSeamSpline } from '../types';

export { sampleCapsuleHalfWidth };

/** Deterministic hex shade helper (pure, zero DOM) */
export function shadeHexColor(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = clamp(((num >> 16) & 255) + delta, 0, 255);
  const g = clamp(((num >> 8) & 255) + delta, 0, 255);
  const b = clamp((num & 255) + delta, 0, 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function spineOffsetAtY(m: CapsuleGeometryMetrics, y: number, spineBend: number): number {
  const u = clamp((m.bottomLocalY - y) / Math.max(1, m.bodyHeight), 0, 1);
  return spineBend * 13.5 * u * u;
}

/** Evaluates a point on a quadratic Bézier curve S -> C -> H at parameter t in [0,1] */
export function evalQuad(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  t: number
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * sx + 2 * u * t * cx + t * t * hx,
    y: u * u * sy + 2 * u * t * cy + t * t * hy,
  };
}

/** Exact tangent angle on a quadratic Bézier curve at parameter t */
export function evalQuadAngle(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  t: number
): number {
  const dx = 2 * (1 - t) * (cx - sx) + 2 * t * (hx - cx);
  const dy = 2 * (1 - t) * (cy - sy) + 2 * t * (hy - cy);
  return Math.atan2(dy, dx);
}

/** De Casteljau split of quadratic Bézier S -> C -> H at parameter t */
export function splitQuad(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  t: number
) {
  const p01x = sx + (cx - sx) * t;
  const p01y = sy + (cy - sy) * t;
  const p12x = cx + (hx - cx) * t;
  const p12y = cy + (hy - cy) * t;
  const mx = p01x + (p12x - p01x) * t;
  const my = p01y + (p12y - p01y) * t;
  return {
    left: { sx, sy, cx: p01x, cy: p01y, hx: mx, hy: my },
    right: { sx: mx, sy: my, cx: p12x, cy: p12y, hx, hy },
    mid: { x: mx, y: my },
  };
}

/** Helper to draw a flat-filled + hard cel shadow + uniform ink rounded garment band wrapping the capsule */
export function buildTorsoBandPath(
  ctx: CanvasRenderingContext2D,
  m: CapsuleGeometryMetrics,
  yTop: number,
  yBot: number,
  flareTop: number,
  flareBot: number,
  spineBend: number,
  dipBot = 4.2,
  dipTop = 3.2
): void {
  const steps = 6;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = yTop + (yBot - yTop) * u;
    const flare = flareTop + (flareBot - flareTop) * u;
    const hw = sampleCapsuleHalfWidth(m, y) + flare;
    const cx = spineOffsetAtY(m, y, spineBend);
    if (i === 0) ctx.moveTo(cx + hw, y);
    else ctx.lineTo(cx + hw, y);
  }
  const botCx = spineOffsetAtY(m, yBot, spineBend);
  const botHw = sampleCapsuleHalfWidth(m, yBot) + flareBot;
  ctx.quadraticCurveTo(botCx, yBot + dipBot, botCx - botHw, yBot);
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const y = yTop + (yBot - yTop) * u;
    const flare = flareTop + (flareBot - flareTop) * u;
    const hw = sampleCapsuleHalfWidth(m, y) + flare;
    const cx = spineOffsetAtY(m, y, spineBend);
    ctx.lineTo(cx - hw, y);
  }
  const topCx = spineOffsetAtY(m, yTop, spineBend);
  const topHw = sampleCapsuleHalfWidth(m, yTop) + flareTop;
  ctx.quadraticCurveTo(topCx, yTop + dipTop, topCx + topHw, yTop);
  ctx.closePath();
}

export function traceSeamSpline(
  ctx: CanvasRenderingContext2D,
  spline: QuadraticSeamSpline,
  moveFirst = true
): void {
  if (moveFirst) ctx.moveTo(spline.p0.x, spline.p0.y);
  ctx.quadraticCurveTo(spline.p1.x, spline.p1.y, spline.p2.x, spline.p2.y);
}

/** Builds a body-local upper garment path locked strictly between two shared 3-pt Bézier splines. */
export function buildSeamLockedBandPath(
  ctx: CanvasRenderingContext2D,
  topSpline: QuadraticSeamSpline,
  botSpline: QuadraticSeamSpline,
  padX = 12
): void {
  const leftTopX = topSpline.p0.x - padX;
  const rightTopX = topSpline.p2.x + padX;
  const rightBotX = botSpline.p2.x + padX;
  const leftBotX = botSpline.p0.x - padX;
  ctx.beginPath();
  ctx.moveTo(leftTopX, topSpline.p0.y);
  ctx.quadraticCurveTo(topSpline.p1.x, topSpline.p1.y, rightTopX, topSpline.p2.y);
  ctx.lineTo(rightBotX, botSpline.p2.y);
  ctx.quadraticCurveTo(botSpline.p1.x, botSpline.p1.y, leftBotX, botSpline.p0.y);
  ctx.closePath();
}

export function strokeInk(ctx: CanvasRenderingContext2D, ink: string, sw: number): void {
  ctx.strokeStyle = ink;
  ctx.lineWidth = sw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function strokeDetailMark(
  ctx: CanvasRenderingContext2D,
  ink: string,
  sw: number,
  alpha = INNER_SEAM_ALPHA
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(0.85, sw * INNER_SEAM_WIDTH_RATIO);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a smooth curved Ligne Claire crescent cel shadow inside the active clip region
 * using an isolated Path2D even-odd outer-minus-lit-oval path.
 */
export function drawCurvedCrescentShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  shadowHex: string,
  litShiftX = -rx * 0.28,
  litShiftY = -ry * 0.08
): void {
  if (typeof Path2D === 'undefined') return;
  ctx.save();
  const crescentPath = new Path2D();
  crescentPath.rect(cx - rx * 3.4, cy - ry * 3.4, rx * 6.8, ry * 6.8);
  crescentPath.ellipse(
    cx + litShiftX,
    cy + litShiftY,
    rx * 1.0,
    ry * 1.04,
    -0.05,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = shadowHex;
  ctx.fill(crescentPath, 'evenodd');
  ctx.restore();
}

/** Builds a smooth closed capsule-ribbon polygon along quadratic Bézier sub-curve */
export function buildBezierSleevePath(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  halfW: number
): void {
  const steps = 8;
  const leftPts: { x: number; y: number }[] = [];
  const rightPts: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = evalQuad(sx, sy, cx, cy, hx, hy, t);
    const ang = evalQuadAngle(sx, sy, cx, cy, hx, hy, t);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    leftPts.push({ x: pt.x + nx * halfW, y: pt.y + ny * halfW });
    rightPts.push({ x: pt.x - nx * halfW, y: pt.y - ny * halfW });
  }
  const startAng = evalQuadAngle(sx, sy, cx, cy, hx, hy, 0);
  ctx.beginPath();
  ctx.arc(sx, sy, halfW, startAng + Math.PI * 0.5, startAng + Math.PI * 1.5, false);
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(rightPts[i].x, rightPts[i].y);
  }
  ctx.lineTo(leftPts[steps].x, leftPts[steps].y);
  for (let i = steps - 1; i >= 0; i--) {
    ctx.lineTo(leftPts[i].x, leftPts[i].y);
  }
  ctx.closePath();
}
