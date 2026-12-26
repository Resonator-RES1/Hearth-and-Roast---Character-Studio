import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Grid3x3, Layers } from 'lucide-react';
import { dioramaSwatches } from '../diorama-core';
import type { TexturePackConfig } from '../diorama-core/dioramaMaterials';
import type {
  StylePackId,
  SwatchOverridesRecord,
} from '../diorama-core/swatches';
import type { CameraAngle } from '../diorama-core/dioramaSpatial/types';
import { playStudioSfx, unlockStudioAudio } from '../shell';
import {
  applySlotSwatchOverride,
  countModifiedBlueprintSlots,
  resetBlueprintSlot,
  resolveRoomBlueprintSlots,
  type BlueprintProceduralOverride,
  type BlueprintSlotOverridesMap,
  type ProjectedBlueprintAnchor,
  type RoomBlueprintSourceKey,
} from './dioramaBlueprint';
import {
  SHADER_MODE_OPTIONS,
  applyLightingPreset,
  evaluateUnifiedLightingRig,
  type UnifiedLightingShaderConfig,
} from './dioramaLogic/dioramaShaderSystem';
import {
  ROOM_SPECIMEN_OPTIONS,
  buildRoomConfigJson,
  compileRoomSpecimen,
  type RoomFootprintPreset,
  type RoomSpecimenPresetId,
} from './dioramaLogic/dioramaSpecimens';
import {
  createDioramaViewportEngine,
  type DioramaViewportInstance,
} from './dioramaStage/dioramaViewportEngine';
import {
  DioramaExportModal,
  buildBlueprintOverridesJson,
  downloadDataUrlPng,
  downloadRoomStarterKitZip,
  exportRoomSpecimenToObj,
  parseImportedRoomConfig,
  slugifyAssetFilename,
  triggerFileDownload,
  type RoomExportSnapshot,
} from './dioramaExport';
import {
  DioramaWorkbenchShell,
  type DioramaInspectorTabId,
} from './DioramaWorkbenchShell';

const FOOTPRINT_OPTIONS: readonly RoomFootprintPreset[] = ['4x4', '6x6', '8x8'] as const;

interface RoomsWorkbenchProps {
  lightingConfig: UnifiedLightingShaderConfig;
  onLightingConfigChange: (next: UnifiedLightingShaderConfig) => void;
  activePackId: StylePackId;
  onActivePackChange: (next: StylePackId) => void;
  swatchOverrides: SwatchOverridesRecord;
  onManageInSwatches: (swatchId?: string) => void;
}

/**
 * Buildings & Rooms Workbench (`src/dioramaUi/RoomsWorkbench.tsx`)
 * Streamlined @pixi/3d room specimen inspector mounted on DioramaWorkbenchShell.
 */
export const RoomsWorkbench: React.FC<RoomsWorkbenchProps> = ({
  lightingConfig,
  onLightingConfigChange,
  activePackId,
  onActivePackChange,
  swatchOverrides,
  onManageInSwatches,
}) => {
  const [presetId, setPresetId] = useState<RoomSpecimenPresetId>('brew_hall');
  const [footprint, setFootprint] = useState<RoomFootprintPreset>('8x8');
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('SE');
  const [zoom, setZoom] = useState<number>(1.0);
  const [orbit, setOrbit] = useState<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });

  const [cutawayEnabled, setCutawayEnabled] = useState<boolean>(true);
  const [showSubGrid, setShowSubGrid] = useState<boolean>(false);

  const [inspectorTab, setInspectorTab] = useState<DioramaInspectorTabId>('materials');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Exploded-view Blueprint & per-slot overrides (preserved per room archetype)
  const [blueprintActive, setBlueprintActive] = useState<boolean>(false);
  const [explodePercent, setExplodePercent] = useState<number>(65);
  const [roomOverridesByPreset, setRoomOverridesByPreset] = useState<
    Record<string, BlueprintSlotOverridesMap>
  >({});
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [projectedAnchors, setProjectedAnchors] = useState<ProjectedBlueprintAnchor[]>([]);
  const [applyToAllMatching, setApplyToAllMatching] = useState<boolean>(false);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DioramaViewportInstance | null>(null);
  const dragRef = useRef<{
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    moved: boolean;
  } | null>(null);
  const [engineReady, setEngineReady] = useState<boolean>(false);

  const standaloneOptions = useMemo(
    () => ROOM_SPECIMEN_OPTIONS.filter((o) => !o.isComposite),
    []
  );
  const compositeOptions = useMemo(
    () => ROOM_SPECIMEN_OPTIONS.filter((o) => o.isComposite),
    []
  );

  const textureConfig = useMemo<Required<TexturePackConfig>>(
    () => ({
      tileSize: 256,
      seedOffset: 0,
      seamOpacityScale: 1.0,
      grainIntensity: 1.0,
      toonBands: lightingConfig.toonBands,
      shaderMode: lightingConfig.shaderMode,
      roughnessScale: lightingConfig.roughnessScale,
      rimScale: lightingConfig.rimScale,
    }),
    [
      lightingConfig.toonBands,
      lightingConfig.shaderMode,
      lightingConfig.roughnessScale,
      lightingConfig.rimScale,
    ]
  );

  const textureConfigKey = useMemo(
    () =>
      [
        textureConfig.toonBands,
        textureConfig.shaderMode,
        textureConfig.roughnessScale.toFixed(2),
        textureConfig.rimScale.toFixed(2),
      ].join('|'),
    [textureConfig]
  );

  const initialTextureConfigRef = useRef<Required<TexturePackConfig>>(textureConfig);
  const lastAppliedTextureKeyRef = useRef<string>(textureConfigKey);

  const evaluatedRig = useMemo(
    () => evaluateUnifiedLightingRig(lightingConfig),
    [lightingConfig]
  );

  const specimen = useMemo(
    () => compileRoomSpecimen(presetId, footprint, cameraAngle, cutawayEnabled),
    [presetId, footprint, cameraAngle, cutawayEnabled]
  );

  const presentRoomSourceKeys = useMemo<RoomBlueprintSourceKey[]>(() => {
    const keys: RoomBlueprintSourceKey[] = [];
    for (const b of specimen.meshes.batches) {
      if (b.vertexCount > 0 && b.triangleCount > 0 && !keys.includes(b.slotId)) {
        keys.push(b.slotId);
      }
    }
    if (specimen.meshes.windowGlassBatch && specimen.meshes.windowGlassBatch.triangleCount > 0) {
      keys.push('window_glass');
    }
    if (specimen.meshes.sconceBrassBatch && specimen.meshes.sconceBrassBatch.triangleCount > 0) {
      keys.push('sconce_brass');
    }
    return keys;
  }, [specimen]);

  const currentRoomOverrides = roomOverridesByPreset[presetId] ?? {};

  const blueprintSlots = useMemo(
    () => resolveRoomBlueprintSlots(presentRoomSourceKeys, currentRoomOverrides),
    [presentRoomSourceKeys, currentRoomOverrides]
  );

  const modifiedSlotCount = useMemo(
    () => countModifiedBlueprintSlots(blueprintSlots),
    [blueprintSlots]
  );

  const activePack = useMemo(
    () => dioramaSwatches.getStylePack(activePackId),
    [activePackId]
  );

  const roomSpecimenConfig = useMemo(
    () => ({
      presetId,
      footprint,
      cameraAngle,
      cutawayEnabled,
      showSubGrid,
      showSemanticBands: showSubGrid,
      showOccupancyReserves: showSubGrid,
      showBaseboardHighlight: showSubGrid,
      textureConfig,
    }),
    [presetId, footprint, cameraAngle, cutawayEnabled, showSubGrid, textureConfig]
  );

  const configJson = useMemo(
    () => buildRoomConfigJson(roomSpecimenConfig, evaluatedRig, specimen, blueprintSlots),
    [roomSpecimenConfig, evaluatedRig, specimen, blueprintSlots]
  );

  const roomExportSnapshot = useMemo<RoomExportSnapshot>(
    () => ({
      config: roomSpecimenConfig,
      lightingConfig,
      evaluatedRig,
      specimen,
      activePackId,
      swatchOverrides,
      blueprintSlots,
    }),
    [
      roomSpecimenConfig,
      lightingConfig,
      evaluatedRig,
      specimen,
      activePackId,
      swatchOverrides,
      blueprintSlots,
    ]
  );

  const showExportToast = useCallback((message: string) => {
    setExportToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setExportToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Mount & StrictMode-safe dispose of isolated @pixi/3d stage
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let instance: DioramaViewportInstance | null = null;
    const initPromise = createDioramaViewportEngine(host, {
      testId: 'rooms-stage-canvas',
      initialTextureConfig: initialTextureConfigRef.current,
    });

    initPromise
      .then((created) => {
        if (cancelled) {
          created.destroy();
          return;
        }
        instance = created;
        engineRef.current = created;
        setEngineReady(true);
      })
      .catch((err) => {
        console.error('[RoomsWorkbench] Failed to initialize 3D stage:', err);
      });

    return () => {
      cancelled = true;
      setEngineReady(false);
      engineRef.current = null;
      if (instance) {
        instance.destroy();
      } else {
        void initPromise.then((late) => late.destroy()).catch(() => {});
      }
    };
  }, []);

  // Sync camera pose + interactive drag-to-orbit
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    const maxSpan = Math.max(specimen.metrics.boundsWidth, specimen.metrics.boundsHeight);
    const tileHalfW =
      maxSpan <= 4 ? 54 : maxSpan <= 6 ? 42 : maxSpan <= 9 ? 34 : maxSpan <= 16 ? 21 : 16;
    engine.setCamera({
      angle: cameraAngle,
      zoom,
      focusWorld: {
        wx: specimen.geometry.bounds.centerX,
        wy: specimen.geometry.bounds.centerY,
        wz: 1.5,
      },
      tileHalfW,
      yawOffsetDeg: orbit.yaw,
      pitchOffsetDeg: orbit.pitch,
    });
  }, [engineReady, cameraAngle, zoom, orbit, specimen]);

  // Sync unified lighting & shader rig
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setUnifiedLighting(evaluatedRig);
  }, [engineReady, evaluatedRig]);

  // Sync ink outline visibility
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setInkLinesVisible(lightingConfig.showInkLines);
  }, [engineReady, lightingConfig.showInkLines]);

  // Sync procedural texture pack & shader pipeline changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    if (lastAppliedTextureKeyRef.current === textureConfigKey) return;
    lastAppliedTextureKeyRef.current = textureConfigKey;
    engine.setTexturePackConfig(textureConfig);
  }, [engineReady, textureConfigKey, textureConfig]);

  // Mount compiled room specimen + unified 0.5T wall sub-grid overlay
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setRoomSpecimen(specimen, {
      showSubGrid,
      showSemanticBands: showSubGrid,
      showOccupancyReserves: showSubGrid,
      showBaseboardHighlight: showSubGrid,
    });
  }, [engineReady, specimen, showSubGrid]);

  // Sync Blueprint exploded-view state & live per-slot swatches
  const handleProjectedAnchors = useCallback((anchors: ProjectedBlueprintAnchor[]) => {
    setProjectedAnchors(anchors);
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setBlueprintState({
      active: blueprintActive,
      targetExplode: blueprintActive ? explodePercent / 100 : 0,
      hoveredSlotId: blueprintActive ? hoveredSlotId : null,
      selectedSlotId: blueprintActive ? selectedSlotId : null,
      slots: blueprintSlots,
      onProjectedAnchors: blueprintActive ? handleProjectedAnchors : undefined,
      activePackId,
      swatchOverrides,
    });
  }, [
    engineReady,
    blueprintActive,
    explodePercent,
    hoveredSlotId,
    selectedSlotId,
    blueprintSlots,
    handleProjectedAnchors,
    specimen,
    activePackId,
    swatchOverrides,
  ]);

  // Clear selection when switching room preset
  useEffect(() => {
    setSelectedSlotId(null);
    setHoveredSlotId(null);
  }, [presetId]);

  const handleSelectBlueprintSlot = useCallback((slotId: string | null) => {
    setSelectedSlotId(slotId);
    if (slotId) {
      unlockStudioAudio();
      playStudioSfx('key_tick', 0.72);
      setInspectorTab('materials');
    }
  }, []);

  const handleToggleBlueprint = () => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.78);
    setBlueprintActive((prev) => {
      const next = !prev;
      if (!next) {
        setHoveredSlotId(null);
        setProjectedAnchors([]);
      } else if (explodePercent < 10) {
        setExplodePercent(65);
      }
      return next;
    });
  };

  const handleSelectBlueprintSwatch = (slotId: string, nextSwatchId: string) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.7);
    setRoomOverridesByPreset((prev) => ({
      ...prev,
      [presetId]: applySlotSwatchOverride(
        blueprintSlots,
        prev[presetId] ?? {},
        slotId,
        nextSwatchId,
        { applyToAllMatching }
      ),
    }));
  };

  const handleChangeSlotProcedural = (
    slotId: string,
    nextProc: BlueprintProceduralOverride | undefined
  ) => {
    const target = blueprintSlots.find((s) => s.slotId === slotId);
    if (!target) return;
    setRoomOverridesByPreset((prev) => ({
      ...prev,
      [presetId]: applySlotSwatchOverride(
        blueprintSlots,
        prev[presetId] ?? {},
        slotId,
        target.swatchId,
        { applyToAllMatching, proceduralOverride: nextProc }
      ),
    }));
  };

  const handleResetBlueprintSlot = (slotId: string) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.65);
    setRoomOverridesByPreset((prev) => ({
      ...prev,
      [presetId]: resetBlueprintSlot(prev[presetId] ?? {}, slotId),
    }));
  };

  const handleResetAllOverrides = () => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.68);
    setRoomOverridesByPreset((prev) => {
      const next = { ...prev };
      delete next[presetId];
      return next;
    });
  };

  // Export & Import handlers
  const handleDownloadStarterKitZip = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.85);
    const filename = downloadRoomStarterKitZip(roomExportSnapshot);
    showExportToast(`Downloaded ${filename}`);
  };

  const handleDownloadTransparentPng = () => {
    const engine = engineRef.current;
    if (!engine) return;
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.85);
    const dataUrl = engine.captureSnapshotDataUrl({ transparent: true });
    if (!dataUrl) {
      showExportToast('Transparent cutout unavailable.');
      return;
    }
    const slug = slugifyAssetFilename(specimen.option.id);
    downloadDataUrlPng(`${slug}-cutout.png`, dataUrl);
    showExportToast(`Saved ${slug}-cutout.png`);
  };

  const handleDownloadTurnaroundPng = () => {
    const engine = engineRef.current;
    if (!engine) return;
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.9);
    const overlayOpts = {
      showSubGrid,
      showSemanticBands: showSubGrid,
      showOccupancyReserves: showSubGrid,
      showBaseboardHighlight: showSubGrid,
    };
    const dataUrl = engine.captureTurnaroundDataUrl(
      (angle) => {
        const qSpecimen = compileRoomSpecimen(presetId, footprint, angle, cutawayEnabled);
        const maxSpan = Math.max(qSpecimen.metrics.boundsWidth, qSpecimen.metrics.boundsHeight);
        const tileHalfW =
          maxSpan <= 4 ? 54 : maxSpan <= 6 ? 42 : maxSpan <= 9 ? 34 : maxSpan <= 16 ? 21 : 16;
        engine.setRoomSpecimen(qSpecimen, overlayOpts);
        engine.setBlueprintState({
          active: blueprintActive,
          targetExplode: blueprintActive ? explodePercent / 100 : 0,
          hoveredSlotId: null,
          selectedSlotId: null,
          slots: blueprintSlots,
          activePackId,
          swatchOverrides,
        });
        engine.setCamera({
          angle,
          zoom,
          focusWorld: {
            wx: qSpecimen.geometry.bounds.centerX,
            wy: qSpecimen.geometry.bounds.centerY,
            wz: 1.5,
          },
          tileHalfW,
          yawOffsetDeg: 0,
          pitchOffsetDeg: 0,
        });
      },
      () => {
        const maxSpan = Math.max(specimen.metrics.boundsWidth, specimen.metrics.boundsHeight);
        const tileHalfW =
          maxSpan <= 4 ? 54 : maxSpan <= 6 ? 42 : maxSpan <= 9 ? 34 : maxSpan <= 16 ? 21 : 16;
        engine.setRoomSpecimen(specimen, overlayOpts);
        engine.setBlueprintState({
          active: blueprintActive,
          targetExplode: blueprintActive ? explodePercent / 100 : 0,
          hoveredSlotId: blueprintActive ? hoveredSlotId : null,
          selectedSlotId: blueprintActive ? selectedSlotId : null,
          slots: blueprintSlots,
          onProjectedAnchors: blueprintActive ? handleProjectedAnchors : undefined,
          activePackId,
          swatchOverrides,
        });
        engine.setCamera({
          angle: cameraAngle,
          zoom,
          focusWorld: {
            wx: specimen.geometry.bounds.centerX,
            wy: specimen.geometry.bounds.centerY,
            wz: 1.5,
          },
          tileHalfW,
          yawOffsetDeg: orbit.yaw,
          pitchOffsetDeg: orbit.pitch,
        });
      },
      `${specimen.option.label} — 4-Angle Turnaround`
    );
    if (!dataUrl) {
      showExportToast('4-angle turnaround unavailable.');
      return;
    }
    const slug = slugifyAssetFilename(specimen.option.id);
    downloadDataUrlPng(`${slug}-turnaround.png`, dataUrl);
    showExportToast(`Saved ${slug}-turnaround.png`);
  };

  const handleDownloadObjMesh = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const obj =
      engineRef.current?.exportActiveMeshesToObj(specimen.option.id) ??
      exportRoomSpecimenToObj(specimen);
    const slug = slugifyAssetFilename(specimen.option.id);
    triggerFileDownload(`${slug}.obj`, obj, 'text/plain;charset=utf-8');
    showExportToast(`Saved ${slug}.obj`);
  };

  const handleDownloadConfigJson = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const slug = slugifyAssetFilename(specimen.option.id);
    triggerFileDownload(`${slug}-config.json`, configJson, 'application/json');
    showExportToast(`Saved ${slug}-config.json`);
  };

  const handleCopyConfigJson = async () => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.75);
    try {
      await navigator.clipboard.writeText(configJson);
      showExportToast('Copied room config JSON.');
    } catch {
      showExportToast('Clipboard unavailable in this browser.');
    }
  };

  const handleDownloadBlueprintOverridesJson = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const slug = slugifyAssetFilename(specimen.option.id);
    const json = buildBlueprintOverridesJson(
      'rooms',
      specimen.option.id,
      specimen.option.label,
      activePackId,
      blueprintSlots
    );
    triggerFileDownload(`${slug}-blueprint-overrides.json`, json, 'application/json');
    showExportToast(`Saved ${slug}-blueprint-overrides.json`);
  };

  const handleCopyBlueprintOverridesJson = async () => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.75);
    const json = buildBlueprintOverridesJson(
      'rooms',
      specimen.option.id,
      specimen.option.label,
      activePackId,
      blueprintSlots
    );
    try {
      await navigator.clipboard.writeText(json);
      showExportToast('Copied Blueprint overrides JSON.');
    } catch {
      showExportToast('Clipboard unavailable in this browser.');
    }
  };

  const handleImportRoomJson = (jsonText: string) => {
    const patch = parseImportedRoomConfig(jsonText);
    const targetPresetId = patch.presetId ?? presetId;
    if (patch.presetId) {
      setPresetId(patch.presetId);
      setOrbit({ yaw: 0, pitch: 0 });
    }
    if (patch.footprint) setFootprint(patch.footprint);
    if (patch.cameraAngle) setCameraAngle(patch.cameraAngle);
    if (patch.cutawayEnabled !== undefined) setCutawayEnabled(patch.cutawayEnabled);
    if (patch.showSubGrid !== undefined) setShowSubGrid(patch.showSubGrid);
    if (patch.lightingPresetId || patch.shaderMode) {
      let nextLighting = lightingConfig;
      if (patch.lightingPresetId) {
        nextLighting = applyLightingPreset(nextLighting, patch.lightingPresetId);
      }
      if (patch.shaderMode) {
        nextLighting = { ...nextLighting, shaderMode: patch.shaderMode };
      }
      onLightingConfigChange(nextLighting);
    }
    if (patch.activePackId) {
      onActivePackChange(patch.activePackId);
    }
    if (patch.blueprintOverrides) {
      setRoomOverridesByPreset((prev) => ({
        ...prev,
        [targetPresetId]: {
          ...(prev[targetPresetId] ?? {}),
          ...patch.blueprintOverrides,
        },
      }));
    }
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.8);
    showExportToast('Loaded room configuration.');
  };

  const handleResetView = () => {
    setCameraAngle('SE');
    setZoom(1.0);
    setOrbit({ yaw: 0, pitch: 0 });
  };

  const handleCycleShaderMode = () => {
    const idx = SHADER_MODE_OPTIONS.findIndex((m) => m.id === lightingConfig.shaderMode);
    const next = SHADER_MODE_OPTIONS[(idx + 1) % SHADER_MODE_OPTIONS.length];
    onLightingConfigChange({ ...lightingConfig, shaderMode: next.id });
  };

  // Stage pointer orbit + Blueprint picking
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: orbit.yaw,
      pitch: orbit.pitch,
      moved: false,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) >= 6) d.moved = true;
      setOrbit({
        yaw: d.yaw - dx * 0.42,
        pitch: Math.max(-22, Math.min(32, d.pitch + dy * 0.28)),
      });
      return;
    }
    if (blueprintActive && engineRef.current && hostRef.current) {
      const rect = hostRef.current.getBoundingClientRect();
      const hitSlot = engineRef.current.pickBlueprintSlotAt(
        e.clientX - rect.left,
        e.clientY - rect.top
      );
      setHoveredSlotId((prev) => (prev === hitSlot ? prev : hitSlot));
    }
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    setIsDragging(false);
    if (d && !d.moved && blueprintActive && engineRef.current && hostRef.current) {
      const rect = hostRef.current.getBoundingClientRect();
      const hitSlot = engineRef.current.pickBlueprintSlotAt(
        e.clientX - rect.left,
        e.clientY - rect.top
      );
      handleSelectBlueprintSlot(hitSlot);
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((prev) => Math.max(0.55, Math.min(2.1, Number((prev + delta).toFixed(2)))));
  };

  const stageSubtitle = [
    specimen.option.subtitle,
    `${specimen.metrics.boundsWidth}×${specimen.metrics.boundsHeight}T`,
    cutawayEnabled ? 'Cutaway' : 'Full Enclosure',
    evaluatedRig.presetLabel,
  ].join(' · ');

  const leftPanel = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3.5 py-3 border-b border-[#1E3130] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
          Rooms &amp; Composites
        </span>
        <span className="text-[10.5px] font-mono tabular-nums text-[#678280]">
          {ROOM_SPECIMEN_OPTIONS.length}
        </span>
      </div>

      {/* Footprint Selector for Standalone Rooms */}
      {specimen.option.supportsCustomFootprint && (
        <div className="px-3.5 py-2.5 border-b border-[#1E3130] flex items-center justify-between gap-2 bg-[#0B1415]">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#7D9896]">
            Footprint
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Room Footprint">
            {FOOTPRINT_OPTIONS.map((fp) => {
              const active = footprint === fp;
              return (
                <button
                  key={fp}
                  type="button"
                  onClick={() => {
                    unlockStudioAudio();
                    playStudioSfx('key_tick', 0.65);
                    setFootprint(fp);
                  }}
                  data-testid={`footprint-${fp}`}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4603A] text-[#FFF8F0]'
                      : 'bg-[#0A1313] border border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
                  }`}
                >
                  {fp}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Archetype List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-4">
        <section className="space-y-1">
          <div className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#678280]">
            Standalone Rooms
          </div>
          {standaloneOptions.map((opt) => {
            const active = presetId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  unlockStudioAudio();
                  playStudioSfx('key_tick', 0.72);
                  setPresetId(opt.id);
                  setOrbit({ yaw: 0, pitch: 0 });
                }}
                data-testid={`room-option-${opt.id}`}
                className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4603A]/16 border-[#D4603A]/70 text-[#FFF4E8]'
                    : 'bg-transparent border-transparent text-[#C7D7D5] hover:bg-[#132223] hover:text-[#F7F1E5]'
                }`}
              >
                <div className="text-[12px] font-semibold leading-snug">{opt.label}</div>
                <div className="text-[10.5px] text-[#7D9896] truncate">{opt.subtitle}</div>
              </button>
            );
          })}
        </section>

        <section className="space-y-1">
          <div className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#678280]">
            Multi-Room Composites
          </div>
          {compositeOptions.map((opt) => {
            const active = presetId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  unlockStudioAudio();
                  playStudioSfx('key_tick', 0.72);
                  setPresetId(opt.id);
                  setOrbit({ yaw: 0, pitch: 0 });
                }}
                data-testid={`room-option-${opt.id}`}
                className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4603A]/16 border-[#D4603A]/70 text-[#FFF4E8]'
                    : 'bg-transparent border-transparent text-[#C7D7D5] hover:bg-[#132223] hover:text-[#F7F1E5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold leading-snug truncate">
                    {opt.label}
                  </span>
                  {opt.roomCount && (
                    <span className="text-[10px] font-mono tabular-nums text-[#7D9896] shrink-0">
                      {opt.roomCount}R
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] text-[#7D9896] truncate">{opt.subtitle}</div>
              </button>
            );
          })}
        </section>
      </div>
    </div>
  );

  const stageExtraControls = (
    <>
      <button
        type="button"
        onClick={() => {
          unlockStudioAudio();
          playStudioSfx('switch_mode', 0.72);
          setCutawayEnabled((prev) => !prev);
        }}
        data-testid="toggle-room-cutaway"
        aria-pressed={cutawayEnabled}
        title="Toggle 4-quadrant cutaway walls"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
          cutawayEnabled
            ? 'bg-[#52B3A6]/18 border-[#52B3A6]/65 text-[#D4F3ED]'
            : 'bg-[#0A1313] border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
        }`}
      >
        {cutawayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        <span>{cutawayEnabled ? 'Cutaway' : 'Full'}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          unlockStudioAudio();
          playStudioSfx('key_tick', 0.68);
          setShowSubGrid((prev) => !prev);
        }}
        data-testid="toggle-room-subgrid"
        aria-pressed={showSubGrid}
        title="Toggle 0.5T wall mounting sub-grid and placement bands"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
          showSubGrid
            ? 'bg-[#52B3A6]/18 border-[#52B3A6]/65 text-[#D4F3ED]'
            : 'bg-[#0A1313] border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
        }`}
      >
        <Grid3x3 className="w-3.5 h-3.5" />
        <span>0.5T Grid</span>
      </button>

      <button
        type="button"
        onClick={handleToggleBlueprint}
        data-testid="toggle-room-blueprint"
        aria-pressed={blueprintActive}
        title="Toggle exploded Blueprint view"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
          blueprintActive
            ? 'bg-[#D4603A]/20 border-[#D4603A]/75 text-[#FFE5D7]'
            : 'bg-[#0A1313] border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span>Explode</span>
      </button>
    </>
  );

  return (
    <DioramaWorkbenchShell
      workbenchTestId="rooms-workbench"
      domain="room"
      leftPanel={leftPanel}
      hostRef={hostRef}
      stageTitle={specimen.option.label}
      stageSubtitle={stageSubtitle}
      isDragging={isDragging}
      onStagePointerDown={handleStagePointerDown}
      onStagePointerMove={handleStagePointerMove}
      onStagePointerEnd={handleStagePointerEnd}
      onStageWheel={handleStageWheel}
      cameraAngle={cameraAngle}
      onCameraAngleChange={setCameraAngle}
      zoom={zoom}
      onZoomChange={setZoom}
      onResetView={handleResetView}
      lightingConfig={lightingConfig}
      onLightingConfigChange={onLightingConfigChange}
      onCycleShaderMode={handleCycleShaderMode}
      stageExtraControls={stageExtraControls}
      blueprintActive={blueprintActive}
      explodePercent={explodePercent}
      onChangeExplodePercent={setExplodePercent}
      blueprintSlots={blueprintSlots}
      modifiedSlotCount={modifiedSlotCount}
      hoveredSlotId={hoveredSlotId}
      selectedSlotId={selectedSlotId}
      projectedAnchors={projectedAnchors}
      applyToAllMatching={applyToAllMatching}
      onHoverSlot={setHoveredSlotId}
      onSelectSlot={handleSelectBlueprintSlot}
      onToggleApplyToAllMatching={setApplyToAllMatching}
      onSelectSlotSwatch={handleSelectBlueprintSwatch}
      onChangeSlotProcedural={handleChangeSlotProcedural}
      onResetSlot={handleResetBlueprintSlot}
      onResetAllOverrides={handleResetAllOverrides}
      activePackId={activePackId}
      onActivePackChange={onActivePackChange}
      swatchOverrides={swatchOverrides}
      onManageInSwatches={onManageInSwatches}
      textureConfig={textureConfig}
      inspectorTab={inspectorTab}
      onInspectorTabChange={setInspectorTab}
      onOpenExport={() => setExportOpen(true)}
      exportToast={exportToast}
      exportModal={
        <DioramaExportModal
          isOpen={exportOpen}
          onClose={() => setExportOpen(false)}
          domain="rooms"
          assetLabel={specimen.option.label}
          assetSubtitle={`${specimen.metrics.boundsWidth}×${specimen.metrics.boundsHeight}T · ${activePack.name}`}
          activePackName={activePack.name}
          slotCount={blueprintSlots.length}
          modifiedSlotCount={modifiedSlotCount}
          onDownloadConfigJson={handleDownloadConfigJson}
          onCopyConfigJson={handleCopyConfigJson}
          onDownloadObjMesh={handleDownloadObjMesh}
          onDownloadTransparentPng={handleDownloadTransparentPng}
          onDownloadTurnaroundPng={handleDownloadTurnaroundPng}
          onDownloadBlueprintOverridesJson={handleDownloadBlueprintOverridesJson}
          onCopyBlueprintOverridesJson={handleCopyBlueprintOverridesJson}
          onDownloadStarterKitZip={handleDownloadStarterKitZip}
          onImportJson={handleImportRoomJson}
        />
      }
    />
  );
};
