/**
 * Hearth & Roast — Capsule Rig Face Parallax & L01–L16 Layer Transform Assembly
 */

import { sampleSaccadeGaze } from '../expressionEngine';
import { clamp, DEG_TO_RAD, lerp, TWO_HANDED_PROP_MAX_ROLL_RAD } from './mathAndDepth';
import type { ProceduralMotionSample } from './proceduralMotion';
import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
  CapsuleSpringRigState,
  LayerTransform2D,
  LookTargetOffset,
  NodeTransform2D,
  StopMotionPose,
} from '../types';

export function customPoseToMotionSample(
  custom: StopMotionPose,
  physics: CapsuleRigPreset['physics']
): ProceduralMotionSample {
  return {
    hopY: custom.hopY,
    seatDropY: custom.seatDropY,
    squashX: custom.squashX,
    squashY: custom.squashY,
    waddleRollDeg: custom.bodyRollDeg,
    bodyPitchDeg: custom.bodyPitchDeg,
    farFootBobY: custom.farFootBobY,
    nearFootBobY: custom.nearFootBobY,
    farFootStrideX: custom.farFootStrideX,
    nearFootStrideX: custom.nearFootStrideX,
    farFootPitchRad: custom.farFootPitchDeg * DEG_TO_RAD,
    nearFootPitchRad: custom.nearFootPitchDeg * DEG_TO_RAD,
    footForwardTuckX: custom.footForwardTuckX,
    nearArmDeg: custom.nearArmDeg,
    farArmDeg: custom.farArmDeg,
    nearElbowBendDeg: clamp(Math.abs(custom.nearArmDeg) * 0.9 + 6, 6, 85),
    farElbowBendDeg: clamp(Math.abs(custom.farArmDeg) * 0.9 + 6, 6, 85),
    headTiltDeg: custom.headTiltDeg,
    lookOffsetX: custom.headLookX,
    lookOffsetY: custom.headLookY,
    isSitting: custom.isSitting,
    hairDriverRad: -custom.bodyRollDeg * 0.012 * physics.hairBounce,
    apronDriverRad: -custom.bodyRollDeg * 0.01 * physics.apronSway,
    crownDriverY: (1 - custom.squashY) * 14,
  };
}

export interface FaceParallaxInput {
  preset: CapsuleRigPreset;
  custom: StopMotionPose | null;
  rawExpression: NonNullable<CapsuleRigPreset['expression']>;
  phase: number;
  staticPoseOnly: boolean;
  lookOffsetX: number;
  lookOffsetY: number;
  faceYawOffsetX: number;
  cheekHalfW: number;
  bodyHeight: number;
  springs?: CapsuleSpringRigState | null;
  lookTargetOffset?: LookTargetOffset | null;
  expressionFrame: CapsuleEvaluatedFrame['expression'];
}

export function resolveFaceParallaxAndLook(input: FaceParallaxInput): {
  rawLookX: number;
  rawLookY: number;
  faceParallaxX: number;
  faceParallaxY: number;
  expression: CapsuleEvaluatedFrame['expression'];
} {
  const { preset, custom, rawExpression, phase, staticPoseOnly, springs, lookTargetOffset, expressionFrame } =
    input;
  const smoothSigned = (v: number) => {
    const a = clamp(Math.abs(v), 0, 1);
    const cubic = a * a * (3 - 2 * a);
    return Math.sign(v) * lerp(a, cubic, 0.35);
  };
  const targetLookX =
    springs?.lookActive && springs.lookX
      ? clamp(springs.lookX.value, -1, 1)
      : lookTargetOffset
        ? smoothSigned(clamp(lookTargetOffset.x, -1, 1))
        : 0;
  const targetLookY =
    springs?.lookActive && springs.lookY
      ? clamp(springs.lookY.value, -1, 1)
      : lookTargetOffset
        ? smoothSigned(clamp(lookTargetOffset.y, -1, 1))
        : 0;

  const saccadeGaze =
    !staticPoseOnly && rawExpression.eyeDart !== false ? sampleSaccadeGaze(phase) : { dx: 0, dy: 0 };

  const rawLookX = clamp(
    (custom ? 0 : preset.pose.headLookX) + input.lookOffsetX + targetLookX * 0.82 + saccadeGaze.dx * 0.24,
    -1,
    1
  );
  const rawLookY = clamp(
    (custom ? 0 : preset.pose.headLookY) + input.lookOffsetY + targetLookY * 0.82 + saccadeGaze.dy * 0.2,
    -1,
    1
  );

  const parallaxFactor = clamp(preset.proportions.faceParallax, 0, 1.35);
  const maxParallaxX = input.cheekHalfW * 0.24 * parallaxFactor;
  const maxParallaxY = input.bodyHeight * 0.1 * parallaxFactor;
  const safeMinX = Math.max(-maxParallaxX, -(input.cheekHalfW * 0.62) - input.faceYawOffsetX);
  const safeMaxX = Math.min(maxParallaxX, input.cheekHalfW * 0.62 - input.faceYawOffsetX);
  const faceParallaxX = clamp(rawLookX * maxParallaxX, safeMinX, safeMaxX);
  const faceParallaxY = clamp(rawLookY * maxParallaxY, -maxParallaxY, maxParallaxY);

  const expression =
    Math.abs(targetLookX) > 0.001 || Math.abs(targetLookY) > 0.001
      ? {
          ...expressionFrame,
          gazeX: clamp(expressionFrame.gazeX + targetLookX * 0.45, -1, 1),
          gazeY: clamp(expressionFrame.gazeY + targetLookY * 0.4, -1, 1),
        }
      : expressionFrame;

  return { rawLookX, rawLookY, faceParallaxX, faceParallaxY, expression };
}

export interface LayerAssemblyInput {
  rankMap: Record<CapsuleLayerId, number | null>;
  culled: Set<CapsuleLayerId>;
  physics: CapsuleRigPreset['physics'];
  custom: StopMotionPose | null;
  springs?: CapsuleSpringRigState | null;
  isFront: boolean;
  isCarryPose: boolean;
  isBreakPose: boolean;
  isTwoHandedProp: boolean;
  rootNode: NodeTransform2D;
  bodyComNode: NodeTransform2D;
  chestCrossbarNode: NodeTransform2D;
  farHandNode: NodeTransform2D;
  nearHandNode: NodeTransform2D;
  headFaceNode: NodeTransform2D;
  crownAnchorNode: NodeTransform2D;
  farShoulderWorld: { x: number; y: number };
  nearShoulderWorld: { x: number; y: number };
  farArmLocalRot: number;
  nearArmLocalRot: number;
  shadowScale: number;
  squashX: number;
  squashY: number;
  headBobY: number;
  waddleRollRad: number;
  headTiltRad: number;
  hairLagRad: number;
  apronLagRad: number;
  faceParallaxX: number;
  faceParallaxY: number;
  rawLookX: number;
  rawLookY: number;
}

export function buildCapsuleLayerTransforms(input: LayerAssemblyInput): {
  layers: Record<CapsuleLayerId, LayerTransform2D>;
  orientationArrow: CapsuleEvaluatedFrame['orientationArrow'];
} {
  const {
    rankMap,
    culled,
    physics,
    custom,
    springs,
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
  } = input;

  const mkLayer = (
    layerId: CapsuleLayerId,
    node: NodeTransform2D,
    overrides?: Partial<Omit<LayerTransform2D, 'layerId' | 'zIndex' | 'visible'>>
  ): LayerTransform2D => ({
    layerId,
    zIndex: rankMap[layerId] ?? 0,
    visible: !culled.has(layerId),
    x: overrides?.x ?? node.x,
    y: overrides?.y ?? node.y,
    rotation: overrides?.rotation ?? node.rotation,
    scaleX: overrides?.scaleX ?? node.scaleX,
    scaleY: overrides?.scaleY ?? node.scaleY,
  });

  const layers: Record<CapsuleLayerId, LayerTransform2D> = {
    L01: mkLayer('L01', rootNode, { scaleX: shadowScale, scaleY: shadowScale }),
    L02: mkLayer('L02', rootNode),
    L03: mkLayer('L03', bodyComNode, {
      y: bodyComNode.y + headBobY * 0.55 * squashY,
      rotation: waddleRollRad + headTiltRad * 0.35 + hairLagRad * 0.45,
    }),
    L04: mkLayer('L04', farHandNode, {
      x: farHandNode.x - physics.propSocketX * 0.65,
      y: farHandNode.y + physics.propSocketY,
      rotation: (physics.propAutoLevel ? 0 : farArmLocalRot) + (custom ? custom.propTiltDeg * DEG_TO_RAD : 0),
    }),
    L05: mkLayer('L05', {
      x: farShoulderWorld.x,
      y: farShoulderWorld.y,
      rotation: farArmLocalRot,
      scaleX: 1,
      scaleY: 1,
    }),
    L06: mkLayer('L06', bodyComNode),
    L07a: mkLayer('L07a', bodyComNode),
    L07b: mkLayer('L07b', bodyComNode),
    L08: mkLayer('L08', chestCrossbarNode, {
      x: bodyComNode.x,
      y: bodyComNode.y,
      rotation: waddleRollRad + apronLagRad * 0.38,
      scaleX: squashX,
      scaleY: squashY,
    }),
    L09: mkLayer('L09', chestCrossbarNode, {
      x: bodyComNode.x,
      y: bodyComNode.y,
      rotation: waddleRollRad + apronLagRad * 0.28,
      scaleX: squashX,
      scaleY: squashY,
    }),
    L10: mkLayer('L10', bodyComNode, {
      x: bodyComNode.x + faceParallaxX * 0.12,
      y: bodyComNode.y + headBobY * 0.62 * squashY + faceParallaxY * 0.1,
      rotation: waddleRollRad + headTiltRad * 0.42,
    }),
    L11: mkLayer('L11', headFaceNode, {
      x: headFaceNode.x + faceParallaxX,
      y: headFaceNode.y + faceParallaxY,
    }),
    L12: mkLayer('L12', bodyComNode, {
      x: bodyComNode.x + faceParallaxX * 0.32,
      y: bodyComNode.y + headBobY * 0.65 * squashY + faceParallaxY * 0.22,
      rotation: waddleRollRad + headTiltRad * 0.45 + hairLagRad * 0.25,
    }),
    L13: mkLayer('L13', crownAnchorNode, {
      rotation: crownAnchorNode.rotation + hairLagRad * 0.5,
    }),
    L14: mkLayer('L14', crownAnchorNode),
    L15: mkLayer('L15', {
      x: nearShoulderWorld.x,
      y: nearShoulderWorld.y,
      rotation: nearArmLocalRot,
      scaleX: 1,
      scaleY: 1,
    }),
    L16: (() => {
      const customTiltRad = custom ? custom.propTiltDeg * DEG_TO_RAD : 0;
      if (isTwoHandedProp) {
        const midX = (farHandNode.x + nearHandNode.x) * 0.5;
        const midY = (farHandNode.y + nearHandNode.y) * 0.5;
        const strideCoupledRoll = clamp(
          waddleRollRad * 0.35,
          -TWO_HANDED_PROP_MAX_ROLL_RAD,
          TWO_HANDED_PROP_MAX_ROLL_RAD
        );
        const dampedTwoHandRoll =
          springs?.propRollActive && springs.propRoll
            ? clamp(springs.propRoll.value, -TWO_HANDED_PROP_MAX_ROLL_RAD, TWO_HANDED_PROP_MAX_ROLL_RAD)
            : strideCoupledRoll;
        const avgArmRot = (nearArmLocalRot + farArmLocalRot) * 0.5;
        return mkLayer('L16', nearHandNode, {
          x: midX + physics.propSocketX,
          y: midY + physics.propSocketY + (isCarryPose ? -2 : 0),
          rotation: (physics.propAutoLevel ? dampedTwoHandRoll : avgArmRot) + customTiltRad,
        });
      }

      return mkLayer('L16', nearHandNode, {
        x:
          nearHandNode.x +
          physics.propSocketX +
          (isCarryPose ? (isFront ? 13 : 5) : isBreakPose ? (isFront ? 6 : 4) : 0),
        y: nearHandNode.y + physics.propSocketY + (isCarryPose ? -2 : 0),
        rotation: (physics.propAutoLevel ? 0 : nearArmLocalRot) + customTiltRad,
      });
    })(),
  };

  // Forward Orientation Arrow projecting from 05. Head / Face Node along active isometric heading
  const localHeadingX = 0.88 + rawLookX * 0.14;
  const localHeadingY = (isFront ? 0.34 : -0.36) + rawLookY * 0.18;
  const hLen = Math.hypot(localHeadingX, localHeadingY) || 1;
  const arrowLen = 48;
  const arrowOriginX = headFaceNode.x + (isFront ? 10 : 12);
  const arrowOriginY = headFaceNode.y - (isFront ? 2 : 12);
  const arrowTipX = arrowOriginX + (localHeadingX / hLen) * arrowLen;
  const arrowTipY = arrowOriginY + (localHeadingY / hLen) * arrowLen;

  return {
    layers,
    orientationArrow: {
      originX: arrowOriginX,
      originY: arrowOriginY,
      tipX: arrowTipX,
      tipY: arrowTipY,
      angleRad: Math.atan2(arrowTipY - arrowOriginY, arrowTipX - arrowOriginX),
    },
  };
}
