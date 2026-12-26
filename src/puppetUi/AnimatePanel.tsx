import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Eye,
  FlipHorizontal2,
  HandPlatter,
  Link2,
  Plus,
  Repeat2,
  RotateCcw,
  Trash2,
  Unlink2,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  applyVolumeSquash,
  STOP_MOTION_FPS_OPTIONS,
} from '../puppetEngine/animationSystem';
import {
  DEFAULT_PHYSICS,
  SIMULATION_ANIM_PRESETS,
} from '../puppetEngine/constants';
import {
  clampExpressionConfig,
  cloneExpressionConfig,
  DEFAULT_EXPRESSION,
  EXPRESSION_PRESET_BY_ID,
  EXPRESSION_PRESETS,
  EXPRESSION_TELL_OPTIONS,
} from '../puppetEngine/expressionEngine';
import { StudioSlider } from '../shell';
import type {
  ActiveViewFilter,
  AnimationClip,
  AnimationKeyframe,
  AnimPresetId,
  CapsulePhysicsConfig,
  ExpressionConfig,
  LookTargetOffset,
  StopMotionPose,
} from '../puppetEngine/types';

export type TwoHandedPreviewProp = 'off' | 'wooden_serving_tray' | 'espresso_pitcher';

type AnimatePanelTab = 'SCULPT' | 'ACTIONS';
type LimbGroupTab = 'BODY' | 'HEAD' | 'ARMS' | 'FEET' | 'EXPRESS';

interface AnimatePanelProps {
  clips: AnimationClip[];
  activeClip: AnimationClip;
  activePose: StopMotionPose;
  parkedKeyframe: AnimationKeyframe | null;
  hasCopiedPose: boolean;
  activeView: ActiveViewFilter;
  onSelectView: (view: ActiveViewFilter) => void;
  lookAtEnabled: boolean;
  lookAtTarget: LookTargetOffset;
  onToggleLookAt: () => void;
  onChangeLookAtTarget: (target: LookTargetOffset) => void;
  trayPreviewProp: TwoHandedPreviewProp;
  onChangeTrayPreviewProp: (mode: TwoHandedPreviewProp) => void;
  onSelectClip: (id: string) => void;
  onUpdateClipMeta: (patch: Partial<Pick<AnimationClip, 'name' | 'durationSec' | 'fps' | 'loop'>>) => void;
  onRenameKeyframe: (kfId: string, label: string) => void;
  onCreateBlankClip: () => void;
  onBakeFromProcedural: (preset: AnimPresetId) => void;
  onDuplicateClip: (id: string) => void;
  onDeleteClip: (id: string) => void;
  onReverseClip: () => void;
  onSpaceKeysEvenly: () => void;
  onMakePingPong: () => void;
  onSculptPoseStart?: () => void;
  onSculptPose: (patch: Partial<StopMotionPose>) => void;
  onCopyPose: () => void;
  onPastePose: () => void;
  onFlipPose: () => void;
  onResetPose: () => void;
  onMirrorArms: () => void;
  // Absorbed Secondary Motion & Prop Socket controls
  physics: CapsulePhysicsConfig;
  onUpdatePhysics: (patch: Partial<CapsulePhysicsConfig>) => void;
  onTriggerPhysicsImpulse: () => void;
}

export function AnimatePanel({
  clips,
  activeClip,
  activePose,
  parkedKeyframe,
  hasCopiedPose,
  activeView,
  onSelectView,
  lookAtEnabled,
  lookAtTarget,
  onToggleLookAt,
  onChangeLookAtTarget,
  trayPreviewProp,
  onChangeTrayPreviewProp,
  onSelectClip,
  onUpdateClipMeta,
  onRenameKeyframe,
  onCreateBlankClip,
  onBakeFromProcedural,
  onDuplicateClip,
  onDeleteClip,
  onReverseClip,
  onSpaceKeysEvenly,
  onMakePingPong,
  onSculptPoseStart,
  onSculptPose,
  onCopyPose,
  onPastePose,
  onFlipPose,
  onResetPose,
  onMirrorArms,
  physics,
  onUpdatePhysics,
  onTriggerPhysicsImpulse,
}: AnimatePanelProps) {
  const [panelTab, setPanelTab] = useState<AnimatePanelTab>('SCULPT');
  const [limbTab, setLimbTab] = useState<LimbGroupTab>('BODY');
  const [bakePreset, setBakePreset] = useState<AnimPresetId>('Walk Waddle');
  const [lockSquashVolume, setLockSquashVolume] = useState<boolean>(true);
  const [showPhysicsDrawer, setShowPhysicsDrawer] = useState<boolean>(false);
  const trayPreviewActive = trayPreviewProp !== 'off';

  const starterClips = clips.filter((c) => c.isBuiltIn);
  const customClips = clips.filter((c) => !c.isBuiltIn);
  const stretchDelta = +(activePose.squashY - 1).toFixed(3);
  const poseExpr: ExpressionConfig = activePose.expression ?? DEFAULT_EXPRESSION;
  const patchPoseExpr = (patch: Partial<ExpressionConfig>) => {
    onSculptPose({
      expression: clampExpressionConfig({
        ...poseExpr,
        ...patch,
        presetId: patch.presetId ?? 'custom',
      }),
    });
  };

  return (
    <div className="flex flex-col h-full bg-[#0F1718] min-h-0">
      {/* Header with active action summary */}
      <div className="shrink-0 px-4 pt-3.5 pb-3 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-[#F7F1E5] truncate">
              {activeClip.name}
            </h2>
            <p className="font-mono text-[10.5px] tabular-nums text-[#F7F1E5]/48 mt-0.5">
              {activeClip.keyframes.length} keys · {activeClip.fps} fps · {activeClip.durationSec.toFixed(2)}s
              {activeClip.isBuiltIn ? ' · Starter' : ' · Saved'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDuplicateClip(activeClip.id)}
            title="Save a duplicate action preset"
            className="p-1.5 rounded-md text-[#F7F1E5]/55 hover:text-[#F7F1E5] hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Animate panel sections"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0A1112] border border-white/[0.06]"
        >
          {(
            [
              { id: 'SCULPT' as const, label: 'Sculpt Limbs' },
              { id: 'ACTIONS' as const, label: 'Actions' },
            ] as const
          ).map((t) => {
            const active = panelTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPanelTab(t.id)}
                className={`py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1D2E30] text-[#F7F1E5]'
                    : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-3.5 space-y-4">
        {/* Live Stage Preview Strip: Look-At Target & Two-Handed Tray across 4 angles */}
        <div className="p-2.5 rounded-lg bg-[#0B1314] border border-white/[0.07] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#F7F1E5]/55">
              Stage Preview
            </span>
            {activeView !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectView('ALL')}
                className="text-[10.5px] font-medium text-[#7DD4C8] hover:text-[#F7F1E5] transition-colors"
              >
                All 4 Angles
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleLookAt}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                lookAtEnabled
                  ? 'bg-[#52B3A6]/20 border-[#52B3A6]/70 text-[#F7F1E5]'
                  : 'bg-[#121D1F] border-white/[0.07] text-[#F7F1E5]/65 hover:text-[#F7F1E5]'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-[#7DD4C8]" />
              <span>Look-At</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeTrayPreviewProp(trayPreviewActive ? 'off' : 'wooden_serving_tray')
              }
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                trayPreviewActive
                  ? 'bg-[#D4603A]/20 border-[#D4603A]/70 text-[#F7F1E5]'
                  : 'bg-[#121D1F] border-white/[0.07] text-[#F7F1E5]/65 hover:text-[#F7F1E5]'
              }`}
            >
              <HandPlatter className="w-3.5 h-3.5 text-[#E88867]" />
              <span>Tray Carry</span>
            </button>
          </div>
          {trayPreviewActive && (
            <div className="grid grid-cols-2 gap-1 pt-0.5">
              {(
                [
                  { id: 'wooden_serving_tray' as const, label: 'Serving Tray' },
                  { id: 'espresso_pitcher' as const, label: 'Pitcher' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTrayPreviewProp(item.id)}
                  className={`py-1 px-2 rounded text-[10.5px] font-medium transition-colors ${
                    trayPreviewProp === item.id
                      ? 'bg-[#D4603A]/25 text-[#F7F1E5]'
                      : 'bg-[#10191A] text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {lookAtEnabled && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <StudioSlider
                label="Look X"
                ariaLabel="Look target X"
                value={lookAtTarget.x}
                defaultValue={0}
                min={-1}
                max={1}
                step={0.05}
                formatValue={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`}
                onChange={(x) => onChangeLookAtTarget({ ...lookAtTarget, x })}
                compact
              />
              <StudioSlider
                label="Look Y"
                ariaLabel="Look target Y"
                value={lookAtTarget.y}
                defaultValue={0}
                min={-1}
                max={1}
                step={0.05}
                formatValue={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`}
                onChange={(y) => onChangeLookAtTarget({ ...lookAtTarget, y })}
                compact
              />
            </div>
          )}
        </div>

        {panelTab === 'SCULPT' && (
          <>
            {/* Active keyframe label editor (or subtle auto-key notice when between keys) */}
            {parkedKeyframe ? (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#142022] border border-[#D4603A]/35">
                <span className="w-2 h-2 rotate-45 bg-[#D4603A] shrink-0" />
                <input
                  type="text"
                  aria-label="Keyframe name"
                  value={parkedKeyframe.label ?? ''}
                  placeholder={`Key at ${parkedKeyframe.timeSec.toFixed(2)}s`}
                  onChange={(e) => onRenameKeyframe(parkedKeyframe.id, e.target.value)}
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[#F7F1E5] placeholder:text-[#F7F1E5]/40 focus:outline-none"
                />
                <span className="font-mono text-[10.5px] tabular-nums text-[#F29A7C] shrink-0">
                  {parkedKeyframe.timeSec.toFixed(2)}s
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B1415] border border-white/[0.06] text-[11px] text-[#F7F1E5]/50">
                <span className="w-1.5 h-1.5 rounded-full bg-[#52B3A6]/70 shrink-0" />
                <span>Between keyframes — edits create a new key</span>
              </div>
            )}

            {/* Quick stop-motion pose actions */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={onCopyPose}
                title="Copy current pose"
                className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] border border-white/[0.07] text-[11px] font-medium text-[#F7F1E5]/80 transition-colors"
              >
                <ClipboardCopy className="w-3 h-3 text-[#7DD4C8]" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                disabled={!hasCopiedPose}
                onClick={onPastePose}
                title="Paste copied pose at playhead"
                className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] disabled:opacity-35 border border-white/[0.07] text-[11px] font-medium text-[#F7F1E5]/80 transition-colors"
              >
                <ClipboardPaste className="w-3 h-3 text-[#7DD4C8]" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                onClick={onFlipPose}
                title="Swap left and right limbs"
                className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] border border-white/[0.07] text-[11px] font-medium text-[#F7F1E5]/80 transition-colors"
              >
                <FlipHorizontal2 className="w-3 h-3 text-[#E3B261]" />
                <span>Flip</span>
              </button>
              <button
                type="button"
                onClick={onResetPose}
                title="Reset pose to neutral"
                className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] border border-white/[0.07] text-[11px] font-medium text-[#F7F1E5]/80 transition-colors"
              >
                <RotateCcw className="w-3 h-3 text-[#F29A7C]" />
                <span>Reset</span>
              </button>
            </div>

            {/* Limb group tabs */}
            <div className="flex border-b border-white/[0.08] gap-1">
              {(
                [
                  { id: 'BODY' as const, label: 'Body' },
                  { id: 'HEAD' as const, label: 'Head' },
                  { id: 'ARMS' as const, label: 'Arms' },
                  { id: 'FEET' as const, label: 'Feet' },
                  { id: 'EXPRESS' as const, label: 'Express' },
                ] as const
              ).map((tab) => {
                const active = limbTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLimbTab(tab.id)}
                    className={`relative flex-1 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'text-[#F7F1E5]' : 'text-[#F7F1E5]/50 hover:text-[#F7F1E5]/85'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute bottom-0 inset-x-2 h-[2px] rounded-full bg-[#52B3A6]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Focused limb sliders (checkpoint undo once per pointer gesture) */}
            <div
              className="space-y-3.5 pt-0.5"
              onPointerDown={() => onSculptPoseStart?.()}
            >
              {limbTab === 'BODY' && (
                <>
                  <StudioSlider
                    label="Hop Height"
                    value={activePose.hopY}
                    defaultValue={0}
                    min={-12}
                    max={42}
                    step={0.5}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                    onChange={(v) => onSculptPose({ hopY: v })}
                  />
                  <StudioSlider
                    label="Seat Drop"
                    value={activePose.seatDropY}
                    defaultValue={0}
                    min={0}
                    max={20}
                    step={0.5}
                    formatValue={(v) => `${v.toFixed(1)}`}
                    onChange={(v) => onSculptPose({ seatDropY: v })}
                  />
                  <StudioSlider
                    label="Body Roll"
                    value={activePose.bodyRollDeg}
                    defaultValue={0}
                    min={-32}
                    max={32}
                    step={0.5}
                    tone="warm"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`}
                    onChange={(v) => onSculptPose({ bodyRollDeg: v })}
                  />
                  <StudioSlider
                    label="Forward Lean"
                    value={activePose.bodyPitchDeg}
                    defaultValue={0}
                    min={-28}
                    max={28}
                    step={0.5}
                    tone="warm"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`}
                    onChange={(v) => onSculptPose({ bodyPitchDeg: v })}
                  />

                  <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#F7F1E5]/55">
                        Squash &amp; Stretch
                      </span>
                      <button
                        type="button"
                        onClick={() => setLockSquashVolume((v) => !v)}
                        className="flex items-center gap-1 text-[10.5px] font-medium text-[#7DD4C8] hover:text-[#9EF3E8] transition-colors"
                      >
                        {lockSquashVolume ? (
                          <>
                            <Link2 className="w-3 h-3" />
                            Preserve volume
                          </>
                        ) : (
                          <>
                            <Unlink2 className="w-3 h-3 text-[#F7F1E5]/50" />
                            <span className="text-[#F7F1E5]/55">Free scale</span>
                          </>
                        )}
                      </button>
                    </div>

                    {lockSquashVolume ? (
                      <StudioSlider
                        label="Squash / Stretch"
                        value={stretchDelta}
                        defaultValue={0}
                        min={-0.24}
                        max={0.28}
                        step={0.01}
                        formatValue={(v) =>
                          v === 0 ? 'Neutral' : v > 0 ? `Stretch +${Math.round(v * 100)}%` : `Squash ${Math.round(v * 100)}%`
                        }
                        onChange={(v) => onSculptPose(applyVolumeSquash(v))}
                      />
                    ) : (
                      <>
                        <StudioSlider
                          label="Width Scale"
                          value={activePose.squashX}
                          defaultValue={1}
                          min={0.72}
                          max={1.32}
                          step={0.01}
                          formatValue={(v) => `${Math.round(v * 100)}%`}
                          onChange={(v) => onSculptPose({ squashX: v })}
                        />
                        <StudioSlider
                          label="Height Scale"
                          value={activePose.squashY}
                          defaultValue={1}
                          min={0.72}
                          max={1.32}
                          step={0.01}
                          formatValue={(v) => `${Math.round(v * 100)}%`}
                          onChange={(v) => onSculptPose({ squashY: v })}
                        />
                      </>
                    )}
                  </div>

                  <label className="flex items-center justify-between pt-2 border-t border-white/[0.06] cursor-pointer">
                    <span className="text-xs text-[#F7F1E5]/80">Seated pose</span>
                    <input
                      type="checkbox"
                      checked={activePose.isSitting}
                      onChange={(e) =>
                        onSculptPose({
                          isSitting: e.target.checked,
                          seatDropY: e.target.checked ? Math.max(activePose.seatDropY, 10) : 0,
                          footForwardTuckX: e.target.checked ? Math.max(activePose.footForwardTuckX, 9) : 0,
                        })
                      }
                      className="accent-[#52B3A6] w-4 h-4 rounded"
                    />
                  </label>
                </>
              )}

              {limbTab === 'HEAD' && (
                <>
                  <StudioSlider
                    label="Head Tilt"
                    value={activePose.headTiltDeg}
                    defaultValue={0}
                    min={-30}
                    max={30}
                    step={0.5}
                    tone="warm"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`}
                    onChange={(v) => onSculptPose({ headTiltDeg: v })}
                  />
                  <StudioSlider
                    label="Look-At Horizontal"
                    value={activePose.headLookX}
                    defaultValue={0}
                    min={-1}
                    max={1}
                    step={0.02}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                    onChange={(v) => onSculptPose({ headLookX: v })}
                  />
                  <StudioSlider
                    label="Look-At Vertical"
                    value={activePose.headLookY}
                    defaultValue={0}
                    min={-1}
                    max={1}
                    step={0.02}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                    onChange={(v) => onSculptPose({ headLookY: v })}
                  />
                </>
              )}

              {limbTab === 'ARMS' && (
                <>
                  <StudioSlider
                    label="Near Arm Angle"
                    value={activePose.nearArmDeg}
                    defaultValue={0}
                    min={-70}
                    max={155}
                    step={1}
                    tone="warm"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChange={(v) => onSculptPose({ nearArmDeg: v })}
                  />
                  <StudioSlider
                    label="Far Arm Angle"
                    value={activePose.farArmDeg}
                    defaultValue={0}
                    min={-70}
                    max={155}
                    step={1}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChange={(v) => onSculptPose({ farArmDeg: v })}
                  />
                  <StudioSlider
                    label="Held Prop Tilt"
                    value={activePose.propTiltDeg}
                    defaultValue={0}
                    min={-55}
                    max={55}
                    step={1}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChange={(v) => onSculptPose({ propTiltDeg: v })}
                  />
                  <button
                    type="button"
                    onClick={onMirrorArms}
                    className="w-full py-2 rounded-lg bg-[#142022] hover:bg-[#1D2F31] border border-white/[0.08] text-xs font-medium text-[#8AE0D4] transition-colors"
                  >
                    Match Far Arm to Near Arm
                  </button>
                </>
              )}

              {limbTab === 'FEET' && (
                <>
                  <div className="space-y-3">
                    <div className="text-[11px] font-medium text-[#F7F1E5]/55">Near Foot</div>
                    <StudioSlider
                      label="Lift"
                      value={activePose.nearFootBobY}
                      defaultValue={0}
                      min={0}
                      max={24}
                      step={0.5}
                      tone="warm"
                      compact
                      formatValue={(v) => `${v.toFixed(1)}`}
                      onChange={(v) => onSculptPose({ nearFootBobY: v })}
                    />
                    <StudioSlider
                      label="Stride"
                      value={activePose.nearFootStrideX}
                      defaultValue={0}
                      min={-28}
                      max={28}
                      step={0.5}
                      tone="warm"
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                      onChange={(v) => onSculptPose({ nearFootStrideX: v })}
                    />
                    <StudioSlider
                      label="Foot Tilt"
                      value={activePose.nearFootPitchDeg}
                      defaultValue={0}
                      min={-45}
                      max={45}
                      step={1}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                      onChange={(v) => onSculptPose({ nearFootPitchDeg: v })}
                    />
                  </div>

                  <div className="space-y-3 pt-3 border-t border-white/[0.07]">
                    <div className="text-[11px] font-medium text-[#F7F1E5]/55">Far Foot</div>
                    <StudioSlider
                      label="Lift"
                      value={activePose.farFootBobY}
                      defaultValue={0}
                      min={0}
                      max={24}
                      step={0.5}
                      compact
                      formatValue={(v) => `${v.toFixed(1)}`}
                      onChange={(v) => onSculptPose({ farFootBobY: v })}
                    />
                    <StudioSlider
                      label="Stride"
                      value={activePose.farFootStrideX}
                      defaultValue={0}
                      min={-28}
                      max={28}
                      step={0.5}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                      onChange={(v) => onSculptPose({ farFootStrideX: v })}
                    />
                    <StudioSlider
                      label="Foot Tilt"
                      value={activePose.farFootPitchDeg}
                      defaultValue={0}
                      min={-45}
                      max={45}
                      step={1}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                      onChange={(v) => onSculptPose({ farFootPitchDeg: v })}
                    />
                  </div>

                  <div className="pt-3 border-t border-white/[0.07]">
                    <StudioSlider
                      label="Seated Forward Tuck"
                      value={activePose.footForwardTuckX}
                      defaultValue={0}
                      min={-10}
                      max={18}
                      step={0.5}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                      onChange={(v) => onSculptPose({ footForwardTuckX: v })}
                    />
                  </div>
                </>
              )}

              {limbTab === 'EXPRESS' && (
                <>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[#F7F1E5]/55">
                      Keyframe Mood Preset
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {EXPRESSION_PRESETS.map((preset) => {
                        const active = poseExpr.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              onSculptPose({
                                expression: cloneExpressionConfig(
                                  EXPRESSION_PRESET_BY_ID[preset.id].config
                                ),
                              })
                            }
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-medium border truncate transition-colors ${
                              active
                                ? 'bg-[#1D2E30] border-[#52B3A6]/60 text-[#F7F1E5]'
                                : 'bg-[#121D1E] border-white/[0.06] text-[#F7F1E5]/65 hover:text-[#F7F1E5]'
                            }`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: preset.accentHex }}
                            />
                            <span className="truncate">{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2.5 border-t border-white/[0.06]">
                    <span className="text-[11px] font-medium text-[#F7F1E5]/55">
                      Micro-Tell
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {EXPRESSION_TELL_OPTIONS.map((opt) => {
                        const active = poseExpr.tellId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              patchPoseExpr({ presetId: poseExpr.presetId, tellId: opt.id })
                            }
                            className={`py-1 px-1 rounded text-[10px] font-medium border truncate transition-colors ${
                              active
                                ? 'bg-[#D4603A]/25 border-[#D4603A]/60 text-[#F7F1E5]'
                                : 'bg-[#121D1E] border-white/[0.06] text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3 pt-2.5 border-t border-white/[0.06]">
                    <StudioSlider
                      label="Spine C-Curve Bend"
                      value={poseExpr.spineBend}
                      defaultValue={0}
                      min={-1}
                      max={1}
                      step={0.05}
                      tone="warm"
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ spineBend: v })}
                    />
                    <StudioSlider
                      label="Shoulder Shrug"
                      value={poseExpr.shoulderShrug}
                      defaultValue={0}
                      min={-0.6}
                      max={1}
                      step={0.05}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ shoulderShrug: v })}
                    />
                    <StudioSlider
                      label="Near Arm Curve"
                      value={poseExpr.armCurveNear}
                      defaultValue={0}
                      min={-1}
                      max={1}
                      step={0.05}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ armCurveNear: v })}
                    />
                    <StudioSlider
                      label="Far Arm Curve"
                      value={poseExpr.armCurveFar}
                      defaultValue={0}
                      min={-1}
                      max={1}
                      step={0.05}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ armCurveFar: v })}
                    />
                    <StudioSlider
                      label="Smile / Frown Curve"
                      value={poseExpr.mouthCurve}
                      defaultValue={0.42}
                      min={-1}
                      max={1}
                      step={0.05}
                      tone="warm"
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ mouthCurve: v })}
                    />
                    <StudioSlider
                      label="Mouth Open"
                      value={poseExpr.mouthOpen}
                      defaultValue={0}
                      min={0}
                      max={1}
                      step={0.05}
                      compact
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ mouthOpen: v })}
                    />
                    <StudioSlider
                      label="Eye Gaze X"
                      value={poseExpr.gazeX}
                      defaultValue={0}
                      min={-1}
                      max={1}
                      step={0.05}
                      compact
                      formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                      onChange={(v) => patchPoseExpr({ gazeX: v })}
                    />
                  </div>
                </>
              )}
            </div>

            <p className="text-[11px] leading-relaxed text-[#F7F1E5]/42 pt-3 border-t border-white/[0.06]">
              Drag joints right on the canvas to sculpt limbs.{' '}
              <span className="font-mono text-[#F7F1E5]/60">Space</span> play ·{' '}
              <span className="font-mono text-[#F7F1E5]/60">←/→</span> frame ·{' '}
              <span className="font-mono text-[#F7F1E5]/60">K</span> key ·{' '}
              <span className="font-mono text-[#F7F1E5]/60">O</span> onion
            </p>
          </>
        )}

        {panelTab === 'ACTIONS' && (
          <div className="space-y-4">
            {/* Active clip settings */}
            <div className="space-y-3 pb-4 border-b border-white/[0.08]">
              <div className="space-y-1">
                <label
                  htmlFor="clip-name-input"
                  className="text-[11px] font-medium text-[#F7F1E5]/55"
                >
                  Action Name
                </label>
                <input
                  id="clip-name-input"
                  type="text"
                  value={activeClip.name}
                  onChange={(e) => onUpdateClipMeta({ name: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1112] border border-white/10 text-xs text-[#F7F1E5] focus:outline-none focus:border-[#52B3A6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#F7F1E5]/55">Duration (s)</span>
                  <input
                    type="number"
                    min={0.4}
                    max={10}
                    step={0.1}
                    value={activeClip.durationSec}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdateClipMeta({ durationSec: Math.min(10, Math.max(0.4, val)) });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1112] border border-white/10 font-mono text-xs tabular-nums text-[#F7F1E5] focus:outline-none focus:border-[#52B3A6]"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#F7F1E5]/55">Stop-Mo FPS</span>
                  <div className="grid grid-cols-4 gap-1">
                    {STOP_MOTION_FPS_OPTIONS.map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onUpdateClipMeta({ fps })}
                        className={`py-1.5 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                          activeClip.fps === fps
                            ? 'bg-[#52B3A6] text-[#0A1313] font-bold'
                            : 'bg-[#0A1112] text-[#F7F1E5]/65 hover:text-[#F7F1E5] border border-white/[0.07]'
                        }`}
                      >
                        {fps}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Clip timing helpers */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={activeClip.keyframes.length <= 1}
                  onClick={onSpaceKeysEvenly}
                  title="Space all keyframes evenly across duration"
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] disabled:opacity-35 border border-white/[0.07] text-[10.5px] font-medium text-[#F7F1E5]/80 transition-colors whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#7DD4C8]" />
                  Space
                </button>
                <button
                  type="button"
                  disabled={activeClip.keyframes.length <= 1}
                  onClick={onReverseClip}
                  title="Reverse keyframe timing"
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] disabled:opacity-35 border border-white/[0.07] text-[10.5px] font-medium text-[#F7F1E5]/80 transition-colors whitespace-nowrap"
                >
                  <FlipHorizontal2 className="w-3 h-3 text-[#E3B261]" />
                  Reverse
                </button>
                <button
                  type="button"
                  disabled={activeClip.keyframes.length <= 1}
                  onClick={onMakePingPong}
                  title="Append reversed return keyframes for a seamless loop"
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#142022] hover:bg-[#1D2F31] disabled:opacity-35 border border-white/[0.07] text-[10.5px] font-medium text-[#F7F1E5]/80 transition-colors whitespace-nowrap"
                >
                  <Repeat2 className="w-3 h-3 text-[#F29A7C]" />
                  Ping-Pong
                </button>
              </div>
            </div>

            {/* New / Bake controls */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={onCreateBlankClip}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#D4603A] hover:bg-[#DF6D47] text-xs font-semibold text-[#F7F1E5] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Blank Action
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Procedural motion to bake"
                  value={bakePreset}
                  onChange={(e) => setBakePreset(e.target.value as AnimPresetId)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#0A1112] border border-white/10 text-xs text-[#F7F1E5]"
                >
                  {SIMULATION_ANIM_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onBakeFromProcedural(bakePreset)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#162728] hover:bg-[#1E3536] border border-[#52B3A6]/35 text-xs font-medium text-[#8AE0D4] whitespace-nowrap shrink-0 transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Bake
                </button>
              </div>
            </div>

            {/* Saved custom actions */}
            <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
              <div className="text-[11px] font-medium text-[#F7F1E5]/55">
                Saved Actions ({customClips.length})
              </div>
              {customClips.length === 0 ? (
                <p className="text-[11.5px] text-[#F7F1E5]/40 py-2">
                  Edit any starter action or create a blank one to save your custom presets here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {customClips.map((clip) => {
                    const active = clip.id === activeClip.id;
                    return (
                      <li
                        key={clip.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#1A2D2E] border-[#52B3A6]/45'
                            : 'bg-[#121D1E] border-white/[0.06] hover:bg-[#172526]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectClip(clip.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="text-xs font-medium text-[#F7F1E5] truncate">
                            {clip.name}
                          </div>
                          <div className="font-mono text-[10.5px] tabular-nums text-[#F7F1E5]/45">
                            {clip.keyframes.length} keys · {clip.fps} fps · {clip.durationSec.toFixed(2)}s
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${clip.name}`}
                          onClick={() => onDeleteClip(clip.id)}
                          className="p-1.5 rounded text-[#F7F1E5]/45 hover:text-[#F29A7C] hover:bg-white/[0.08]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Starter actions */}
            <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
              <div className="text-[11px] font-medium text-[#F7F1E5]/55">Starter Actions</div>
              <ul className="space-y-1">
                {starterClips.map((clip) => {
                  const active = clip.id === activeClip.id;
                  return (
                    <li
                      key={clip.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#1A2D2E] border-[#52B3A6]/45'
                          : 'bg-[#121D1E] border-white/[0.06] hover:bg-[#172526]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectClip(clip.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs font-medium text-[#F7F1E5] truncate">
                          {clip.name}
                        </div>
                        <div className="font-mono text-[10.5px] tabular-nums text-[#F7F1E5]/45">
                          {clip.keyframes.length} keys · {clip.fps} fps · {clip.durationSec.toFixed(2)}s
                        </div>
                      </button>
                      <button
                        type="button"
                        title="Duplicate into Saved Actions"
                        onClick={() => onDuplicateClip(clip.id)}
                        className="p-1.5 rounded text-[#F7F1E5]/45 hover:text-[#7DD4C8] hover:bg-white/[0.08]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {/* Collapsible Secondary Motion & Prop Socket Drawer */}
        <section className="pt-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowPhysicsDrawer((v) => !v)}
            aria-expanded={showPhysicsDrawer}
            className="w-full flex items-center justify-between gap-2 py-1 text-left text-xs font-medium text-[#F7F1E5]/80 hover:text-[#F7F1E5] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wind className="w-3.5 h-3.5 text-[#52B3A6]" />
              Secondary Motion &amp; Prop Socket
            </span>
            {showPhysicsDrawer ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#789391]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#789391]" />
            )}
          </button>

          {showPhysicsDrawer && (
            <div className="mt-3 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#F7F1E5]/55">
                  Spring &amp; Bounce
                </span>
                <button
                  type="button"
                  onClick={onTriggerPhysicsImpulse}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#52B3A6]/18 hover:bg-[#52B3A6]/28 text-[10.5px] font-semibold text-[#7DD4C8] transition-colors cursor-pointer"
                >
                  <Wind className="w-3 h-3" />
                  Test Bounce
                </button>
              </div>

              <StudioSlider
                label="Waddle Tilt"
                value={physics.waddleTilt}
                defaultValue={DEFAULT_PHYSICS.waddleTilt}
                min={0}
                max={2.0}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 12)}°`}
                onChange={(v) => onUpdatePhysics({ waddleTilt: v })}
                tone="warm"
                compact
              />
              <StudioSlider
                label="Hop Bounce"
                value={physics.hopBounce}
                defaultValue={DEFAULT_PHYSICS.hopBounce}
                min={0}
                max={2.0}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}x`}
                onChange={(v) => onUpdatePhysics({ hopBounce: v })}
                tone="warm"
                compact
              />
              <StudioSlider
                label="Hair Bounce"
                value={physics.hairBounce}
                defaultValue={DEFAULT_PHYSICS.hairBounce}
                min={0}
                max={2.2}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}x`}
                onChange={(v) => onUpdatePhysics({ hairBounce: v })}
                compact
              />
              <StudioSlider
                label="Apron Sway"
                value={physics.apronSway}
                defaultValue={DEFAULT_PHYSICS.apronSway}
                min={0}
                max={2.2}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}x`}
                onChange={(v) => onUpdatePhysics({ apronSway: v })}
                compact
              />
              <StudioSlider
                label="Spring Stiffness"
                value={physics.springStiffness}
                defaultValue={DEFAULT_PHYSICS.springStiffness}
                min={35}
                max={160}
                step={1}
                formatValue={(v) => `${Math.round(v)}`}
                onChange={(v) => onUpdatePhysics({ springStiffness: v })}
                compact
              />
              <StudioSlider
                label="Spring Damping"
                value={physics.springDamping}
                defaultValue={DEFAULT_PHYSICS.springDamping}
                min={3}
                max={18}
                step={0.2}
                formatValue={(v) => `${v.toFixed(1)}`}
                onChange={(v) => onUpdatePhysics({ springDamping: v })}
                compact
              />

              <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                <span className="text-[11px] font-medium text-[#F7F1E5]/55 block">
                  Held Prop Socket
                </span>
                <StudioSlider
                  label="Prop Offset X"
                  value={physics.propSocketX}
                  defaultValue={DEFAULT_PHYSICS.propSocketX}
                  min={-16}
                  max={16}
                  step={0.5}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}px`}
                  onChange={(v) => onUpdatePhysics({ propSocketX: v })}
                  tone="warm"
                  compact
                />
                <StudioSlider
                  label="Prop Offset Y"
                  value={physics.propSocketY}
                  defaultValue={DEFAULT_PHYSICS.propSocketY}
                  min={-16}
                  max={16}
                  step={0.5}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}px`}
                  onChange={(v) => onUpdatePhysics({ propSocketY: v })}
                  tone="warm"
                  compact
                />
                <label className="flex items-center justify-between pt-1 text-xs cursor-pointer">
                  <span className="text-[#F7F1E5]/85">Auto-Level Held Prop</span>
                  <input
                    type="checkbox"
                    checked={physics.propAutoLevel}
                    onChange={(e) => onUpdatePhysics({ propAutoLevel: e.target.checked })}
                    className="w-4 h-4 accent-[#52B3A6] rounded"
                  />
                </label>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
