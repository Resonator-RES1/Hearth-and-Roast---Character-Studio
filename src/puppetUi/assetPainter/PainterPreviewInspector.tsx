import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileCode2,
  Plus,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { evaluateCapsuleRig } from '../../puppetEngine/capsuleEngine';
import { renderCapsulePuppetToContext } from '../../puppetEngine/capsuleRenderer';
import {
  ARTIST_COLOR_PALETTES,
  CAST_PRESETS,
  DEFAULT_PHYSICS,
  DEFAULT_POSE,
  DEFAULT_PROPORTIONS,
  UNCLAD_WARDROBE,
} from '../../puppetEngine/constants';
import {
  buildEquipPaintedPiecePatch,
  PAINTABLE_SLOT_DEFS,
  PAINTABLE_SLOT_MAP,
} from '../../puppetEngine/paintedAssets';
import type {
  AnimPresetId,
  CapsuleRigPreset,
  Direction4,
  PaintableWardrobeSlotId,
  PaintedCanvasSide,
  PaintedGridResolution,
  PaintedPieceDesign,
  SwatchPaletteId,
} from '../../puppetEngine/types';

export interface PainterPreviewInspectorProps {
  piece: PaintedPieceDesign;
  activeSide: PaintedCanvasSide;
  activeColor: string;
  recentColors: string[];
  customSwatches: string[];
  hasUnsavedChanges: boolean;
  onSelectColor: (hex: string) => void;
  onAddCustomSwatch: (hex: string) => void;
  onRemoveCustomSwatch: (hex: string) => void;
  onUpdatePieceMeta: (patch: {
    name?: string;
    slotId?: PaintableWardrobeSlotId;
    baseStyleId?: string;
    baseTintHex?: string;
  }) => void;
  onChangeResolution: (nextRes: PaintedGridResolution) => void;
  onSavePiece: () => void;
  onEquipInPuppetStudio: () => void;
  onDownloadPieceSvg: () => void;
  onDownloadPieceJson: () => void;
}

const PREVIEW_DIRECTIONS: readonly Direction4[] = ['SE', 'SW', 'NW', 'NE'];
const PREVIEW_ANIMS: readonly { id: AnimPresetId; label: string }[] = [
  { id: 'Idle', label: 'Idle' },
  { id: 'Walk Waddle', label: 'Walk' },
  { id: 'Sit & Sip', label: 'Sit' },
];

export const PainterPreviewInspector: React.FC<PainterPreviewInspectorProps> = ({
  piece,
  activeSide,
  activeColor,
  recentColors,
  customSwatches,
  hasUnsavedChanges,
  onSelectColor,
  onAddCustomSwatch,
  onRemoveCustomSwatch,
  onUpdatePieceMeta,
  onChangeResolution,
  onSavePiece,
  onEquipInPuppetStudio,
  onDownloadPieceSvg,
  onDownloadPieceJson,
}) => {
  const [previewDir, setPreviewDir] = useState<Direction4 | 'ALL'>('SE');
  const [previewAnim, setPreviewAnim] = useState<AnimPresetId>('Idle');
  const [mannequinId, setMannequinId] = useState<string>('mannequin_clean');
  const [paletteId, setPaletteId] = useState<SwatchPaletteId>('roast_and_glow');
  const [hexInput, setHexInput] = useState<string>(activeColor);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setHexInput(activeColor);
  }, [activeColor]);

  // Auto-align single preview angle when toggling Front <-> Back
  useEffect(() => {
    if (previewDir === 'ALL') return;
    if (activeSide === 'back' && (previewDir === 'SE' || previewDir === 'SW')) {
      setPreviewDir('NE');
    } else if (activeSide === 'front' && (previewDir === 'NE' || previewDir === 'NW')) {
      setPreviewDir('SE');
    }
  }, [activeSide, previewDir]);

  const previewPreset = useMemo<CapsuleRigPreset>(() => {
    const basePreset: CapsuleRigPreset =
      mannequinId === 'mannequin_clean'
        ? {
            rigVersion: 'style4-capsule-v1',
            id: 'painter_mannequin',
            label: 'Neutral Mannequin',
            subtitle: 'Live Asset Maker Preview',
            role: 'custom',
            finish: 'FELTED_WOOL',
            proportions: { ...DEFAULT_PROPORTIONS },
            wardrobe: { ...UNCLAD_WARDROBE },
            physics: { ...DEFAULT_PHYSICS },
            pose: { ...DEFAULT_POSE },
          }
        : CAST_PRESETS.find((p) => p.id === mannequinId) ?? CAST_PRESETS[0];

    const equipPatch = buildEquipPaintedPiecePatch(basePreset.wardrobe, piece);
    return {
      ...basePreset,
      wardrobe: {
        ...basePreset.wardrobe,
        ...equipPatch,
      },
    };
  }, [mannequinId, piece]);

  // Live native-HiDPI 4-angle vector character preview loop
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cw = 280;
      const ch = previewDir === 'ALL' ? 210 : 210;
      const pw = Math.round(cw * dpr);
      const ph = Math.round(ch * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }

      const elapsedSec = (nowMs - startMs) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pw, ph);

      // Subtle drafting floor glow
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.65, 10, cw * 0.5, ch * 0.65, 130);
      grad.addColorStop(0, 'rgba(82, 179, 166, 0.11)');
      grad.addColorStop(1, 'rgba(10, 19, 19, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();

      if (previewDir === 'ALL') {
        const positions: { dir: Direction4; x: number; y: number }[] = [
          { dir: 'SE', x: cw * 0.27, y: ch * 0.45 },
          { dir: 'SW', x: cw * 0.73, y: ch * 0.45 },
          { dir: 'NW', x: cw * 0.27, y: ch * 0.93 },
          { dir: 'NE', x: cw * 0.73, y: ch * 0.93 },
        ];
        for (const cell of positions) {
          const frame = evaluateCapsuleRig(previewPreset, previewAnim, elapsedSec, {
            direction: cell.dir,
          });
          renderCapsulePuppetToContext(ctx, frame, previewPreset, {
            originX: cell.x,
            originY: cell.y,
            scale: 0.64,
            dpr,
            clear: false,
            includeShadow: true,
            useStickerFilter: true,
          });
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.font = '600 9.5px ui-monospace, monospace';
          ctx.fillStyle = '#7C9897';
          ctx.fillText(cell.dir, cell.x - 56, cell.y - 72);
          ctx.restore();
        }
      } else {
        const frame = evaluateCapsuleRig(previewPreset, previewAnim, elapsedSec, {
          direction: previewDir,
        });
        renderCapsulePuppetToContext(ctx, frame, previewPreset, {
          originX: cw * 0.5,
          originY: ch * 0.87,
          scale: 1.24,
          dpr,
          clear: false,
          includeShadow: true,
          useStickerFilter: true,
        });
      }

      if (previewAnim !== 'Idle') {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [previewPreset, previewDir, previewAnim]);

  const activePalette =
    ARTIST_COLOR_PALETTES.find((p) => p.id === paletteId) ?? ARTIST_COLOR_PALETTES[0];
  const slotDef = PAINTABLE_SLOT_MAP[piece.slotId];

  const handleHexSubmit = () => {
    const clean = hexInput.trim().startsWith('#') ? hexInput.trim() : `#${hexInput.trim()}`;
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      onSelectColor(clean.toUpperCase());
    } else {
      setHexInput(activeColor);
    }
  };

  return (
    <aside className="w-[312px] shrink-0 border-l border-[#1D2E2D] bg-[#0E1819] flex flex-col overflow-y-auto">
      {/* 1. Live Character Vector Preview */}
      <div className="p-3 border-b border-[#1D2E2D] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-semibold text-[#F7F1E5]">Live Vector Preview</h3>
          <select
            value={mannequinId}
            onChange={(e) => setMannequinId(e.target.value)}
            aria-label="Preview Mannequin"
            className="px-2 py-0.5 rounded bg-[#0A1313] border border-[#1E302F] text-[11px] text-[#C8DBD9] focus:outline-none max-w-[130px] truncate"
          >
            <option value="mannequin_clean">Blank Mannequin</option>
            {CAST_PRESETS.slice(0, 8).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-lg bg-[#0A1313] border border-[#1E302F] overflow-hidden flex items-center justify-center">
          <canvas
            ref={previewCanvasRef}
            data-testid="painter-live-puppet-preview"
            className="w-[280px] h-[210px] block"
          />
        </div>

        <div className="flex items-center justify-between gap-1.5">
          {/* Angle Selector */}
          <div className="inline-flex items-center p-0.5 rounded bg-[#0A1313] border border-[#1E302F]">
            {PREVIEW_DIRECTIONS.map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setPreviewDir(dir)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer ${
                  previewDir === dir
                    ? 'bg-[#D4603A]/20 text-[#F7C6A3]'
                    : 'text-[#7F9A99] hover:text-[#F7F1E5]'
                }`}
              >
                {dir}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreviewDir('ALL')}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                previewDir === 'ALL'
                  ? 'bg-[#D4603A]/20 text-[#F7C6A3]'
                  : 'text-[#7F9A99] hover:text-[#F7F1E5]'
              }`}
            >
              4×
            </button>
          </div>

          {/* Animation Selector */}
          <div className="inline-flex items-center p-0.5 rounded bg-[#0A1313] border border-[#1E302F]">
            {PREVIEW_ANIMS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setPreviewAnim(a.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                  previewAnim === a.id
                    ? 'bg-[#1C3031] text-[#F7F1E5]'
                    : 'text-[#7F9A99] hover:text-[#F7F1E5]'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Primary Save & Puppet Sync Actions */}
      <div className="p-3 border-b border-[#1D2E2D] space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onSavePiece}
            data-testid="painter-save-piece-btn"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {hasUnsavedChanges ? <Save className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            <span>{hasUnsavedChanges ? 'Save Piece' : 'Saved'}</span>
          </button>
          <button
            type="button"
            onClick={onEquipInPuppetStudio}
            data-testid="painter-equip-puppet-btn"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#16292A] hover:bg-[#1E3738] border border-[#2F4F4D] text-[#F7F1E5] text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F6B48C]" />
            <span>Equip in Puppets</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onDownloadPieceSvg}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#111E1F] hover:bg-[#18292A] border border-[#1E302F] text-[#B9CECC] hover:text-[#F7F1E5] text-[11px] font-medium cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#52B3A6]" />
            <span>Export Vector SVG</span>
          </button>
          <button
            type="button"
            onClick={onDownloadPieceJson}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#111E1F] hover:bg-[#18292A] border border-[#1E302F] text-[#B9CECC] hover:text-[#F7F1E5] text-[11px] font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#D8B28E]" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* 3. Piece Settings (Name, Slot, Silhouette Shape, Grid Density, Base Tint) */}
      <div className="p-3 border-b border-[#1D2E2D] space-y-2.5">
        <h3 className="text-[12px] font-semibold text-[#F7F1E5]">Piece Structure</h3>

        <div>
          <label className="block text-[11px] text-[#8FA8A7] mb-1">Design Name</label>
          <input
            type="text"
            value={piece.name}
            onChange={(e) => onUpdatePieceMeta({ name: e.target.value })}
            data-testid="painter-piece-name-input"
            className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1313] border border-[#1E302F] focus:border-[#52B3A6]/70 focus:outline-none text-[12px] text-[#F7F1E5]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-[#8FA8A7] mb-1">Component</label>
            <select
              value={piece.slotId}
              onChange={(e) => {
                const nextSlot = e.target.value as PaintableWardrobeSlotId;
                const firstStyle = PAINTABLE_SLOT_MAP[nextSlot].styles[0]?.id ?? 'none';
                onUpdatePieceMeta({ slotId: nextSlot, baseStyleId: firstStyle });
              }}
              className="w-full px-2 py-1.5 rounded-md bg-[#0A1313] border border-[#1E302F] text-[11px] text-[#F7F1E5] focus:outline-none"
            >
              {PAINTABLE_SLOT_DEFS.map((s) => (
                <option key={s.slotId} value={s.slotId}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#8FA8A7] mb-1">Base Shape</label>
            <select
              value={piece.baseStyleId}
              onChange={(e) => onUpdatePieceMeta({ baseStyleId: e.target.value })}
              className="w-full px-2 py-1.5 rounded-md bg-[#0A1313] border border-[#1E302F] text-[11px] text-[#F7F1E5] focus:outline-none"
            >
              {slotDef.styles.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="block text-[11px] text-[#8FA8A7] mb-1">Grid Density</span>
            <div className="inline-flex items-center gap-1">
              {([16, 24, 32] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeResolution(r)}
                  data-testid={`painter-res-${r}`}
                  className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer ${
                    piece.resolution === r
                      ? 'bg-[#52B3A6]/20 text-[#9EE8DD] border border-[#52B3A6]/60'
                      : 'bg-[#0A1313] text-[#7D9796] border border-[#1E302F] hover:text-[#F7F1E5]'
                  }`}
                >
                  {r}×{r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11px] text-[#8FA8A7] mb-1">Base Fabric</span>
            <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#0A1313] border border-[#1E302F] cursor-pointer">
              <input
                type="color"
                value={piece.baseTintHex ?? slotDef.defaultTintHex}
                onChange={(e) => onUpdatePieceMeta({ baseTintHex: e.target.value.toUpperCase() })}
                className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
              />
              <span className="text-[11px] font-mono tabular-nums text-[#C8DBD9]">
                {(piece.baseTintHex ?? slotDef.defaultTintHex).toUpperCase()}
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* 4. Studio Palette Dock */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-semibold text-[#F7F1E5]">Color Palette</h3>
          <select
            value={paletteId}
            onChange={(e) => setPaletteId(e.target.value as SwatchPaletteId)}
            aria-label="Studio Palette"
            className="px-2 py-0.5 rounded bg-[#0A1313] border border-[#1E302F] text-[11px] text-[#C8DBD9] focus:outline-none"
          >
            {ARTIST_COLOR_PALETTES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Active Brush Color Picker + Save Custom Swatch */}
        <div className="flex items-center gap-1.5">
          <label className="w-8 h-8 rounded-md border border-[#304D4B] overflow-hidden shrink-0 cursor-pointer">
            <input
              type="color"
              value={activeColor}
              onChange={(e) => onSelectColor(e.target.value.toUpperCase())}
              className="w-10 h-10 -m-1 cursor-pointer bg-transparent border-0"
            />
          </label>
          <input
            type="text"
            value={hexInput}
            onChange={(e) => setHexInput(e.target.value)}
            onBlur={handleHexSubmit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleHexSubmit();
            }}
            className="flex-1 min-w-0 px-2 py-1.5 rounded-md bg-[#0A1313] border border-[#1E302F] text-[11px] font-mono tabular-nums text-[#F7F1E5] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onAddCustomSwatch(activeColor)}
            title="Save active color to custom swatches"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#132223] hover:bg-[#1B2F30] border border-[#243B39] text-[11px] text-[#C8DBD9] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Save</span>
          </button>
        </div>

        {/* Curated Studio Swatches */}
        <div className="grid grid-cols-8 gap-1.5">
          {activePalette.swatches.map((sw) => {
            const active = sw.hex.toUpperCase() === activeColor.toUpperCase();
            return (
              <button
                key={`${activePalette.id}-${sw.name}-${sw.hex}`}
                type="button"
                onClick={() => onSelectColor(sw.hex.toUpperCase())}
                title={`${sw.name} (${sw.hex})`}
                className={`w-full aspect-square rounded border transition-transform cursor-pointer ${
                  active
                    ? 'border-[#F7F1E5] scale-110 ring-1 ring-[#D4603A]'
                    : 'border-[#253A39] hover:scale-105'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            );
          })}
        </div>

        {/* Saved Custom Swatches */}
        {customSwatches.length > 0 && (
          <div className="pt-1.5 border-t border-[#182726] space-y-1">
            <div className="text-[11px] text-[#7D9796]">Saved Swatches</div>
            <div className="flex flex-wrap gap-1.5">
              {customSwatches.map((hex) => (
                <div key={hex} className="relative group">
                  <button
                    type="button"
                    onClick={() => onSelectColor(hex)}
                    title={hex}
                    className={`w-6 h-6 rounded border cursor-pointer ${
                      hex.toUpperCase() === activeColor.toUpperCase()
                        ? 'border-[#F7F1E5] ring-1 ring-[#D4603A]'
                        : 'border-[#253A39]'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveCustomSwatch(hex)}
                    title="Remove saved swatch"
                    className="hidden group-hover:flex absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-[#0A1313] border border-[#324E4C] items-center justify-center text-[#C8DBD9] cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Colors */}
        {recentColors.length > 0 && (
          <div className="pt-1.5 border-t border-[#182726] space-y-1">
            <div className="text-[11px] text-[#7D9796]">Recent Colors</div>
            <div className="flex flex-wrap gap-1.5">
              {recentColors.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onSelectColor(hex)}
                  title={hex}
                  className="w-5 h-5 rounded border border-[#253A39] hover:scale-110 transition-transform cursor-pointer"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
