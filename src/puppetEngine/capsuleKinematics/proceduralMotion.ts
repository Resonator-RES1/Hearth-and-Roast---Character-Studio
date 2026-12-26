/**
 * Hearth & Roast — Deterministic Procedural Motion Sampler (7 Sim States)
 */

import { smoothstep } from './mathAndDepth';
import type { AnimPresetId, CapsulePhysicsConfig } from '../types';

export interface ProceduralMotionSample {
  hopY: number;
  seatDropY: number;
  squashX: number;
  squashY: number;
  waddleRollDeg: number;
  bodyPitchDeg: number;
  farFootBobY: number;
  nearFootBobY: number;
  farFootStrideX: number;
  nearFootStrideX: number;
  farFootPitchRad: number;
  nearFootPitchRad: number;
  footForwardTuckX: number;
  nearArmDeg: number;
  farArmDeg: number;
  /** Soft-bend elbow curvature angle in degrees (5–10° relaxed Idle/Walk, 45–90° Carry/Pour/Wave) */
  nearElbowBendDeg: number;
  farElbowBendDeg: number;
  headTiltDeg: number;
  lookOffsetX: number;
  lookOffsetY: number;
  isSitting: boolean;
  hairDriverRad: number;
  apronDriverRad: number;
  crownDriverY: number;
}

/** Pure deterministic procedural pose sampler across all 7 main-game simulation states */
export function sampleProceduralMotion(
  animState: AnimPresetId,
  phase: number,
  physics: CapsulePhysicsConfig
): ProceduralMotionSample {
  const wScale = physics.waddleTilt;
  const hScale = physics.hopBounce;

  switch (animState) {
    case 'Walk Waddle': {
      const w = phase * Math.PI * 2.4;
      const farStride = Math.sin(w);
      const nearStride = Math.sin(w + Math.PI);
      const farSwing = Math.max(0, Math.cos(w));
      const nearSwing = Math.max(0, Math.cos(w + Math.PI));
      const stepWave = Math.abs(Math.sin(w));

      const hopY = stepWave * 4.0 * hScale;
      const stretch = (stepWave - 0.45) * 0.03 * hScale;
      const waddleRollDeg = farStride * 3.4 * wScale;

      return {
        hopY,
        seatDropY: 0,
        squashX: 1 - stretch * 0.72,
        squashY: 1 + stretch,
        waddleRollDeg,
        bodyPitchDeg: 2.0,
        farFootBobY: farSwing * 6.8 * hScale,
        nearFootBobY: nearSwing * 6.8 * hScale,
        farFootStrideX: farStride * 14.5,
        nearFootStrideX: nearStride * 14.5,
        farFootPitchRad: -farSwing * Math.cos(w) * 0.24,
        nearFootPitchRad: -nearSwing * Math.cos(w + Math.PI) * 0.24,
        footForwardTuckX: 0,
        nearArmDeg: farStride * 26,
        farArmDeg: nearStride * 26,
        nearElbowBendDeg: 6.5 + Math.abs(farStride) * 3.5,
        farElbowBendDeg: 6.5 + Math.abs(nearStride) * 3.5,
        headTiltDeg: -farStride * 1.3 * wScale,
        lookOffsetX: farStride * 0.04,
        lookOffsetY: -stepWave * 0.03,
        isSitting: false,
        hairDriverRad: -farStride * 0.1 * physics.hairBounce,
        apronDriverRad: -farStride * 0.09 * physics.apronSway,
        crownDriverY: (0.4 - stepWave) * 2.0 * hScale,
      };
    }

    case 'Hop Turn': {
      const cycle = ((phase % 1.15) + 1.15) % 1.15;
      const u = cycle / 1.15;
      let hopY = 0;
      let squashY = 1;
      let waddleRollDeg = 0;
      let armLift = 0;
      let footBob = 0;
      if (u < 0.14) {
        const k = Math.sin((u / 0.14) * Math.PI);
        squashY = 1 - 0.065 * k * hScale;
        armLift = -5 * k;
      } else if (u < 0.56) {
        const air = (u - 0.14) / 0.42;
        const arc = Math.sin(air * Math.PI);
        hopY = arc * 13 * hScale;
        squashY = 1 + arc * 0.06 * hScale;
        waddleRollDeg = Math.sin(air * Math.PI * 2) * 4 * wScale;
        armLift = arc * 22;
        footBob = arc * 7 * hScale;
      } else if (u < 0.78) {
        const land = (u - 0.56) / 0.22;
        const impact = Math.sin(land * Math.PI) * Math.exp(-land * 1.4);
        squashY = 1 - 0.08 * impact * hScale;
        armLift = -4 * impact;
      }
      const squashX = 1 / Math.sqrt(Math.max(0.82, squashY));
      return {
        hopY,
        seatDropY: 0,
        squashX,
        squashY,
        waddleRollDeg,
        bodyPitchDeg: hopY > 2 ? 2.2 : 0,
        farFootBobY: footBob,
        nearFootBobY: footBob * 0.92,
        farFootStrideX: footBob * 0.2,
        nearFootStrideX: -footBob * 0.2,
        farFootPitchRad: footBob * 0.02,
        nearFootPitchRad: footBob * 0.02,
        footForwardTuckX: 0,
        nearArmDeg: armLift,
        farArmDeg: armLift * 0.85,
        nearElbowBendDeg: 10 + Math.abs(armLift) * 0.9,
        farElbowBendDeg: 10 + Math.abs(armLift) * 0.75,
        headTiltDeg: waddleRollDeg * 0.25,
        lookOffsetX: Math.sin(u * Math.PI * 2) * 0.16,
        lookOffsetY: hopY > 1 ? -0.08 : 0.03,
        isSitting: false,
        hairDriverRad: -waddleRollDeg * 0.014 * physics.hairBounce,
        apronDriverRad: -waddleRollDeg * 0.012 * physics.apronSway,
        crownDriverY: (1 - squashY) * 18,
      };
    }

    case 'Carry Serve': {
      const w = phase * Math.PI * 2.05;
      const farStride = Math.sin(w);
      const nearStride = Math.sin(w + Math.PI);
      const farSwing = Math.max(0, Math.cos(w));
      const nearSwing = Math.max(0, Math.cos(w + Math.PI));
      const stepWave = Math.abs(Math.sin(w));

      const hopY = stepWave * 2.6 * hScale;
      const stretch = (stepWave - 0.42) * 0.025 * hScale;
      const waddleRollDeg = farStride * 2.8 * wScale;
      return {
        hopY,
        seatDropY: 0,
        squashX: 1 - stretch * 0.7,
        squashY: 1 + stretch,
        waddleRollDeg,
        bodyPitchDeg: 3.2,
        farFootBobY: farSwing * 7.5 * hScale,
        nearFootBobY: nearSwing * 7.5 * hScale,
        farFootStrideX: farStride * 8.5,
        nearFootStrideX: nearStride * 8.5,
        farFootPitchRad: -farSwing * Math.cos(w) * 0.2,
        nearFootPitchRad: -nearSwing * Math.cos(w + Math.PI) * 0.2,
        footForwardTuckX: 0,
        nearArmDeg: 74 + farStride * 1.8,
        farArmDeg: 26 - farStride * 1.6,
        nearElbowBendDeg: 48 + farStride * 2.5,
        farElbowBendDeg: 45 - farStride * 2.5,
        headTiltDeg: -farStride * 1.0 * wScale,
        lookOffsetX: 0.12,
        lookOffsetY: 0.04,
        isSitting: false,
        hairDriverRad: -farStride * 0.08 * physics.hairBounce,
        apronDriverRad: -farStride * 0.07 * physics.apronSway,
        crownDriverY: (0.4 - stepWave) * 1.6 * hScale,
      };
    }

    case 'Wash Sink': {
      const w = phase * Math.PI * 3.0;
      const scrub = Math.sin(w);
      const bob = Math.sin(w * 2) * 0.5 + 0.5;
      return {
        hopY: bob * 1.4 * hScale,
        seatDropY: 1.5,
        squashX: 1 + (0.5 - bob) * 0.02,
        squashY: 1 - (0.5 - bob) * 0.02,
        waddleRollDeg: scrub * 2.2 * wScale,
        bodyPitchDeg: 6.5,
        farFootBobY: 0,
        nearFootBobY: 0,
        farFootStrideX: 0,
        nearFootStrideX: 0,
        farFootPitchRad: 0,
        nearFootPitchRad: 0,
        footForwardTuckX: 0,
        nearArmDeg: 34 + scrub * 14,
        farArmDeg: 34 - scrub * 14,
        nearElbowBendDeg: 64 + scrub * 10,
        farElbowBendDeg: 62 - scrub * 10,
        headTiltDeg: 3.5 + scrub * 1.5,
        lookOffsetX: 0.1,
        lookOffsetY: 0.24,
        isSitting: false,
        hairDriverRad: -scrub * 0.07 * physics.hairBounce,
        apronDriverRad: -scrub * 0.06 * physics.apronSway,
        crownDriverY: (0.5 - bob) * 1.2,
      };
    }

    case 'Sit & Sip': {
      const cycle = phase * Math.PI * 0.7;
      const sipPulse = smoothstep(0.18, 0.92, Math.sin(cycle) * 0.5 + 0.5);
      const breath = Math.sin(phase * 1.85);
      return {
        hopY: 0,
        seatDropY: 10.5,
        squashX: 1.028 + breath * 0.004,
        squashY: 0.972 - breath * 0.004,
        waddleRollDeg: -sipPulse * 1.8 * wScale,
        bodyPitchDeg: 1.8 + sipPulse * 2.2,
        farFootBobY: 1.5,
        nearFootBobY: 1.5,
        farFootStrideX: 0,
        nearFootStrideX: 0,
        farFootPitchRad: 0,
        nearFootPitchRad: 0,
        footForwardTuckX: 9.5,
        nearArmDeg: 18 + sipPulse * 48,
        farArmDeg: 14,
        nearElbowBendDeg: 45 + sipPulse * 35,
        farElbowBendDeg: 18,
        headTiltDeg: sipPulse * 4.2,
        lookOffsetX: 0.08,
        lookOffsetY: 0.12 - sipPulse * 0.1,
        isSitting: true,
        hairDriverRad: -sipPulse * 0.05 * physics.hairBounce,
        apronDriverRad: 0.04 * physics.apronSway,
        crownDriverY: sipPulse * 0.9,
      };
    }

    case 'Break Rest': {
      const slow = Math.sin(phase * 1.25);
      return {
        hopY: 0,
        seatDropY: 5,
        squashX: 1.018 - slow * 0.005,
        squashY: 0.982 + slow * 0.005,
        waddleRollDeg: slow * 0.9 * wScale,
        bodyPitchDeg: 2.2,
        farFootBobY: 0,
        nearFootBobY: 0,
        farFootStrideX: 0,
        nearFootStrideX: 0,
        farFootPitchRad: 0,
        nearFootPitchRad: 0,
        footForwardTuckX: 2.5,
        nearArmDeg: 48 + slow * 1.6,
        farArmDeg: 10 - slow * 1.2,
        nearElbowBendDeg: 44 + slow * 1.8,
        farElbowBendDeg: 12 - slow * 1.1,
        headTiltDeg: -3 + slow * 1.2,
        lookOffsetX: 0.04,
        lookOffsetY: 0.14,
        isSitting: false,
        hairDriverRad: -slow * 0.025 * physics.hairBounce,
        apronDriverRad: -slow * 0.02 * physics.apronSway,
        crownDriverY: -slow * 0.35,
      };
    }

    case 'Idle':
    default: {
      const breath = Math.sin(phase * 1.85);
      const sway = Math.sin(phase * 0.95);
      return {
        hopY: Math.max(0, breath) * 0.35 * hScale,
        seatDropY: 0,
        squashX: 1 - breath * 0.005,
        squashY: 1 + breath * 0.005,
        waddleRollDeg: sway * 0.75 * wScale,
        bodyPitchDeg: 0,
        farFootBobY: 0,
        nearFootBobY: 0,
        farFootStrideX: 0,
        nearFootStrideX: 0,
        farFootPitchRad: 0,
        nearFootPitchRad: 0,
        footForwardTuckX: 0,
        nearArmDeg: breath * 1.5,
        farArmDeg: -breath * 1.5,
        nearElbowBendDeg: 6.5 + breath * 1.0,
        farElbowBendDeg: 6.5 - breath * 1.0,
        headTiltDeg: sway * 0.85,
        lookOffsetX: sway * 0.035,
        lookOffsetY: -breath * 0.015,
        isSitting: false,
        hairDriverRad: -sway * 0.028 * physics.hairBounce,
        apronDriverRad: -sway * 0.022 * physics.apronSway,
        crownDriverY: -breath * 0.28,
      };
    }
  }
}
