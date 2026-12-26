import {
  CANONICAL_WALL_HALF_T,
  CANONICAL_WALL_THICKNESS,
  classifyVertexCorner,
} from '../boundarySolver';

export { CANONICAL_WALL_THICKNESS, CANONICAL_WALL_HALF_T, classifyVertexCorner };

/**
 * Single uniform canonical wall thickness (0.45T / ±0.225T) shared across outer perimeter walls,
 * shared interior partitions, WALL_CELL prop anchors, 0.5T wall sub-grid overlays, and station plinths.
 */
export const WALL_THICKNESS = CANONICAL_WALL_THICKNESS;
export const HALF_WALL_THICKNESS = CANONICAL_WALL_HALF_T;

/**
 * Exact canonical structural metrics for the unified Z0–Z5 Room Composite Backbone (2-tier gauge system).
 */
export const COMPOSITE_METRICS = {
  plinthHeight: 0.55,
  plinthOverhangExtra: 0.08,
  /** Flush exterior cut-stone perimeter walkway apron width (#2) */
  exteriorApronWidth: 0.55,
  /** Single canonical wall thickness (Inner === Outer = 0.45T) */
  wallThickness: CANONICAL_WALL_THICKNESS,
  /** Internal dividing walls match outer perimeter thickness strictly (0.45T) */
  dividerWallThickness: CANONICAL_WALL_THICKNESS,
  wallHeightFull: 4.0,
  wallHeightCutaway: 1.2,
  /** Height of open timber balustrades / patio railings (keeps full floor sightlines open) */
  openRailingHeight: 0.85,
  /** Grounded 0.35T cut-stone base curb height for enclosed glasshouse curtain walls */
  glassCurbHeight: 0.35,
  cutawayRampLength: 1.5,
  /** Unified flat lower dado band datum (0.00T–1.00T) */
  dadoBandHeight: 1.0,
  exteriorDadoHeight: 1.0,
  interiorBaseboardHeight: 1.0,
  /** Flush dado face relief (+0.018T -> ±0.243T, seating flush against 0.25T counters/toe-kicks) */
  dadoFaceRelief: 0.018,
  /** Primary masonry corner & T-/X-junction pier width (0.62T -> ±0.310T) */
  pierSize: 0.62,
  pierHalfSize: 0.31,
  /** Stepped pier footing base & eave capital width (0.68T -> ±0.340T) */
  pierStepSize: 0.68,
  pierStepHalfSize: 0.34,
  /** Stepped pier footing reveal height (0.00T–0.28T) */
  pierBaseHeight: 0.28,
  /** Continuous wall coping & eave header beam width (0.54T -> ±0.270T) × height (0.45T: 3.55T–4.00T) */
  eaveHeaderWidth: 0.54,
  eaveHeaderHalfWidth: 0.27,
  eaveHeaderHeight: 0.45,
  eaveHeaderBottomZ: 3.55,
  /** Portal doorway arch frame depth (0.52T -> ±0.260T) and jamb width (0.22T) */
  portalFrameDepth: 0.52,
  portalFrameHalfDepth: 0.26,
  portalJambWidth: 0.22,
  archWidth: 2.0,
  archHeight: 3.2,
  archSpringZ: 2.25,
  windowWidth: 1.5,
  windowHeight: 1.8,
  windowSillZ: 1.0,
  /** Secondary gauge — Window casing depth (0.50T -> ±0.250T) & jamb width (0.11T) */
  windowCasingDepth: 0.5,
  windowCasingHalfDepth: 0.25,
  windowCasingWidth: 0.11,
  /** Simple beveled window sill projection (+0.10T past wall face -> ±0.325T) */
  windowSillProjection: 0.1,
  /** Thickened window mullions (0.09T -> ±0.045T) with zero sub-tracery */
  windowMullionWidth: 0.09,
  /** Minimum clearance from any perpendicular T-junction wall or corner pier */
  windowJunctionBuffer: 1.0,
  /** Minimum clear unobstructed wall span required to place a window */
  windowMinClearSpan: 2.5,
  /** Secondary gauge — Glasshouse barrel-vault ribs (0.16T wide × 0.18T deep) */
  vaultRibWidth: 0.16,
  vaultRibDepth: 0.18,
  /** Secondary gauge — Dynamic Glasshouse Cutaway Collar (0.22T wide × 0.16T thick) */
  glasshouseCollarWidth: 0.22,
  glasshouseCollarThickness: 0.16,
  /** Tier 4 — Station toe-kick plinth height (0.14T) & utility wall rail elevation (1.65T) */
  stationToeKickHeight: 0.14,
  stationWallRailZ: 1.65,
  /** Tier 4 — Unused modular portal socket blanking plug width (2.00T) */
  blankingPlugWidth: 2.0,
  cornerPostSize: 0.62,
  headerBeamThickness: 0.45,
  vaultApexRise: 0.68,
} as const;

/**
 * Architectural boundary presentation mode for the Unified Cutaway Diorama:
 * - `solid`: Full-height 4.00T plaster wall or masonry partition
 * - `cutaway_half`: Camera-facing front wall dropped into a sculpted 1.20T S-curve half-wall
 * - `open_slab`: Open doorway gap or dropped outdoor courtyard edge flush with the floor slab
 * - `timber_beam`: Public ↔ Public open post-and-beam divider with open-zone floor inlay border
 * - `low_railing`: Indoor ↔ Outdoor Patio or rear patio low timber railing / planter curb
 * - `glass_curb`: Glasshouse ↔ Glasshouse iron mullions & low stone curb
 */
export type WallDividerStyle =
  | 'solid'
  | 'cutaway_half'
  | 'open_slab'
  | 'timber_beam'
  | 'low_railing'
  | 'glass_curb';

/**
 * Smooth cubic-Hermite S-curve ramp whose top tangent at dist=0 meets highZ (4.0T)
 * horizontally and whose bottom tangent at dist=rampLen meets lowZ (1.2T) horizontally
 * with zero vertical gap or kink.
 */
export function sampleSCurveRampZ(
  distFromHighEnd: number,
  highZ: number = COMPOSITE_METRICS.wallHeightFull,
  lowZ: number = COMPOSITE_METRICS.wallHeightCutaway,
  rampLen: number = COMPOSITE_METRICS.cutawayRampLength
): number {
  if (rampLen <= 0) return lowZ;
  const s = distFromHighEnd / rampLen;
  if (s <= 0) return highZ;
  if (s >= 1) return lowZ;
  const smooth = s * s * (3 - 2 * s);
  return highZ + (lowZ - highZ) * smooth;
}

/**
 * Samples wall height along a segment [0..1] whose endpoint vertex heights (hA, hB)
 * are solved vertex-first before any ramp generation. Guarantees exact endpoint height
 * continuity and zero pinched V-dips.
 */
export function sampleWallSegmentZ(
  t: number,
  length: number,
  rampAtA: 'none' | 'rise_to_full' | 'drop_to_cutaway',
  rampAtB: 'none' | 'rise_to_full' | 'drop_to_cutaway',
  baseHeight: number,
  cutawayLerp: number = 1,
  trimStart: number = 0,
  trimEnd: number = 0
): number {
  const fullH = COMPOSITE_METRICS.wallHeightFull;
  const cutH = COMPOSITE_METRICS.wallHeightCutaway;
  const lowH = fullH + (cutH - fullH) * cutawayLerp;
  const effectiveBase =
    baseHeight <= cutH + 0.01 ? lowH : baseHeight;

  const hasA = rampAtA !== 'none';
  const hasB = rampAtB !== 'none';
  if (!hasA && !hasB) return effectiveBase;

  const safeLen = Math.max(0.05, length);
  const netLen = Math.max(0.05, safeLen - trimStart - trimEnd);
  const maxRamp = hasA && hasB ? netLen * 0.45 : netLen;
  const rampLen = Math.min(COMPOSITE_METRICS.cutawayRampLength, maxRamp);
  const distA = Math.max(0, t * safeLen - trimStart);
  const distB = Math.max(0, (1 - t) * safeLen - trimEnd);

  if (rampAtA === 'rise_to_full' && distA < rampLen) {
    return sampleSCurveRampZ(distA, fullH, effectiveBase, rampLen);
  }
  if (rampAtB === 'rise_to_full' && distB < rampLen) {
    return sampleSCurveRampZ(distB, fullH, effectiveBase, rampLen);
  }
  if (rampAtA === 'drop_to_cutaway' && distA < rampLen) {
    return sampleSCurveRampZ(rampLen - distA, effectiveBase, lowH, rampLen);
  }
  if (rampAtB === 'drop_to_cutaway' && distB < rampLen) {
    return sampleSCurveRampZ(rampLen - distB, effectiveBase, lowH, rampLen);
  }
  return effectiveBase;
}

export function vKey(x: number, y: number): string {
  return `${Math.round(x * 2) / 2},${Math.round(y * 2) / 2}`;
}

export function sKey(ix: number, iy: number): string {
  return `${ix},${iy}`;
}

export function miterOffset(
  vx: number,
  vy: number,
  nxPrev: number,
  nyPrev: number,
  nxNext: number,
  nyNext: number,
  d: number
): { x: number; y: number } {
  if (nxPrev === nxNext && nyPrev === nyNext) {
    return { x: vx + nxPrev * d, y: vy + nyPrev * d };
  }
  return { x: vx + (nxPrev + nxNext) * d, y: vy + (nyPrev + nyNext) * d };
}
