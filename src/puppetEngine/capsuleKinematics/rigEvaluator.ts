/**
 * Hearth & Roast — Deterministic Capsule Rig Evaluator (L01–L16 Pose Solver)
 */

import { DIRECTION_META, resolveSleeveRule } from '../constants';
import { DEFAULT_EXPRESSION, evaluateExpressionFrame } from '../expressionEngine';
import { computeOutfitSeamAnchors } from '../outfitSeams';
import { computeCapsuleAnchors, computeCapsuleMetrics } from './capsuleMetrics';
import {
  clamp,
  computeBezierArmGeometry,
  DEG_TO_RAD,
  isTwoHandedPropStyle,
  solveCapsuleDepthOrder,
  TURN_ANTICIPATION_DURATION_SEC,
} from './mathAndDepth';
import { sampleProceduralMotion, type ProceduralMotionSample } from './proceduralMotion';
import {
  buildCapsuleLayerTransforms,
  customPoseToMotionSample,
  resolveFaceParallaxAndLook,
} from './rigFrameAssembly';
import type {
  AnimPresetId,
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleNodeId,
  CapsuleRigPreset,
  CapsuleSpringRigState,
  Direction4,
  LookTargetOffset,
  NodeTransform2D,
  StopMotionPose,
} from '../types';

export interface EvaluateCapsuleOptions {
  direction?: Direction4;
  userLayerOrder?: CapsuleLayerId[];
  useManualOrderOverride?: boolean;
  /** Optional live studio springs (if omitted, pure deterministic analytical secondary sway is used) */
  springs?: CapsuleSpringRigState | null;
  /** Disable procedural motion when explicitly posing static joints */
  staticPoseOnly?: boolean;
  /** Explicit stop-motion keyframe pose driving independent limbs, body squash, and prop tilt */
  customMotion?: StopMotionPose | null;
  /** Optional normalized (-1..1) target look-at offset (e.g., espresso machine or patron) */
  lookTargetOffset?: LookTargetOffset | null;
}

/**
 * Pure deterministic Style 4 Capsule Rig pose evaluator.
 */
export function evaluateCapsuleRig(
  preset: CapsuleRigPreset,
  animState: AnimPresetId,
  phase: number,
  options: EvaluateCapsuleOptions = {}
): CapsuleEvaluatedFrame {
  const direction: Direction4 = options.direction ?? 'SE';
  const meta = DIRECTION_META[direction];
  const isFront = meta.orientation === 'FRONT_34';
  const mirrorX: 1 | -1 = meta.mirror ? -1 : 1;

  const { proportions, physics, pose, wardrobe } = preset;
  const hatEquipped = wardrobe.hatStyle !== 'none';
  const tucked = Boolean(wardrobe.tucked);
  const isTwoHandedProp = isTwoHandedPropStyle(wardrobe.mainPropStyle);
  const sleeveRule = resolveSleeveRule(wardrobe.garmentStyle);
  const metrics = computeCapsuleMetrics(proportions);
  const depth = solveCapsuleDepthOrder(
    direction,
    options.userLayerOrder,
    options.useManualOrderOverride,
    { hatEquipped, tucked, twoHandedProp: isTwoHandedProp }
  );

  const custom = options.customMotion ?? null;
  const rawExpression =
    custom?.expression ??
    preset.expression ??
    { ...DEFAULT_EXPRESSION, liveFaceEnabled: false };
  const expressionFrame = evaluateExpressionFrame(
    rawExpression,
    phase,
    animState,
    Boolean(options.staticPoseOnly)
  );
  const proc: ProceduralMotionSample = custom
    ? customPoseToMotionSample(custom, physics)
    : options.staticPoseOnly
      ? sampleProceduralMotion('Idle', 0, { ...physics, waddleTilt: 0, hopBounce: 0 })
      : sampleProceduralMotion(animState, phase, physics);

  // Add optional Hop-to-Face micro-hop impulse & ~120ms pre-turn anticipation squash
  const turnAnticRem = options.springs?.turnAnticipationSec ?? 0;
  const turnAnticipationActive = turnAnticRem > 0;
  const turnAnticStrength = options.springs?.turnStrength ?? 1.0;
  const turnAnticProgress = turnAnticipationActive
    ? clamp(1 - turnAnticRem / TURN_ANTICIPATION_DURATION_SEC, 0, 1)
    : 0;
  const turnBreathSqDip = turnAnticipationActive
    ? -Math.sin(turnAnticProgress * Math.PI) * 0.11 * turnAnticStrength
    : 0;

  const turnHop = options.springs ? Math.max(0, options.springs.hopTurn.value) : 0;
  const turnSquash = options.springs
    ? clamp(-options.springs.hopTurn.value * 0.14 + options.springs.hopTurn.velocity * 0.01, -0.14, 0.14)
    : 0;

  const hopY = proc.hopY + turnHop * 16 * physics.hopBounce;
  const breathSqY = expressionFrame.breathSwell * 0.35 + turnBreathSqDip;
  const breathSqX = -breathSqY * 0.55;
  const squashY = clamp(proc.squashY + turnSquash + breathSqY, 0.72, 1.32);
  const squashX = clamp(proc.squashX - turnSquash * 0.72 + breathSqX, 0.72, 1.32);

  const poseRoll = custom ? 0 : pose.bodyRoll;
  const posePitch = custom ? 0 : pose.bodyPitch;
  const waddleRollDeg = clamp(proc.waddleRollDeg + poseRoll, -32, 32);
  const bodyPitchDeg = clamp(proc.bodyPitchDeg + posePitch, -28, 28);
  const waddleRollRad = waddleRollDeg * DEG_TO_RAD;
  const bodyPitchRad = bodyPitchDeg * DEG_TO_RAD;

  // Expressive curved spine & ribcage channels
  const spineBend = options.staticPoseOnly
    ? clamp(expressionFrame.spineBend, -1, 1)
    : clamp(expressionFrame.spineBend + (bodyPitchDeg / 28) * 0.24, -1.15, 1.15);
  const chestPuff = clamp(expressionFrame.chestPuff, -1, 1);
  const shoulderShrug = clamp(expressionFrame.shoulderShrug, -1, 1);
  const turnTwistOffset = options.springs?.turnShoulderTwist
    ? clamp(options.springs.turnShoulderTwist.value, -0.65, 0.65)
    : 0;
  const shoulderTwist = clamp(expressionFrame.shoulderTwist + turnTwistOffset, -1, 1);
  const armCurveNear = clamp(expressionFrame.armCurveNear, -1, 1);
  const armCurveFar = clamp(expressionFrame.armCurveFar, -1, 1);

  const shadowScale = clamp(1 - hopY / 72, 0.56, 1.06);

  const hairLagRad = options.springs
    ? options.springs.hairLag.value * physics.hairBounce
    : proc.hairDriverRad;
  const apronLagRad = options.springs
    ? options.springs.apronLag.value * physics.apronSway
    : proc.apronDriverRad;
  const crownLagY = options.springs
    ? clamp(options.springs.crownLag.value, -10, 10)
    : proc.crownDriverY;
  const crownLagRad = hairLagRad * 0.45;

  // 01. Root (Floor Datum, Y = 0)
  const rootNode: NodeTransform2D = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };

  // 02a / 02b. Zero-IK Stub Feet pinned near Root datum
  const footSpreadX = 16.5 * proportions.stanceWidth * proportions.capsuleWidth;
  const footTuck = proc.footForwardTuckX;
  const isoSlopeY = isFront ? 0.22 : -0.22;
  const farFootX = (isFront ? footSpreadX * 0.92 : -footSpreadX * 0.92) + footTuck + proc.farFootStrideX;
  const nearFootX = (isFront ? -footSpreadX * 0.92 : footSpreadX * 0.92) + footTuck + proc.nearFootStrideX;
  const farFootNode: NodeTransform2D = {
    x: farFootX,
    y: -5.5 + proc.farFootStrideX * isoSlopeY - proc.farFootBobY - turnHop * 7,
    rotation: proc.farFootPitchRad,
    scaleX: proportions.stubFeetScale,
    scaleY: proportions.stubFeetScale,
  };
  const nearFootNode: NodeTransform2D = {
    x: nearFootX,
    y: 0.5 + proc.nearFootStrideX * isoSlopeY - proc.nearFootBobY - turnHop * 7,
    rotation: proc.nearFootPitchRad,
    scaleX: proportions.stubFeetScale,
    scaleY: proportions.stubFeetScale,
  };

  // 03. Body COM
  const pitchShiftX = Math.sin(bodyPitchRad) * 9;
  const bodyComY = metrics.restComY - hopY + proc.seatDropY + (1 - squashY) * metrics.bottomLocalY * 0.65;
  const bodyComNode: NodeTransform2D = {
    x: pitchShiftX + expressionFrame.shiverX,
    y: bodyComY + expressionFrame.shiverY,
    rotation: waddleRollRad,
    scaleX: squashX,
    scaleY: squashY,
  };

  const cosB = Math.cos(waddleRollRad);
  const sinB = Math.sin(waddleRollRad);
  const spineShiftAtLocalY = (ly: number): number => {
    const u = clamp((metrics.bottomLocalY - ly) / Math.max(1, metrics.bodyHeight), 0, 1);
    return spineBend * 13.5 * u * u;
  };
  const toWorldFromBody = (lx: number, ly: number): { x: number; y: number } => {
    const u = clamp((metrics.bottomLocalY - ly) / Math.max(1, metrics.bodyHeight), 0, 1);
    const puffScale = 1 + chestPuff * 0.065 * Math.sin(u * Math.PI);
    const curvedX = lx * puffScale + spineShiftAtLocalY(ly);
    const sx = curvedX * squashX;
    const sy = ly * squashY;
    return {
      x: bodyComNode.x + sx * cosB - sy * sinB,
      y: bodyComNode.y + sx * sinB + sy * cosB,
    };
  };

  // 04. Chest Crossbar
  const chestFacingBiasX = isFront ? 7.5 : -6.0;
  const chestLocalY = metrics.chestLocalY - shoulderShrug * 5.2;
  const chestPos = toWorldFromBody(chestFacingBiasX, chestLocalY);
  const chestCrossbarNode: NodeTransform2D = {
    x: chestPos.x,
    y: chestPos.y,
    rotation: waddleRollRad + spineBend * 0.08 + shoulderTwist * 0.1,
    scaleX: 1,
    scaleY: 1,
  };

  // 04a & 04b. Far & Near Hand / Item Sockets
  const nearSideSign = isFront ? -1 : 1;
  const farSideSign = -nearSideSign;

  const isCarryPose = !custom && animState === 'Carry Serve';
  const isBreakPose = !custom && animState === 'Break Rest';
  const isForwardWorkPose =
    !custom &&
    (animState === 'Carry Serve' ||
      animState === 'Wash Sink' ||
      animState === 'Sit & Sip' ||
      animState === 'Break Rest');

  const nearShoulderLocalX =
    chestFacingBiasX * 0.45 +
    nearSideSign * metrics.shoulderHalfW +
    shoulderTwist * 2.4 +
    (isCarryPose ? (isFront ? 4.5 : 2.0) : 0);
  const farShoulderLocalX =
    chestFacingBiasX * 0.45 +
    farSideSign * metrics.shoulderHalfW -
    shoulderTwist * 2.4 +
    (isCarryPose ? (isFront ? -3.5 : 2.5) : 0);
  const nearShoulderLocalY = metrics.chestLocalY + 2 - shoulderShrug * 6.2 - shoulderTwist * 3.6;
  const farShoulderLocalY = metrics.chestLocalY - 3 - shoulderShrug * 5.8 + shoulderTwist * 3.6;

  const splayRad = proportions.armRestSplay * DEG_TO_RAD;
  const rearForwardScale = custom
    ? 1.0
    : isFront
      ? 1.0
      : animState === 'Carry Serve'
        ? 0.82
        : animState === 'Break Rest'
          ? 0.78
          : animState === 'Walk Waddle'
            ? 0.62
            : 0.46;
  const nearSwingDeg = custom
    ? proc.nearArmDeg
    : (proc.nearArmDeg + pose.armSwing + pose.armReach) * rearForwardScale;
  const farSwingDeg = custom
    ? proc.farArmDeg
    : (proc.farArmDeg - pose.armSwing + pose.armReach * 0.85) *
      (isCarryPose && !isFront ? 0.55 : rearForwardScale);

  const nearSplay = isCarryPose || isBreakPose ? splayRad * 0.25 : splayRad;
  const farSplay = isCarryPose ? -splayRad * 0.2 : isBreakPose ? splayRad * 0.25 : splayRad;
  const nearArmLocalRot =
    waddleRollRad - nearSideSign * nearSplay - nearSwingDeg * DEG_TO_RAD;
  const farArmLocalRot =
    waddleRollRad - farSideSign * farSplay - farSwingDeg * DEG_TO_RAD;

  const nearShoulderWorld = toWorldFromBody(nearShoulderLocalX, nearShoulderLocalY);
  const farShoulderWorld = toWorldFromBody(farShoulderLocalX, farShoulderLocalY);

  const nearBendDeg = clamp(
    proc.nearElbowBendDeg + armCurveNear * 24 + (custom ? 0 : Math.max(0, pose.armReach) * 0.6),
    -90,
    90
  );
  const farBendDeg = clamp(
    proc.farElbowBendDeg + armCurveFar * 24 + (custom ? 0 : Math.max(0, pose.armReach) * 0.55),
    -90,
    90
  );

  const nearArmLen = metrics.armLength * (isCarryPose && !isFront ? 0.84 : 1.0);
  const farArmLen =
    metrics.armLength * (isCarryPose && isFront ? 0.68 : isForwardWorkPose && isFront ? 0.82 : 1.0);

  const nearArmCurve = computeBezierArmGeometry(
    nearShoulderWorld.x,
    nearShoulderWorld.y,
    nearArmLocalRot,
    nearArmLen,
    nearBendDeg,
    -1
  );
  const farArmCurve = computeBezierArmGeometry(
    farShoulderWorld.x,
    farShoulderWorld.y,
    farArmLocalRot,
    farArmLen,
    farBendDeg,
    -1
  );

  const nearElbowNode: NodeTransform2D = {
    x: nearArmCurve.midpoint.x,
    y: nearArmCurve.midpoint.y,
    rotation: nearArmCurve.tangentAngle,
    scaleX: 1,
    scaleY: 1,
  };
  const farElbowNode: NodeTransform2D = {
    x: farArmCurve.midpoint.x,
    y: farArmCurve.midpoint.y,
    rotation: farArmCurve.tangentAngle,
    scaleX: 1,
    scaleY: 1,
  };

  const nearHandNode: NodeTransform2D = {
    x: nearArmCurve.hand.x,
    y: nearArmCurve.hand.y,
    rotation: physics.propAutoLevel ? 0 : nearArmLocalRot,
    scaleX: 1,
    scaleY: 1,
  };
  const farHandNode: NodeTransform2D = {
    x: farArmCurve.hand.x,
    y: farArmCurve.hand.y,
    rotation: physics.propAutoLevel ? 0 : farArmLocalRot,
    scaleX: 1,
    scaleY: 1,
  };

  const anchors = computeCapsuleAnchors(metrics, proportions, spineBend, chestPuff, isFront);
  const seamAnchors = computeOutfitSeamAnchors({
    anchors,
    isFront,
    farArmCurve,
    nearArmCurve,
    sleeveRule,
  });

  // 05. Head / Face Node
  const headBobY = -expressionFrame.headBob * 5.2;
  const headPos = toWorldFromBody(anchors.faceYawOffsetX, metrics.faceLocalY + headBobY);
  const spineHeadTiltRad = spineBend * 0.14;
  const headTiltRad =
    ((custom ? 0 : pose.headTilt) + proc.headTiltDeg) * DEG_TO_RAD + spineHeadTiltRad;
  const faceFeatureScale = clamp(
    (anchors.headWidth / 82) * 0.65 + (0.86 + 0.14 * proportions.headScale) * 0.35,
    0.76,
    1.18
  );
  const headFaceNode: NodeTransform2D = {
    x: headPos.x,
    y: headPos.y,
    rotation: waddleRollRad + headTiltRad,
    scaleX: faceFeatureScale,
    scaleY: faceFeatureScale,
  };

  // Face Parallax Look-At
  const { rawLookX, rawLookY, faceParallaxX, faceParallaxY, expression: resolvedExpression } =
    resolveFaceParallaxAndLook({
      preset,
      custom,
      rawExpression,
      phase,
      staticPoseOnly: Boolean(options.staticPoseOnly),
      lookOffsetX: proc.lookOffsetX,
      lookOffsetY: proc.lookOffsetY,
      faceYawOffsetX: anchors.faceYawOffsetX,
      cheekHalfW: metrics.cheekHalfW,
      bodyHeight: metrics.bodyHeight,
      springs: options.springs,
      lookTargetOffset: options.lookTargetOffset,
      expressionFrame,
    });

  // 06. Crown Anchor
  const crownPos = toWorldFromBody(0, metrics.crownLocalY + headBobY * 0.72);
  const crownAnchorNode: NodeTransform2D = {
    x: crownPos.x,
    y: crownPos.y + crownLagY * 0.45,
    rotation: waddleRollRad + headTiltRad * 0.55 + crownLagRad,
    scaleX: squashX,
    scaleY: squashY,
  };

  const nodes: Record<CapsuleNodeId, NodeTransform2D> = {
    root: rootNode,
    farFoot: farFootNode,
    nearFoot: nearFootNode,
    bodyCom: bodyComNode,
    chestCrossbar: chestCrossbarNode,
    farElbow: farElbowNode,
    nearElbow: nearElbowNode,
    farHand: farHandNode,
    nearHand: nearHandNode,
    headFace: headFaceNode,
    crownAnchor: crownAnchorNode,
  };

  const { layers, orientationArrow } = buildCapsuleLayerTransforms({
    rankMap: depth.rankMap,
    culled: depth.culled,
    physics,
    custom,
    springs: options.springs,
    isFront,
    isCarryPose,
    isBreakPose,
    isTwoHandedProp,
    rootNode,
    bodyComNode,
    chestCrossbarNode,
    farHandNode,
    nearHandNode,
    headFaceNode,
    crownAnchorNode,
    farShoulderWorld,
    nearShoulderWorld,
    farArmLocalRot,
    nearArmLocalRot,
    shadowScale,
    squashX,
    squashY,
    headBobY,
    waddleRollRad,
    headTiltRad,
    hairLagRad,
    apronLagRad,
    faceParallaxX,
    faceParallaxY,
    rawLookX,
    rawLookY,
  });

  return {
    direction,
    orientation: meta.orientation,
    mirrorX,
    animState,
    phase,
    isSitting: proc.isSitting,
    hopY,
    squashX,
    squashY,
    shadowScale,
    waddleRollRad,
    bodyPitchRad,
    faceParallaxX,
    faceParallaxY,
    hairLagRad,
    apronLagRad,
    crownLagY,
    crownLagRad,
    farFootBobY: proc.farFootBobY,
    nearFootBobY: proc.nearFootBobY,
    footForwardTuckX: proc.footForwardTuckX,
    spineBend,
    chestPuff,
    shoulderShrug,
    shoulderTwist,
    armCurveNear,
    armCurveFar,
    farArmCurve,
    nearArmCurve,
    sleeveRule,
    tucked,
    seamAnchors,
    hairExtensionHiddenByHat: hatEquipped,
    isTwoHandedProp,
    turnAnticipationActive,
    expression: resolvedExpression,
    anchors,
    nodes,
    layers,
    drawOrder: depth.ordered,
    orientationArrow,
  };
}
