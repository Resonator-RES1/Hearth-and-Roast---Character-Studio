import { clamp, type CapsuleGeometryMetrics } from '../capsuleEngine';
import { drawCuratedBottom } from '../curatedBottomRenderer';
import {
  drawCuratedBezierArm,
  drawCuratedFootwear,
  drawCuratedGarment,
  drawCuratedHairBack,
  drawCuratedProp,
  shadeHexColor,
} from '../curatedWardrobeRenderer';
import { getPieceUvBounds, type PieceUvBounds } from '../paintedAssets';
import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
  PaintableWardrobeSlotId,
  VectorPathShape,
  WardrobeLayerFitContext,
} from '../types';
import { renderPieceWithPaintedVectors } from './stickerBuffers';

export interface PuppetLayerDrawContext {
  ctx: CanvasRenderingContext2D;
  frame: CapsuleEvaluatedFrame;
  preset: CapsuleRigPreset;
  m: CapsuleGeometryMetrics;
  fit: WardrobeLayerFitContext;
  capsulePath2D: Path2D;
  isFront: boolean;
  hasHat: boolean;
  ink: string;
  sw: number;
  woolHex: string;
  feetHex: string;
  footwearHex: string;
  footwearAccentHex: string;
  garmentHex: string;
  garmentAccentHex: string;
  bottomHex: string;
  bottomAccentHex: string;
  apronHex: string;
  apronAccentHex: string;
  scarfHex: string;
  scarfAccentHex: string;
  hairHex: string;
  hairAccentHex: string;
  eyewearHex: string;
  eyewearAccentHex: string;
  hatHex: string;
  hatAccentHex: string;
  resolvePaintedVectors: (
    slotId: PaintableWardrobeSlotId
  ) => { shapes: VectorPathShape[]; bounds: PieceUvBounds } | null;
  withOpacity: (id: CapsuleLayerId, fn: () => void) => void;
}

export function drawLowerPuppetLayer(
  dc: PuppetLayerDrawContext,
  layerId: CapsuleLayerId
): boolean {
  const {
    ctx,
    frame,
    preset,
    m,
    fit,
    capsulePath2D,
    isFront,
    ink,
    sw,
    woolHex,
    feetHex,
    footwearHex,
    footwearAccentHex,
    garmentHex,
    garmentAccentHex,
    bottomHex,
    bottomAccentHex,
    hairHex,
    hairAccentHex,
    resolvePaintedVectors,
    withOpacity,
  } = dc;
  const { wardrobe, proportions } = preset;

  switch (layerId) {
    case 'L01': {
      // Floor contact shadow grounded cleanly inside 1×1 tile footprint on Y = 0
      withOpacity('L01', () => {
        const s = frame.shadowScale;
        ctx.beginPath();
        ctx.ellipse(0, 2, 34 * proportions.capsuleWidth * s, 10.2 * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 18, 20, 0.34)';
        ctx.fill();
      });
      return true;
    }

    case 'L02': {
      // Stub feet & curated footwear grounded at 0.00H
      withOpacity('L02', () => {
        const drawFoot = (
          node: typeof frame.nodes.farFoot,
          bobY: number,
          isFar: boolean
        ) => {
          if (bobY > 0.6) {
            const liftNorm = clamp(bobY / 12, 0, 1);
            ctx.beginPath();
            ctx.ellipse(
              node.x + 1.5,
              (isFar ? -5.5 : 0.5) + 3.2,
              10.5 * (1 - liftNorm * 0.24) * node.scaleX,
              3.4 * (1 - liftNorm * 0.24) * node.scaleY,
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = `rgba(12, 18, 20, ${0.22 * (1 - liftNorm * 0.45)})`;
            ctx.fill();
          }

          ctx.save();
          ctx.translate(node.x, node.y);
          ctx.rotate(node.rotation);
          ctx.scale(node.scaleX, node.scaleY);

          if (wardrobe.footwearStyle !== 'none') {
            const paintedFoot = resolvePaintedVectors('footwear');
            renderPieceWithPaintedVectors(
              ctx,
              paintedFoot?.bounds ?? getPieceUvBounds('footwear', m, fit),
              paintedFoot?.shapes ?? null,
              (tCtx) =>
                drawCuratedFootwear(
                  tCtx,
                  wardrobe.footwearStyle,
                  footwearHex,
                  footwearAccentHex,
                  ink,
                  sw,
                  isFront,
                  isFar
                ),
              (tCtx) =>
                drawCuratedFootwear(
                  tCtx,
                  wardrobe.footwearStyle,
                  '#FFFFFF',
                  '#FFFFFF',
                  ink,
                  sw,
                  isFront,
                  isFar
                )
            );
          } else {
            // Bare mochi stub feet (flat 2-tone cel + uniform #2B1B17 ink)
            const toePull = isFront ? 13.0 : 12.2;
            const heelPull = isFront ? -9.0 : -9.8;
            ctx.beginPath();
            ctx.moveTo(heelPull, -1.2);
            ctx.bezierCurveTo(heelPull - 0.8, -11.8, toePull - 3.0, -11.8, toePull - 0.8, -3.0);
            ctx.quadraticCurveTo(toePull + 1.4, 2.2, toePull - 3.2, 4.2);
            ctx.lineTo(heelPull + 2.4, 4.2);
            ctx.quadraticCurveTo(heelPull - 0.5, 4.0, heelPull, -1.2);
            ctx.closePath();
            ctx.fillStyle = shadeHexColor(feetHex, isFar ? -20 : 0);
            ctx.fill();
            ctx.save();
            ctx.clip();
            ctx.fillStyle = shadeHexColor(feetHex, isFar ? -34 : -18);
            ctx.fillRect(heelPull - 2, 1.0, toePull - heelPull + 6, 4.0);
            ctx.restore();
            ctx.strokeStyle = ink;
            ctx.lineWidth = sw;
            ctx.lineJoin = 'round';
            ctx.stroke();
          }
          ctx.restore();
        };

        drawFoot(frame.nodes.farFoot, frame.farFootBobY, true);
        drawFoot(frame.nodes.nearFoot, frame.nearFootBobY, false);
      });
      return true;
    }

    case 'L03': {
      // Back Hair trailing behind torso/shoulders (visible on all 4 angles, follows headBob/tilt)
      if (wardrobe.hairBackStyle === 'none') return true;
      withOpacity('L03', () => {
        const l = frame.layers.L03;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        const paintedHairBack = resolvePaintedVectors('hairBack');
        renderPieceWithPaintedVectors(
          ctx,
          paintedHairBack?.bounds ?? getPieceUvBounds('hairBack', m, fit),
          paintedHairBack?.shapes ?? null,
          (tCtx) =>
            drawCuratedHairBack(
              tCtx,
              m,
              wardrobe.hairBackStyle,
              hairHex,
              hairAccentHex,
              ink,
              sw,
              isFront,
              fit
            ),
          (tCtx) =>
            drawCuratedHairBack(
              tCtx,
              m,
              wardrobe.hairBackStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              fit
            )
        );
        ctx.restore();
      });
      return true;
    }

    case 'L04': {
      // Off-Hand Prop bound to far Bézier arm (L05)
      if (wardrobe.offHandPropStyle === 'none') return true;
      withOpacity('L04', () => {
        const l = frame.layers.L04;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        drawCuratedProp(ctx, wardrobe.offHandPropStyle, ink, sw);
        ctx.restore();
      });
      return true;
    }

    case 'L05': {
      // Far Arm (+ Sleeve inherited from L07b armholeSocket & sleeveCuff)
      withOpacity('L05', () => {
        drawCuratedBezierArm(ctx, {
          curve: frame.farArmCurve,
          sleeveRule: frame.sleeveRule,
          garmentHex,
          garmentAccentHex,
          woolHex,
          inkHex: ink,
          inkWidth: sw,
          isFar: true,
          armDiam: fit.anchors.armDiam,
          armSleeve: frame.seamAnchors.farArmSleeve,
        });
      });
      return true;
    }

    case 'L06': {
      // Base Capsule Body — crisp flat fill + single hard-edged 2-tone cel shadow (Rule 3)
      withOpacity('L06', () => {
        const com = frame.nodes.bodyCom;
        ctx.save();
        ctx.translate(com.x, com.y);
        ctx.rotate(com.rotation);
        ctx.scale(com.scaleX, com.scaleY);

        ctx.fillStyle = woolHex;
        ctx.fill(capsulePath2D);

        // Hard-edged 2-tone cel shadow crescent on shadow side (zero blur/airbrush!)
        ctx.save();
        ctx.clip(capsulePath2D);
        ctx.fillStyle = shadeHexColor(woolHex, -20);
        ctx.beginPath();
        ctx.ellipse(
          m.midHalfW * 0.92,
          m.crownLocalY + m.bodyHeight * 0.56,
          m.baseHalfW * 0.88,
          m.bodyHeight * 0.72,
          0.08,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.fillStyle = woolHex;
        ctx.beginPath();
        ctx.ellipse(
          m.midHalfW * 0.42,
          m.crownLocalY + m.bodyHeight * 0.52,
          m.baseHalfW * 0.92,
          m.bodyHeight * 0.74,
          0.05,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Soft flat lower grounding shadow along belly curve
        ctx.fillStyle = shadeHexColor(woolHex, -16);
        ctx.fillRect(-m.baseHalfW - 8, m.bottomLocalY - 12, (m.baseHalfW + 8) * 2, 22);
        ctx.restore();

        // Crisp uniform warm espresso ink outline (#2B1B17)
        ctx.strokeStyle = ink;
        ctx.lineWidth = sw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(capsulePath2D);
        ctx.restore();
      });
      return true;
    }

    case 'L07a': {
      // Lower Body Garment — clipped strictly inside L06 single-bean silhouette (no leg bifurcation)
      const bottomStyle = wardrobe.bottomStyle ?? 'none';
      if (bottomStyle === 'none') return true;
      withOpacity('L07a', () => {
        const com = frame.nodes.bodyCom;
        const paintedBottom = resolvePaintedVectors('bottom');
        ctx.save();
        ctx.translate(com.x, com.y);
        ctx.rotate(com.rotation);
        ctx.scale(com.scaleX, com.scaleY);

        ctx.save();
        ctx.clip(capsulePath2D);
        renderPieceWithPaintedVectors(
          ctx,
          paintedBottom?.bounds ?? getPieceUvBounds('bottom', m, fit),
          paintedBottom?.shapes ?? null,
          (tCtx) =>
            drawCuratedBottom(
              tCtx,
              m,
              bottomStyle,
              bottomHex,
              bottomAccentHex,
              ink,
              sw,
              isFront,
              frame.spineBend,
              { ...fit, tucked: frame.tucked, seamAnchors: frame.seamAnchors }
            ),
          (tCtx) =>
            drawCuratedBottom(
              tCtx,
              m,
              bottomStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              frame.spineBend,
              { ...fit, tucked: frame.tucked, seamAnchors: frame.seamAnchors }
            )
        );
        ctx.restore();

        // Re-stroke L06 outer silhouette once so garment fills stay razor-sharp inside uniform ink
        ctx.strokeStyle = ink;
        ctx.lineWidth = sw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(capsulePath2D);
        ctx.restore();
      });
      return true;
    }

    case 'L07b': {
      // Upper Body Garment — clipped strictly inside L06 single-bean silhouette
      if (wardrobe.garmentStyle === 'none') return true;
      withOpacity('L07b', () => {
        const com = frame.nodes.bodyCom;
        const paintedGarment = resolvePaintedVectors('garment');
        ctx.save();
        ctx.translate(com.x, com.y);
        ctx.rotate(com.rotation);
        ctx.scale(com.scaleX, com.scaleY);

        ctx.save();
        ctx.clip(capsulePath2D);
        renderPieceWithPaintedVectors(
          ctx,
          paintedGarment?.bounds ?? getPieceUvBounds('garment', m, fit),
          paintedGarment?.shapes ?? null,
          (tCtx) =>
            drawCuratedGarment(
              tCtx,
              m,
              wardrobe.garmentStyle,
              garmentHex,
              garmentAccentHex,
              ink,
              sw,
              isFront,
              frame.spineBend,
              { ...fit, tucked: frame.tucked, seamAnchors: frame.seamAnchors }
            ),
          (tCtx) =>
            drawCuratedGarment(
              tCtx,
              m,
              wardrobe.garmentStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              frame.spineBend,
              { ...fit, tucked: frame.tucked, seamAnchors: frame.seamAnchors }
            )
        );
        ctx.restore();

        // Preserve uniform outer espresso ink contour over L06 silhouette
        ctx.strokeStyle = ink;
        ctx.lineWidth = sw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(capsulePath2D);
        ctx.restore();
      });
      return true;
    }

    default:
      return false;
  }
}
