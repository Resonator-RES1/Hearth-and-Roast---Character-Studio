/**
 * Hearth & Roast — Style 4: Felted Wool Capsule Rig Deterministic Engine
 *
 * Backward-compatible facade re-exporting focused sub-modules from
 * `./capsuleKinematics/`.
 */

export {
  clamp,
  computeBezierArmGeometry,
  computeQuadrantTurnSign,
  DEG_TO_RAD,
  isTwoHandedPropStyle,
  lerp,
  RAD_TO_DEG,
  smoothstep,
  solveCapsuleDepthOrder,
  TURN_ANTICIPATION_DURATION_SEC,
  TWO_HANDED_PROP_MAX_ROLL_RAD,
  TWO_HANDED_PROP_STYLES,
} from './capsuleKinematics/mathAndDepth';

export {
  buildCapsuleSvgPath,
  computeCapsuleAnchors,
  computeCapsuleMetrics,
  getBottomLayerSpec,
  getGarmentLayerFlares,
  sampleCapsuleHalfWidth,
  type CapsuleGeometryMetrics,
} from './capsuleKinematics/capsuleMetrics';

export { computeWardrobeLayerFit } from './capsuleKinematics/wardrobeFit';

export {
  applyCapsuleSpringImpulse,
  areCapsuleSpringsSettled,
  createCapsuleSprings,
  stepCapsuleSprings,
} from './capsuleKinematics/springPhysics';

export {
  sampleProceduralMotion,
  type ProceduralMotionSample,
} from './capsuleKinematics/proceduralMotion';

export {
  evaluateCapsuleRig,
  type EvaluateCapsuleOptions,
} from './capsuleKinematics/rigEvaluator';

export { hitTestCapsuleWardrobeSlot } from './capsuleKinematics/slotHitTest';
