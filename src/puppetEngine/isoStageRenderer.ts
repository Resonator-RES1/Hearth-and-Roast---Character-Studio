/**
 * Hearth & Roast — World-Space Isometric Grid, Ruler, Master Root & Ghost Workstation Renderer
 *
 * Draws the dark slate-teal drafting chrome, true isometric floor grid, highlighted
 * 1x1 active tile diamond, floor-level Master Root ring + directional facing arrow,
 * vertical 0.00H -> 1.10H -> 2.50H height ruler, and translucent 1x1 x 1.10H Ghost
 * Workstation wireframe cube — all projected strictly through `worldToScreen()`.
 */

import { DIRECTION_META } from './constants';
import {
  CANONICAL_COUNTER_HEIGHT_H,
  CANONICAL_PUPPET_HEIGHT_H,
  DIRECTION_WORLD_FORWARD,
  getGhostWorkstationBounds,
  getHeightRulerProjection,
  getMasterRootArrowPoints,
  getMasterRootRingPoints,
  getTileDiamondCorners,
  worldToScreen,
  type IsoProjectionContext,
  type IsoStageOverlays,
  type IsoViewportRect,
  type ScreenPoint2D,
} from './isoWorldGrid';
import type { Direction4 } from './types';

function tracePolygon(ctx: CanvasRenderingContext2D, pts: ScreenPoint2D[]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

/** Static dark slate-teal drafting cell backgrounds cached between resizes */
export function createQuadStaticBackdrop(params: {
  cw: number;
  ch: number;
  dpr: number;
  rects: IsoViewportRect[];
}): HTMLCanvasElement {
  const { cw, ch, dpr, rects } = params;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cw * dpr));
  canvas.height = Math.max(1, Math.round(ch * dpr));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return canvas;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0C1819';
  ctx.fillRect(0, 0, cw, ch);

  for (const r of rects) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();

    const grad = ctx.createRadialGradient(
      r.x + r.w * 0.5,
      r.y + r.h * 0.48,
      Math.min(r.w, r.h) * 0.08,
      r.x + r.w * 0.5,
      r.y + r.h * 0.5,
      Math.max(r.w, r.h) * 0.72
    );
    grad.addColorStop(0, '#172A2B');
    grad.addColorStop(0.55, '#112021');
    grad.addColorStop(1, '#0B1617');
    ctx.fillStyle = grad;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  return canvas;
}

/** Draws the translucent wireframe 1x1 x 1.10H Ghost Workstation counter volume */
function drawGhostWorkstation(
  ctx: CanvasRenderingContext2D,
  vp: IsoProjectionContext,
  pass: 'back' | 'front'
): void {
  const ws = getGhostWorkstationBounds(vp.dir, vp, CANONICAL_COUNTER_HEIGHT_H);
  const { base, lipBottom, top } = ws;

  // Rear workstation (NE/NW) renders on the behind-puppet pass; front (SE/SW) renders on front pass
  const shouldDraw = pass === 'back' ? ws.isRearOfCharacter : !ws.isRearOfCharacter;
  if (!shouldDraw) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const isFrontPass = pass === 'front';
  const bodyAlpha = isFrontPass ? 0.085 : 0.075;
  const sideAlphaLeft = isFrontPass ? 0.11 : 0.09;
  const sideAlphaRight = isFrontPass ? 0.065 : 0.055;
  const edgeAlpha = isFrontPass ? 0.78 : 0.62;
  const hiddenAlpha = isFrontPass ? 0.34 : 0.25;

  // Subtle floor footprint fill on the adjacent 1x1 tile
  tracePolygon(ctx, base);
  ctx.fillStyle = 'rgba(82, 179, 166, 0.08)';
  ctx.fill();

  // Translucent front-facing cabinet faces (W-S = left front face, S-E = right front face)
  // Left front face: base[3], base[2], top[2], top[3]
  tracePolygon(ctx, [base[3], base[2], top[2], top[3]]);
  ctx.fillStyle = `rgba(116, 214, 212, ${sideAlphaLeft})`;
  ctx.fill();

  // Right front face: base[2], base[1], top[1], top[2]
  tracePolygon(ctx, [base[2], base[1], top[1], top[2]]);
  ctx.fillStyle = `rgba(82, 179, 166, ${sideAlphaRight})`;
  ctx.fill();

  // Countertop slab rim highlight (lipBottom -> top overhang band)
  tracePolygon(ctx, [lipBottom[3], lipBottom[2], top[2], top[3]]);
  ctx.fillStyle = isFrontPass ? 'rgba(144, 232, 228, 0.17)' : 'rgba(144, 232, 228, 0.13)';
  ctx.fill();
  tracePolygon(ctx, [lipBottom[2], lipBottom[1], top[1], top[2]]);
  ctx.fillStyle = isFrontPass ? 'rgba(110, 214, 210, 0.13)' : 'rgba(110, 214, 210, 0.1)';
  ctx.fill();

  // Countertop horizontal surface
  tracePolygon(ctx, top);
  ctx.fillStyle = `rgba(154, 236, 232, ${bodyAlpha + 0.06})`;
  ctx.fill();

  // Dashed hidden rear edges (N vertex = index 0)
  ctx.setLineDash([4, 3.5]);
  ctx.strokeStyle = `rgba(138, 224, 218, ${hiddenAlpha})`;
  ctx.lineWidth = Math.max(1, 1.05 * Math.min(vp.zoom, 1.25));
  ctx.beginPath();
  // Rear floor edges: W->N, N->E
  ctx.moveTo(base[3].x, base[3].y);
  ctx.lineTo(base[0].x, base[0].y);
  ctx.lineTo(base[1].x, base[1].y);
  // Rear vertical edge: base[0]->top[0]
  ctx.moveTo(base[0].x, base[0].y);
  ctx.lineTo(top[0].x, top[0].y);
  ctx.stroke();

  // Crisp solid wireframe edges
  ctx.setLineDash([]);
  ctx.strokeStyle = `rgba(148, 232, 226, ${edgeAlpha})`;
  ctx.lineWidth = Math.max(1.15, 1.3 * Math.min(vp.zoom, 1.2));
  ctx.beginPath();
  // Front floor edges: W->S->E
  ctx.moveTo(base[3].x, base[3].y);
  ctx.lineTo(base[2].x, base[2].y);
  ctx.lineTo(base[1].x, base[1].y);
  // Front verticals: W, S, E
  ctx.moveTo(base[3].x, base[3].y);
  ctx.lineTo(top[3].x, top[3].y);
  ctx.moveTo(base[2].x, base[2].y);
  ctx.lineTo(top[2].x, top[2].y);
  ctx.moveTo(base[1].x, base[1].y);
  ctx.lineTo(top[1].x, top[1].y);
  ctx.stroke();

  // Countertop slab lip bottom line (front)
  ctx.strokeStyle = `rgba(148, 232, 226, ${edgeAlpha * 0.65})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lipBottom[3].x, lipBottom[3].y);
  ctx.lineTo(lipBottom[2].x, lipBottom[2].y);
  ctx.lineTo(lipBottom[1].x, lipBottom[1].y);
  ctx.stroke();

  // Top rim closed diamond
  tracePolygon(ctx, top);
  ctx.strokeStyle = `rgba(182, 244, 238, ${edgeAlpha + 0.1})`;
  ctx.lineWidth = Math.max(1.25, 1.4 * Math.min(vp.zoom, 1.2));
  ctx.stroke();

  // Compact diegetic dimension tag floating above the counter front corner
  const tagAnchor = worldToScreen(ws.tileX, ws.heightH + 0.08, ws.tileZ, vp);
  const label = '1×1 · 1.10H';
  ctx.font = '600 9.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  const pillX = tagAnchor.x - (tw + 10) * 0.5;
  const pillY = tagAnchor.y - 17;
  ctx.fillStyle = 'rgba(11, 24, 25, 0.88)';
  ctx.strokeStyle = 'rgba(148, 232, 226, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, tw + 10, 15, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B8F0EA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, tagAnchor.x, pillY + 7.5);

  ctx.restore();
}

/** Draws one viewport's behind-puppet world-space elements inside its clip rect */
export function drawIsoGridUnderlayForCell(
  ctx: CanvasRenderingContext2D,
  vp: IsoProjectionContext,
  overlays: IsoStageOverlays,
  isSitting: boolean
): void {
  const { rect } = vp;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  // 1. World-locked infinite isometric floor grid (lines around origin, clipped cleanly to cell)
  if (overlays.isometricGrid) {
    const extent = 8;
    ctx.lineWidth = 1;
    // Minor grid lines (1.0 tile increments)
    ctx.strokeStyle = 'rgba(82, 179, 166, 0.13)';
    ctx.beginPath();
    for (let i = -extent; i <= extent; i++) {
      // Shift by ±0.5 so grid lines trace exact tile boundaries matching the (0,0) tile diamond
      const c = i - 0.5;
      const a1 = worldToScreen(c, 0, -extent - 0.5, vp);
      const a2 = worldToScreen(c, 0, extent + 0.5, vp);
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);

      const b1 = worldToScreen(-extent - 0.5, 0, c, vp);
      const b2 = worldToScreen(extent + 0.5, 0, c, vp);
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
    }
    ctx.stroke();

    // Soft radial fade mask toward outer edges of cell so the grid feels airy & architectural
    const fade = ctx.createRadialGradient(
      vp.originX,
      vp.originY,
      Math.max(24, vp.tileHalfW * 1.1),
      vp.originX,
      vp.originY,
      Math.max(rect.w, rect.h) * 0.62
    );
    fade.addColorStop(0, 'rgba(12, 24, 25, 0)');
    fade.addColorStop(0.75, 'rgba(12, 24, 25, 0.28)');
    fade.addColorStop(1, 'rgba(12, 24, 25, 0.78)');
    ctx.fillStyle = fade;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // Subtle ground axes running through (0, 0, 0)
    const ax1 = worldToScreen(-3.5, 0, 0, vp);
    const ax2 = worldToScreen(3.5, 0, 0, vp);
    const az1 = worldToScreen(0, 0, -3.5, vp);
    const az2 = worldToScreen(0, 0, 3.5, vp);
    ctx.strokeStyle = 'rgba(116, 212, 200, 0.16)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(ax1.x, ax1.y);
    ctx.lineTo(ax2.x, ax2.y);
    ctx.moveTo(az1.x, az1.y);
    ctx.lineTo(az2.x, az2.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 2. Highlighted 1x1 active tile footprint centered at (0, 0, 0)
  if (overlays.tileFootprint) {
    const corners = getTileDiamondCorners(0, 0, vp, 0);
    tracePolygon(ctx, corners);
    ctx.fillStyle = 'rgba(82, 179, 166, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(104, 216, 202, 0.68)';
    ctx.lineWidth = Math.max(1.25, 1.4 * Math.min(vp.zoom, 1.25));
    ctx.stroke();

    // Small crisp anchor dots on the 4 diamond corners
    ctx.fillStyle = '#7CE2D4';
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(1.8, 2.2 * Math.min(vp.zoom, 1.2)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Floor-level Master Root ring at (0, 0, 0) + directional facing pointer
  if (overlays.masterRootRing) {
    const meta = DIRECTION_META[vp.dir];
    const outerPts = getMasterRootRingPoints(vp, 0.39, 40);
    const innerPts = getMasterRootRingPoints(vp, 0.27, 32);

    // Subtle soft pool inside the ring
    tracePolygon(ctx, outerPts);
    ctx.fillStyle = 'rgba(82, 179, 166, 0.09)';
    ctx.fill();

    // Crisp outer ring
    ctx.strokeStyle = 'rgba(104, 222, 208, 0.72)';
    ctx.lineWidth = Math.max(1.3, 1.55 * Math.min(vp.zoom, 1.2));
    ctx.stroke();

    // Inner dashed compass ring
    tracePolygon(ctx, innerPts);
    ctx.setLineDash([3, 3.5]);
    ctx.strokeStyle = 'rgba(130, 224, 214, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Exact origin center dot (0,0,0)
    const origin = worldToScreen(0, 0, 0, vp);
    ctx.fillStyle = '#8AE8DC';
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Directional facing pointer aligned strictly to the quadrant's world heading
    const arrow = getMasterRootArrowPoints(vp.dir, vp);
    ctx.strokeStyle = meta.accentHex;
    ctx.lineWidth = Math.max(1.8, 2.2 * Math.min(vp.zoom, 1.15));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(arrow.start.x, arrow.start.y);
    ctx.lineTo(arrow.tip.x, arrow.tip.y);
    ctx.stroke();

    ctx.fillStyle = meta.accentHex;
    ctx.beginPath();
    ctx.moveTo(arrow.tip.x, arrow.tip.y);
    ctx.lineTo(arrow.wingL.x, arrow.wingL.y);
    ctx.lineTo(arrow.wingR.x, arrow.wingR.y);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Bean-ergonomic curved nest pouf cradle directly beneath puppet in Sit & Sip
  if (isSitting) {
    const s = vp.puppetScale;
    const rx = 28 * s;
    const ry = 11.5 * s;
    const cy = vp.originY - 3 * s;

    // Grounded curved oak cradle collar
    ctx.fillStyle = 'rgba(138, 95, 62, 0.28)';
    ctx.strokeStyle = 'rgba(227, 178, 97, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(vp.originX, cy + 2 * s, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Plump cupped terracotta mochi bean-pouf rim
    ctx.fillStyle = 'rgba(200, 90, 58, 0.24)';
    ctx.strokeStyle = 'rgba(235, 146, 114, 0.56)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(vp.originX, cy - 3.5 * s, rx * 0.86, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle cupped inner nest ring where the rounded bean hem settles
    ctx.strokeStyle = 'rgba(247, 241, 229, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(vp.originX, cy - 4 * s, rx * 0.52, ry * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 5. Rear-view Ghost Workstation (NE, NW) sits behind the puppet so the puppet occludes it
  if (overlays.ghostWorkstation) {
    drawGhostWorkstation(ctx, vp, 'back');
  }

  // 6. Height Ruler vertical rail & dashed projection guides behind puppet
  if (overlays.heightRuler) {
    const ruler = getHeightRulerProjection(vp.dir, vp);
    const isLeft = ruler.side === 'left';
    const tickDir = isLeft ? 1 : -1;

    // Dashed horizontal projection lines tying 0.00H, 1.10H, 2.50H to puppet center
    ctx.save();
    ctx.setLineDash([3.5, 4]);
    ctx.lineWidth = 1;

    ctx.strokeStyle = 'rgba(130, 224, 214, 0.26)';
    ctx.beginPath();
    ctx.moveTo(ruler.floorAxisPt.x, ruler.floorAxisPt.y);
    ctx.lineTo(ruler.basePt.x, ruler.basePt.y);
    ctx.stroke();

    ctx.strokeStyle = overlays.ghostWorkstation
      ? 'rgba(232, 136, 103, 0.48)'
      : 'rgba(227, 178, 97, 0.34)';
    ctx.beginPath();
    ctx.moveTo(ruler.counterAxisPt.x, ruler.counterAxisPt.y);
    ctx.lineTo(ruler.counterPt.x, ruler.counterPt.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 224, 214, 0.36)';
    ctx.beginPath();
    ctx.moveTo(ruler.crownAxisPt.x, ruler.crownAxisPt.y);
    ctx.lineTo(ruler.crownPt.x, ruler.crownPt.y);
    ctx.stroke();
    ctx.restore();

    // Main vertical ruler rail
    ctx.strokeStyle = 'rgba(124, 216, 206, 0.62)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(ruler.basePt.x, ruler.basePt.y);
    ctx.lineTo(ruler.crownPt.x, ruler.crownPt.y);
    ctx.stroke();

    // Tick marks (minor every 0.25H, major at 0.00H / 1.10H / 2.50H)
    for (const tick of ruler.ticks) {
      const len = tick.isMajor ? 8 : 4.2;
      ctx.strokeStyle =
        tick.h === CANONICAL_COUNTER_HEIGHT_H
          ? '#E88867'
          : tick.isMajor
            ? '#8AE0D4'
            : 'rgba(124, 216, 206, 0.42)';
      ctx.lineWidth = tick.isMajor ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(tick.pt.x - tickDir * (tick.isMajor ? 2 : 0), tick.pt.y);
      ctx.lineTo(tick.pt.x + tickDir * len, tick.pt.y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Draws one viewport's foreground elements (front Ghost Workstation, ruler labels, cell chrome) */
export function drawIsoOverlayForCell(
  ctx: CanvasRenderingContext2D,
  vp: IsoProjectionContext,
  overlays: IsoStageOverlays,
  options: {
    isQuadView: boolean;
    isLinked: boolean;
    isHovered: boolean;
    capsuleHeightH: number;
  }
): void {
  const { rect } = vp;
  const meta = DIRECTION_META[vp.dir];
  const fwd = DIRECTION_WORLD_FORWARD[vp.dir];

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  // 1. Front-view Ghost Workstation (SE, SW) overlaps in front of the character cleanly
  if (overlays.ghostWorkstation) {
    drawGhostWorkstation(ctx, vp, 'front');
  }

  // 2. Crisp monospace height ruler labels (never covered by puppet body)
  if (overlays.heightRuler) {
    const ruler = getHeightRulerProjection(vp.dir, vp);
    const isLeft = ruler.side === 'left';
    const labelOffsetX = isLeft ? -6 : 6;
    const align: CanvasTextAlign = isLeft ? 'right' : 'left';
    const fontSize = vp.rect.w < 360 ? 8.5 : 9.5;

    ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const drawLabel = (text: string, pt: ScreenPoint2D, color: string) => {
      const lx = pt.x + labelOffsetX;
      // Clamp horizontally inside cell padding so labels never clip during mild pans
      const minX = rect.x + 8;
      const maxX = rect.x + rect.w - 8;
      const tw = ctx.measureText(text).width;
      const safeX = isLeft
        ? Math.max(minX + tw, Math.min(maxX, lx))
        : Math.max(minX, Math.min(maxX - tw, lx));
      const safeY = Math.max(rect.y + 30, Math.min(rect.y + rect.h - 10, pt.y));

      // Subtle dark backing pill for effortless readability over grid lines
      ctx.fillStyle = 'rgba(11, 22, 23, 0.78)';
      const bgX = isLeft ? safeX - tw - 4 : safeX - 4;
      ctx.fillRect(bgX, safeY - 7, tw + 8, 14);
      ctx.fillStyle = color;
      ctx.fillText(text, safeX, safeY);
    };

    const crownText = options.isQuadView ? '2.50H' : 'CROWN · 2.50H';
    const counterText = options.isQuadView ? '1.10H' : 'COUNTER · 1.10H';
    const floorText = options.isQuadView ? '0.00H' : 'FLOOR · 0.00H';

    drawLabel(crownText, ruler.crownPt, '#A6E8DE');
    drawLabel(
      counterText,
      ruler.counterPt,
      overlays.ghostWorkstation ? '#F5A689' : '#EBC37E'
    );
    drawLabel(floorText, ruler.basePt, 'rgba(247, 241, 229, 0.72)');

    // Optional live height comparison tag if archetype differs from canonical 2.50H
    if (Math.abs(options.capsuleHeightH - CANONICAL_PUPPET_HEIGHT_H) > 0.05) {
      const actualPt = worldToScreen(
        isLeft ? -0.92 : 0.92,
        options.capsuleHeightH,
        isLeft ? 0.92 : -0.92,
        vp
      );
      ctx.strokeStyle = '#D4603A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(actualPt.x - 5, actualPt.y);
      ctx.lineTo(actualPt.x + 5, actualPt.y);
      ctx.stroke();
    }
  }

  // 3. Subtle cell title chrome (01 · NE — Rear-Right (Facing Away))
  const padX = 12;
  const padY = 10;
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  const codeText = meta.code;
  const codeW = ctx.measureText(codeText).width;
  const pillH = 21;

  // Pill backing
  ctx.fillStyle = 'rgba(10, 20, 21, 0.84)';
  ctx.strokeStyle = fwd.isRearView ? 'rgba(82, 179, 166, 0.35)' : 'rgba(212, 96, 58, 0.42)';
  ctx.lineWidth = 1;
  const subText = rect.w >= 340 ? ` — ${meta.subtitle}` : ` · ${fwd.isRearView ? 'Rear' : 'Front'}`;
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  const subW = ctx.measureText(subText).width;
  const totalW = Math.min(rect.w - 24, codeW + subW + 18);

  ctx.beginPath();
  ctx.roundRect(rect.x + padX, rect.y + padY, totalW, pillH, 5);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.fillStyle = fwd.isRearView ? '#7CE2D4' : '#F5B097';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(codeText, rect.x + padX + 8, rect.y + padY + pillH * 0.5 + 0.5);

  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(247, 241, 229, 0.65)';
  ctx.fillText(subText, rect.x + padX + 8 + codeW, rect.y + padY + pillH * 0.5 + 0.5);

  // Subtle unlinked per-cell zoom readout in top-right of each quadrant when cameras are unlocked
  if (options.isQuadView && !options.isLinked) {
    const zText = `${Math.round(vp.zoom * 100)}%`;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    const zw = ctx.measureText(zText).width;
    const zx = rect.x + rect.w - zw - 20;
    ctx.fillStyle = 'rgba(10, 20, 21, 0.8)';
    ctx.strokeStyle = options.isHovered
      ? 'rgba(212, 96, 58, 0.7)'
      : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(zx, rect.y + padY, zw + 10, 19, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = options.isHovered ? '#F5B097' : 'rgba(247, 241, 229, 0.65)';
    ctx.textAlign = 'center';
    ctx.fillText(zText, zx + (zw + 10) * 0.5, rect.y + padY + 9.5);
  }

  // Crisp 2x2 divider frame border
  if (options.isQuadView) {
    ctx.strokeStyle =
      !options.isLinked && options.isHovered
        ? 'rgba(212, 96, 58, 0.55)'
        : 'rgba(82, 179, 166, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

    // Subtle corner drafting bracket ticks
    const bLen = 8;
    ctx.strokeStyle = 'rgba(124, 216, 206, 0.35)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(rect.x + 1, rect.y + bLen);
    ctx.lineTo(rect.x + 1, rect.y + 1);
    ctx.lineTo(rect.x + bLen, rect.y + 1);
    ctx.moveTo(rect.x + rect.w - bLen, rect.y + 1);
    ctx.lineTo(rect.x + rect.w - 1, rect.y + 1);
    ctx.lineTo(rect.x + rect.w - 1, rect.y + bLen);
    ctx.moveTo(rect.x + 1, rect.y + rect.h - bLen);
    ctx.lineTo(rect.x + 1, rect.y + rect.h - 1);
    ctx.lineTo(rect.x + bLen, rect.y + rect.h - 1);
    ctx.moveTo(rect.x + rect.w - bLen, rect.y + rect.h - 1);
    ctx.lineTo(rect.x + rect.w - 1, rect.y + rect.h - 1);
    ctx.lineTo(rect.x + rect.w - 1, rect.y + rect.h - bLen);
    ctx.stroke();
  }

  ctx.restore();
}
