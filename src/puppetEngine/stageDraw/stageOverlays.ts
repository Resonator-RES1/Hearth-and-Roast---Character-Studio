import { clamp } from '../capsuleEngine';
import { DIRECTION_META } from '../constants';
import type {
  ActiveViewFilter,
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleNodeId,
  CapsuleRigPreset,
  LookTargetOffset,
} from '../types';
import type { StageViewSlot } from './stageTypes';

/** Static blueprint studio backdrop + isometric ground ellipses (fallback for non-quad mode) */
export function createStageStaticBackdrop(params: {
  cw: number;
  ch: number;
  dpr: number;
  isGrid2x2: boolean;
  isSitting: boolean;
  activeView: ActiveViewFilter;
  views: StageViewSlot[];
  floorY: number;
  crownY: number;
  seatY: number;
  capsuleHeightLabel: string;
}): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(params.cw * params.dpr));
  canvas.height = Math.max(1, Math.round(params.ch * params.dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const { cw, ch, dpr } = params;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0D1517';
  ctx.fillRect(0, 0, cw, ch);

  // Subtle drafting dot grid
  ctx.fillStyle = 'rgba(82, 179, 166, 0.08)';
  for (let y = 16; y < ch; y += 28) {
    for (let x = 16; x < cw; x += 28) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Horizon floor line
  ctx.strokeStyle = 'rgba(82, 179, 166, 0.2)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(24, params.floorY);
  ctx.lineTo(cw - 24, params.floorY);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const v of params.views) {
    ctx.save();
    ctx.fillStyle = 'rgba(242, 230, 213, 0.55)';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(DIRECTION_META[v.dir].code, v.cx, v.floorY + 34);
    ctx.restore();
  }
  return canvas;
}

/** Draws the interactive skeleton rig overlay including soft-bend Bézier elbow handles & t=0.5 midpoint ticks */
export function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  frame: CapsuleEvaluatedFrame,
  hoveredNodeKey: string | null,
  activeDragKey: string | null
): void {
  const { nodes, nearArmCurve, farArmCurve } = frame;
  ctx.save();
  ctx.lineCap = 'round';

  // Spine line
  ctx.strokeStyle = 'rgba(82, 179, 166, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(nodes.root.x, nodes.root.y);
  ctx.lineTo(nodes.bodyCom.x, nodes.bodyCom.y);
  ctx.lineTo(nodes.chestCrossbar.x, nodes.chestCrossbar.y);
  ctx.lineTo(nodes.headFace.x, nodes.headFace.y);
  ctx.lineTo(nodes.crownAnchor.x, nodes.crownAnchor.y);
  ctx.stroke();

  // Soft-bend quadratic Bézier arm curves (Shoulder → Elbow control → Hand) + t=0.5 sleeve-break tick
  const drawCurveDebug = (c: typeof nearArmCurve, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.moveTo(c.shoulder.x, c.shoulder.y);
    ctx.lineTo(c.elbow.x, c.elbow.y);
    ctx.lineTo(c.hand.x, c.hand.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#7DD4C8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(c.shoulder.x, c.shoulder.y);
    ctx.quadraticCurveTo(c.elbow.x, c.elbow.y, c.hand.x, c.hand.y);
    ctx.stroke();

    // t = 0.5 sleeve break diamond
    ctx.fillStyle = '#E3B261';
    ctx.beginPath();
    ctx.arc(c.midpoint.x, c.midpoint.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCurveDebug(farArmCurve, 'rgba(227, 178, 97, 0.45)');
  drawCurveDebug(nearArmCurve, 'rgba(227, 178, 97, 0.85)');

  // Two-handed prop midpoint anchor bridge (farHand -- L16 -- nearHand)
  if (frame.isTwoHandedProp) {
    const p = frame.layers.L16;
    ctx.strokeStyle = 'rgba(232, 136, 103, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2.5]);
    ctx.beginPath();
    ctx.moveTo(nodes.farHand.x, nodes.farHand.y);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(nodes.nearHand.x, nodes.nearHand.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = '#E88867';
    ctx.strokeStyle = '#F7F1E5';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
    ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
    ctx.restore();
  }

  // Node handles
  const nodeEntries: [CapsuleNodeId, typeof nodes.root][] = Object.entries(nodes) as [
    CapsuleNodeId,
    typeof nodes.root,
  ][];
  for (const [id, n] of nodeEntries) {
    const key = `${frame.direction}:${id}`;
    const active = activeDragKey === key || hoveredNodeKey === key;
    const isElbow = id === 'farElbow' || id === 'nearElbow';
    ctx.beginPath();
    ctx.arc(n.x, n.y, active ? 5.2 : isElbow ? 3.2 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#D4603A' : isElbow ? '#E3B261' : '#0E1617';
    ctx.fill();
    ctx.strokeStyle = active ? '#F7F1E5' : '#52B3A6';
    ctx.lineWidth = active ? 1.8 : 1.3;
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a subtle diegetic look-at target reticle in local puppet space when simulated look-at is active */
export function drawLookTargetReticle(
  ctx: CanvasRenderingContext2D,
  frame: CapsuleEvaluatedFrame,
  lookTargetOffset: LookTargetOffset
): void {
  const head = frame.nodes.headFace;
  const tx = head.x + clamp(lookTargetOffset.x, -1, 1) * 62;
  const ty = head.y + clamp(lookTargetOffset.y, -1, 1) * 44;

  ctx.save();
  ctx.strokeStyle = 'rgba(108, 199, 187, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(head.x + frame.faceParallaxX, head.y + frame.faceParallaxY);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = '#6CC7BB';
  ctx.fillStyle = 'rgba(108, 199, 187, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(tx - 9.5, ty);
  ctx.lineTo(tx - 4.5, ty);
  ctx.moveTo(tx + 4.5, ty);
  ctx.lineTo(tx + 9.5, ty);
  ctx.moveTo(tx, ty - 9.5);
  ctx.lineTo(tx, ty - 4.5);
  ctx.moveTo(tx, ty + 4.5);
  ctx.lineTo(tx, ty + 9.5);
  ctx.stroke();

  ctx.fillStyle = '#F7F1E5';
  ctx.beginPath();
  ctx.arc(tx, ty, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawFloorShadowPass(
  ctx: CanvasRenderingContext2D,
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  hiddenLayers: Set<CapsuleLayerId>,
  soloLayers: Set<CapsuleLayerId>,
  layerOpacity: Record<CapsuleLayerId, number>,
  originX: number,
  originY: number,
  scale: number,
  mirror: 1 | -1,
  dpr: number
): void {
  const isVisible = soloLayers.size > 0 ? soloLayers.has('L01') : !hiddenLayers.has('L01');
  if (!isVisible || !frame.drawOrder.includes('L01')) return;
  const op = layerOpacity.L01 ?? 1;
  if (op <= 0.01) return;

  const s = frame.shadowScale;
  ctx.save();
  ctx.setTransform(
    scale * mirror * dpr,
    0,
    0,
    scale * dpr,
    originX * dpr,
    originY * dpr
  );
  if (op < 0.999) ctx.globalAlpha *= op;
  ctx.beginPath();
  ctx.ellipse(0, 2, 34 * preset.proportions.capsuleWidth * s, 10.2 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12, 18, 20, 0.34)';
  ctx.fill();
  ctx.restore();
}
