import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Paintbrush, Palette } from 'lucide-react';
import { dioramaSwatches } from './diorama-core';
import type {
  StylePackId,
  SwatchOverridesRecord,
  SwatchProceduralParams,
} from './diorama-core/swatches';
import {
  createDefaultLightingShaderConfig,
  type UnifiedLightingShaderConfig,
} from './dioramaUi/dioramaLogic/dioramaShaderSystem';
import {
  buildUnifiedPropCatalog,
  ROOM_SPECIMEN_OPTIONS,
} from './dioramaUi/dioramaLogic/dioramaSpecimens';
import { CAST_PRESETS } from './puppetEngine/constants';
import {
  loadPaintedAssetLibrary,
  PAINTABLE_SLOT_MAP,
} from './puppetEngine/paintedAssets';
import { loadStudioData } from './puppetEngine/storage';
import type { PaintableWardrobeSlotId } from './puppetEngine/types';
import type { PainterLaunchTarget } from './puppetUi/assetPainter';
import {
  playStudioSfx,
  StudioHub,
  StudioTopBar,
  unlockStudioAudio,
  type StudioHubRecentItem,
  type StudioHubSummary,
  type StudioRouteId,
  type StudioWorkbenchId,
} from './shell';

const loadPuppetModule = () => import('./puppetUi/PuppetWorkbench');
const loadRoomsModule = () => import('./dioramaUi/RoomsWorkbench');
const loadPropsModule = () => import('./dioramaUi/PropsWorkbench');
const loadSwatchesModule = () => import('./dioramaUi/SwatchesWorkbench');
const loadAssetPainterModule = () => import('./puppetUi/assetPainter');

const PuppetWorkbench = lazy(() =>
  loadPuppetModule().then((m) => ({ default: m.PuppetWorkbench }))
);
const RoomsWorkbench = lazy(() =>
  loadRoomsModule().then((m) => ({ default: m.RoomsWorkbench }))
);
const PropsWorkbench = lazy(() =>
  loadPropsModule().then((m) => ({ default: m.PropsWorkbench }))
);
const SwatchesWorkbench = lazy(() =>
  loadSwatchesModule().then((m) => ({ default: m.SwatchesWorkbench }))
);
const AssetPainterWorkbench = lazy(() =>
  loadAssetPainterModule().then((m) => ({ default: m.AssetPainterWorkbench }))
);

const prefetchedWorkbenches = new Set<string>();

function prefetchWorkbenchChunk(id: StudioWorkbenchId): void {
  if (prefetchedWorkbenches.has(id)) return;
  prefetchedWorkbenches.add(id);
  switch (id) {
    case 'ASSET_MAKER':
      void loadAssetPainterModule();
      void loadSwatchesModule();
      break;
    case 'PUPPET':
      void loadPuppetModule();
      break;
    case 'ROOMS':
      void loadRoomsModule();
      break;
    case 'PROPS':
      void loadPropsModule();
      break;
  }
}

type AssetMakerTab = 'painter' | 'swatches';

const LAST_WORKBENCH_STORAGE_KEY = 'hearth-roast-last-workbench-v1';

function loadLastWorkbench(): StudioWorkbenchId {
  if (typeof window === 'undefined') return 'ASSET_MAKER';
  try {
    const raw = window.localStorage.getItem(LAST_WORKBENCH_STORAGE_KEY);
    if (raw === 'PUPPET' || raw === 'ROOMS' || raw === 'PROPS' || raw === 'ASSET_MAKER') {
      return raw;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return 'ASSET_MAKER';
}

function saveLastWorkbench(id: StudioWorkbenchId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_WORKBENCH_STORAGE_KEY, id);
  } catch {
    // Ignore restricted storage contexts
  }
}

function resolveInitialRoute(): { route: StudioRouteId; assetMakerTab: AssetMakerTab } {
  if (typeof window === 'undefined') {
    return { route: 'HUB', assetMakerTab: 'painter' };
  }
  const params = new URLSearchParams(window.location.search);
  const wb = params.get('workbench')?.toUpperCase();
  if (wb === 'PUPPET' || wb === 'ROOMS' || wb === 'PROPS') {
    return { route: wb, assetMakerTab: 'painter' };
  }
  if (wb === 'ASSET_MAKER' || wb === 'PAINTER') {
    const tab = params.get('tab')?.toLowerCase() === 'swatches' ? 'swatches' : 'painter';
    return { route: 'ASSET_MAKER', assetMakerTab: tab };
  }
  if (wb === 'SWATCHES') {
    return { route: 'ASSET_MAKER', assetMakerTab: 'swatches' };
  }
  if (params.get('autostart') === '1') {
    return { route: 'PUPPET', assetMakerTab: 'painter' };
  }
  return { route: 'HUB', assetMakerTab: 'painter' };
}

function buildHubSummary(lastWorkbench: StudioWorkbenchId): StudioHubSummary {
  const paintedLib = loadPaintedAssetLibrary();
  const studioData = loadStudioData();
  const customPresets = studioData?.customPresets ?? [];
  const propCount = buildUnifiedPropCatalog().length;
  const packCount = dioramaSwatches.getStylePacks().length;

  const recentCandidates: StudioHubRecentItem[] = [];

  for (const piece of paintedLib.pieces) {
    const slotLabel = PAINTABLE_SLOT_MAP[piece.slotId]?.label ?? piece.slotId;
    recentCandidates.push({
      id: `piece:${piece.id}`,
      kind: 'painted_piece',
      title: piece.name,
      subtitle: `${slotLabel} · ${piece.vectorize.mode === 'smooth' ? 'Smooth' : 'Crisp'} ${piece.resolution}×${piece.resolution}`,
      swatches: [piece.baseTintHex, ...piece.palette.slice(0, 3)]
        .filter((hex): hex is string => Boolean(hex))
        .slice(0, 3),
      updatedAt: piece.updatedAt,
      targetWorkbench: 'ASSET_MAKER',
      payload: { slotId: piece.slotId, pieceId: piece.id },
    });
  }

  for (const set of paintedLib.sets) {
    const swatches = set.pieceIds
      .slice(0, 3)
      .map((id) => paintedLib.pieces.find((p) => p.id === id)?.baseTintHex)
      .filter((hex): hex is string => Boolean(hex));
    recentCandidates.push({
      id: `set:${set.id}`,
      kind: 'painted_set',
      title: set.name,
      subtitle: `${set.pieceIds.length} ${set.pieceIds.length === 1 ? 'piece' : 'pieces'}`,
      swatches: swatches.length > 0 ? swatches : ['#D4603A'],
      updatedAt: set.updatedAt,
      targetWorkbench: 'ASSET_MAKER',
      payload: { setId: set.id, pieceId: set.pieceIds[0] },
    });
  }

  for (const preset of customPresets) {
    recentCandidates.push({
      id: `char:${preset.id}`,
      kind: 'custom_character',
      title: preset.label,
      subtitle: preset.subtitle || 'Custom preset',
      swatches: [
        preset.wardrobe.garmentHex,
        preset.wardrobe.apronHex,
        preset.wardrobe.woolBaseHex,
      ].filter(Boolean),
      updatedAt: Date.now() - 1000,
      targetWorkbench: 'PUPPET',
      payload: { presetId: preset.id },
    });
  }

  recentCandidates.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

  return {
    lastWorkbench,
    stats: [
      {
        id: 'painted',
        label: 'Painted Assets',
        value: paintedLib.pieces.length,
        detail: `${paintedLib.sets.length} sets · ${packCount} packs`,
        targetWorkbench: 'ASSET_MAKER',
      },
      {
        id: 'characters',
        label: 'Characters',
        value: CAST_PRESETS.length + customPresets.length,
        detail: customPresets.length > 0 ? `${customPresets.length} custom looks` : 'Cast roster',
        targetWorkbench: 'PUPPET',
      },
      {
        id: 'rooms',
        label: 'Rooms & Layouts',
        value: ROOM_SPECIMEN_OPTIONS.length,
        detail: 'Cutaway & multi-room',
        targetWorkbench: 'ROOMS',
      },
      {
        id: 'props',
        label: 'Props & Furniture',
        value: propCount,
        detail: 'SmartProps & Decor',
        targetWorkbench: 'PROPS',
      },
    ],
    recentItems: recentCandidates.slice(0, 6),
  };
}

/**
 * Multi-domain Studio Shell entry point.
 * Routes between the Workshop Launcher Hub and four isolated workbenches
 * (Asset Maker [Wardrobe Painter + Material Swatches], Cast Stage,
 * Room Architect, Object Gallery).
 */
export default function App() {
  const [initialState] = useState(resolveInitialRoute);
  const [route, setRoute] = useState<StudioRouteId>(initialState.route);
  const [lastWorkbench, setLastWorkbench] = useState<StudioWorkbenchId>(loadLastWorkbench);
  const [assetMakerTab, setAssetMakerTab] = useState<AssetMakerTab>(initialState.assetMakerTab);
  const [painterLaunchTarget, setPainterLaunchTarget] = useState<PainterLaunchTarget | null>(null);
  const [puppetPresetTarget, setPuppetPresetTarget] = useState<string | null>(null);
  const [lightingConfig, setLightingConfig] = useState<UnifiedLightingShaderConfig>(() =>
    createDefaultLightingShaderConfig('golden_hour', 'ligne_claire')
  );
  const [activePackId, setActivePackId] = useState<StylePackId>(
    dioramaSwatches.DEFAULT_STYLE_PACK_ID
  );
  const [selectedSwatchId, setSelectedSwatchId] = useState<string | null>(
    'plaster.mottled_cream'
  );
  const [swatchOverrides, setSwatchOverrides] = useState<SwatchOverridesRecord>({});

  const navigateTo = useCallback((nextRoute: StudioRouteId) => {
    setRoute(nextRoute);
    if (nextRoute !== 'HUB') {
      setLastWorkbench(nextRoute);
      saveLastWorkbench(nextRoute);
    }
  }, []);

  // Warm all lazy workbench JS modules quietly in idle slices after initial mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const queue: StudioWorkbenchId[] = ['ASSET_MAKER', 'PUPPET', 'ROOMS', 'PROPS'];
    let cancelled = false;
    let timerId: number | null = null;
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const warmNext = (index: number) => {
      if (cancelled || index >= queue.length) return;
      prefetchWorkbenchChunk(queue[index]);
      const next = () => warmNext(index + 1);
      if (win.requestIdleCallback) {
        idleId = win.requestIdleCallback(next, { timeout: 1200 });
      } else {
        timerId = window.setTimeout(next, 240);
      }
    };

    if (win.requestIdleCallback) {
      idleId = win.requestIdleCallback(() => warmNext(0), { timeout: 900 });
    } else {
      timerId = window.setTimeout(() => warmNext(0), 320);
    }

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (idleId !== null && win.cancelIdleCallback) {
        win.cancelIdleCallback(idleId);
      }
    };
  }, []);

  const hubSummary = useMemo(
    () => (route === 'HUB' ? buildHubSummary(lastWorkbench) : null),
    [route, lastWorkbench]
  );

  const handleUpdateSwatchOverride = useCallback(
    (
      packId: StylePackId,
      swatchId: string,
      patch: {
        roughness?: number;
        metalness?: number;
        proceduralParams?: Partial<SwatchProceduralParams>;
      }
    ) => {
      const key = dioramaSwatches.makeSwatchOverrideKey(packId, swatchId);
      setSwatchOverrides((prev) => {
        const existing = prev[key];
        return {
          ...prev,
          [key]: {
            roughness: patch.roughness ?? existing?.roughness,
            metalness: patch.metalness ?? existing?.metalness,
            proceduralParams: {
              ...(existing?.proceduralParams ?? {}),
              ...(patch.proceduralParams ?? {}),
            },
          },
        };
      });
    },
    []
  );

  const handleResetSwatchOverride = useCallback(
    (packId: StylePackId, swatchId: string) => {
      const key = dioramaSwatches.makeSwatchOverrideKey(packId, swatchId);
      setSwatchOverrides((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    []
  );

  const handleManageInSwatches = useCallback(
    (swatchId?: string) => {
      if (swatchId) {
        const canonical = dioramaSwatches.resolveLegacySwatchId(swatchId, activePackId);
        setSelectedSwatchId(canonical);
      }
      setAssetMakerTab('swatches');
      navigateTo('ASSET_MAKER');
    },
    [activePackId, navigateTo]
  );

  const handleOpenInPainter = useCallback(
    (target: PainterLaunchTarget) => {
      setPainterLaunchTarget(target);
      setAssetMakerTab('painter');
      navigateTo('ASSET_MAKER');
    },
    [navigateTo]
  );

  const handleClearLaunchTarget = useCallback(() => {
    setPainterLaunchTarget(null);
  }, []);

  const handleClearPuppetPresetTarget = useCallback(() => {
    setPuppetPresetTarget(null);
  }, []);

  const handleSelectAssetMakerTab = useCallback((tab: AssetMakerTab) => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.75);
    setAssetMakerTab(tab);
  }, []);

  const handleOpenRecentItem = useCallback(
    (item: StudioHubRecentItem) => {
      if (item.kind === 'custom_character' && item.payload.presetId) {
        setPuppetPresetTarget(item.payload.presetId);
        navigateTo('PUPPET');
        return;
      }
      if (item.payload.pieceId) {
        const lib = loadPaintedAssetLibrary();
        const found = lib.pieces.find((p) => p.id === item.payload.pieceId);
        if (found) {
          setPainterLaunchTarget({
            slotId: found.slotId,
            pieceId: found.id,
            baseStyleId: found.baseStyleId,
            baseTintHex: found.baseTintHex,
          });
        } else if (item.payload.slotId) {
          setPainterLaunchTarget({
            slotId: item.payload.slotId as PaintableWardrobeSlotId,
            pieceId: item.payload.pieceId,
          });
        }
      }
      setAssetMakerTab('painter');
      navigateTo('ASSET_MAKER');
    },
    [navigateTo]
  );

  const handleStartNewPiece = useCallback(() => {
    setPainterLaunchTarget(null);
    setAssetMakerTab('painter');
    navigateTo('ASSET_MAKER');
  }, [navigateTo]);

  if (route === 'HUB' && hubSummary) {
    return (
      <StudioHub
        summary={hubSummary}
        onEnterWorkbench={navigateTo}
        onPrefetchWorkbench={prefetchWorkbenchChunk}
        onOpenRecentItem={handleOpenRecentItem}
        onStartNewPiece={handleStartNewPiece}
      />
    );
  }

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#0A1313] text-[#F7F1E5]">
      <StudioTopBar
        activeWorkbench={route === 'HUB' ? 'ASSET_MAKER' : route}
        onNavigate={navigateTo}
        onPrefetchWorkbench={prefetchWorkbenchChunk}
      />
      {route === 'ASSET_MAKER' && (
        <div
          className="h-9 shrink-0 bg-[#0D1718] border-b border-[#1C2C2B] px-3 sm:px-4 flex items-center justify-between gap-3 select-none"
          data-testid="asset-maker-subbar"
        >
          <div className="flex items-center gap-1" role="tablist" aria-label="Asset Maker modes">
            <button
              type="button"
              role="tab"
              aria-selected={assetMakerTab === 'painter'}
              data-testid="asset-maker-tab-painter"
              onClick={() => handleSelectAssetMakerTab('painter')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                assetMakerTab === 'painter'
                  ? 'bg-[#192A2B] text-[#F7C6A3] border border-[#D4603A]/55'
                  : 'text-[#89A3A1] hover:text-[#E7EFEA] border border-transparent hover:bg-[#132021]'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>Wardrobe Painter</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={assetMakerTab === 'swatches'}
              data-testid="asset-maker-tab-swatches"
              onClick={() => handleSelectAssetMakerTab('swatches')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                assetMakerTab === 'swatches'
                  ? 'bg-[#192A2B] text-[#F7C6A3] border border-[#D4603A]/55'
                  : 'text-[#89A3A1] hover:text-[#E7EFEA] border border-transparent hover:bg-[#132021]'
              }`}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span>Material Swatches</span>
            </button>
          </div>
          <p className="hidden md:block text-[11px] text-[#7D9795] truncate">
            {assetMakerTab === 'painter'
              ? 'Character Wardrobe · Pixel-to-Vector · Front & Back'
              : '15 Style Packs · Procedural Materials · Live Overrides'}
          </p>
        </div>
      )}
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-xs font-mono text-[#D6C9B4]">
            Loading workbench…
          </div>
        }
      >
        {route === 'PUPPET' && (
          <PuppetWorkbench
            key="PUPPET"
            lightingConfig={lightingConfig}
            onExitToHub={() => navigateTo('HUB')}
            onOpenInPainter={handleOpenInPainter}
            initialPresetId={puppetPresetTarget}
            onClearInitialPreset={handleClearPuppetPresetTarget}
          />
        )}
        {route === 'ROOMS' && (
          <RoomsWorkbench
            key="ROOMS"
            lightingConfig={lightingConfig}
            onLightingConfigChange={setLightingConfig}
            activePackId={activePackId}
            onActivePackChange={setActivePackId}
            swatchOverrides={swatchOverrides}
            onManageInSwatches={handleManageInSwatches}
          />
        )}
        {route === 'PROPS' && (
          <PropsWorkbench
            key="PROPS"
            lightingConfig={lightingConfig}
            onLightingConfigChange={setLightingConfig}
            activePackId={activePackId}
            onActivePackChange={setActivePackId}
            swatchOverrides={swatchOverrides}
            onManageInSwatches={handleManageInSwatches}
          />
        )}
        {route === 'ASSET_MAKER' && assetMakerTab === 'painter' && (
          <AssetPainterWorkbench
            key="ASSET_MAKER_PAINTER"
            launchTarget={painterLaunchTarget}
            onClearLaunchTarget={handleClearLaunchTarget}
            onNavigateToPuppets={() => navigateTo('PUPPET')}
          />
        )}
        {route === 'ASSET_MAKER' && assetMakerTab === 'swatches' && (
          <SwatchesWorkbench
            key="ASSET_MAKER_SWATCHES"
            activePackId={activePackId}
            onActivePackChange={setActivePackId}
            selectedSwatchId={selectedSwatchId}
            onSelectSwatchId={setSelectedSwatchId}
            swatchOverrides={swatchOverrides}
            onUpdateSwatchOverride={handleUpdateSwatchOverride}
            onResetSwatchOverride={handleResetSwatchOverride}
            lightingConfig={lightingConfig}
            onLightingConfigChange={setLightingConfig}
            onJumpToWorkbench={navigateTo}
          />
        )}
      </Suspense>
    </div>
  );
}
