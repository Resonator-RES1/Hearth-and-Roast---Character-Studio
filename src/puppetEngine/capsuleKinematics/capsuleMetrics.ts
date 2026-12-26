/**
 * Hearth & Roast — Parametric Capsule Geometry Metrics, Flares & Anchors
 */

import { clamp } from './mathAndDepth';
import type {
  BodyAnchorPoint,
  BottomStyleId,
  CapsuleProportionsConfig,
  CapsuleWardrobeAnchors,
  GarmentStyleId,
} from '../types';

export interface CapsuleGeometryMetrics {
  /** Total height of the capsule bean body above its bottom curve */
  bodyHeight: number;
  /** Local Y of crown apex relative to Body COM */
  crownLocalY: number;
  /** Local Y of bottom belly relative to Body COM */
  bottomLocalY: number;
  /** Local Y of face center relative to Body COM */
  faceLocalY: number;
  /** Local Y of chest crossbar relative to Body COM */
  chestLocalY: number;
  /** Half-width at upper dome */
  topHalfW: number;
  /** Half-width at plush cheeks */
  cheekHalfW: number;
  /** Half-width at mid torso */
  midHalfW: number;
  /** Half-width at lower base */
  baseHalfW: number;
  /** Shoulder crossbar half-span */
  shoulderHalfW: number;
  /** Nub arm length */
  armLength: number;
  /** Body COM resting Y above floor datum (negative = up) */
  restComY: number;
}

/** Shared parametric geometry metrics for seamless 1.25H–1.35H teardrop capsule */
export function computeCapsuleMetrics(p: CapsuleProportionsConfig): CapsuleGeometryMetrics {
  const heightNorm = p.capsuleHeight / 1.3;
  const bodyHeight = 114 * heightNorm;
  const crownLocalY = -bodyHeight * 0.54;
  const bottomLocalY = bodyHeight * 0.46;
  const faceLocalY = crownLocalY + bodyHeight * 0.34 + p.neckSink * 1.1;
  const chestLocalY = crownLocalY + bodyHeight * 0.56 + p.neckSink * 0.55;

  const headFactor = 0.62 + 0.38 * p.headScale;
  const topHalfW = 34 * p.capsuleWidth * headFactor;
  const cheekHalfW = (38.5 + p.cheekPlushness * 4.8) * p.capsuleWidth * (0.72 + 0.28 * p.headScale);
  const midHalfW = (41.5 + p.neckSink * 0.65) * p.capsuleWidth;
  const baseHalfW = 44.5 * p.capsuleWidth;
  const shoulderHalfW = midHalfW * 0.9;
  const armLength = 34 * p.nubArmLength;
  const footClearance = 10 * p.stubFeetScale;
  const restComY = -(footClearance + bottomLocalY);

  return {
    bodyHeight,
    crownLocalY,
    bottomLocalY,
    faceLocalY,
    chestLocalY,
    topHalfW,
    cheekHalfW,
    midHalfW,
    baseHalfW,
    shoulderHalfW,
    armLength,
    restComY,
  };
}

/** Exact half-width contour of the seamless mochi-bean capsule at local Y */
export function sampleCapsuleHalfWidth(m: CapsuleGeometryMetrics, y: number): number {
  const topY = m.crownLocalY;
  const botY = m.bottomLocalY;
  const h = Math.max(1, botY - topY);
  const t = clamp((y - topY) / h, 0, 1);

  if (t < 0.36) {
    const u = t / 0.36;
    const dome = Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)));
    const blended = dome * 0.72 + Math.pow(u, 0.55) * 0.28;
    return m.cheekHalfW * blended;
  }
  if (t < 0.64) {
    const u = (t - 0.36) / 0.28;
    const s = u * u * (3 - 2 * u);
    return m.cheekHalfW + (m.midHalfW - m.cheekHalfW) * s;
  }
  if (t < 0.88) {
    const u = (t - 0.64) / 0.24;
    const s = u * u * (3 - 2 * u);
    return m.midHalfW + (m.baseHalfW * 0.99 - m.midHalfW) * s;
  }
  const u = (t - 0.88) / 0.12;
  return m.baseHalfW * 0.99 * Math.sqrt(Math.max(0, 1 - u * u * 0.92));
}

/** Single-source-of-truth radial worn-volume flares for each L07 Torso Garment */
export function getGarmentLayerFlares(style: GarmentStyleId): { top: number; bot: number } {
  switch (style) {
    case 'chore_jacket':
      return { top: 4.2, bot: 4.8 };
    case 'open_cardigan':
      return { top: 3.8, bot: 4.4 };
    case 'knit_sweater':
      return { top: 3.4, bot: 5.2 };
    case 'cafe_shirt':
      return { top: 3.0, bot: 4.0 };
    case 'none':
    default:
      return { top: 0, bot: 0 };
  }
}

/** Single-source-of-truth radial flares & hem length ratio for each lower-body piece */
export function getBottomLayerSpec(style: BottomStyleId): {
  topFlare: number;
  botFlare: number;
  hemOffsetFrac: number;
  isSkirt: boolean;
} {
  switch (style) {
    case 'straight_chinos':
      return { topFlare: 2.2, botFlare: 1.8, hemOffsetFrac: 0.048, isSkirt: false };
    case 'rolled_denim':
      return { topFlare: 2.6, botFlare: 2.4, hemOffsetFrac: 0.052, isSkirt: false };
    case 'pleated_skirt':
      return { topFlare: 2.6, botFlare: 7.4, hemOffsetFrac: 0.042, isSkirt: true };
    case 'aline_mini_skirt':
      return { topFlare: 2.4, botFlare: 5.8, hemOffsetFrac: 0.014, isSkirt: true };
    case 'cuffed_shorts':
      return { topFlare: 2.4, botFlare: 3.0, hemOffsetFrac: -0.008, isSkirt: false };
    case 'wide_culottes':
      return { topFlare: 2.8, botFlare: 6.2, hemOffsetFrac: 0.032, isSkirt: false };
    case 'cozy_joggers':
      return { topFlare: 2.8, botFlare: 1.6, hemOffsetFrac: 0.05, isSkirt: false };
    case 'corduroy_trousers':
      return { topFlare: 2.5, botFlare: 2.2, hemOffsetFrac: 0.05, isSkirt: false };
    case 'overalls_skirt':
      return { topFlare: 2.8, botFlare: 7.8, hemOffsetFrac: 0.038, isSkirt: true };
    case 'none':
    default:
      return { topFlare: 0, botFlare: 0, hemOffsetFrac: 0, isSkirt: false };
  }
}

/**
 * Canonical body-local anchor points (origin = Body COM 0,0) derived purely from capsule geometry.
 */
export function computeCapsuleAnchors(
  m: CapsuleGeometryMetrics,
  p: CapsuleProportionsConfig,
  spineBend = 0,
  chestPuff = 0,
  isFront = true
): CapsuleWardrobeAnchors {
  const h = Math.max(1, m.bodyHeight);
  const heightScale = p.capsuleHeight / 1.3;
  const widthScale = p.capsuleWidth;
  const headScale = p.headScale;
  const dirSign = isFront ? 1 : -1;

  const spineAt = (y: number) => {
    const u = clamp((m.bottomLocalY - y) / h, 0, 1);
    return spineBend * 13.5 * u * u;
  };
  const puffFactorAt = (y: number) => {
    const u = clamp((m.bottomLocalY - y) / h, 0, 1);
    return 1 + chestPuff * 0.055 * Math.sin(u * Math.PI);
  };
  const makeAnchor = (y: number, yawBias = 0): BodyAnchorPoint => ({
    x: spineAt(y) + yawBias,
    y,
    halfW: sampleCapsuleHalfWidth(m, y) * puffFactorAt(y),
  });

  const crownTopY = m.crownLocalY;
  const hatRimY = crownTopY + h * 0.145;
  const browLineY = m.faceLocalY - h * 0.098;
  const faceCenterY = m.faceLocalY;
  const napeLineY = Math.min(m.chestLocalY - h * 0.135, faceCenterY + h * 0.175);
  const neckCollarY = m.chestLocalY - h * 0.105;
  const shoulderLineY = m.chestLocalY - h * 0.055;
  const chestCenterY = m.chestLocalY + h * 0.025;
  const waistLineY = m.chestLocalY + h * 0.11;
  const hipLineY = m.bottomLocalY - h * 0.19;
  const garmentHemY = m.bottomLocalY - h * 0.082;
  const apronHemY = m.bottomLocalY - h * 0.054;
  const bellyBottomY = m.bottomLocalY;

  const faceHalfW = sampleCapsuleHalfWidth(m, faceCenterY) * puffFactorAt(faceCenterY);
  const torsoRefHalfW = sampleCapsuleHalfWidth(m, chestCenterY) * puffFactorAt(chestCenterY);
  const faceYawOffsetX = dirSign * faceHalfW * (isFront ? 0.185 : 0.135);
  const torsoYawOffsetX = dirSign * torsoRefHalfW * (isFront ? 0.19 : 0.145);

  const armDiam = 15.0 * clamp(Math.pow(widthScale, 0.35), 0.9, 1.12);

  return {
    crownTop: { x: spineAt(crownTopY), y: crownTopY, halfW: m.topHalfW },
    hatRim: makeAnchor(hatRimY, 0),
    browLine: makeAnchor(browLineY, faceYawOffsetX * 0.8),
    faceCenter: makeAnchor(faceCenterY, faceYawOffsetX),
    napeLine: makeAnchor(napeLineY, 0),
    neckCollar: makeAnchor(neckCollarY, torsoYawOffsetX * 0.72),
    shoulderLine: makeAnchor(shoulderLineY, torsoYawOffsetX * 0.35),
    chestCenter: makeAnchor(chestCenterY, torsoYawOffsetX),
    waistLine: makeAnchor(waistLineY, torsoYawOffsetX * 0.9),
    hipLine: makeAnchor(hipLineY, torsoYawOffsetX * 0.75),
    garmentHem: makeAnchor(garmentHemY, torsoYawOffsetX * 0.65),
    apronHem: makeAnchor(apronHemY, torsoYawOffsetX * 0.7),
    bellyBottom: { x: 0, y: bellyBottomY, halfW: m.baseHalfW },
    widthScale,
    heightScale,
    headScale,
    headWidth: faceHalfW * 2,
    headHeight: Math.max(12, napeLineY - crownTopY),
    faceYawOffsetX,
    torsoYawOffsetX,
    armDiam,
  };
}

/** Builds a clean seamless SVG path string (centered around Body COM = 0,0) with organic spine C-curve & chest puff */
export function buildCapsuleSvgPath(
  m: CapsuleGeometryMetrics,
  spineBend = 0,
  chestPuff = 0
): string {
  const topY = m.crownLocalY;
  const botY = m.bottomLocalY;
  const h = m.bodyHeight;
  const cheekY = topY + h * 0.36;
  const midY = topY + h * 0.64;
  const rTop = m.topHalfW;
  const rCheek = m.cheekHalfW * (1 + chestPuff * 0.045);
  const rMid = m.midHalfW * (1 + chestPuff * 0.075);
  const rBase = m.baseHalfW;

  const shiftAt = (y: number) => {
    const u = clamp((botY - y) / Math.max(1, h), 0, 1);
    return spineBend * 13.5 * u * u;
  };
  const sTop = shiftAt(topY);
  const sUpper = shiftAt(topY + h * 0.13);
  const sCheek = shiftAt(cheekY);
  const sMid = shiftAt(topY + h * 0.5);
  const sLow = shiftAt(midY + h * 0.14);
  const sBase = shiftAt(botY - h * 0.12);

  const f = (n: number) => n.toFixed(2);
  return [
    `M ${f(sTop)} ${f(topY)}`,
    `C ${f(sTop + rTop * 0.68)} ${f(topY)} ${f(sUpper + rCheek * 0.96)} ${f(topY + h * 0.13)} ${f(sCheek + rCheek)} ${f(cheekY)}`,
    `C ${f(sMid + Math.max(rCheek, rMid) * 1.03)} ${f(topY + h * 0.50)} ${f(sLow + rBase * 1.04)} ${f(midY + h * 0.14)} ${f(sBase + rBase * 0.92)} ${f(botY - h * 0.12)}`,
    `C ${f(rBase * 0.78)} ${f(botY + 1.5)} ${f(rBase * 0.36)} ${f(botY + 3.2)} 0 ${f(botY + 3.2)}`,
    `C ${f(-rBase * 0.36)} ${f(botY + 3.2)} ${f(-rBase * 0.78)} ${f(botY + 1.5)} ${f(sBase - rBase * 0.92)} ${f(botY - h * 0.12)}`,
    `C ${f(sLow - rBase * 1.04)} ${f(midY + h * 0.14)} ${f(sMid - Math.max(rCheek, rMid) * 1.03)} ${f(topY + h * 0.50)} ${f(sCheek - rCheek)} ${f(cheekY)}`,
    `C ${f(sUpper - rCheek * 0.96)} ${f(topY + h * 0.13)} ${f(sTop - rTop * 0.68)} ${f(topY)} ${f(sTop)} ${f(topY)}`,
    'Z',
  ].join(' ');
}
