import {
  PAPER_CUTOUT_COLOR,
  PAPER_CUTOUT_DEFAULT_ENABLED,
  PAPER_CUTOUT_RADIUS_PX,
} from '../constants';
import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
} from '../types';
import {
  drawCapsulePuppetCore,
  drawPaperCutoutHalo,
  drawTintedOnionGhost,
} from './puppetCore';
import {
  drawFloorShadowPass,
  drawLookTargetReticle,
  drawSkeletonOverlay,
} from './stageOverlays';
import {
  EMPTY_LAYER_SET,
  FULL_LAYER_OPACITY,
  hasNonShadowLayers,
  hiddenWithNoShadow,
  soloWithoutShadow,
  type RenderCapsulePuppetOptions,
  type RenderCapsuleStageParams,
} from './stageTypes';
import { getDefaultPaperCutoutBuffer } from './stickerBuffers';

export function renderCapsuleStageFrame(params: RenderCapsuleStageParams): void {
  const {
    ctx,
    overlayCtx,
    clearTransparent = false,
    staticCanvas,
    stickerBuffer,
    dpr,
    views,
    ghostFrames,
    onionPrevFrames,
    onionNextFrames,
    preset,
    hiddenLayers,
    soloLayers,
    layerOpacity,
    useStickerFilter,
    showGhosts,
    showSkeleton,
    debugDepth,
    solvedDepthByDir,
    hoveredNodeKey,
    activeDragKey,
    lookTargetOffset,
    onBeforeOverlayView,
  } = params;

  const hudCtx = overlayCtx ?? ctx;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (clearTransparent) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  } else if (staticCanvas) {
    ctx.drawImage(staticCanvas, 0, 0);
  } else {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  if (overlayCtx) {
    overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
    overlayCtx.clearRect(0, 0, overlayCtx.canvas.width, overlayCtx.canvas.height);
  }

  for (const view of views) {
    const clip = view.clipRect;
    if (clip) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();

      hudCtx.save();
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hudCtx.beginPath();
      hudCtx.rect(clip.x, clip.y, clip.w, clip.h);
      hudCtx.clip();
    }

    // Rest-pose ghost silhouette
    if (showGhosts && ghostFrames && stickerBuffer) {
      drawTintedOnionGhost(
        hudCtx,
        stickerBuffer,
        view,
        ghostFrames[view.dir],
        preset,
        hiddenLayers,
        soloLayers,
        layerOpacity,
        dpr,
        '#7DD4C8',
        0.16
      );
    }

    if (onionPrevFrames && stickerBuffer) {
      drawTintedOnionGhost(
        hudCtx,
        stickerBuffer,
        view,
        onionPrevFrames[view.dir],
        preset,
        hiddenLayers,
        soloLayers,
        layerOpacity,
        dpr,
        '#D4603A',
        0.2
      );
    }

    if (onionNextFrames && stickerBuffer) {
      drawTintedOnionGhost(
        hudCtx,
        stickerBuffer,
        view,
        onionNextFrames[view.dir],
        preset,
        hiddenLayers,
        soloLayers,
        layerOpacity,
        dpr,
        '#52B3A6',
        0.2
      );
    }

    // Subtle white paper cutout border pass (enabled by default across characters).
    // Renders L01 floor shadow underneath first, then a HiDPI die-cut silhouette halo,
    // and finally the untouched native vector character directly onto ctx at full DPR.
    const effectiveUseSticker = useStickerFilter ?? PAPER_CUTOUT_DEFAULT_ENABLED;
    const activeStickerBuffer = effectiveUseSticker
      ? stickerBuffer ?? getDefaultPaperCutoutBuffer(view.scale * dpr)
      : null;

    if (effectiveUseSticker && activeStickerBuffer) {
      drawFloorShadowPass(
        ctx,
        view.frame,
        preset,
        hiddenLayers,
        soloLayers,
        layerOpacity,
        view.cx,
        view.floorY,
        view.scale,
        view.mirror,
        dpr
      );

      if (hasNonShadowLayers(soloLayers)) {
        const silhouetteHidden = hiddenWithNoShadow(hiddenLayers);
        const silhouetteSolo = soloWithoutShadow(soloLayers);

        drawPaperCutoutHalo(
          ctx,
          activeStickerBuffer,
          view.frame,
          preset,
          silhouetteHidden,
          silhouetteSolo,
          layerOpacity,
          {
            originX: view.cx,
            originY: view.floorY,
            scale: view.scale,
            mirror: view.mirror,
            dpr,
            color: PAPER_CUTOUT_COLOR,
            radius: PAPER_CUTOUT_RADIUS_PX,
          }
        );

        // Main Ligne Claire vector puppet pass — rendered directly at native DPR
        ctx.save();
        ctx.setTransform(
          view.scale * view.mirror * dpr,
          0,
          0,
          view.scale * dpr,
          view.cx * dpr,
          view.floorY * dpr
        );
        drawCapsulePuppetCore(
          ctx,
          view.frame,
          preset,
          silhouetteHidden,
          silhouetteSolo,
          layerOpacity
        );
        ctx.restore();
      }
    } else {
      // Main Ligne Claire puppet pass (no paper cutout)
      ctx.save();
      ctx.setTransform(
        view.scale * view.mirror * dpr,
        0,
        0,
        view.scale * dpr,
        view.cx * dpr,
        view.floorY * dpr
      );
      drawCapsulePuppetCore(ctx, view.frame, preset, hiddenLayers, soloLayers, layerOpacity);
      ctx.restore();
    }

    if (onBeforeOverlayView) {
      onBeforeOverlayView(hudCtx, view);
    }

    if (lookTargetOffset) {
      hudCtx.save();
      hudCtx.setTransform(
        view.scale * view.mirror * dpr,
        0,
        0,
        view.scale * dpr,
        view.cx * dpr,
        view.floorY * dpr
      );
      drawLookTargetReticle(hudCtx, view.frame, lookTargetOffset);
      hudCtx.restore();
    }

    if (showSkeleton) {
      hudCtx.save();
      hudCtx.setTransform(
        view.scale * view.mirror * dpr,
        0,
        0,
        view.scale * dpr,
        view.cx * dpr,
        view.floorY * dpr
      );
      drawSkeletonOverlay(hudCtx, view.frame, hoveredNodeKey, activeDragKey);
      hudCtx.restore();
    }

    if (debugDepth && solvedDepthByDir) {
      const depth = solvedDepthByDir[view.dir];
      const bx = view.cx - 52;
      const by = (clip ? clip.y : 0) + 12;
      hudCtx.save();
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hudCtx.fillStyle = 'rgba(14, 22, 23, 0.85)';
      hudCtx.strokeStyle = 'rgba(82, 179, 166, 0.45)';
      hudCtx.lineWidth = 1;
      hudCtx.beginPath();
      hudCtx.roundRect(bx, by, 108, 18, 4);
      hudCtx.fill();
      hudCtx.stroke();
      hudCtx.font = '600 9.5px ui-monospace, monospace';
      hudCtx.fillStyle = '#8AE0D4';
      hudCtx.textAlign = 'center';
      hudCtx.fillText(
        `${depth.ordered.length} active · ${depth.culled.size} culled`,
        bx + 54,
        by + 12
      );
      hudCtx.restore();
    }

    if (clip) {
      hudCtx.restore();
      ctx.restore();
    }
  }
}

export function renderCapsulePuppetToContext(
  ctx: CanvasRenderingContext2D,
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  options: RenderCapsulePuppetOptions = {}
): void {
  const dpr = options.dpr ?? 1;
  const scale = options.scale ?? 1;
  const logicalW = ctx.canvas.width / dpr;
  const logicalH = ctx.canvas.height / dpr;
  const originX = options.originX ?? logicalW * 0.5;
  const originY = options.originY ?? logicalH - 28;
  const clear = options.clear ?? true;
  const includeShadow = options.includeShadow ?? true;

  if (clear) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  const baseHidden = options.hiddenLayers ?? EMPTY_LAYER_SET;
  const hiddenLayers = includeShadow ? baseHidden : hiddenWithNoShadow(baseHidden);
  const soloLayers = options.soloLayers ?? EMPTY_LAYER_SET;
  const layerOpacity: Record<CapsuleLayerId, number> = options.layerOpacity
    ? { ...FULL_LAYER_OPACITY, ...options.layerOpacity }
    : FULL_LAYER_OPACITY;

  const usePaperCutout = options.useStickerFilter ?? PAPER_CUTOUT_DEFAULT_ENABLED;
  const activeBuffer = usePaperCutout
    ? options.stickerBuffer ?? getDefaultPaperCutoutBuffer(scale * dpr)
    : null;

  if (usePaperCutout && activeBuffer) {
    drawFloorShadowPass(
      ctx,
      frame,
      preset,
      hiddenLayers,
      soloLayers,
      layerOpacity,
      originX,
      originY,
      scale,
      frame.mirrorX,
      dpr
    );

    if (hasNonShadowLayers(soloLayers)) {
      const silhouetteHidden = hiddenWithNoShadow(hiddenLayers);
      const silhouetteSolo = soloWithoutShadow(soloLayers);

      drawPaperCutoutHalo(
        ctx,
        activeBuffer,
        frame,
        preset,
        silhouetteHidden,
        silhouetteSolo,
        layerOpacity,
        {
          originX,
          originY,
          scale,
          mirror: frame.mirrorX,
          dpr,
          color: options.stickerColor ?? PAPER_CUTOUT_COLOR,
          radius: options.stickerRadius ?? PAPER_CUTOUT_RADIUS_PX,
        }
      );

      ctx.save();
      ctx.setTransform(
        scale * frame.mirrorX * dpr,
        0,
        0,
        scale * dpr,
        originX * dpr,
        originY * dpr
      );
      drawCapsulePuppetCore(ctx, frame, preset, silhouetteHidden, silhouetteSolo, layerOpacity);
      ctx.restore();
    }
    return;
  }

  ctx.save();
  ctx.setTransform(
    scale * frame.mirrorX * dpr,
    0,
    0,
    scale * dpr,
    originX * dpr,
    originY * dpr
  );
  drawCapsulePuppetCore(ctx, frame, preset, hiddenLayers, soloLayers, layerOpacity);
  ctx.restore();
}
