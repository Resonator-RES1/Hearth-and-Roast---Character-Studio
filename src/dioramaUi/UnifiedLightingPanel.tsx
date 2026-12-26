import React, { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, SlidersHorizontal, Sparkles, Sun } from 'lucide-react';
import type { DioramaShaderMode } from '../diorama-core/dioramaMaterials';
import { StudioSlider, playStudioSfx, unlockStudioAudio } from '../shell';
import {
  LIGHTING_RIG_PRESETS,
  LIGHTING_RIG_PRESET_LIST,
  SHADER_MODE_OPTIONS,
  applyLightingPreset,
  createDefaultLightingShaderConfig,
  type DioramaLightingPresetId,
  type DioramaToneMappingMode,
  type UnifiedLightingShaderConfig,
} from './dioramaLogic/dioramaShaderSystem';

const TONE_MAP_OPTIONS: ReadonlyArray<{ id: DioramaToneMappingMode; label: string }> = [
  { id: 'aces', label: 'ACES' },
  { id: 'reinhard', label: 'Reinhard' },
  { id: 'none', label: 'Linear' },
] as const;

interface UnifiedLightingPanelProps {
  config: UnifiedLightingShaderConfig;
  onChange: (next: UnifiedLightingShaderConfig) => void;
}

/**
 * Shared Look-Dev panel controlling the unified Lighting & Shader pipeline for
 * both Buildings & Rooms and Props & Assets workbenches.
 * Surfaces presets and quick render toggles directly while collapsing manual
 * rig sliders inside an optional Advanced Rig drawer.
 */
export const UnifiedLightingPanel: React.FC<UnifiedLightingPanelProps> = ({
  config,
  onChange,
}) => {
  const [showAdvancedRig, setShowAdvancedRig] = useState(false);

  const activePreset =
    LIGHTING_RIG_PRESETS[config.presetId] ?? LIGHTING_RIG_PRESETS.golden_hour;
  const activeShader =
    SHADER_MODE_OPTIONS.find((m) => m.id === config.shaderMode) ?? SHADER_MODE_OPTIONS[0];

  const update = (patch: Partial<UnifiedLightingShaderConfig>) => {
    onChange({ ...config, ...patch });
  };

  const selectShaderMode = (shaderMode: DioramaShaderMode) => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.72);
    update({ shaderMode });
  };

  const selectPreset = (presetId: DioramaLightingPresetId) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.7);
    onChange(applyLightingPreset(config, presetId));
  };

  const handleReset = () => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.65);
    onChange(createDefaultLightingShaderConfig('golden_hour', config.shaderMode));
  };

  return (
    <div className="space-y-4" data-testid="unified-lighting-panel">
      {/* Shader Pipeline Selector */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
            <Sparkles className="w-3.5 h-3.5 text-[#52B3A6]" />
            <span>Shader Mode</span>
          </div>
          <span className="text-[10px] font-mono text-[#789391]">Shared</span>
        </div>

        <div
          className="grid grid-cols-2 gap-1.5"
          role="group"
          aria-label="Unified Shader Mode"
        >
          {SHADER_MODE_OPTIONS.map((mode) => {
            const active = config.shaderMode === mode.id;
            const isFeatured = mode.id === 'ligne_claire';
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => selectShaderMode(mode.id)}
                data-testid={`shader-mode-${mode.id}`}
                aria-pressed={active}
                className={`${isFeatured ? 'col-span-2 ' : ''}px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4603A]/18 border-[#D4603A]/75 text-[#FFF4E8]'
                    : 'bg-[#0A1313] border-[#1E3130] text-[#9EB5B4] hover:border-[#2F4B49] hover:text-[#F7F1E5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold leading-tight">
                    {mode.label}
                  </span>
                  {isFeatured && (
                    <span className="text-[10px] font-mono text-[#7DD4C8]">
                      Default
                    </span>
                  )}
                </div>
                <div
                  className={`text-[10px] font-mono mt-0.5 ${
                    active ? 'text-[#F6B48C]' : 'text-[#678280]'
                  }`}
                >
                  {mode.shortLabel}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-relaxed text-[#7F9997]">
          {activeShader.summary}
        </p>
      </section>

      <div className="h-px bg-[#1C2F2E]" />

      {/* Lighting Rig Presets */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
            <Sun className="w-3.5 h-3.5 text-[#E5A761]" />
            <span>Lighting Rig</span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            title="Reset lighting rig to Golden Hour defaults"
            data-testid="reset-lighting-rig"
            className="inline-flex items-center gap-1 text-[10.5px] text-[#7D9896] hover:text-[#F7F1E5] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Lighting Rig Presets"
        >
          {LIGHTING_RIG_PRESET_LIST.map((preset) => {
            const active = config.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                data-testid={`lighting-preset-${preset.id}`}
                aria-pressed={active}
                title={preset.label}
                className={`flex-1 min-w-[56px] py-1.5 px-2 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#E5A761]/20 border-[#E5A761]/80 text-[#FFE4C2]'
                    : 'bg-[#0A1313] border-[#1E3130] text-[#8FA8A7] hover:border-[#2F4B49] hover:text-[#F7F1E5]'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-relaxed text-[#7F9997]">
          {activePreset.description}
        </p>
      </section>

      {/* Quick Render Toggles */}
      <section className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            unlockStudioAudio();
            playStudioSfx('key_tick', 0.65);
            update({ showInkLines: !config.showInkLines });
          }}
          data-testid="toggle-ink-lines"
          aria-pressed={config.showInkLines}
          className={`px-2.5 py-2 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
            config.showInkLines
              ? 'bg-[#52B3A6]/18 border-[#52B3A6]/70 text-[#D4F3ED]'
              : 'bg-[#0A1313] border-[#1E3130] text-[#789391] hover:text-[#EAE4D6]'
          }`}
        >
          Ink Outlines {config.showInkLines ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          onClick={() => {
            unlockStudioAudio();
            playStudioSfx('key_tick', 0.65);
            update({ shadowsEnabled: !config.shadowsEnabled });
          }}
          data-testid="toggle-shadows"
          aria-pressed={config.shadowsEnabled}
          className={`px-2.5 py-2 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
            config.shadowsEnabled
              ? 'bg-[#52B3A6]/18 border-[#52B3A6]/70 text-[#D4F3ED]'
              : 'bg-[#0A1313] border-[#1E3130] text-[#789391] hover:text-[#EAE4D6]'
          }`}
        >
          Shadows {config.shadowsEnabled ? 'On' : 'Off'}
        </button>
      </section>

      <div className="h-px bg-[#1C2F2E]" />

      {/* Collapsible Advanced Rig Drawer */}
      <section className="rounded-lg border border-[#1E3130] bg-[#0A1313]/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvancedRig((prev) => !prev)}
          aria-expanded={showAdvancedRig}
          data-testid="toggle-advanced-rig"
          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#132222] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#789391] shrink-0" />
            <span className="text-[11.5px] font-semibold text-[#D6E1DF]">
              Advanced Rig
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-mono tabular-nums text-[#789391]">
              {config.exposure.toFixed(2)} EV · {Math.round(config.keyAzimuthDeg)}°
            </span>
            {showAdvancedRig ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#789391]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#789391]" />
            )}
          </div>
        </button>

        {showAdvancedRig && (
          <div className="px-3 pb-3.5 pt-2.5 border-t border-[#1C2F2E] space-y-4">
            {/* Tone Mapping & Sun */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                  Tone Mapping
                </span>
                <div className="flex items-center bg-[#081010] border border-[#1E3130] rounded-md p-0.5">
                  {TONE_MAP_OPTIONS.map((tm) => {
                    const active = config.toneMapping === tm.id;
                    return (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() => update({ toneMapping: tm.id })}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#213837] text-[#F7F1E5]'
                            : 'text-[#789391] hover:text-[#DCE6E4]'
                        }`}
                      >
                        {tm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <StudioSlider
                compact
                tone="warm"
                label="Exposure"
                value={config.exposure}
                defaultValue={activePreset.defaults.exposure}
                min={0.55}
                max={1.5}
                step={0.01}
                formatValue={(v) => v.toFixed(2)}
                onChange={(exposure) => update({ exposure })}
              />

              <StudioSlider
                compact
                tone="warm"
                label="Sun Angle"
                value={config.keyAzimuthDeg}
                defaultValue={activePreset.defaults.keyAzimuthDeg}
                min={-180}
                max={180}
                step={2}
                formatValue={(v) => `${Math.round(v)}°`}
                onChange={(keyAzimuthDeg) => update({ keyAzimuthDeg })}
              />

              <StudioSlider
                compact
                tone="warm"
                label="Sun Height"
                value={config.keyElevationDeg}
                defaultValue={activePreset.defaults.keyElevationDeg}
                min={15}
                max={82}
                step={1}
                formatValue={(v) => `${Math.round(v)}°`}
                onChange={(keyElevationDeg) => update({ keyElevationDeg })}
              />
            </div>

            <div className="h-px bg-[#1C2F2E]" />

            {/* Light Balance */}
            <div className="space-y-3">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                Light Balance
              </div>

              <StudioSlider
                compact
                tone="warm"
                label="Key Light"
                value={config.keyIntensity}
                defaultValue={activePreset.defaults.keyIntensity}
                min={0.2}
                max={3.2}
                step={0.05}
                formatValue={(v) => v.toFixed(2)}
                onChange={(keyIntensity) => update({ keyIntensity })}
              />

              <StudioSlider
                compact
                tone="teal"
                label="Ambient Fill"
                value={config.ambientIntensity}
                defaultValue={activePreset.defaults.ambientIntensity}
                min={0.15}
                max={1.4}
                step={0.02}
                formatValue={(v) => v.toFixed(2)}
                onChange={(ambientIntensity) => update({ ambientIntensity })}
              />

              <StudioSlider
                compact
                tone="teal"
                label="Rim Accent"
                value={config.rimIntensity}
                defaultValue={activePreset.defaults.rimIntensity}
                min={0}
                max={1.4}
                step={0.02}
                formatValue={(v) => v.toFixed(2)}
                onChange={(rimIntensity) => update({ rimIntensity })}
              />

              <StudioSlider
                compact
                tone="warm"
                label="Warm Lamps"
                value={config.warmLampIntensity}
                defaultValue={activePreset.defaults.warmLampIntensity}
                min={0}
                max={10}
                step={0.2}
                formatValue={(v) => v.toFixed(1)}
                onChange={(warmLampIntensity) => update({ warmLampIntensity })}
              />
            </div>

            {/* Shader-Specific Controls */}
            {config.shaderMode === 'storybook_toon' && (
              <>
                <div className="h-px bg-[#1C2F2E]" />
                <div className="space-y-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                    Toon Surface
                  </div>
                  <StudioSlider
                    compact
                    tone="teal"
                    label="Cel Bands"
                    value={config.toonBands}
                    defaultValue={3}
                    min={2}
                    max={5}
                    step={1}
                    formatValue={(v) => `${Math.round(v)}`}
                    onChange={(toonBands) => update({ toonBands })}
                  />
                  <StudioSlider
                    compact
                    tone="teal"
                    label="Rim Strength"
                    value={config.rimScale}
                    defaultValue={1.0}
                    min={0}
                    max={2.0}
                    step={0.05}
                    formatValue={(v) => `${v.toFixed(2)}×`}
                    onChange={(rimScale) => update({ rimScale })}
                  />
                </div>
              </>
            )}

            {(config.shaderMode === 'studio_pbr' || config.shaderMode === 'gouache_phong') && (
              <>
                <div className="h-px bg-[#1C2F2E]" />
                <div className="space-y-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
                    Surface Response
                  </div>
                  <StudioSlider
                    compact
                    tone="teal"
                    label="Roughness"
                    value={config.roughnessScale}
                    defaultValue={1.0}
                    min={0.35}
                    max={1.6}
                    step={0.05}
                    formatValue={(v) => `${v.toFixed(2)}×`}
                    onChange={(roughnessScale) => update({ roughnessScale })}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
