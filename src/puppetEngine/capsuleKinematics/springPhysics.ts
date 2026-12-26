/**
 * Hearth & Roast — Frame-Rate Independent Spring Secondary Motion Integrator
 */

import {
  clamp,
  TURN_ANTICIPATION_DURATION_SEC,
  TWO_HANDED_PROP_MAX_ROLL_RAD,
} from './mathAndDepth';
import type {
  CapsulePhysicsConfig,
  CapsuleSpringChannel,
  CapsuleSpringRigState,
} from '../types';

/** Create deterministic initial spring state for live studio playback */
export function createCapsuleSprings(): CapsuleSpringRigState {
  return {
    hairLag: { value: 0, velocity: 0 },
    apronLag: { value: 0, velocity: 0 },
    crownLag: { value: 0, velocity: 0 },
    hopTurn: { value: 0, velocity: 0 },
    turnAnticipationSec: 0,
    turnStrength: 1.0,
    turnDirectionSign: 1,
    turnShoulderTwist: { value: 0, velocity: 0 },
    propRoll: { value: 0, velocity: 0 },
    propRollActive: false,
    lookX: { value: 0, velocity: 0 },
    lookY: { value: 0, velocity: 0 },
    lookActive: false,
    initialized: true,
  };
}

function stepChannel(
  ch: CapsuleSpringChannel,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
  maxAbs: number
): void {
  const safeDt = clamp(dt, 0.0005, 0.033);
  const substeps = 2;
  const h = safeDt / substeps;
  for (let i = 0; i < substeps; i++) {
    const accel = (target - ch.value) * stiffness - ch.velocity * damping;
    ch.velocity += accel * h;
    ch.value += ch.velocity * h;
  }
  ch.value = clamp(ch.value, -maxAbs, maxAbs);
  ch.velocity = clamp(ch.velocity, -maxAbs * 14, maxAbs * 14);
}

/** Frame-rate independent spring integrator for secondary motion & Hop-to-Face turns */
export function stepCapsuleSprings(
  springs: CapsuleSpringRigState,
  targets: {
    hairTarget: number;
    apronTarget: number;
    crownTarget: number;
    propRollTarget?: number;
    lookTargetX?: number;
    lookTargetY?: number;
  },
  physics: CapsulePhysicsConfig,
  dt: number
): void {
  const safeDt = clamp(dt, 0.0005, 0.033);

  // Advance ~120ms pre-turn anticipation window before releasing hopTurn & shoulderTwist overshoot
  const anticRem = springs.turnAnticipationSec ?? 0;
  if (anticRem > 0) {
    const nextRem = anticRem - safeDt;
    if (nextRem <= 0) {
      springs.turnAnticipationSec = 0;
      const strength = springs.turnStrength ?? 1.0;
      const sign = springs.turnDirectionSign ?? 1;
      springs.hopTurn.value = Math.max(springs.hopTurn.value, 0.12);
      springs.hopTurn.velocity = 11.5 * strength;
      if (!springs.turnShoulderTwist) {
        springs.turnShoulderTwist = { value: 0, velocity: 0 };
      }
      springs.turnShoulderTwist.velocity = 9.2 * strength * sign;
      springs.hairLag.velocity += 3.8 * strength;
      springs.apronLag.velocity -= 3.2 * strength;
      springs.crownLag.velocity -= 55 * strength;
    } else {
      springs.turnAnticipationSec = nextRem;
    }
  }

  stepChannel(
    springs.hairLag,
    targets.hairTarget,
    physics.springStiffness,
    physics.springDamping,
    safeDt,
    0.55
  );
  stepChannel(
    springs.apronLag,
    targets.apronTarget,
    physics.springStiffness * 0.85,
    physics.springDamping * 0.92,
    safeDt,
    0.55
  );
  stepChannel(
    springs.crownLag,
    targets.crownTarget,
    physics.springStiffness * 1.15,
    physics.springDamping * 0.88,
    safeDt,
    18
  );
  stepChannel(springs.hopTurn, 0, 180, 14.5, safeDt, 1.6);

  if (springs.turnShoulderTwist) {
    stepChannel(springs.turnShoulderTwist, 0, 155, 11.5, safeDt, 0.65);
  }

  if (targets.propRollTarget !== undefined) {
    if (!springs.propRoll) {
      springs.propRoll = { value: 0, velocity: 0 };
    }
    springs.propRollActive = true;
    stepChannel(
      springs.propRoll,
      clamp(targets.propRollTarget, -TWO_HANDED_PROP_MAX_ROLL_RAD, TWO_HANDED_PROP_MAX_ROLL_RAD),
      110,
      18,
      safeDt,
      TWO_HANDED_PROP_MAX_ROLL_RAD
    );
  }

  if (targets.lookTargetX !== undefined || targets.lookTargetY !== undefined) {
    if (!springs.lookX) springs.lookX = { value: 0, velocity: 0 };
    if (!springs.lookY) springs.lookY = { value: 0, velocity: 0 };
    springs.lookActive = true;
    stepChannel(springs.lookX, clamp(targets.lookTargetX ?? 0, -1, 1), 95, 16, safeDt, 1.0);
    stepChannel(springs.lookY, clamp(targets.lookTargetY ?? 0, -1, 1), 95, 16, safeDt, 1.0);
  }
}

/**
 * Fires an energetic spring impulse (for Test Bounce, preset swaps, and Hop-to-Face turns).
 */
export function applyCapsuleSpringImpulse(
  springs: CapsuleSpringRigState,
  strength = 1.0,
  includeHopTurn = false,
  turnSign: 1 | -1 = 1
): void {
  const safeStrength = clamp(strength, 0.25, 2.0);
  if (includeHopTurn) {
    springs.turnAnticipationSec = TURN_ANTICIPATION_DURATION_SEC;
    springs.turnStrength = safeStrength;
    springs.turnDirectionSign = turnSign;
    springs.hopTurn.value = 0;
    springs.hopTurn.velocity = 0;
    if (!springs.turnShoulderTwist) {
      springs.turnShoulderTwist = { value: 0, velocity: 0 };
    }
    springs.turnShoulderTwist.velocity = -6.5 * safeStrength * turnSign;
    springs.hairLag.velocity += 1.6 * safeStrength;
    springs.apronLag.velocity -= 1.4 * safeStrength;
    springs.crownLag.velocity += 18 * safeStrength;
    return;
  }

  springs.hairLag.velocity += 3.8 * safeStrength;
  springs.apronLag.velocity -= 3.2 * safeStrength;
  springs.crownLag.velocity -= 55 * safeStrength;
}

export function areCapsuleSpringsSettled(springs: CapsuleSpringRigState): boolean {
  const eps = 0.0012;
  if ((springs.turnAnticipationSec ?? 0) > 0) return false;
  const twistSettled =
    !springs.turnShoulderTwist ||
    (Math.abs(springs.turnShoulderTwist.value) < eps &&
      Math.abs(springs.turnShoulderTwist.velocity) < eps);
  const propRollSettled =
    !springs.propRoll ||
    (Math.abs(springs.propRoll.value) < eps && Math.abs(springs.propRoll.velocity) < eps);
  const lookSettled =
    (!springs.lookX || Math.abs(springs.lookX.velocity) < eps) &&
    (!springs.lookY || Math.abs(springs.lookY.velocity) < eps);

  return (
    Math.abs(springs.hairLag.value) < eps &&
    Math.abs(springs.hairLag.velocity) < eps &&
    Math.abs(springs.apronLag.value) < eps &&
    Math.abs(springs.apronLag.velocity) < eps &&
    Math.abs(springs.crownLag.value) < 0.05 &&
    Math.abs(springs.crownLag.velocity) < 0.05 &&
    Math.abs(springs.hopTurn.value) < eps &&
    Math.abs(springs.hopTurn.velocity) < eps &&
    twistSettled &&
    propRollSettled &&
    lookSettled
  );
}
