import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Layers, RotateCw, Search, Wind } from 'lucide-react';
import { dioramaSwatches } from '../diorama-core';
import type {
  PropMaterialId,
  TexturePackConfig,
} from '../diorama-core/dioramaMaterials';
import type {
  StylePackId,
  SwatchOverridesRecord,
} from '../diorama-core/swatches';
import type {
  MountDomain,
  WindZoneId,
} from '../diorama-core/dioramaSim/dioramaPlacement';
import type { CameraAngle, LotRotation } from '../diorama-core/dioramaSpatial/types';
import { playStudioSfx, unlockStudioAudio } from '../shell';
import {
  applySlotSwatchOverride,
  countModifiedBlueprintSlots,
  resetBlueprintSlot,
  resolvePropBlueprintSlots,
  type BlueprintProceduralOverride,
  type BlueprintSlotOverridesMap,
  type ProjectedBlueprintAnchor,
} from './dioramaBlueprint';
import {
  SHADER_MODE_OPTIONS,
  applyLightingPreset,
  evaluateUnifiedLightingRig,
  type UnifiedLightingShaderConfig,
} from './dioramaLogic/dioramaShaderSystem';
import {
  buildPropConfigJson,
  buildPropSpecimenInputs,
  buildUnifiedPropCatalog,
  filterPropCatalog,
  type PedestalKind,
  type PropCatalogCategory,
  type PropDomainFilter,
  type SurfacePedestalMode,
} from './dioramaLogic/dioramaSpecimens';
import {
  createDioramaViewportEngine,
  type DioramaViewportInstance,
} from './dioramaStage/dioramaViewportEngine';
import {
  DioramaExportModal,
  buildBlueprintOverridesJson,
  downloadDataUrlPng,
  downloadPropStarterKitZip,
  exportSmartPropSpecimenToObj,
  parseImportedPropConfig,
  slugifyAssetFilename,
  triggerFileDownload,
  type PropExportSnapshot,
} from './dioramaExport';
import {
  DioramaWorkbenchShell,
  type DioramaInspectorTabId,
} from './DioramaWorkbenchShell';

const CATEGORY_OPTIONS: readonly { id: PropCatalogCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'smart', label: 'Smart' },
  { id: 'decor', label: 'Decor' },
  { id: 'foliage', label: 'Foliage' },
];

const DOMAIN_OPTIONS: readonly { id: PropDomainFilter; label: string }[] = [
  { id: 'ALL', label: 'All Mounts' },
  { id: 'FLOOR_CELL', label: 'Floor' },
  { id: 'WALL_CELL', label: 'Wall 0.5T' },
  { id: 'SURFACE_SLOT', label: 'Surface' },
  { id: 'BEAM_OR_RIB', label: 'Beam' },
  { id: 'FLOOR_DECAL', label: 'Decal' },
];

const WIND_CYCLE: readonly { id: WindZoneId; label: string }[] = [
  { id: 'indoor', label: 'Calm' },
  { id: 'glasshouse', label: 'Breeze' },
  { id: 'patio', label: 'Gust' },
];

const DOMAIN_SHORT_LABELS: Record<MountDomain, string> = {
  FLOOR_CELL: 'Floor',
  FLOOR_DECAL: 'Decal',
  WALL_CELL: 'Wall',
  SURFACE_SLOT: 'Surface',
  BEAM_OR_RIB: 'Beam',
};

const PEDESTAL_SHORT_LABELS: Record<PedestalKind, string> = {
  floor_plinth: 'Plinth',
  wall_swatch: 'Wall Swatch',
  surface_counter: 'Plinth',
  overhead_beam: 'Beam',
};

interface PropsWorkbenchProps {
  lightingConfig: UnifiedLightingShaderConfig;
  onLightingConfigChange: (next: UnifiedLightingShaderConfig) => void;
  activePackId: StylePackId;
  onActivePackChange: (next: StylePackId) => void;
  swatchOverrides: SwatchOverridesRecord;
  onManageInSwatches: (swatchId?: string) => void;
}

/**
 * Props & Assets Workbench (`src/dioramaUi/PropsWorkbench.tsx`)
 * Streamlined @pixi/3d prop inspection stage mounted on DioramaWorkbenchShell.
 */
export const PropsWorkbench: React.FC<PropsWorkbenchProps> = ({
  lightingConfig,
  onLightingConfigChange,
  activePackId,
  onActivePackChange,
  swatchOverrides,
  onManageInSwatches,
}) => {
  const catalog = useMemo(() => buildUnifiedPropCatalog(), []);
  const activePack = useMemo(
    () => dioramaSwatches.getStylePack(activePackId),
    [activePackId]
  );

  const [category, setCategory] = useState<PropCatalogCategory>('all');
  const [domainFilter, setDomainFilter] = useState<PropDomainFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUid, setSelectedUid] = useState<string>('decor:artisan_espresso_unit');

  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('SE');
  const [propRotation, setPropRotation] = useState<LotRotation>(0);
  const [zoom, setZoom] = useState<number>(1.0);
  const [orbit, setOrbit] = useState<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const [windZone, setWindZone] = useState<WindZoneId>('glasshouse');
  const [showPedestal, setShowPedestal] = useState<boolean>(true);
  const [surfacePedestalMode, setSurfacePedestalMode] =
    useState<SurfacePedestalMode>('compact_plinth');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activeAnimHandles, setActiveAnimHandles] = useState<number>(0);

  const [inspectorTab, setInspectorTab] = useState<DioramaInspectorTabId>('materials');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Exploded-view Blueprint & per-slot overrides (preserved per prop UID)
  const [blueprintActive, setBlueprintActive] = useState<boolean>(false);
  const [explodePercent, setExplodePercent] = useState<number>(65);
  const [propOverridesByUid, setPropOverridesByUid] = useState<
    Record<string, BlueprintSlotOverridesMap>
  >({});
  const [discoveredPropKeys, setDiscoveredPropKeys] = useState<PropMaterialId[]>([]);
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

  const filteredCatalog = useMemo(
    () => filterPropCatalog(catalog, category, domainFilter, searchQuery),
    [catalog, category, domainFilter, searchQuery]
  );

  const selectedItem = useMemo(
    () => catalog.find((c) => c.uid === selectedUid) ?? catalog[0],
    [catalog, selectedUid]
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

  const specimenInputs = useMemo(
    () =>
      buildPropSpecimenInputs(
        selectedItem,
        windZone,
        propRotation,
        surfacePedestalMode
      ),
    [selectedItem, windZone, propRotation, surfacePedestalMode]
  );

  const currentPropOverrides = propOverridesByUid[selectedItem.uid] ?? {};

  const effectivePropMaterials = useMemo<readonly PropMaterialId[]>(
    () => (discoveredPropKeys.length > 0 ? discoveredPropKeys : selectedItem.materials),
    [discoveredPropKeys, selectedItem.materials]
  );

  const blueprintSlots = useMemo(
    () => resolvePropBlueprintSlots(selectedItem.id, effectivePropMaterials, currentPropOverrides),
    [selectedItem.id, effectivePropMaterials, currentPropOverrides]
  );

  const modifiedSlotCount = useMemo(
    () => countModifiedBlueprintSlots(blueprintSlots),
    [blueprintSlots]
  );

  const primarySwatchId = useMemo(() => {
    const firstKey = blueprintSlots[0]?.swatchId ?? selectedItem.materials[0] ?? 'metal.brass_antique';
    return dioramaSwatches.resolveLegacySwatchId(firstKey, activePackId);
  }, [blueprintSlots, selectedItem.materials, activePackId]);

  const configJson = useMemo(
    () =>
      buildPropConfigJson({
        item: selectedItem,
        pedestalKind: specimenInputs.pedestalKind,
        windZone,
        cameraAngle,
        propRotation,
        lighting: evaluatedRig,
        activeSwatchId: primarySwatchId,
        blueprintSlots,
      }),
    [
      selectedItem,
      specimenInputs.pedestalKind,
      windZone,
      cameraAngle,
      propRotation,
      evaluatedRig,
      primarySwatchId,
      blueprintSlots,
    ]
  );

  const propExportSnapshot = useMemo<PropExportSnapshot>(
    () => ({
      item: selectedItem,
      pedestalKind: specimenInputs.pedestalKind,
      windZone,
      cameraAngle,
      propRotation,
      lightingConfig,
      evaluatedRig,
      activePackId,
      swatchOverrides,
      activeSwatchId: primarySwatchId,
      blueprintSlots,
    }),
    [
      selectedItem,
      specimenInputs.pedestalKind,
      windZone,
      cameraAngle,
      propRotation,
      lightingConfig,
      evaluatedRig,
      activePackId,
      swatchOverrides,
      primarySwatchId,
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
      testId: 'props-stage-canvas',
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
        console.error('[PropsWorkbench] Failed to initialize 3D stage:', err);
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

  // Sync tight hero camera + interactive drag-to-orbit
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setCamera({
      angle: cameraAngle,
      zoom,
      focusWorld: specimenInputs.cameraFocusWorld,
      tileHalfW: specimenInputs.heroTileHalfW,
      yawOffsetDeg: orbit.yaw,
      pitchOffsetDeg: orbit.pitch,
    });
  }, [engineReady, cameraAngle, zoom, orbit, specimenInputs]);

  // Sync unified lighting & shader rig
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setUnifiedLighting(evaluatedRig);
  }, [engineReady, evaluatedRig]);

  // Sync ink outline toggle
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setInkLinesVisible(lightingConfig.showInkLines);
  }, [engineReady, lightingConfig.showInkLines]);

  // Sync shader mode & surface response changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    if (lastAppliedTextureKeyRef.current === textureConfigKey) return;
    lastAppliedTextureKeyRef.current = textureConfigKey;
    engine.setTexturePackConfig(textureConfig);
  }, [engineReady, textureConfigKey, textureConfig]);

  // Sync animation playback state
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    engine.setAnimationPlaying(isPlaying);
  }, [engineReady, isPlaying]);

  // Mount selected prop specimen onto adaptive pedestal & discover sub-mesh keys
  useEffect(() => {
    const engine = engineRef.current;
    if (!engineReady || !engine) return;
    const handles = engine.setPropSpecimen(specimenInputs, showPedestal);
    setActiveAnimHandles(handles);
    const activeKeys = engine.getActiveSourceMaterialKeys() as PropMaterialId[];
    setDiscoveredPropKeys(activeKeys);
  }, [engineReady, specimenInputs, showPedestal]);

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
    specimenInputs,
    showPedestal,
    activePackId,
    swatchOverrides,
  ]);

  // Clear selection when switching props
  useEffect(() => {
    setSelectedSlotId(null);
    setHoveredSlotId(null);
  }, [selectedItem.uid]);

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
    setPropOverridesByUid((prev) => ({
      ...prev,
      [selectedItem.uid]: applySlotSwatchOverride(
        blueprintSlots,
        prev[selectedItem.uid] ?? {},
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
    setPropOverridesByUid((prev) => ({
      ...prev,
      [selectedItem.uid]: applySlotSwatchOverride(
        blueprintSlots,
        prev[selectedItem.uid] ?? {},
        slotId,
        target.swatchId,
        { applyToAllMatching, proceduralOverride: nextProc }
      ),
    }));
  };

  const handleResetBlueprintSlot = (slotId: string) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.65);
    setPropOverridesByUid((prev) => ({
      ...prev,
      [selectedItem.uid]: resetBlueprintSlot(prev[selectedItem.uid] ?? {}, slotId),
    }));
  };

  const handleResetAllOverrides = () => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.68);
    setPropOverridesByUid((prev) => {
      const next = { ...prev };
      delete next[selectedItem.uid];
      return next;
    });
  };

  const getActivePropObj = () =>
    engineRef.current?.exportActiveMeshesToObj(selectedItem.id) ??
    exportSmartPropSpecimenToObj(specimenInputs);

  // Export & Import handlers
  const handleDownloadStarterKitZip = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.85);
    const filename = downloadPropStarterKitZip(propExportSnapshot, getActivePropObj());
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
    const slug = slugifyAssetFilename(selectedItem.id);
    downloadDataUrlPng(`${slug}-cutout.png`, dataUrl);
    showExportToast(`Saved ${slug}-cutout.png`);
  };

  const handleDownloadTurnaroundPng = () => {
    const engine = engineRef.current;
    if (!engine) return;
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.9);
    const dataUrl = engine.captureTurnaroundDataUrl(
      (angle) => {
        engine.setCamera({
          angle,
          zoom,
          focusWorld: specimenInputs.cameraFocusWorld,
          tileHalfW: specimenInputs.heroTileHalfW,
          yawOffsetDeg: 0,
          pitchOffsetDeg: 0,
        });
      },
      () => {
        engine.setCamera({
          angle: cameraAngle,
          zoom,
          focusWorld: specimenInputs.cameraFocusWorld,
          tileHalfW: specimenInputs.heroTileHalfW,
          yawOffsetDeg: orbit.yaw,
          pitchOffsetDeg: orbit.pitch,
        });
      },
      `${selectedItem.name} — 4-Angle Turnaround`
    );
    if (!dataUrl) {
      showExportToast('4-angle turnaround unavailable.');
      return;
    }
    const slug = slugifyAssetFilename(selectedItem.id);
    downloadDataUrlPng(`${slug}-turnaround.png`, dataUrl);
    showExportToast(`Saved ${slug}-turnaround.png`);
  };

  const handleDownloadObjMesh = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const obj = getActivePropObj();
    if (!obj) {
      showExportToast('No 3D mesh geometry available for this prop.');
      return;
    }
    const slug = slugifyAssetFilename(selectedItem.id);
    triggerFileDownload(`${slug}.obj`, obj, 'text/plain;charset=utf-8');
    showExportToast(`Saved ${slug}.obj`);
  };

  const handleDownloadConfigJson = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const slug = slugifyAssetFilename(selectedItem.id);
    triggerFileDownload(`${slug}-config.json`, configJson, 'application/json');
    showExportToast(`Saved ${slug}-config.json`);
  };

  const handleCopyConfigJson = async () => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.75);
    try {
      await navigator.clipboard.writeText(configJson);
      showExportToast('Copied prop config JSON.');
    } catch {
      showExportToast('Clipboard unavailable in this browser.');
    }
  };

  const handleDownloadBlueprintOverridesJson = () => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    const slug = slugifyAssetFilename(selectedItem.id);
    const json = buildBlueprintOverridesJson(
      'props',
      selectedItem.uid,
      selectedItem.name,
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
      'props',
      selectedItem.uid,
      selectedItem.name,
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

  const handleImportPropJson = (jsonText: string) => {
    const patch = parseImportedPropConfig(jsonText);
    const targetUid = patch.uid ?? selectedItem.uid;
    if (patch.uid) {
      setSelectedUid(patch.uid);
      setOrbit({ yaw: 0, pitch: 0 });
    }
    if (patch.windZone) setWindZone(patch.windZone);
    if (patch.cameraAngle) setCameraAngle(patch.cameraAngle);
    if (patch.propRotation !== undefined) setPropRotation(patch.propRotation);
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
      setPropOverridesByUid((prev) => ({
        ...prev,
        [targetUid]: {
          ...(prev[targetUid] ?? {}),
          ...patch.blueprintOverrides,
        },
      }));
    }
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.8);
    showExportToast('Loaded prop configuration.');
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

  // Single cycling Pedestal button (Off -> Plinth -> Counter for surface props; Plinth <-> Off for others)
  const isSurfaceProp = specimenInputs.pedestalKind === 'surface_counter';
  const handleCyclePedestal = () => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.68);
    if (!showPedestal) {
      setShowPedestal(true);
      setSurfacePedestalMode('compact_plinth');
      return;
    }
    if (isSurfaceProp && surfacePedestalMode === 'compact_plinth') {
      setSurfacePedestalMode('host_counter');
      return;
    }
    setShowPedestal(false);
    setSurfacePedestalMode('compact_plinth');
  };

  const pedestalButtonLabel = !showPedestal
    ? 'Pedestal Off'
    : isSurfaceProp && surfacePedestalMode === 'host_counter'
      ? 'Counter'
      : PEDESTAL_SHORT_LABELS[specimenInputs.pedestalKind];

  // Contextual Wind cycle button (only for animated props)
  const isAnimatedProp = selectedItem.animationKind !== 'none';
  const activeWindIdx = WIND_CYCLE.findIndex((w) => w.id === windZone);
  const activeWind = WIND_CYCLE[activeWindIdx >= 0 ? activeWindIdx : 1];

  const handleCycleWind = () => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.65);
    const next = WIND_CYCLE[(activeWindIdx + 1) % WIND_CYCLE.length];
    setWindZone(next.id);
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
    DOMAIN_SHORT_LABELS[selectedItem.mountDomain],
    selectedItem.source === 'smart' ? 'Smart Station' : 'Decor Asset',
    `${selectedItem.footprint.width}×${selectedItem.footprint.height}T`,
    evaluatedRig.presetLabel,
  ].join(' · ');

  const leftPanel = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3.5 py-3 border-b border-[#1E3130] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
          Prop Catalog
        </span>
        <span className="text-[10.5px] font-mono tabular-nums text-[#678280]">
          {filteredCatalog.length} / {catalog.length}
        </span>
      </div>

      {/* Search & Filters */}
      <div className="px-3 py-2.5 border-b border-[#1E3130] space-y-2 bg-[#0B1415]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#678280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter props..."
            aria-label="Filter props"
            data-testid="props-search-input"
            className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#091212] border border-[#1E3130] text-[12px] text-[#F7F1E5] placeholder:text-[#5F7876] focus:outline-none focus:border-[#52B3A6]"
          />
        </div>

        <div className="grid grid-cols-4 gap-1" role="group" aria-label="Prop Category">
          {CATEGORY_OPTIONS.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4603A] text-[#FFF8F0]'
                    : 'bg-[#091212] border border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter by mount domain"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value as PropDomainFilter)}
          className="w-full h-7.5 px-2 rounded-lg bg-[#091212] border border-[#1E3130] text-[11px] text-[#C7D7D5] focus:outline-none focus:border-[#52B3A6] cursor-pointer"
        >
          {DOMAIN_OPTIONS.map((dom) => (
            <option key={dom.id} value={dom.id}>
              {dom.label}
            </option>
          ))}
        </select>
      </div>

      {/* Prop List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-1">
        {filteredCatalog.map((item) => {
          const active = item.uid === selectedItem.uid;
          return (
            <button
              key={item.uid}
              type="button"
              onClick={() => {
                unlockStudioAudio();
                playStudioSfx('key_tick', 0.7);
                setSelectedUid(item.uid);
                setOrbit({ yaw: 0, pitch: 0 });
              }}
              data-testid={`prop-item-${item.id}`}
              className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4603A]/16 border-[#D4603A]/70 text-[#FFF4E8]'
                  : 'bg-transparent border-transparent text-[#C7D7D5] hover:bg-[#132223] hover:text-[#F7F1E5]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold leading-snug truncate">
                  {item.name}
                </span>
                <span className="text-[9.5px] font-mono text-[#7D9896] shrink-0">
                  {DOMAIN_SHORT_LABELS[item.mountDomain]}
                </span>
              </div>
              <div className="text-[10px] text-[#738F8D] truncate">
                {item.source === 'smart' ? 'Smart Station' : 'Decor'} ·{' '}
                {item.footprint.width}×{item.footprint.height}T
              </div>
            </button>
          );
        })}

        {filteredCatalog.length === 0 && (
          <div className="px-3 py-8 text-center text-[11.5px] text-[#738F8D]">
            No props match that filter.
          </div>
        )}
      </div>
    </div>
  );

  const stageExtraControls = (
    <>
      <button
        type="button"
        onClick={() => {
          unlockStudioAudio();
          playStudioSfx('key_tick', 0.68);
          setPropRotation((prev) => (((prev + 1) % 4) as LotRotation));
        }}
        data-testid="rotate-prop-90"
        title="Rotate prop 90°"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0A1313] border border-[#1E3130] text-[11px] font-mono text-[#C7D7D5] hover:text-[#F7F1E5] hover:border-[#2F4B49] transition-colors cursor-pointer"
      >
        <RotateCw className="w-3.5 h-3.5" />
        <span>{propRotation * 90}°</span>
      </button>

      <button
        type="button"
        onClick={handleCyclePedestal}
        data-testid="cycle-prop-pedestal"
        aria-pressed={showPedestal}
        title="Cycle staging pedestal (click to switch)"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
          showPedestal
            ? 'bg-[#52B3A6]/18 border-[#52B3A6]/65 text-[#D4F3ED]'
            : 'bg-[#0A1313] border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
        }`}
      >
        <Box className="w-3.5 h-3.5" />
        <span>{pedestalButtonLabel}</span>
      </button>

      {isAnimatedProp && (
        <button
          type="button"
          onClick={handleCycleWind}
          data-testid="cycle-prop-wind"
          title={`Wind / Motion intensity: ${activeWind.label} (click to cycle)`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A1313] border border-[#1E3130] text-[11px] font-medium text-[#9CD4CC] hover:border-[#52B3A6]/60 transition-colors cursor-pointer"
        >
          <Wind className="w-3.5 h-3.5" />
          <span>{activeWind.label}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleToggleBlueprint}
        data-testid="toggle-prop-blueprint"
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
      workbenchTestId="props-workbench"
      domain="prop"
      leftPanel={leftPanel}
      hostRef={hostRef}
      stageTitle={selectedItem.name}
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
      showPlayPause={activeAnimHandles > 0}
      isPlaying={isPlaying}
      onTogglePlaying={() => setIsPlaying((prev) => !prev)}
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
          domain="props"
          assetLabel={selectedItem.name}
          assetSubtitle={`${DOMAIN_SHORT_LABELS[selectedItem.mountDomain]} · ${activePack.name}`}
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
          onImportJson={handleImportPropJson}
        />
      }
    />
  );
};
