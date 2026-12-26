/**
 * Hearth & Roast — Isolated @pixi/3d Diorama Specimen Viewport Engine
 *
 * Hosts a dedicated PixiJS v8 + `@pixi/3d` orthographic 2:1 dimetric stage shared by
 * BOTH the Buildings & Rooms Workbench and the Props & Assets Workbench.
 *
 * Unified Look-Dev Capabilities:
 * - Drives `View3D` tone mapping (`aces` | `reinhard` | `none`) & linear `exposure`.
 * - Calibrated 4-light look-dev rig: directional Key Sun, opposing Rim/Fill, Ambient,
 *   Hemisphere environment, and warm local Hearth/Sconce `PointLight` bounce.
 * - Live ink-outline visibility toggling without rebuilding geometry buffers.
 * - Smooth interactive pointer orbit (`yawOffsetDeg`, `pitchOffsetDeg`) layered cleanly
 *   on top of the 4 canonical isometric quadrants (`SE`, `SW`, `NW`, `NE`).
 * - React StrictMode safe teardown & zero global resource destruction.
 */

import { Application, Point } from 'pixi.js';
import {
  AmbientLight,
  Container3D,
  DirectionalLight,
  PointLight,
  Ray,
  Vector3,
  View3D,
  getAttributeData,
  type Hemisphere,
  type Mesh3D,
  type RaycastHit3D,
} from '@pixi/3d';
import {
  MaterialRegistry,
  PropAnimator,
  buildDecorProps3DScene,
  dioramaPixi3DCamera,
  dioramaProps,
  dioramaStyles,
  dioramaSwatches,
} from '../../diorama-core';
import type { RegistryMaterialId, TexturePackConfig } from '../../diorama-core/dioramaMaterials';
import type { StylePackId, SwatchOverridesRecord } from '../../diorama-core/swatches';
import type { BuiltDecorPropScene } from '../../diorama-core/dioramaProps/decorPropBuilder';
import type { CameraAngle } from '../../diorama-core/dioramaSpatial/types';
import { detectRendererCapabilities } from '../../shell';
import type {
  BlueprintMaterialSlot,
  ProjectedBlueprintAnchor,
} from '../dioramaBlueprint/materialSlot';
import type { EvaluatedLightingRig } from '../dioramaLogic/dioramaShaderSystem';
import type {
  CompiledRoomSpecimen,
  PropSpecimenSceneInputs,
} from '../dioramaLogic/dioramaSpecimens';
import {
  buildAdaptivePropPedestal,
  buildStageCompassRing,
  buildWallSubGridOverlay,
  mountCompiledRoomMeshes,
  mountCompiledSmartProps,
  type MountedBlueprintSubMesh,
  type MountedSpecimenGroup,
  type SubGridOverlayOptions,
} from './dioramaMeshBridge';
import {
  serializeMeshBatchesToObj,
  type ObjMeshBatchInput,
} from '../dioramaExport/dioramaExportCore';

export interface DioramaViewportOptions {
  testId: string;
  initialTextureConfig?: TexturePackConfig;
}

export interface DioramaCameraParams {
  angle: CameraAngle;
  zoom: number;
  focusWorld: { wx: number; wy: number; wz: number };
  tileHalfW?: number;
  /** Optional interactive orbit yaw offset in degrees around vertical axis */
  yawOffsetDeg?: number;
  /** Optional interactive elevation pitch offset in degrees */
  pitchOffsetDeg?: number;
}

export interface BlueprintEngineParams {
  active: boolean;
  /** Target explode factor in [0, 1] */
  targetExplode: number;
  hoveredSlotId: string | null;
  selectedSlotId: string | null;
  slots: readonly BlueprintMaterialSlot[];
  activePackId?: StylePackId;
  swatchOverrides?: SwatchOverridesRecord;
  onProjectedAnchors?: (anchors: ProjectedBlueprintAnchor[]) => void;
}

export interface DioramaViewportInstance {
  setRoomSpecimen: (
    specimen: CompiledRoomSpecimen,
    overlayOptions: SubGridOverlayOptions
  ) => void;
  setPropSpecimen: (
    inputs: PropSpecimenSceneInputs,
    showPedestal: boolean
  ) => number;
  setCamera: (params: DioramaCameraParams) => void;
  setUnifiedLighting: (rig: EvaluatedLightingRig) => void;
  setTexturePackConfig: (config: TexturePackConfig) => void;
  setStylePreset: (
    styleId: dioramaStyles.StudioArtStyleId,
    styleOverride?: dioramaStyles.StyleOverridePatch
  ) => void;
  setInkLinesVisible: (visible: boolean) => void;
  setAnimationPlaying: (playing: boolean) => void;
  setBlueprintState: (params: BlueprintEngineParams) => void;
  pickBlueprintSlotAt: (localX: number, localY: number) => string | null;
  getActiveSourceMaterialKeys: () => string[];
  captureSnapshotDataUrl: (options?: {
    transparent?: boolean;
    title?: string;
    subtitle?: string;
  }) => string | null;
  captureTurnaroundDataUrl: (
    renderForAngle: (angle: CameraAngle) => void,
    restoreAfter: () => void,
    title: string
  ) => string | null;
  exportActiveMeshesToObj: (assetName: string) => string | null;
  renderNow: () => void;
  destroy: () => void;
}

export async function createDioramaViewportEngine(
  hostElement: HTMLElement,
  options: DioramaViewportOptions
): Promise<DioramaViewportInstance> {
  const capabilities = detectRendererCapabilities();
  const resolution = Math.min(window.devicePixelRatio || 1, capabilities.maxResolution);

  const app = new Application();
  await app.init({
    resizeTo: hostElement,
    backgroundAlpha: 0,
    antialias: capabilities.antialias,
    autoDensity: true,
    resolution,
    autoStart: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });

  app.canvas.style.display = 'block';
  app.canvas.style.width = '100%';
  app.canvas.style.height = '100%';
  app.canvas.style.touchAction = 'none';
  app.canvas.dataset.testid = options.testId;
  hostElement.appendChild(app.canvas);

  const hemisphereEnv: Hemisphere = {
    skyColor: 0xcab9a6,
    groundColor: 0x352e29,
    intensity: 0.64,
  };

  const view3d = new View3D({
    autoResize: true,
    resolution: capabilities.isSoftwareGl ? 1 : 'inherit',
    shadowQuality: capabilities.shadowQuality,
    toneMapping: 'aces',
    exposure: 0.94,
    environment: hemisphereEnv,
  });
  view3d.camera.mode = 'orthographic';
  app.stage.addChild(view3d);

  const sceneRoot = new Container3D({ label: 'diorama-specimen-root' });
  view3d.root.addChild(sceneRoot);

  const ambientLight = new AmbientLight({
    color: 0x9eb0be,
    intensity: 0.62,
  });
  view3d.root.addChild(ambientLight);

  const keySun = new DirectionalLight({
    color: 0xffc67d,
    intensity: 1.9,
    castShadow: capabilities.enableShadows,
    position: { x: 6.6, y: 9.7, z: 12.3 },
  });
  keySun.lookAt({ x: 0, y: 0.6, z: 0 });
  view3d.root.addChild(keySun);

  const rimLight = new DirectionalLight({
    color: 0x7cb8c2,
    intensity: 0.48,
    castShadow: false,
    position: { x: -8.5, y: 7.2, z: -7.0 },
  });
  rimLight.lookAt({ x: 0, y: 0.6, z: 0 });
  view3d.root.addChild(rimLight);

  const warmLamp = new PointLight({
    color: 0xffb85c,
    intensity: 2.8,
    range: 14.5,
    position: { x: 1.5, y: 3.6, z: 1.5 },
  });
  view3d.root.addChild(warmLamp);

  let activeStyleId: dioramaStyles.StudioArtStyleId = dioramaStyles.DEFAULT_STYLE_PRESET_ID;
  let activeStyleOverride: dioramaStyles.StyleOverridePatch | undefined;
  let registry = new MaterialRegistry(options.initialTextureConfig, activeStyleId, activeStyleOverride);
  const animator = new PropAnimator();

  // Active disposable specimen groups
  let activeGroups: MountedSpecimenGroup[] = [];
  let activeDecorScene: BuiltDecorPropScene | null = null;
  let lastLighting: EvaluatedLightingRig | null = null;
  let showInkLinesState = true;
  let lastRoomArgs: {
    specimen: CompiledRoomSpecimen;
    overlayOptions: SubGridOverlayOptions;
  } | null = null;
  let lastPropArgs: {
    inputs: PropSpecimenSceneInputs;
    showPedestal: boolean;
  } | null = null;
  let lastCameraParams: DioramaCameraParams | null = null;

  let isPlaying = true;
  let hasAnimatedHandles = false;
  let rafId: number | null = null;
  let pendingRenderRafId: number | null = null;
  let lastRafTime = 0;
  let destroyed = false;

  // Blueprint exploded-view & per-slot material override runtime state
  let activeBlueprintSubMeshes: MountedBlueprintSubMesh[] = [];
  let activeNonExplodeAuxMeshes: Mesh3D[] = [];
  const meshToSlotId = new Map<Container3D, string>();
  let blueprintActive = false;
  let currentExplode = 0;
  let targetExplode = 0;
  let hoveredSlotId: string | null = null;
  let selectedSlotId: string | null = null;
  let blueprintSlots: readonly BlueprintMaterialSlot[] = [];
  let activePackId: StylePackId = dioramaSwatches.DEFAULT_STYLE_PACK_ID;
  let swatchOverrides: SwatchOverridesRecord | undefined;
  let onProjectedAnchorsCb: ((anchors: ProjectedBlueprintAnchor[]) => void) | undefined;
  let lastAnchorSignature = '';
  const pickRay = new Ray();
  const pickHits: RaycastHit3D[] = [];
  const tmpLocalVec = new Vector3();
  const tmpWorldVec = new Vector3();
  const tmpScreenPt = new Point();

  const clearSpecimenNodes = () => {
    if (activeDecorScene) {
      activeDecorScene.dispose();
      activeDecorScene = null;
    }
    for (const g of activeGroups) {
      g.dispose();
    }
    activeGroups = [];
    activeBlueprintSubMeshes = [];
    activeNonExplodeAuxMeshes = [];
    meshToSlotId.clear();
    lastAnchorSignature = '';
    sceneRoot.removeChildren();
    animator.clear();
    hasAnimatedHandles = false;
  };

  const syncInkLinesVisibility = () => {
    const exploded = currentExplode > 0.02;
    const effectiveInkVisible = showInkLinesState && !exploded;
    for (const g of activeGroups) {
      for (const mesh of g.inkLineMeshes) {
        mesh.visible = effectiveInkVisible;
      }
    }
    if (activeDecorScene) {
      for (const mesh of activeDecorScene.inkLineMeshes) {
        mesh.visible = effectiveInkVisible;
      }
    }
    for (const aux of activeNonExplodeAuxMeshes) {
      aux.visible = !exploded;
    }
  };

  const findSlotForSourceKey = (sourceKey: string): BlueprintMaterialSlot | undefined => {
    for (let i = 0; i < blueprintSlots.length; i++) {
      if (blueprintSlots[i].sourceMaterialKey === sourceKey) {
        return blueprintSlots[i];
      }
    }
    return undefined;
  };

  const applyBlueprintMaterials = () => {
    meshToSlotId.clear();
    for (let i = 0; i < activeBlueprintSubMeshes.length; i++) {
      const sub = activeBlueprintSubMeshes[i];
      const slot = findSlotForSourceKey(sub.sourceMaterialKey);
      if (!slot) continue;
      meshToSlotId.set(sub.mesh, slot.slotId);
      const isHighlighted =
        blueprintActive && (slot.slotId === hoveredSlotId || slot.slotId === selectedSlotId);

      // Canonical Swatch Registry IDs (e.g. 'masonry.amalfi_terracotta') or legacy
      // slot IDs under a non-default Style Pack / active swatch override bind through
      // the live SwatchDefinition procedural texture pipeline.
      const isCanonicalSwatchId = slot.swatchId.includes('.');
      const canonicalId = isCanonicalSwatchId
        ? slot.swatchId
        : dioramaSwatches.resolveLegacySwatchId(slot.swatchId, activePackId);
      const overrideKey = dioramaSwatches.makeSwatchOverrideKey(activePackId, canonicalId);
      const hasActiveOverride = Object.prototype.hasOwnProperty.call(swatchOverrides, overrideKey);
      const shouldUseRegistrySwatch =
        isCanonicalSwatchId ||
        activePackId !== dioramaSwatches.DEFAULT_STYLE_PACK_ID ||
        hasActiveOverride;
      const registrySwatch = shouldUseRegistrySwatch
        ? dioramaSwatches.getSwatch(canonicalId, activePackId, swatchOverrides)
        : undefined;

      if (registrySwatch) {
        sub.mesh.material = registry.getSwatchMaterial(registrySwatch, {
          brushGrain: slot.proceduralOverride?.brushGrain,
          seamContrast: slot.proceduralOverride?.seamContrast,
          roughness: slot.proceduralOverride?.roughness,
          highlighted: isHighlighted,
        });
      } else {
        const mat = registry.getVariantMaterial(slot.swatchId as RegistryMaterialId, {
          brushGrain: slot.proceduralOverride?.brushGrain,
          seamContrast: slot.proceduralOverride?.seamContrast,
          roughness: slot.proceduralOverride?.roughness,
          highlighted: isHighlighted,
        });
        sub.mesh.material = mat;
      }
    }
  };

  const applyBlueprintTransforms = () => {
    const t = currentExplode;
    for (let i = 0; i < activeBlueprintSubMeshes.length; i++) {
      const sub = activeBlueprintSubMeshes[i];
      const slot = findSlotForSourceKey(sub.sourceMaterialKey);
      const ox = slot ? slot.explodeOffset[0] * t : 0;
      const oy = slot ? slot.explodeOffset[1] * t : 0;
      const oz = slot ? slot.explodeOffset[2] * t : 0;
      sub.mesh.position.set(sub.basePos.x + ox, sub.basePos.y + oy, sub.basePos.z + oz);
      if (sub.companionMeshes) {
        for (let c = 0; c < sub.companionMeshes.length; c++) {
          const comp = sub.companionMeshes[c];
          comp.mesh.position.set(comp.basePos.x + ox, comp.basePos.y + oy, comp.basePos.z + oz);
        }
      }
    }
    syncInkLinesVisibility();
  };

  const emitProjectedAnchors = (force = false) => {
    if (destroyed || !blueprintActive || !onProjectedAnchorsCb) return;
    if (blueprintSlots.length === 0 || activeBlueprintSubMeshes.length === 0) {
      if (lastAnchorSignature !== '') {
        lastAnchorSignature = '';
        onProjectedAnchorsCb([]);
      }
      return;
    }

    const anchors: ProjectedBlueprintAnchor[] = [];
    let sig = '';

    for (let s = 0; s < blueprintSlots.length; s++) {
      const slot = blueprintSlots[s];
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      let count = 0;

      for (let i = 0; i < activeBlueprintSubMeshes.length; i++) {
        const sub = activeBlueprintSubMeshes[i];
        if (sub.sourceMaterialKey !== slot.sourceMaterialKey) continue;
        if (!sub.mesh.visible) continue;
        tmpLocalVec.set(sub.localCentroid.x, sub.localCentroid.y, sub.localCentroid.z);
        sub.mesh.toGlobal(tmpLocalVec, tmpWorldVec);
        sumX += tmpWorldVec.x;
        sumY += tmpWorldVec.y;
        sumZ += tmpWorldVec.z;
        count++;
      }

      if (count === 0) {
        anchors.push({ slotId: slot.slotId, anchorX: 0, anchorY: 0, visible: false });
        sig += `${slot.slotId}:0|`;
        continue;
      }

      tmpWorldVec.set(sumX / count, sumY / count, sumZ / count);
      const projected = view3d.worldToScreen(tmpWorldVec, tmpScreenPt);
      if (!projected || !Number.isFinite(projected.x) || !Number.isFinite(projected.y)) {
        anchors.push({ slotId: slot.slotId, anchorX: 0, anchorY: 0, visible: false });
        sig += `${slot.slotId}:0|`;
      } else {
        const ax = Math.round(projected.x * 2) * 0.5;
        const ay = Math.round(projected.y * 2) * 0.5;
        anchors.push({ slotId: slot.slotId, anchorX: ax, anchorY: ay, visible: true });
        sig += `${slot.slotId}:${Math.round(ax)},${Math.round(ay)}|`;
      }
    }

    if (force || sig !== lastAnchorSignature) {
      lastAnchorSignature = sig;
      onProjectedAnchorsCb(anchors);
    }
  };

  const needsExplodeLerp = () => Math.abs(currentExplode - targetExplode) > 0.0015;

  const syncLampAnchor = () => {
    if (!lastCameraParams) return;
    const { focusWorld } = lastCameraParams;
    const baseY = focusWorld.wz * dioramaPixi3DCamera.ISO_3D_Y_SCALE;
    warmLamp.position.set(focusWorld.wx, baseY + 3.4, focusWorld.wy);
    keySun.lookAt({ x: focusWorld.wx, y: baseY + 0.35, z: focusWorld.wy });
    rimLight.lookAt({ x: focusWorld.wx, y: baseY + 0.35, z: focusWorld.wy });
  };

  const applyCamera = () => {
    if (destroyed || !lastCameraParams) return;
    const width = Math.max(1, app.screen.width);
    const height = Math.max(1, app.screen.height);
    const {
      angle,
      zoom,
      focusWorld,
      tileHalfW = 46,
      yawOffsetDeg = 0,
      pitchOffsetDeg = 0,
    } = lastCameraParams;

    const pose = dioramaPixi3DCamera.computePixi3DCameraPose({
      width,
      height,
      zoom,
      panX: 0,
      panY: 0,
      pivotX: focusWorld.wx,
      pivotY: focusWorld.wy,
      angle,
      tileHalfW,
      tileHalfH: tileHalfW * 0.5,
    });

    const targetY = focusWorld.wz * dioramaPixi3DCamera.ISO_3D_Y_SCALE;
    let camX = pose.position.x;
    let camY = pose.position.y + targetY;
    let camZ = pose.position.z;

    // Apply smooth interactive drag-to-orbit yaw & pitch offsets around specimen focus
    if (Math.abs(yawOffsetDeg) > 0.01 || Math.abs(pitchOffsetDeg) > 0.01) {
      const dx = pose.position.x - pose.target.x;
      const dy = pose.position.y;
      const dz = pose.position.z - pose.target.z;
      const dist = Math.hypot(dx, dy, dz);
      const baseYaw = Math.atan2(dx, dz);
      const basePitch = Math.asin(Math.max(-0.98, Math.min(0.98, dy / Math.max(1e-5, dist))));

      const nextYaw = baseYaw + (yawOffsetDeg * Math.PI) / 180;
      const nextPitch = Math.max(
        (14 * Math.PI) / 180,
        Math.min((74 * Math.PI) / 180, basePitch + (pitchOffsetDeg * Math.PI) / 180)
      );
      const horiz = Math.cos(nextPitch) * dist;
      camX = pose.target.x + Math.sin(nextYaw) * horiz;
      camY = targetY + Math.sin(nextPitch) * dist;
      camZ = pose.target.z + Math.cos(nextYaw) * horiz;
    }

    view3d.camera.mode = 'orthographic';
    view3d.camera.orthographicSize = pose.orthographicSize;
    view3d.camera.near = pose.near;
    view3d.camera.far = pose.far;
    view3d.camera.position.set(camX, camY, camZ);
    view3d.camera.lookAt({
      x: pose.target.x,
      y: targetY,
      z: pose.target.z,
    });
    syncLampAnchor();
  };

  const cancelPendingRender = () => {
    if (pendingRenderRafId !== null) {
      cancelAnimationFrame(pendingRenderRafId);
      pendingRenderRafId = null;
    }
  };

  const renderNow = () => {
    if (destroyed) return;
    cancelPendingRender();
    app.render();
  };

  const scheduleRender = () => {
    if (destroyed || rafId !== null || pendingRenderRafId !== null) return;
    pendingRenderRafId = requestAnimationFrame(() => {
      pendingRenderRafId = null;
      if (destroyed) return;
      app.render();
    });
  };

  const stopAnimLoop = () => {
    cancelPendingRender();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const startAnimLoopIfNeeded = () => {
    const shouldRun =
      !destroyed && ((isPlaying && hasAnimatedHandles) || needsExplodeLerp());
    if (!shouldRun) {
      stopAnimLoop();
      return;
    }
    if (rafId !== null) return;
    lastRafTime = performance.now();
    const minFrameMs = capabilities.isSoftwareGl ? 32 : 16;

    const tickLoop = (now: number) => {
      const keepAnimating = isPlaying && hasAnimatedHandles;
      const keepLerping = needsExplodeLerp();
      if (destroyed || (!keepAnimating && !keepLerping)) {
        rafId = null;
        return;
      }
      const elapsedMs = now - lastRafTime;
      if (elapsedMs >= minFrameMs) {
        const dtSec = Math.min(0.1, elapsedMs / 1000);
        lastRafTime = now;
        if (keepLerping) {
          const blend = 1 - Math.exp(-dtSec * 12);
          currentExplode += (targetExplode - currentExplode) * blend;
          if (Math.abs(currentExplode - targetExplode) <= 0.0015) {
            currentExplode = targetExplode;
          }
          applyBlueprintTransforms();
        }
        if (keepAnimating) {
          const warmth = lastLighting?.nightWarmth ?? 0.45;
          const timeNorm = lastLighting?.phase01 ?? 0.65;
          animator.tick(dtSec, timeNorm, warmth);
        }
        app.render();
        if (blueprintActive) {
          emitProjectedAnchors();
        }
      }
      rafId = requestAnimationFrame(tickLoop);
    };
    rafId = requestAnimationFrame(tickLoop);
  };

  const handleResize = () => {
    if (destroyed) return;
    applyCamera();
    scheduleRender();
    emitProjectedAnchors(true);
  };

  app.renderer.on('resize', handleResize);
  const resizeObserver = new ResizeObserver(() => {
    if (destroyed) return;
    app.resize();
    handleResize();
  });
  resizeObserver.observe(hostElement);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    stopAnimLoop();
  };
  app.canvas.addEventListener('webglcontextlost', handleContextLost, false);

  const mountRoomInternal = (
    specimen: CompiledRoomSpecimen,
    overlayOptions: SubGridOverlayOptions
  ) => {
    clearSpecimenNodes();
    lastRoomArgs = { specimen, overlayOptions };
    lastPropArgs = null;

    const enableShadows = capabilities.enableShadows && (lastLighting?.shadowsEnabled ?? true);
    const roomGroup = mountCompiledRoomMeshes(
      specimen.meshes,
      registry,
      enableShadows,
      showInkLinesState
    );
    const subGridGroup = buildWallSubGridOverlay(
      specimen.scene,
      specimen.canonicalWalls,
      specimen.visibleWallFaces,
      overlayOptions
    );
    const radius =
      Math.max(specimen.metrics.boundsWidth, specimen.metrics.boundsHeight) * 0.72 + 0.75;
    const compassGroup = buildStageCompassRing(
      specimen.geometry.bounds.centerX,
      specimen.geometry.bounds.centerY,
      radius
    );

    activeGroups.push(compassGroup, roomGroup, subGridGroup);
    activeBlueprintSubMeshes = [...roomGroup.blueprintSubMeshes];
    activeNonExplodeAuxMeshes = [...roomGroup.nonExplodeAuxMeshes];
    sceneRoot.addChild(compassGroup.root, roomGroup.root, subGridGroup.root);
    applyBlueprintMaterials();
    applyBlueprintTransforms();
    applyCamera();
    scheduleRender();
    emitProjectedAnchors(true);
    startAnimLoopIfNeeded();
  };

  const mountPropInternal = (
    inputs: PropSpecimenSceneInputs,
    showPedestal: boolean
  ): number => {
    clearSpecimenNodes();
    lastPropArgs = { inputs, showPedestal };
    lastRoomArgs = null;

    const enableShadows = capabilities.enableShadows && (lastLighting?.shadowsEnabled ?? true);
    const isCompactSurface =
      inputs.pedestalKind === 'surface_counter' && inputs.surfacePedestalMode === 'compact_plinth';

    const stageFootprint = inputs.effectiveFootprint;
    const compassRadius = isCompactSurface
      ? 0.85
      : Math.max(stageFootprint.width, stageFootprint.height) * 0.82 + 1.05;
    const compassGroup = buildStageCompassRing(
      stageFootprint.width * 0.5,
      stageFootprint.height * 0.5,
      compassRadius
    );
    activeGroups.push(compassGroup);
    sceneRoot.addChild(compassGroup.root);

    if (showPedestal) {
      const pedestalGroup = buildAdaptivePropPedestal(
        inputs.pedestalKind,
        stageFootprint,
        registry,
        enableShadows,
        { surfaceCompact: isCompactSurface, showInkLines: showInkLinesState }
      );
      activeGroups.push(pedestalGroup);
      sceneRoot.addChild(pedestalGroup.root);
    }

    let smartGroup: MountedSpecimenGroup | null = null;
    if (inputs.smartProps.length > 0) {
      smartGroup = mountCompiledSmartProps(
        inputs.smartProps,
        registry,
        enableShadows,
        showInkLinesState
      );
      activeGroups.push(smartGroup);
      sceneRoot.addChild(smartGroup.root);
    }

    if (inputs.decorProps.length > 0) {
      activeDecorScene = buildDecorProps3DScene({
        decorProps: inputs.decorProps,
        smartProps: inputs.smartProps,
        geometry: inputs.geometry,
        registry,
        animator,
        visibleWallFaces: inputs.visibleWallFaces,
      });
      sceneRoot.addChild(activeDecorScene.root);
    }

    // Bind blueprint sub-meshes exclusively to the inspected prop (excluding host counter & pedestals)
    if (inputs.item.source === 'decor' && activeDecorScene) {
      activeBlueprintSubMeshes = activeDecorScene.subMeshes.map((sub) => ({
        sourceMaterialKey: sub.materialId,
        mesh: sub.mesh,
        basePos: { x: sub.mesh.position.x, y: sub.mesh.position.y, z: sub.mesh.position.z },
        localCentroid: sub.localCentroid,
      }));
    } else if (smartGroup) {
      activeBlueprintSubMeshes = [...smartGroup.blueprintSubMeshes];
    }

    applyBlueprintMaterials();
    applyBlueprintTransforms();

    const handleCount = animator.getHandleCount();
    hasAnimatedHandles = handleCount > 0;

    if (hasAnimatedHandles) {
      const warmth = lastLighting?.nightWarmth ?? 0.45;
      const timeNorm = lastLighting?.phase01 ?? 0.65;
      animator.tick(0.016, timeNorm, warmth);
    }

    applyCamera();
    scheduleRender();
    emitProjectedAnchors(true);
    startAnimLoopIfNeeded();
    return handleCount;
  };

  const applyLightingToRegistry = (rig: EvaluatedLightingRig) => {
    const bulbMat = registry.getMaterial('sconce_bulb') as {
      emissive?: { strength: number };
    };
    if (bulbMat.emissive) {
      bulbMat.emissive.strength = 0.35 + rig.nightWarmth * 2.1 + rig.warmLampIntensity * 0.16;
    }
    const glowMat = registry.getMaterial('sconce_glow') as { alpha?: number };
    if (typeof glowMat.alpha === 'number') {
      const baseGlow = rig.shaderMode === 'ligne_claire' ? 0.28 : 0.18;
      glowMat.alpha = Math.min(
        0.78,
        baseGlow + rig.nightWarmth * 0.42 + Math.min(0.18, rig.warmLampIntensity * 0.05)
      );
    }
    const glassMat = registry.getMaterial('window_glass') as {
      emissive?: { strength: number };
    };
    if (glassMat.emissive) {
      glassMat.emissive.strength = rig.nightWarmth * 0.55;
    }
    // Keep wall botanical/menu cards harmonized with the unified lighting rig
    dioramaProps.updateBotanicalCardLighting(rig.ambientColorHex, rig.nightWarmth);
  };

  return {
    setRoomSpecimen(specimen, overlayOptions) {
      if (destroyed) return;
      mountRoomInternal(specimen, overlayOptions);
    },

    setPropSpecimen(inputs, showPedestal) {
      if (destroyed) return 0;
      return mountPropInternal(inputs, showPedestal);
    },

    setCamera(params) {
      if (destroyed) return;
      lastCameraParams = params;
      applyCamera();
      scheduleRender();
      emitProjectedAnchors();
    },

    setUnifiedLighting(rig) {
      if (destroyed) return;
      lastLighting = rig;
      showInkLinesState = rig.showInkLines;

      view3d.toneMapping = rig.toneMapping;
      view3d.exposure = rig.exposure;

      const fx = lastCameraParams?.focusWorld.wx ?? 0;
      const fy = (lastCameraParams?.focusWorld.wz ?? 0.5) * dioramaPixi3DCamera.ISO_3D_Y_SCALE;
      const fz = lastCameraParams?.focusWorld.wy ?? 0;

      keySun.color = rig.keyColorHex;
      keySun.intensity = rig.keyIntensity;
      keySun.castShadow = capabilities.enableShadows && rig.shadowsEnabled;
      keySun.position.set(
        fx + rig.keyPosition.x,
        fy + rig.keyPosition.y,
        fz + rig.keyPosition.z
      );
      keySun.lookAt({ x: fx, y: fy + 0.35, z: fz });

      rimLight.color = rig.rimColorHex;
      rimLight.intensity = rig.rimIntensity;
      rimLight.position.set(
        fx + rig.rimPosition.x,
        fy + rig.rimPosition.y,
        fz + rig.rimPosition.z
      );
      rimLight.lookAt({ x: fx, y: fy + 0.35, z: fz });

      ambientLight.color = rig.ambientColorHex;
      ambientLight.intensity = rig.ambientIntensity;

      hemisphereEnv.skyColor = rig.envSkyColorHex;
      hemisphereEnv.groundColor = rig.envGroundColorHex;
      hemisphereEnv.intensity = rig.envIntensity;

      warmLamp.color = rig.lampColorHex;
      warmLamp.intensity =
        rig.shaderMode === 'storybook_toon'
          ? rig.warmLampIntensity * 0.22
          : rig.warmLampIntensity * 0.85;
      syncLampAnchor();

      applyLightingToRegistry(rig);
      syncInkLinesVisibility();

      if (hasAnimatedHandles) {
        animator.tick(0, rig.phase01, rig.nightWarmth);
      }
      scheduleRender();
    },

    setTexturePackConfig(config) {
      if (destroyed) return;
      if (config.shaderMode === registry.getConfig().shaderMode) {
        registry.rebuildTexturePack(config);
        if (lastLighting) {
          applyLightingToRegistry(lastLighting);
        }
        applyBlueprintMaterials();
        scheduleRender();
        return;
      }
      // Detach active meshes BEFORE disposing old materials & textures so @pixi/3d
      // DrawCommandList unregisters cleanly with zero null-source captures.
      const prevRoom = lastRoomArgs;
      const prevProp = lastPropArgs;
      clearSpecimenNodes();
      registry.dispose();
      registry = new MaterialRegistry(config, activeStyleId, activeStyleOverride);
      if (lastLighting) {
        applyLightingToRegistry(lastLighting);
      }
      if (prevRoom) {
        mountRoomInternal(prevRoom.specimen, prevRoom.overlayOptions);
      } else if (prevProp) {
        mountPropInternal(prevProp.inputs, prevProp.showPedestal);
      } else {
        scheduleRender();
      }
    },

    setStylePreset(styleId, styleOverride) {
      if (destroyed) return;
      activeStyleId = styleId;
      activeStyleOverride = styleOverride;
      registry.setStylePreset(styleId, styleOverride);
      scheduleRender();
    },

    setInkLinesVisible(visible) {
      if (destroyed) return;
      showInkLinesState = visible;
      syncInkLinesVisibility();
      scheduleRender();
    },

    setAnimationPlaying(playing) {
      if (destroyed) return;
      isPlaying = playing;
      startAnimLoopIfNeeded();
    },

    setBlueprintState(params) {
      if (destroyed) return;
      const wasActive = blueprintActive;
      blueprintActive = params.active;
      targetExplode = Math.max(0, Math.min(1, params.targetExplode));
      hoveredSlotId = params.hoveredSlotId;
      selectedSlotId = params.selectedSlotId;
      blueprintSlots = params.slots;
      if (params.activePackId) {
        activePackId = params.activePackId;
      }
      swatchOverrides = params.swatchOverrides;
      onProjectedAnchorsCb = params.onProjectedAnchors;

      applyBlueprintMaterials();
      applyBlueprintTransforms();
      scheduleRender();
      if (blueprintActive) {
        emitProjectedAnchors(!wasActive);
      } else if (wasActive) {
        lastAnchorSignature = '';
      }
      startAnimLoopIfNeeded();
    },

    pickBlueprintSlotAt(localX, localY) {
      if (destroyed || !blueprintActive || meshToSlotId.size === 0) return null;
      const ray = view3d.screenToRay({ x: localX, y: localY }, pickRay);
      const count = view3d.raycastAll(ray, pickHits, {
        filter: (node) => meshToSlotId.has(node),
      });
      for (let i = 0; i < count; i++) {
        const slotId = meshToSlotId.get(pickHits[i].node);
        if (slotId) return slotId;
      }
      return null;
    },

    getActiveSourceMaterialKeys() {
      const seen = new Set<string>();
      const ordered: string[] = [];
      for (let i = 0; i < activeBlueprintSubMeshes.length; i++) {
        const key = activeBlueprintSubMeshes[i].sourceMaterialKey;
        if (!seen.has(key)) {
          seen.add(key);
          ordered.push(key);
        }
      }
      return ordered;
    },

    captureSnapshotDataUrl(captureOpts) {
      if (destroyed) return null;
      renderNow();
      const src = app.canvas;
      if (!src || src.width === 0 || src.height === 0) return null;

      if (captureOpts?.transparent) {
        try {
          return src.toDataURL('image/png');
        } catch {
          return null;
        }
      }

      const out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;

      const grad = ctx.createRadialGradient(
        out.width * 0.5,
        out.height * 0.44,
        out.width * 0.05,
        out.width * 0.5,
        out.height * 0.5,
        Math.max(out.width, out.height) * 0.72
      );
      grad.addColorStop(0, '#18292A');
      grad.addColorStop(0.68, '#0B1516');
      grad.addColorStop(1, '#070D0E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(src, 0, 0);

      if (captureOpts?.title) {
        const scale = Math.max(1, out.width / 960);
        ctx.save();
        ctx.fillStyle = 'rgba(10, 19, 19, 0.74)';
        ctx.fillRect(20 * scale, 18 * scale, 360 * scale, 54 * scale);
        ctx.strokeStyle = 'rgba(212, 96, 58, 0.55)';
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        ctx.strokeRect(20 * scale, 18 * scale, 360 * scale, 54 * scale);
        ctx.fillStyle = '#F7F1E5';
        ctx.font = `600 ${Math.round(18 * scale)}px Georgia, serif`;
        ctx.fillText(captureOpts.title, 34 * scale, 44 * scale);
        if (captureOpts.subtitle) {
          ctx.fillStyle = '#9BB4B2';
          ctx.font = `500 ${Math.round(11 * scale)}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillText(captureOpts.subtitle, 34 * scale, 62 * scale);
        }
        ctx.restore();
      }

      try {
        return out.toDataURL('image/png');
      } catch {
        return null;
      }
    },

    captureTurnaroundDataUrl(renderForAngle, restoreAfter, title) {
      if (destroyed) return null;
      const src = app.canvas;
      if (!src || src.width === 0 || src.height === 0) return null;

      const quadW = 640;
      const quadH = 440;
      const headerH = 56;
      const pad = 16;
      const out = document.createElement('canvas');
      out.width = quadW * 2 + pad * 3;
      out.height = quadH * 2 + headerH + pad * 3;
      const ctx = out.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#091213';
      ctx.fillRect(0, 0, out.width, out.height);

      // Header bar
      ctx.fillStyle = '#0E191A';
      ctx.fillRect(0, 0, out.width, headerH);
      ctx.strokeStyle = '#1E3130';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, headerH + 0.5);
      ctx.lineTo(out.width, headerH + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#F7F1E5';
      ctx.font = '600 20px Georgia, serif';
      ctx.fillText(title, 20, 35);
      ctx.fillStyle = '#8FA8A7';
      ctx.font = '500 12px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('4-ANGLE ISOMETRIC TURNAROUND · SE / SW / NW / NE', out.width - 20, 34);
      ctx.textAlign = 'left';

      const quads: Array<{ angle: CameraAngle; label: string; col: number; row: number }> = [
        { angle: 'SE', label: 'SE · Front Right', col: 0, row: 0 },
        { angle: 'SW', label: 'SW · Front Left', col: 1, row: 0 },
        { angle: 'NW', label: 'NW · Rear Left', col: 0, row: 1 },
        { angle: 'NE', label: 'NE · Rear Right', col: 1, row: 1 },
      ];

      try {
        for (const q of quads) {
          renderForAngle(q.angle);
          renderNow();

          const dx = pad + q.col * (quadW + pad);
          const dy = headerH + pad + q.row * (quadH + pad);

          const grad = ctx.createRadialGradient(
            dx + quadW * 0.5,
            dy + quadH * 0.45,
            24,
            dx + quadW * 0.5,
            dy + quadH * 0.5,
            quadW * 0.65
          );
          grad.addColorStop(0, '#18292A');
          grad.addColorStop(1, '#0A1314');
          ctx.fillStyle = grad;
          ctx.fillRect(dx, dy, quadW, quadH);

          // Fit source aspect cleanly inside cell
          const srcAspect = src.width / Math.max(1, src.height);
          const cellAspect = quadW / quadH;
          let drawW = quadW;
          let drawH = quadH;
          if (srcAspect > cellAspect) {
            drawH = quadW / srcAspect;
          } else {
            drawW = quadH * srcAspect;
          }
          const ox = dx + (quadW - drawW) * 0.5;
          const oy = dy + (quadH - drawH) * 0.5;
          ctx.drawImage(src, 0, 0, src.width, src.height, ox, oy, drawW, drawH);

          ctx.strokeStyle = '#223736';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(dx, dy, quadW, quadH);

          // Quadrant badge
          ctx.fillStyle = 'rgba(10, 19, 19, 0.82)';
          ctx.fillRect(dx + 12, dy + 12, 146, 26);
          ctx.strokeStyle = 'rgba(212, 96, 58, 0.55)';
          ctx.lineWidth = 1;
          ctx.strokeRect(dx + 12, dy + 12, 146, 26);
          ctx.fillStyle = '#F7C6A3';
          ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(q.label, dx + 22, dy + 29);
        }
      } finally {
        restoreAfter();
        renderNow();
      }

      try {
        return out.toDataURL('image/png');
      } catch {
        return null;
      }
    },

    exportActiveMeshesToObj(assetName) {
      if (destroyed || activeBlueprintSubMeshes.length === 0) return null;
      const batches: ObjMeshBatchInput[] = [];

      const pushMesh = (groupName: string, mesh: Mesh3D) => {
        const geom = mesh.geometry;
        if (!geom || geom.vertexCount === 0) return;
        const positions = getAttributeData(geom, 'aPosition', 3);
        if (!positions || positions.length < 9) return;
        const normals = geom.normals ? getAttributeData(geom, 'aNormal', 3) : null;
        const uvs = geom.uvs ? getAttributeData(geom, 'aUV', 2) : null;
        const indices = geom.indices && geom.indices.length >= 3 ? geom.indices : null;
        batches.push({
          groupName,
          positions,
          normals,
          uvs,
          indices,
          offset: {
            x: mesh.position.x,
            y: mesh.position.y,
            z: mesh.position.z,
          },
        });
      };

      for (const entry of activeBlueprintSubMeshes) {
        pushMesh(entry.sourceMaterialKey, entry.mesh);
        if (entry.companionMeshes) {
          for (const comp of entry.companionMeshes) {
            pushMesh(`${entry.sourceMaterialKey}_detail`, comp.mesh);
          }
        }
      }

      if (batches.length === 0) return null;
      return serializeMeshBatchesToObj(assetName, batches);
    },

    renderNow,

    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopAnimLoop();
      resizeObserver.disconnect();
      app.renderer.off('resize', handleResize);
      app.canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      clearSpecimenNodes();
      registry.dispose();
      dioramaProps.disposeCardBuilderCaches();
      app.destroy({ removeView: true }, { children: true });
    },
  };
}
