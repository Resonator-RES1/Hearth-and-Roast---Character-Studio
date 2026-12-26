import {
  drawCuratedApron,
  drawCuratedBezierArm,
  drawCuratedEyewear,
  drawCuratedFaceFallback,
  drawCuratedHairCrown,
  drawCuratedHairExtension,
  drawCuratedHairFront,
  drawCuratedHeadwear,
  drawCuratedProp,
  drawCuratedScarfOrBag,
} from '../curatedWardrobeRenderer';
import { drawExpressiveFace } from '../expressionRenderer';
import { getPieceUvBounds } from '../paintedAssets';
import type { CapsuleLayerId } from '../types';
import type { PuppetLayerDrawContext } from './puppetLowerLayers';
import { renderPieceWithPaintedVectors } from './stickerBuffers';

export function drawUpperPuppetLayer(
  dc: PuppetLayerDrawContext,
  layerId: CapsuleLayerId
): void {
  const {
    ctx,
    frame,
    preset,
    m,
    fit,
    isFront,
    hasHat,
    ink,
    sw,
    woolHex,
    garmentHex,
    garmentAccentHex,
    apronHex,
    apronAccentHex,
    scarfHex,
    scarfAccentHex,
    hairHex,
    hairAccentHex,
    eyewearHex,
    eyewearAccentHex,
    hatHex,
    hatAccentHex,
    resolvePaintedVectors,
    withOpacity,
  } = dc;
  const { wardrobe, finish } = preset;

  switch (layerId) {
    case 'L08': {
      // Apron Overlay — wraps strictly outside L07 Garment
      if (wardrobe.apronStyle === 'none') break;
      withOpacity('L08', () => {
        const l = frame.layers.L08;
        const paintedApron = resolvePaintedVectors('apron');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedApron?.bounds ?? getPieceUvBounds('apron', m, fit),
          paintedApron?.shapes ?? null,
          (tCtx) =>
            drawCuratedApron(
              tCtx,
              m,
              wardrobe.apronStyle,
              apronHex,
              apronAccentHex,
              ink,
              sw,
              isFront,
              frame.spineBend,
              fit
            ),
          (tCtx) =>
            drawCuratedApron(
              tCtx,
              m,
              wardrobe.apronStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              frame.spineBend,
              fit
            )
        );
        ctx.restore();
      });
      break;
    }

    case 'L09': {
      // Neckwear / Scarf / Satchel — wraps cleanly over BOTH L07 and L08 straps!
      if (wardrobe.scarfOrBagStyle === 'none') break;
      withOpacity('L09', () => {
        const l = frame.layers.L09;
        const paintedScarf = resolvePaintedVectors('scarfOrBag');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedScarf?.bounds ?? getPieceUvBounds('scarfOrBag', m, fit),
          paintedScarf?.shapes ?? null,
          (tCtx) =>
            drawCuratedScarfOrBag(
              tCtx,
              m,
              wardrobe.scarfOrBagStyle,
              scarfHex,
              scarfAccentHex,
              ink,
              sw,
              isFront,
              frame.spineBend,
              fit
            ),
          (tCtx) =>
            drawCuratedScarfOrBag(
              tCtx,
              m,
              wardrobe.scarfOrBagStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              frame.spineBend,
              fit
            )
        );
        ctx.restore();
      });
      break;
    }

    case 'L10': {
      // Base Crown / Side Cap — stays visible under headwear & tracks headBob/tilt
      const hasBackHair = wardrobe.hairBackStyle !== 'none';
      const effectiveCrownStyle =
        wardrobe.hairCrownStyle && wardrobe.hairCrownStyle !== 'none'
          ? wardrobe.hairCrownStyle
          : hasBackHair || (!hasHat && wardrobe.hairExtensionStyle && wardrobe.hairExtensionStyle !== 'none')
            ? 'short_crop'
            : 'none';
      if (effectiveCrownStyle === 'none') break;
      withOpacity('L10', () => {
        const l = frame.layers.L10;
        const paintedCrown = resolvePaintedVectors('hairCrown');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedCrown?.bounds ?? getPieceUvBounds('hairCrown', m, fit),
          paintedCrown?.shapes ?? null,
          (tCtx) =>
            drawCuratedHairCrown(
              tCtx,
              m,
              effectiveCrownStyle,
              hairHex,
              ink,
              sw,
              isFront,
              hasHat,
              hasBackHair,
              fit
            ),
          (tCtx) =>
            drawCuratedHairCrown(
              tCtx,
              m,
              effectiveCrownStyle,
              '#FFFFFF',
              ink,
              sw,
              isFront,
              hasHat,
              hasBackHair,
              fit
            )
        );
        ctx.restore();
      });
      break;
    }

    case 'L11': {
      // Face & Eyewear (SE / SW only — 3/4 foreshortened eyes + scaled eyewear)
      if (!isFront) break;
      withOpacity('L11', () => {
        const l = frame.layers.L11;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        if (frame.expression.liveFaceEnabled) {
          drawExpressiveFace(ctx, frame.expression, -11.4, 9.6, ink, finish);
        } else {
          drawCuratedFaceFallback(ctx, wardrobe.faceStyle, ink);
        }
        if (wardrobe.eyewearStyle !== 'none') {
          const paintedEyewear = resolvePaintedVectors('eyewear');
          renderPieceWithPaintedVectors(
            ctx,
            paintedEyewear?.bounds ?? getPieceUvBounds('eyewear', m, fit),
            paintedEyewear?.shapes ?? null,
            (tCtx) =>
              drawCuratedEyewear(
                tCtx,
                wardrobe.eyewearStyle,
                eyewearHex,
                eyewearAccentHex,
                sw
              ),
            (tCtx) =>
              drawCuratedEyewear(
                tCtx,
                wardrobe.eyewearStyle,
                '#FFFFFF',
                '#FFFFFF',
                sw
              )
          );
        }
        ctx.restore();
      });
      break;
    }

    case 'L12': {
      // Front Fringe / Bangs (SE / SW only — tracks headBob/tilt & peeks naturally under hats)
      if (!isFront || wardrobe.hairFrontStyle === 'none') break;
      withOpacity('L12', () => {
        const l = frame.layers.L12;
        const paintedFront = resolvePaintedVectors('hairFront');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedFront?.bounds ?? getPieceUvBounds('hairFront', m, fit),
          paintedFront?.shapes ?? null,
          (tCtx) =>
            drawCuratedHairFront(tCtx, m, wardrobe.hairFrontStyle, hairHex, ink, sw, hasHat, fit),
          (tCtx) =>
            drawCuratedHairFront(tCtx, m, wardrobe.hairFrontStyle, '#FFFFFF', ink, sw, hasHat, fit)
        );
        ctx.restore();
      });
      break;
    }

    case 'L13': {
      // Hair Extension (top bun, ponytail, twin puffs, ahoge) — AUTO-HIDDEN when L14 Headwear equipped!
      if (hasHat || !wardrobe.hairExtensionStyle || wardrobe.hairExtensionStyle === 'none') break;
      withOpacity('L13', () => {
        const l = frame.layers.L13;
        const paintedExt = resolvePaintedVectors('hairExtension');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedExt?.bounds ?? getPieceUvBounds('hairExtension', m, fit),
          paintedExt?.shapes ?? null,
          (tCtx) =>
            drawCuratedHairExtension(
              tCtx,
              wardrobe.hairExtensionStyle!,
              hairHex,
              hairAccentHex,
              ink,
              sw,
              isFront,
              fit
            ),
          (tCtx) =>
            drawCuratedHairExtension(
              tCtx,
              wardrobe.hairExtensionStyle!,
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
      break;
    }

    case 'L14': {
      // Headwear — layer-aware volume sitting cleanly over L10/L12 hair
      if (wardrobe.hatStyle === 'none') break;
      withOpacity('L14', () => {
        const l = frame.layers.L14;
        const paintedHat = resolvePaintedVectors('headwear');
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        ctx.scale(l.scaleX, l.scaleY);
        renderPieceWithPaintedVectors(
          ctx,
          paintedHat?.bounds ?? getPieceUvBounds('headwear', m, fit),
          paintedHat?.shapes ?? null,
          (tCtx) =>
            drawCuratedHeadwear(
              tCtx,
              wardrobe.hatStyle,
              hatHex,
              hatAccentHex,
              ink,
              sw,
              isFront,
              m.topHalfW,
              fit
            ),
          (tCtx) =>
            drawCuratedHeadwear(
              tCtx,
              wardrobe.hatStyle,
              '#FFFFFF',
              '#FFFFFF',
              ink,
              sw,
              isFront,
              m.topHalfW,
              fit
            )
        );
        ctx.restore();
      });
      break;
    }

    case 'L15': {
      // Near Arm (+ Sleeve inherited from L07b armholeSocket & sleeveCuff)
      withOpacity('L15', () => {
        drawCuratedBezierArm(ctx, {
          curve: frame.nearArmCurve,
          sleeveRule: frame.sleeveRule,
          garmentHex,
          garmentAccentHex,
          woolHex,
          inkHex: ink,
          inkWidth: sw,
          isFar: false,
          armDiam: fit.anchors.armDiam,
          armSleeve: frame.seamAnchors.nearArmSleeve,
        });
      });
      break;
    }

    case 'L16': {
      // Main-Hand Prop (single-hand nearHand socket, or two-handed midpoint between farHand & nearHand)
      if (wardrobe.mainPropStyle === 'none') break;
      withOpacity('L16', () => {
        const l = frame.layers.L16;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rotation);
        drawCuratedProp(ctx, wardrobe.mainPropStyle, ink, sw);
        ctx.restore();
      });
      break;
    }
  }
}
