/**
 * Hearth & Roast — Capsule Math, Depth Sorting & Bézier Arm Primitives
 */

import {
  BACK_AUTO_DEPTH_ORDER,
  DIRECTION_META,
  FRONT_AUTO_DEPTH_ORDER,
  LAYER_MANIFEST,
} from '../constants';
import type {
  BezierArmGeometry,
  CapsuleLayerId,
  Direction4,
  PropStyleId,
  SolvedCapsuleDepthResult,
} from '../types';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/** Two-handed café props anchored at the midpoint between farHand and nearHand */
export const TWO_HANDED_PROP_STYLES: ReadonlySet<PropStyleId> = new Set([
  'wooden_serving_tray',
  'espresso_pitcher',
]);

/** Maximum stride-coupled tilt for two-handed props (±6°) */
export const TWO_HANDED_PROP_MAX_ROLL_RAD = 6 * DEG_TO_RAD;

/** Pre-turn anticipation squash duration (~120ms) before launching the 90° hop turn */
export const TURN_ANTICIPATION_DURATION_SEC = 0.12;

export function isTwoHandedPropStyle(propStyle?: PropStyleId | null): boolean {
  return Boolean(propStyle && TWO_HANDED_PROP_STYLES.has(propStyle));
}

const QUADRANT_RING: Direction4[] = ['SE', 'SW', 'NW', 'NE'];

/** Returns deterministic turn direction sign (+1 clockwise, -1 counter-clockwise) between 4-way quadrants */
export function computeQuadrantTurnSign(prevDir: Direction4, nextDir: Direction4): 1 | -1 {
  const prevIdx = QUADRANT_RING.indexOf(prevDir);
  const nextIdx = QUADRANT_RING.indexOf(nextDir);
  if (prevIdx === -1 || nextIdx === -1 || prevIdx === nextIdx) return 1;
  const diff = (nextIdx - prevIdx + 4) % 4;
  return diff === 3 ? -1 : 1;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic L01–L16 Auto-Depth or Manual Order solver for NE / NW / SE / SW (with L07a/L07b split).
 */
export function solveCapsuleDepthOrder(
  dir: Direction4,
  userLayerOrder?: CapsuleLayerId[],
  useManualOrderOverride = false,
  options?: { hatEquipped?: boolean; tucked?: boolean; twoHandedProp?: boolean }
): SolvedCapsuleDepthResult {
  const isFront = DIRECTION_META[dir].orientation === 'FRONT_34';
  const tucked = Boolean(options?.tucked);
  const twoHandedProp = Boolean(options?.twoHandedProp);
  const culled = new Set<CapsuleLayerId>();
  if (!isFront) {
    culled.add('L11');
    culled.add('L12');
  }
  if (options?.hatEquipped) {
    culled.add('L13');
  }

  const swapL07Order = (list: CapsuleLayerId[]): CapsuleLayerId[] => {
    const idxA = list.indexOf('L07a');
    const idxB = list.indexOf('L07b');
    if (idxA === -1 || idxB === -1) return list;
    const out = [...list];
    const shouldABeBelow = !tucked;
    if ((shouldABeBelow && idxA > idxB) || (!shouldABeBelow && idxA < idxB)) {
      out[idxA] = 'L07b';
      out[idxB] = 'L07a';
    }
    return out;
  };

  // In rear views (NW/NE), flip two-handed props (L16) behind torso silhouette (L06 & L07b)
  const applyRearTwoHandedFlip = (list: CapsuleLayerId[]): CapsuleLayerId[] => {
    if (isFront || !twoHandedProp) return list;
    const propIdx = list.indexOf('L16');
    if (propIdx === -1) return list;
    const out: CapsuleLayerId[] = list.filter((id) => id !== 'L16');
    const torsoIdx = out.indexOf('L06');
    const upperIdx = out.indexOf('L07b');
    const insertIdx = torsoIdx !== -1 ? torsoIdx : upperIdx !== -1 ? upperIdx : 0;
    out.splice(insertIdx, 0, 'L16');
    return out;
  };

  let ordered: CapsuleLayerId[];
  if (useManualOrderOverride && userLayerOrder && userLayerOrder.length > 0) {
    // Gracefully migrate any legacy 'L07' token saved in old payloads
    const expanded: CapsuleLayerId[] = [];
    for (const rawId of userLayerOrder as string[]) {
      if (rawId === 'L07') {
        expanded.push(tucked ? 'L07b' : 'L07a', tucked ? 'L07a' : 'L07b');
      } else {
        expanded.push(rawId as CapsuleLayerId);
      }
    }
    if (expanded.length === LAYER_MANIFEST.length) {
      ordered = expanded.filter((id) => !culled.has(id));
    } else {
      const base = applyRearTwoHandedFlip(
        swapL07Order(isFront ? FRONT_AUTO_DEPTH_ORDER : BACK_AUTO_DEPTH_ORDER)
      );
      ordered = base.filter((id) => !culled.has(id));
    }
  } else {
    const base = applyRearTwoHandedFlip(
      swapL07Order(isFront ? FRONT_AUTO_DEPTH_ORDER : BACK_AUTO_DEPTH_ORDER)
    );
    ordered = base.filter((id) => !culled.has(id));
  }

  const rankMap = Object.fromEntries(
    LAYER_MANIFEST.map((m) => [m.id, null])
  ) as Record<CapsuleLayerId, number | null>;

  ordered.forEach((id, idx) => {
    rankMap[id] = idx + 1;
  });

  return { ordered, culled, rankMap };
}

/**
 * Computes a single continuous quadratic Bézier arm curve (Shoulder S → Elbow C → Hand H)
 * and exposes the exact t = 0.5 midpoint & tangent angle for Torso Garment short-sleeve breaks.
 */
export function computeBezierArmGeometry(
  sx: number,
  sy: number,
  baseRotation: number,
  armLength: number,
  bendDeg: number,
  bendSign: 1 | -1
): BezierArmGeometry {
  const clampedBend = clamp(bendDeg, -95, 95);
  const absBendRad = Math.abs(clampedBend) * DEG_TO_RAD;
  const chordLen = armLength * (1 - clamp(absBendRad * 0.16, 0, 0.28));
  const dirX = -Math.sin(baseRotation);
  const dirY = Math.cos(baseRotation);
  const perpX = Math.cos(baseRotation);
  const perpY = Math.sin(baseRotation);

  const hx = sx + dirX * chordLen;
  const hy = sy + dirY * chordLen;

  const bendMag = Math.sin(Math.abs(clampedBend) * 0.5 * DEG_TO_RAD) * armLength * 0.78;
  const signedMag = bendMag * (clampedBend >= 0 ? bendSign : -bendSign);
  const cx = sx + dirX * chordLen * 0.5 + perpX * signedMag;
  const cy = sy + dirY * chordLen * 0.5 + perpY * signedMag;

  const mx = 0.25 * sx + 0.5 * cx + 0.25 * hx;
  const my = 0.25 * sy + 0.5 * cy + 0.25 * hy;

  const tangentAngle = Math.atan2(hy - sy, hx - sx);

  return {
    shoulder: { x: sx, y: sy },
    elbow: { x: cx, y: cy },
    hand: { x: hx, y: hy },
    midpoint: { x: mx, y: my },
    tangentAngle,
    bendDeg: clampedBend,
    length: chordLen,
    baseRotation,
  };
}
