import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  Download,
  Layers,
  Palette,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { dioramaSwatches } from '../diorama-core';
import type { TexturePackConfig } from '../diorama-core/dioramaMaterials';
import type {
  StylePackId,
  SwatchOverridesRecord,
} from '../diorama-core/swatches';
import type { CameraAngle } from '../diorama-core/dioramaSpatial/types';
import { playStudioSfx, unlockStudioAudio } from '../shell';
import {
  BlueprintExplodeBar,
  BlueprintMaterialsInspector,
  BlueprintOverlay,
  BlueprintSwatchThumb,
  getBlueprintSwatchDisplayName,
  type BlueprintDomain,
  type BlueprintMaterialSlot,
  type BlueprintProceduralOverride,
  type ProjectedBlueprintAnchor,
} from './dioramaBlueprint';
import {
  applyLightingPreset,
  type UnifiedLightingShaderConfig,
} from './dioramaLogic/dioramaShaderSystem';
import { DioramaStageBar } from './DioramaStageBar';
import { UnifiedLightingPanel } from './UnifiedLightingPanel';

export type DioramaInspectorTabId = 'materials' | 'lighting';

export interface DioramaWorkbenchShellProps {
  workbenchTestId: string;
  domain: BlueprintDomain;
  // Left catalog rail
  leftPanel: React.ReactNode;
  // Center 3D stage
  hostRef: React.RefObject<HTMLDivElement | null>;
  stageTitle: string;
  stageSubtitle: string;
  isDragging: boolean;
  onStagePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onStagePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onStagePointerEnd: (e: React.PointerEvent<HTMLDivElement>) => void;
  onStageWheel: (e: React.WheelEvent<HTMLDivElement>) => void;
  // Stage bar
  cameraAngle: CameraAngle;
  onCameraAngleChange: (angle: CameraAngle) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onResetView: () => void;
  lightingConfig: UnifiedLightingShaderConfig;
  onLightingConfigChange: (next: UnifiedLightingShaderConfig) => void;
  onCycleShaderMode: () => void;
  showPlayPause?: boolean;
  isPlaying?: boolean;
  onTogglePlaying?: () => void;
  stageExtraControls?: React.ReactNode;
  // Blueprint & per-slot materials
  blueprintActive: boolean;
  explodePercent: number;
  onChangeExplodePercent: (next: number) => void;
  blueprintSlots: readonly BlueprintMaterialSlot[];
  modifiedSlotCount: number;
  hoveredSlotId: string | null;
  selectedSlotId: string | null;
  projectedAnchors: readonly ProjectedBlueprintAnchor[];
  applyToAllMatching: boolean;
  onHoverSlot: (slotId: string | null) => void;
  onSelectSlot: (slotId: string | null) => void;
  onToggleApplyToAllMatching: (next: boolean) => void;
  onSelectSlotSwatch: (slotId: string, nextSwatchId: string) => void;
  onChangeSlotProcedural: (
    slotId: string,
    next: BlueprintProceduralOverride | undefined
  ) => void;
  onResetSlot: (slotId: string) => void;
  onResetAllOverrides: () => void;
  // Swatch packs & Asset Maker bridge
  activePackId: StylePackId;
  onActivePackChange: (next: StylePackId) => void;
  swatchOverrides: SwatchOverridesRecord;
  onManageInSwatches: (swatchId?: string) => void;
  textureConfig: TexturePackConfig;
  // Right inspector tab
  inspectorTab: DioramaInspectorTabId;
  onInspectorTabChange: (tab: DioramaInspectorTabId) => void;
  // Export action + toast
  onOpenExport: () => void;
  exportToast: string | null;
  exportModal: React.ReactNode;
}

/**
 * Shared 3-pane 3D workbench shell for Buildings & Rooms and Props & Assets.
 * Enforces the flat single-elevation layout, unboxed stage metadata, and lean
 * 2-tab (Materials + Lighting) inspector rail.
 */
export const DioramaWorkbenchShell: React.FC<DioramaWorkbenchShellProps> = ({
  workbenchTestId,
  domain,
  leftPanel,
  hostRef,
  stageTitle,
  stageSubtitle,
  isDragging,
  onStagePointerDown,
  onStagePointerMove,
  onStagePointerEnd,
  onStageWheel,
  cameraAngle,
  onCameraAngleChange,
  zoom,
  onZoomChange,
  onResetView,
  lightingConfig,
  onLightingConfigChange,
  onCycleShaderMode,
  showPlayPause,
  isPlaying,
  onTogglePlaying,
  stageExtraControls,
  blueprintActive,
  explodePercent,
  onChangeExplodePercent,
  blueprintSlots,
  modifiedSlotCount,
  hoveredSlotId,
  selectedSlotId,
  projectedAnchors,
  applyToAllMatching,
  onHoverSlot,
  onSelectSlot,
  onToggleApplyToAllMatching,
  onSelectSlotSwatch,
  onChangeSlotProcedural,
  onResetSlot,
  onResetAllOverrides,
  activePackId,
  onActivePackChange,
  swatchOverrides,
  onManageInSwatches,
  textureConfig,
  inspectorTab,
  onInspectorTabChange,
  onOpenExport,
  exportToast,
  exportModal,
}) => {
  const stylePacks = useMemo(() => dioramaSwatches.getStylePacks(), []);
  const selectedSlot = useMemo(
    () => blueprintSlots.find((s) => s.slotId === selectedSlotId) ?? null,
    [blueprintSlots, selectedSlotId]
  );

  return (
    <div
      className="flex-1 min-h-0 flex bg-[#091212] text-[#F7F1E5] overflow-hidden select-none"
      data-testid={workbenchTestId}
    >
      {/* Left Catalog Rail */}
      <aside className="w-[256px] shrink-0 bg-[#0D1718] border-r border-[#1E3130] flex flex-col min-h-0">
        {leftPanel}
      </aside>

      {/* Center Dominant 3D Stage */}
      <section className="flex-1 min-w-0 relative bg-[#081010] overflow-hidden flex flex-col">
        {/* Interactive @pixi/3d Viewport Host */}
        <div
          ref={hostRef}
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerEnd}
          onPointerCancel={onStagePointerEnd}
          onWheel={onStageWheel}
          className={`absolute inset-0 ${
            isDragging ? 'cursor-grabbing' : blueprintActive ? 'cursor-pointer' : 'cursor-grab'
          }`}
        />

        {/* Subtle Ambient Stage Vignette */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(28, 49, 49, 0) 42%, rgba(5, 11, 12, 0.52) 100%)',
          }}
        />

        {/* Top-Left Unboxed Stage Title & Quiet Metadata */}
        <div className="pointer-events-none absolute top-4 left-5 right-32 z-10 flex flex-col gap-0.5">
          <h1
            className="text-[18px] font-semibold tracking-[-0.015em] text-[#F7F1E5] leading-tight truncate"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            {stageTitle}
          </h1>
          <p className="text-[11px] font-mono text-[#8FA8A7] truncate">
            {stageSubtitle}
          </p>
        </div>

        {/* Top-Right Primary Export Action */}
        <div className="absolute top-4 right-5 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockStudioAudio();
              playStudioSfx('switch_mode', 0.72);
              onOpenExport();
            }}
            data-testid={`open-export-${domain}`}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#D4603A] hover:bg-[#E06D47] text-[#FFF8F0] text-[12px] font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>

        {/* Transient Export / Status Toast */}
        {exportToast && (
          <div
            role="status"
            className="pointer-events-none absolute top-14 right-5 z-30 px-3 py-1.5 rounded-lg bg-[#0F1E1E] border border-[#2F524F] text-[11.5px] text-[#D7EFEA] shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
          >
            {exportToast}
          </div>
        )}

        {/* Exploded-View Blueprint Callout Overlay */}
        {blueprintActive && projectedAnchors.length > 0 && (
          <BlueprintOverlay
            domain={domain}
            slots={blueprintSlots}
            anchors={projectedAnchors}
            hoveredSlotId={hoveredSlotId}
            selectedSlotId={selectedSlotId}
            onHoverSlot={onHoverSlot}
            onSelectSlot={onSelectSlot}
            textureConfig={textureConfig}
            activePackId={activePackId}
            swatchOverrides={swatchOverrides}
          />
        )}

        {/* Bottom Dock: Optional Explode Slider + Single-Row Stage Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-4">
          {blueprintActive && (
            <BlueprintExplodeBar
              explodePercent={explodePercent}
              onChangeExplodePercent={onChangeExplodePercent}
              slotCount={blueprintSlots.length}
              modifiedCount={modifiedSlotCount}
              onResetAllOverrides={onResetAllOverrides}
            />
          )}

          <DioramaStageBar
            cameraAngle={cameraAngle}
            onCameraAngleChange={onCameraAngleChange}
            zoom={zoom}
            onZoomChange={onZoomChange}
            onResetView={onResetView}
            activePresetId={lightingConfig.presetId}
            onSelectPreset={(presetId) =>
              onLightingConfigChange(applyLightingPreset(lightingConfig, presetId))
            }
            shaderMode={lightingConfig.shaderMode}
            onCycleShaderMode={onCycleShaderMode}
            showPlayPause={showPlayPause}
            isPlaying={isPlaying}
            onTogglePlaying={onTogglePlaying}
            extraControls={stageExtraControls}
          />
        </div>
      </section>

      {/* Right Lean 2-Tab Inspector (Materials & Lighting) */}
      <aside className="w-[296px] shrink-0 bg-[#0D1718] border-l border-[#1E3130] flex flex-col min-h-0">
        {/* 2-Tab Header */}
        <div
          className="h-10 shrink-0 grid grid-cols-2 border-b border-[#1E3130] bg-[#0B1415]"
          role="tablist"
          aria-label="Workbench Inspector"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'materials'}
            data-testid="inspector-tab-materials"
            onClick={() => {
              unlockStudioAudio();
              playStudioSfx('key_tick', 0.65);
              onInspectorTabChange('materials');
            }}
            className={`flex items-center justify-center gap-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer border-b-2 ${
              inspectorTab === 'materials'
                ? 'border-[#D4603A] text-[#F7F1E5] bg-[#101C1D]'
                : 'border-transparent text-[#859E9C] hover:text-[#DCE6E4]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Materials</span>
            {modifiedSlotCount > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-[#E8A586]">
                · {modifiedSlotCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'lighting'}
            data-testid="inspector-tab-lighting"
            onClick={() => {
              unlockStudioAudio();
              playStudioSfx('key_tick', 0.65);
              onInspectorTabChange('lighting');
            }}
            className={`flex items-center justify-center gap-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer border-b-2 ${
              inspectorTab === 'lighting'
                ? 'border-[#D4603A] text-[#F7F1E5] bg-[#101C1D]'
                : 'border-transparent text-[#859E9C] hover:text-[#DCE6E4]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Lighting</span>
          </button>
        </div>

        {/* Inspector Scroll Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-4">
          {inspectorTab === 'materials' ? (
            <>
              {/* Active Style Pack + Asset Maker Bridge */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                    Style Pack
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      unlockStudioAudio();
                      playStudioSfx('switch_mode', 0.72);
                      onManageInSwatches(
                        selectedSlot
                          ? dioramaSwatches.resolveLegacySwatchId(
                              selectedSlot.swatchId,
                              activePackId
                            )
                          : undefined
                      );
                    }}
                    data-testid="open-in-asset-maker"
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#7DD4C8] hover:text-[#BDF2EA] transition-colors cursor-pointer"
                  >
                    <span>Edit in Asset Maker</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <select
                  aria-label="Active Material Style Pack"
                  data-testid="style-pack-select"
                  value={activePackId}
                  onChange={(e) => {
                    unlockStudioAudio();
                    playStudioSfx('switch_mode', 0.72);
                    onActivePackChange(e.target.value as StylePackId);
                  }}
                  className="w-full h-8.5 px-2.5 rounded-lg bg-[#0A1313] border border-[#223736] text-[12px] text-[#F7F1E5] focus:outline-none focus:border-[#52B3A6] cursor-pointer"
                >
                  {stylePacks.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.name}
                    </option>
                  ))}
                </select>
              </section>

              {/* Active Part Swatch Picker (Works with or without 3D Explode) */}
              {selectedSlot && (
                <>
                  <div className="h-px bg-[#1C2F2E]" />
                  <BlueprintMaterialsInspector
                    domain={domain}
                    slot={selectedSlot}
                    allSlots={blueprintSlots}
                    activePackId={activePackId}
                    swatchOverrides={swatchOverrides}
                    applyToAllMatching={applyToAllMatching}
                    onToggleApplyToAllMatching={onToggleApplyToAllMatching}
                    onSelectSwatch={onSelectSlotSwatch}
                    onChangeProcedural={onChangeSlotProcedural}
                    onResetSlot={onResetSlot}
                    onDeselectSlot={() => onSelectSlot(null)}
                    onManageInSwatches={(swatchId) => onManageInSwatches(swatchId)}
                    textureConfig={textureConfig}
                  />
                </>
              )}

              <div className="h-px bg-[#1C2F2E]" />

              {/* Part Material Slots List */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                    <Layers className="w-3.5 h-3.5 text-[#52B3A6]" />
                    <span>Part Slots</span>
                    <span className="font-mono tabular-nums text-[#678280]">
                      ({blueprintSlots.length})
                    </span>
                  </div>

                  {modifiedSlotCount > 0 && (
                    <button
                      type="button"
                      onClick={onResetAllOverrides}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#E8A586] hover:text-[#FFF0E6] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset All</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {blueprintSlots.map((slot) => {
                    const isSelected = slot.slotId === selectedSlotId;
                    const isModified =
                      slot.swatchId !== slot.defaultSwatchId ||
                      Boolean(slot.proceduralOverride);
                    const swatchName = getBlueprintSwatchDisplayName(
                      domain,
                      slot.swatchId,
                      activePackId
                    );

                    return (
                      <button
                        key={slot.slotId}
                        type="button"
                        onClick={() => onSelectSlot(isSelected ? null : slot.slotId)}
                        onMouseEnter={() => blueprintActive && onHoverSlot(slot.slotId)}
                        onMouseLeave={() => blueprintActive && onHoverSlot(null)}
                        data-testid={`part-slot-${slot.slotId}`}
                        className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4603A]/16 border-[#D4603A]/70 text-[#FFF4E8]'
                            : 'bg-[#0A1313] border-[#1D302F] text-[#DCE6E4] hover:border-[#2F4B49]'
                        }`}
                      >
                        <BlueprintSwatchThumb
                          domain={domain}
                          swatchId={slot.swatchId}
                          activePackId={activePackId}
                          swatchOverrides={swatchOverrides}
                          textureConfig={textureConfig}
                          size={30}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11.5px] font-medium truncate">
                              {slot.label}
                            </span>
                            {isModified && (
                              <span
                                className="text-[9.5px] font-mono text-[#E8A586] shrink-0"
                                title="Customized swatch"
                              >
                                Edited
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#7D9896] truncate">
                            {swatchName}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            <UnifiedLightingPanel
              config={lightingConfig}
              onChange={onLightingConfigChange}
            />
          )}
        </div>
      </aside>

      {exportModal}
    </div>
  );
};
