import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Coffee,
  Columns2,
  Eraser,
  Footprints,
  Glasses,
  Paintbrush,
  Palette,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Shirt,
  ShoppingBag,
  Shuffle,
  Smile,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import {
  APRON_STYLES,
  ARTIST_COLOR_PALETTES,
  BODY_ARCHETYPE_BY_ID,
  BODY_ARCHETYPE_STYLES,
  BOTTOM_STYLES,
  CAST_PRESET_GROUPS,
  CAST_PRESETS,
  DEFAULT_PROPORTIONS,
  EYEWEAR_STYLES,
  FACE_STYLES,
  FOOTWEAR_STYLES,
  GARMENT_STYLES,
  HAIR_BACK_STYLES,
  HAIR_CROWN_STYLES,
  HAIR_EXTENSION_STYLES,
  HAIR_FRONT_STYLES,
  HAT_STYLES,
  PROP_STYLES,
  SCARF_BAG_STYLES,
  UNCLAD_WARDROBE,
  VECTOR_PATTERNS,
  WARDROBE_CATEGORIES,
  WOOL_BASE_SWATCHES,
} from '../puppetEngine/constants';
import {
  buildEquipPaintedPiecePatch,
  buildEquipPaintedSetPatch,
  isPaintableWardrobeSlot,
  loadPaintedAssetLibrary,
  subscribePaintedAssetLibrary,
} from '../puppetEngine/paintedAssets';
import { StudioSlider } from '../shell';
import type {
  BodyArchetypeId,
  CapsuleProportionsConfig,
  CapsuleRigPreset,
  CapsuleWardrobeConfig,
  PaintableWardrobeSlotId,
  PaintedAssetLibraryState,
  StyleOptionDef,
  SwatchPaletteId,
  VectorPatternId,
  WardrobeCategoryId,
  WardrobeSlotId,
} from '../puppetEngine/types';
import type { PainterLaunchTarget } from './assetPainter';

interface WardrobePanelProps {
  selectedSlotId: WardrobeSlotId;
  onSelectSlot: (slotId: WardrobeSlotId) => void;
  wardrobe: CapsuleWardrobeConfig;
  onUpdateWardrobe: (patch: Partial<CapsuleWardrobeConfig>) => void;
  proportions: CapsuleProportionsConfig;
  onUpdateProportions: (patch: Partial<CapsuleProportionsConfig>) => void;
  onResetProportions: () => void;
  onSelectBodyArchetype: (id: BodyArchetypeId) => void;
  activePresetId: string | null;
  customPresets: CapsuleRigPreset[];
  onApplyPreset: (preset: CapsuleRigPreset) => void;
  onStripAll: () => void;
  onRandomizeLook?: () => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onOpenInPainter?: (target: PainterLaunchTarget) => void;
}

const CATEGORY_TABS: {
  id: WardrobeCategoryId;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'ARCHETYPE', shortLabel: 'Body', icon: UserRound },
  { id: 'HAIR', shortLabel: 'Hair', icon: Scissors },
  { id: 'HEAD_ACC', shortLabel: 'Head Acc', icon: Glasses },
  { id: 'FACE', shortLabel: 'Face', icon: Smile },
  { id: 'UPPER', shortLabel: 'Tops', icon: Shirt },
  { id: 'LOWER', shortLabel: 'Bottoms', icon: Columns2 },
  { id: 'BODY_ACC', shortLabel: 'Body Acc', icon: ShoppingBag },
  { id: 'FOOTWEAR', shortLabel: 'Shoes', icon: Footprints },
  { id: 'BASE_NUBS', shortLabel: 'Base', icon: Palette },
  { id: 'PROPS', shortLabel: 'Props', icon: Coffee },
];

function getSlotMeta(slotId: WardrobeSlotId, w: CapsuleWardrobeConfig): {
  styleValue: string | null;
  styles: StyleOptionDef[] | null;
  colorKey: keyof CapsuleWardrobeConfig | null;
  accentColorKey: keyof CapsuleWardrobeConfig | null;
  patternKey: keyof CapsuleWardrobeConfig | null;
  styleKey: keyof CapsuleWardrobeConfig | null;
  summary: string;
  isEquipped: boolean;
  swatchHex: string;
  autoHidden?: boolean;
} {
  const findLabel = (list: StyleOptionDef[], val: string) =>
    list.find((o) => o.id === val)?.label ?? val;

  switch (slotId) {
    case 'bodyArchetype': {
      const archId: BodyArchetypeId = w.bodyArchetype ?? 'classic_bean';
      const archDef = BODY_ARCHETYPE_BY_ID[archId] ?? BODY_ARCHETYPE_BY_ID.classic_bean;
      return {
        styleValue: archDef.id,
        styles: BODY_ARCHETYPE_STYLES,
        colorKey: null,
        accentColorKey: null,
        patternKey: null,
        styleKey: 'bodyArchetype',
        summary: archDef.label,
        isEquipped: true,
        swatchHex: w.woolBaseHex,
      };
    }
    case 'headwear':
      return {
        styleValue: w.hatStyle,
        styles: HAT_STYLES,
        colorKey: 'hatHex',
        accentColorKey: 'hatAccentHex',
        patternKey: 'hatPattern',
        styleKey: 'hatStyle',
        summary: findLabel(HAT_STYLES, w.hatStyle),
        isEquipped: w.hatStyle !== 'none',
        swatchHex: w.hatHex,
      };
    case 'hairCrown':
      return {
        styleValue: w.hairCrownStyle ?? 'none',
        styles: HAIR_CROWN_STYLES,
        colorKey: 'hairHex',
        accentColorKey: 'hairAccentHex',
        patternKey: null,
        styleKey: 'hairCrownStyle',
        summary: findLabel(HAIR_CROWN_STYLES, w.hairCrownStyle ?? 'none'),
        isEquipped: (w.hairCrownStyle ?? 'none') !== 'none',
        swatchHex: w.hairHex,
      };
    case 'hairFront':
      return {
        styleValue: w.hairFrontStyle,
        styles: HAIR_FRONT_STYLES,
        colorKey: 'hairHex',
        accentColorKey: 'hairAccentHex',
        patternKey: null,
        styleKey: 'hairFrontStyle',
        summary: findLabel(HAIR_FRONT_STYLES, w.hairFrontStyle),
        isEquipped: w.hairFrontStyle !== 'none',
        swatchHex: w.hairHex,
      };
    case 'hairBack':
      return {
        styleValue: w.hairBackStyle,
        styles: HAIR_BACK_STYLES,
        colorKey: 'hairHex',
        accentColorKey: 'hairAccentHex',
        patternKey: null,
        styleKey: 'hairBackStyle',
        summary: findLabel(HAIR_BACK_STYLES, w.hairBackStyle),
        isEquipped: w.hairBackStyle !== 'none',
        swatchHex: w.hairHex,
      };
    case 'hairExtension': {
      const extVal = w.hairExtensionStyle ?? 'none';
      const autoHidden = w.hatStyle !== 'none' && extVal !== 'none';
      return {
        styleValue: extVal,
        styles: HAIR_EXTENSION_STYLES,
        colorKey: 'hairHex',
        accentColorKey: 'hairAccentHex',
        patternKey: null,
        styleKey: 'hairExtensionStyle',
        summary: autoHidden ? 'Hidden under hat' : findLabel(HAIR_EXTENSION_STYLES, extVal),
        isEquipped: extVal !== 'none',
        swatchHex: w.hairHex,
        autoHidden,
      };
    }
    case 'face':
      return {
        styleValue: w.faceStyle,
        styles: FACE_STYLES,
        colorKey: null,
        accentColorKey: null,
        patternKey: null,
        styleKey: 'faceStyle',
        summary: findLabel(FACE_STYLES, w.faceStyle),
        isEquipped: w.faceStyle !== 'none',
        swatchHex: w.inkHex,
      };
    case 'eyewear':
      return {
        styleValue: w.eyewearStyle,
        styles: EYEWEAR_STYLES,
        colorKey: 'eyewearHex',
        accentColorKey: 'eyewearAccentHex',
        patternKey: null,
        styleKey: 'eyewearStyle',
        summary: findLabel(EYEWEAR_STYLES, w.eyewearStyle),
        isEquipped: w.eyewearStyle !== 'none',
        swatchHex: w.eyewearHex,
      };
    case 'garment':
      return {
        styleValue: w.garmentStyle,
        styles: GARMENT_STYLES,
        colorKey: 'garmentHex',
        accentColorKey: 'garmentAccentHex',
        patternKey: 'garmentPattern',
        styleKey: 'garmentStyle',
        summary: findLabel(GARMENT_STYLES, w.garmentStyle),
        isEquipped: w.garmentStyle !== 'none',
        swatchHex: w.garmentHex,
      };
    case 'bottom':
      return {
        styleValue: w.bottomStyle ?? 'none',
        styles: BOTTOM_STYLES,
        colorKey: 'bottomHex',
        accentColorKey: 'bottomAccentHex',
        patternKey: 'bottomPattern',
        styleKey: 'bottomStyle',
        summary: findLabel(BOTTOM_STYLES, w.bottomStyle ?? 'none'),
        isEquipped: (w.bottomStyle ?? 'none') !== 'none',
        swatchHex: w.bottomHex ?? '#4B636E',
      };
    case 'apron':
      return {
        styleValue: w.apronStyle,
        styles: APRON_STYLES,
        colorKey: 'apronHex',
        accentColorKey: 'apronAccentHex',
        patternKey: 'apronPattern',
        styleKey: 'apronStyle',
        summary: findLabel(APRON_STYLES, w.apronStyle),
        isEquipped: w.apronStyle !== 'none',
        swatchHex: w.apronHex,
      };
    case 'scarfOrBag':
      return {
        styleValue: w.scarfOrBagStyle,
        styles: SCARF_BAG_STYLES,
        colorKey: 'scarfOrBagHex',
        accentColorKey: 'scarfOrBagAccentHex',
        patternKey: null,
        styleKey: 'scarfOrBagStyle',
        summary: findLabel(SCARF_BAG_STYLES, w.scarfOrBagStyle),
        isEquipped: w.scarfOrBagStyle !== 'none',
        swatchHex: w.scarfOrBagHex,
      };
    case 'footwear':
      return {
        styleValue: w.footwearStyle ?? 'none',
        styles: FOOTWEAR_STYLES,
        colorKey: 'footwearHex',
        accentColorKey: 'footwearAccentHex',
        patternKey: 'footwearPattern',
        styleKey: 'footwearStyle',
        summary: findLabel(FOOTWEAR_STYLES, w.footwearStyle ?? 'none'),
        isEquipped: (w.footwearStyle ?? 'none') !== 'none',
        swatchHex: w.footwearHex ?? '#7A5442',
      };
    case 'woolBase':
      return {
        styleValue: null,
        styles: null,
        colorKey: 'woolBaseHex',
        accentColorKey: null,
        patternKey: null,
        styleKey: null,
        summary: w.woolBaseHex.toUpperCase(),
        isEquipped: true,
        swatchHex: w.woolBaseHex,
      };
    case 'feet':
      return {
        styleValue: null,
        styles: null,
        colorKey: 'feetTintHex',
        accentColorKey: null,
        patternKey: null,
        styleKey: null,
        summary: w.feetTintHex.toUpperCase(),
        isEquipped: true,
        swatchHex: w.feetTintHex,
      };
    case 'mainProp':
      return {
        styleValue: w.mainPropStyle,
        styles: PROP_STYLES,
        colorKey: null,
        accentColorKey: null,
        patternKey: null,
        styleKey: 'mainPropStyle',
        summary: findLabel(PROP_STYLES, w.mainPropStyle),
        isEquipped: w.mainPropStyle !== 'none',
        swatchHex: '#D9A13B',
      };
    case 'offHandProp':
      return {
        styleValue: w.offHandPropStyle,
        styles: PROP_STYLES,
        colorKey: null,
        accentColorKey: null,
        patternKey: null,
        styleKey: 'offHandPropStyle',
        summary: findLabel(PROP_STYLES, w.offHandPropStyle),
        isEquipped: w.offHandPropStyle !== 'none',
        swatchHex: '#D9A13B',
      };
  }
}

export const WardrobePanel = React.memo(function WardrobePanel({
  selectedSlotId,
  onSelectSlot,
  wardrobe,
  onUpdateWardrobe,
  proportions,
  onUpdateProportions,
  onResetProportions,
  onSelectBodyArchetype,
  activePresetId,
  customPresets,
  onApplyPreset,
  onStripAll,
  onRandomizeLook,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onOpenInPainter,
}: WardrobePanelProps) {
  const [category, setCategory] = useState<WardrobeCategoryId>('UPPER');
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showWoolTray, setShowWoolTray] = useState(false);
  const [styleSearch, setStyleSearch] = useState('');
  const [activePaletteId, setActivePaletteId] = useState<SwatchPaletteId>('roast_and_glow');
  const [dyeChannel, setDyeChannel] = useState<'primary' | 'accent'>('primary');
  const [paintedLibrary, setPaintedLibrary] = useState<PaintedAssetLibraryState>(() =>
    loadPaintedAssetLibrary()
  );

  useEffect(() => {
    return subscribePaintedAssetLibrary(setPaintedLibrary);
  }, []);

  useEffect(() => {
    setStyleSearch('');
    setDyeChannel('primary');
  }, [selectedSlotId]);

  const groupedPresets = useMemo(() => {
    const all = [...CAST_PRESETS, ...customPresets];
    return CAST_PRESET_GROUPS.map((g) => ({
      ...g,
      items: all.filter((p) => (p.isCustom ? 'custom' : p.group ?? 'staff') === g.id),
    })).filter((g) => g.items.length > 0);
  }, [customPresets]);

  const currentCategoryDef = useMemo(() => {
    const found = WARDROBE_CATEGORIES.find((c) => c.slots.some((s) => s.id === selectedSlotId));
    return found ?? WARDROBE_CATEGORIES.find((c) => c.id === category) ?? WARDROBE_CATEGORIES[0];
  }, [selectedSlotId, category]);

  const activeCategory = currentCategoryDef.id;
  const slotMeta = getSlotMeta(selectedSlotId, wardrobe);

  const activePalette = useMemo(
    () => ARTIST_COLOR_PALETTES.find((p) => p.id === activePaletteId) ?? ARTIST_COLOR_PALETTES[0],
    [activePaletteId]
  );

  const hasEquippedItems = useMemo(
    () =>
      wardrobe.garmentStyle !== 'none' ||
      (wardrobe.bottomStyle ?? 'none') !== 'none' ||
      wardrobe.apronStyle !== 'none' ||
      wardrobe.scarfOrBagStyle !== 'none' ||
      (wardrobe.footwearStyle ?? 'none') !== 'none' ||
      (wardrobe.hairCrownStyle ?? 'none') !== 'none' ||
      (wardrobe.hairExtensionStyle ?? 'none') !== 'none' ||
      wardrobe.hairBackStyle !== 'none' ||
      wardrobe.hairFrontStyle !== 'none' ||
      wardrobe.faceStyle !== 'none' ||
      wardrobe.eyewearStyle !== 'none' ||
      wardrobe.hatStyle !== 'none' ||
      wardrobe.mainPropStyle !== 'none' ||
      wardrobe.offHandPropStyle !== 'none',
    [wardrobe]
  );

  const handleSelectCategory = (nextCat: WardrobeCategoryId) => {
    setCategory(nextCat);
    const catDef = WARDROBE_CATEGORIES.find((c) => c.id === nextCat);
    if (catDef && !catDef.slots.some((s) => s.id === selectedSlotId)) {
      onSelectSlot(catDef.slots[0].id);
    }
  };

  const activeDyeKey =
    dyeChannel === 'accent' && slotMeta.accentColorKey
      ? slotMeta.accentColorKey
      : slotMeta.colorKey;
  const activeColorHex = activeDyeKey ? String(wardrobe[activeDyeKey] ?? '#F2E6D5') : null;
  const activePattern = slotMeta.patternKey
    ? (wardrobe[slotMeta.patternKey] as VectorPatternId)
    : null;

  const filteredStyles = useMemo(() => {
    if (!slotMeta.styles) return null;
    const q = styleSearch.trim().toLowerCase();
    if (!q) return slotMeta.styles;
    return slotMeta.styles.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.id.toLowerCase().includes(q)
    );
  }, [slotMeta.styles, styleSearch]);

  const matchedSwatch = useMemo(() => {
    if (!activeColorHex) return null;
    const needle = activeColorHex.toLowerCase();
    for (const pal of ARTIST_COLOR_PALETTES) {
      const hit = pal.swatches.find((s) => s.hex.toLowerCase() === needle);
      if (hit) return hit;
    }
    return null;
  }, [activeColorHex]);

  const paintableSlotId: PaintableWardrobeSlotId | null = isPaintableWardrobeSlot(selectedSlotId)
    ? selectedSlotId
    : null;
  const activePaintedPieceId = paintableSlotId
    ? wardrobe.paintedPieces?.[paintableSlotId]
    : undefined;
  const slotPaintedPieces = useMemo(() => {
    if (!paintableSlotId) return [];
    const matching = paintedLibrary.pieces.filter((p) => p.slotId === paintableSlotId);
    const currentStyle = slotMeta.styleValue;
    return matching.sort((a, b) => {
      const aMatch = a.baseStyleId === currentStyle ? 0 : 1;
      const bMatch = b.baseStyleId === currentStyle ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return b.updatedAt - a.updatedAt;
    });
  }, [paintableSlotId, paintedLibrary.pieces, slotMeta.styleValue]);

  const clearPaintedForSlot = (slot: PaintableWardrobeSlotId) => {
    const nextPainted = { ...(wardrobe.paintedPieces ?? {}) };
    delete nextPainted[slot];
    const nextSnapshots = { ...(wardrobe.paintedAssetSnapshots ?? {}) };
    const activeId = wardrobe.paintedPieces?.[slot];
    if (activeId && !Object.values(nextPainted).includes(activeId)) {
      delete nextSnapshots[activeId];
    }
    onUpdateWardrobe({
      paintedPieces: nextPainted,
      paintedAssetSnapshots: nextSnapshots,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#131D1E]">
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {/* 1. HEARTH & ROAST CAST PRESETS */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#F7F1E5]/85">Cast Presets</h2>
            <div className="flex items-center gap-1.5">
              {onRandomizeLook && (
                <button
                  type="button"
                  onClick={onRandomizeLook}
                  title="Randomize body archetype, hair, outfit, accessories, and expression"
                  className="flex items-center gap-1 px-2 py-1 rounded-md border border-[#52B3A6]/45 bg-[#122627] hover:bg-[#193536] hover:border-[#7DD4C8] text-[11px] font-medium text-[#7DD4C8] transition-colors whitespace-nowrap"
                >
                  <Shuffle className="w-3 h-3" />
                  Randomize
                </button>
              )}
              <button
                type="button"
                onClick={onStripAll}
                disabled={!hasEquippedItems}
                title="Strip all hair, face, clothes, footwear, headwear, and props"
                className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/10 bg-[#0E1617]/80 hover:border-[#F29A7C]/60 hover:text-[#F29A7C] disabled:opacity-35 disabled:pointer-events-none text-[11px] font-medium text-[#F7F1E5]/75 transition-colors whitespace-nowrap"
              >
                <Eraser className="w-3 h-3" />
                Strip All
              </button>
              <button
                type="button"
                onClick={() => setShowSavePreset((v) => !v)}
                className="flex items-center gap-1 text-[11px] font-medium text-[#7DD4C8] hover:text-[#A4E6DD] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Look
              </button>
            </div>
          </div>

          {showSavePreset && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newPresetName.trim();
                if (!trimmed) return;
                onSaveCustomPreset(trimmed);
                setNewPresetName('');
                setShowSavePreset(false);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                aria-label="Custom preset name"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Name your character..."
                autoFocus
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#0E1617] border border-white/12 text-xs text-[#F7F1E5] placeholder:text-[#F7F1E5]/35"
              />
              <button
                type="submit"
                disabled={!newPresetName.trim()}
                className="px-3 py-1.5 rounded-md bg-[#D4603A] hover:bg-[#DF6D47] disabled:opacity-40 text-xs font-semibold text-[#F7F1E5] transition-colors whitespace-nowrap"
              >
                Save
              </button>
            </form>
          )}

          <div className="space-y-3 max-h-[268px] overflow-y-auto studio-scroll pr-1">
            {groupedPresets.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#F7F1E5]/45 px-0.5">
                  <span>{group.label}</span>
                  <span>{group.items.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.items.map((preset) => {
                    const isActive = activePresetId === preset.id;
                    const swatch =
                      preset.wardrobe.apronStyle !== 'none'
                        ? preset.wardrobe.apronHex
                        : preset.wardrobe.garmentStyle !== 'none'
                          ? preset.wardrobe.garmentHex
                          : preset.wardrobe.woolBaseHex;

                    return (
                      <div
                        key={preset.id}
                        className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors duration-75 ${
                          isActive
                            ? 'bg-[#D4603A]/16 border-[#D4603A]/75 text-[#F7F1E5]'
                            : 'bg-[#0E1617]/70 border-white/[0.07] text-[#F7F1E5]/80 hover:bg-[#192627] hover:border-white/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onApplyPreset(preset)}
                          title={preset.subtitle}
                          className="flex-1 flex items-center gap-2 text-left min-w-0"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                            style={{ backgroundColor: swatch }}
                          />
                          <span className="text-xs font-medium truncate">{preset.label}</span>
                        </button>
                        {preset.isCustom && (
                          <button
                            type="button"
                            aria-label={`Delete preset ${preset.label}`}
                            onClick={() => onDeleteCustomPreset(preset.id)}
                            className="p-1 rounded text-[#F7F1E5]/40 hover:text-[#F29A7C] hover:bg-white/5 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {paintedLibrary.sets.length > 0 && (
            <div className="pt-2.5 border-t border-white/[0.06] space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#F7F1E5]/50 px-0.5">
                <span>Handcrafted Painted Sets</span>
                <span className="font-mono tabular-nums">{paintedLibrary.sets.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {paintedLibrary.sets.map((set) => {
                  const pieceColors = set.pieceIds
                    .slice(0, 3)
                    .map((id) => paintedLibrary.pieces.find((p) => p.id === id)?.baseTintHex)
                    .filter((hex): hex is string => Boolean(hex));
                  return (
                    <button
                      key={set.id}
                      type="button"
                      onClick={() =>
                        onUpdateWardrobe(buildEquipPaintedSetPatch(wardrobe, set, paintedLibrary))
                      }
                      title={`Equip handcrafted set “${set.name}” (${set.pieceIds.length} pieces)`}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.07] bg-[#0E1617]/70 hover:bg-[#192627] hover:border-[#D4603A]/55 text-left transition-colors cursor-pointer min-w-0"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="flex items-center -space-x-1 shrink-0">
                          {(pieceColors.length > 0 ? pieceColors : ['#D4603A']).map((hex, i) => (
                            <span
                              key={`${set.id}-dot-${i}`}
                              className="w-2.5 h-2.5 rounded-full border border-[#0E1617]"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="text-xs font-medium text-[#F7F1E5]/85 truncate">
                          {set.name}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[#F7F1E5]/45 shrink-0">
                        {set.pieceIds.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 2. COLLAPSIBLE PROPORTIONS, BASE & INK DRAWER */}
        <section className="pt-4 border-t border-white/[0.07] space-y-3">
          <button
            type="button"
            onClick={() => setShowWoolTray((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left py-1 text-xs font-medium text-[#F7F1E5]/85 hover:text-[#F7F1E5] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Palette className="w-3.5 h-3.5 text-[#52B3A6]" />
              Proportions, Base &amp; Ink
            </span>
            <span className="flex items-center gap-2 text-[11px] text-[#F7F1E5]/50">
              <span
                className="w-3.5 h-3.5 rounded-full border border-white/25"
                style={{ backgroundColor: wardrobe.woolBaseHex }}
              />
              <span className="font-mono tabular-nums">
                {proportions.capsuleHeight.toFixed(2)}H · {wardrobe.inkWidth.toFixed(1)}px
              </span>
              {showWoolTray ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {showWoolTray && (
            <div className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#F7F1E5]/60">
                  <span>Wool Base Tone</span>
                  <label className="flex items-center gap-1.5 font-mono tabular-nums cursor-pointer hover:text-[#F7F1E5]">
                    <span>{wardrobe.woolBaseHex.toUpperCase()}</span>
                    <input
                      type="color"
                      aria-label="Custom wool base color"
                      value={wardrobe.woolBaseHex}
                      onChange={(e) => onUpdateWardrobe({ woolBaseHex: e.target.value })}
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {WOOL_BASE_SWATCHES.map((tone) => {
                    const selected =
                      wardrobe.woolBaseHex.toLowerCase() === tone.hex.toLowerCase();
                    return (
                      <button
                        key={tone.hex}
                        type="button"
                        title={tone.name}
                        aria-label={`Wool base ${tone.name}`}
                        onClick={() =>
                          onUpdateWardrobe({ woolBaseHex: tone.hex, feetTintHex: tone.feetHex })
                        }
                        className={`h-6 rounded-md border transition-transform ${
                          selected
                            ? 'border-[#F7F1E5] ring-2 ring-[#52B3A6] scale-105'
                            : 'border-white/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-[auto_1fr] items-center gap-3">
                <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#0E1617] border border-white/10 text-xs cursor-pointer">
                  <span className="text-[#F7F1E5]/75">Ink</span>
                  <input
                    type="color"
                    aria-label="Outline ink color"
                    value={wardrobe.inkHex}
                    onChange={(e) => onUpdateWardrobe({ inkHex: e.target.value })}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <StudioSlider
                  label="Outline Weight"
                  ariaLabel="Global ink stroke width"
                  value={wardrobe.inkWidth}
                  defaultValue={UNCLAD_WARDROBE.inkWidth}
                  min={1.4}
                  max={3.4}
                  step={0.1}
                  formatValue={(v) => `${v.toFixed(1)}px`}
                  onChange={(v) => onUpdateWardrobe({ inkWidth: v })}
                  compact
                />
              </div>

              {/* Capsule Proportions */}
              <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#F7F1E5]/60">
                    Capsule Proportions
                  </span>
                  <button
                    type="button"
                    onClick={onResetProportions}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#7DD4C8] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                <StudioSlider
                  label="Capsule Height"
                  value={proportions.capsuleHeight}
                  defaultValue={DEFAULT_PROPORTIONS.capsuleHeight}
                  min={1.15}
                  max={1.45}
                  step={0.01}
                  formatValue={(v) => `${v.toFixed(2)}H`}
                  onChange={(v) => onUpdateProportions({ capsuleHeight: v })}
                  compact
                />
                <StudioSlider
                  label="Capsule Width"
                  value={proportions.capsuleWidth}
                  defaultValue={DEFAULT_PROPORTIONS.capsuleWidth}
                  min={0.82}
                  max={1.24}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateProportions({ capsuleWidth: v })}
                  tone="warm"
                  compact
                />
                <StudioSlider
                  label="Head Scale"
                  value={proportions.headScale}
                  defaultValue={DEFAULT_PROPORTIONS.headScale}
                  min={0.85}
                  max={1.15}
                  step={0.01}
                  formatValue={(v) => `${v.toFixed(2)}x`}
                  onChange={(v) => onUpdateProportions({ headScale: v })}
                  compact
                />
                <StudioSlider
                  label="Cheek Plushness"
                  value={proportions.cheekPlushness}
                  defaultValue={DEFAULT_PROPORTIONS.cheekPlushness}
                  min={0}
                  max={1}
                  step={0.02}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateProportions({ cheekPlushness: v })}
                  tone="warm"
                  compact
                />
                <StudioSlider
                  label="Neck Sink"
                  value={proportions.neckSink}
                  defaultValue={DEFAULT_PROPORTIONS.neckSink}
                  min={-4}
                  max={4}
                  step={0.5}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}px`}
                  onChange={(v) => onUpdateProportions({ neckSink: v })}
                  compact
                />
                <StudioSlider
                  label="Nub Arm Length"
                  value={proportions.nubArmLength}
                  defaultValue={DEFAULT_PROPORTIONS.nubArmLength}
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateProportions({ nubArmLength: v })}
                  compact
                />
                <StudioSlider
                  label="Arm Rest Splay"
                  value={proportions.armRestSplay}
                  defaultValue={DEFAULT_PROPORTIONS.armRestSplay}
                  min={-14}
                  max={26}
                  step={0.5}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`}
                  onChange={(v) => onUpdateProportions({ armRestSplay: v })}
                  compact
                />
                <StudioSlider
                  label="Stub Feet Scale"
                  value={proportions.stubFeetScale}
                  defaultValue={DEFAULT_PROPORTIONS.stubFeetScale}
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateProportions({ stubFeetScale: v })}
                  compact
                />
                <StudioSlider
                  label="Stance Width"
                  value={proportions.stanceWidth}
                  defaultValue={DEFAULT_PROPORTIONS.stanceWidth}
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateProportions({ stanceWidth: v })}
                  compact
                />
              </div>
            </div>
          )}
        </section>

        {/* 3. CATEGORY SELECTOR (10 clean focused categories) */}
        <section className="space-y-3 pt-4 border-t border-white/[0.07]">
          <div
            role="tablist"
            aria-label="Wardrobe categories"
            className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0E1617] border border-white/[0.06]"
          >
            {CATEGORY_TABS.map(({ id, shortLabel, icon: Icon }) => {
              const isActive = activeCategory === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectCategory(id)}
                  title={shortLabel}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[#1D2E30] text-[#F7F1E5]'
                      : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]/90'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#52B3A6]' : ''}`} />
                  <span className="truncate max-w-full">{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* 4. SLOTS LIST */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[#F7F1E5]/55">Equipped Parts</div>
            <div className="space-y-1">
              {currentCategoryDef.slots.map((slot) => {
                const meta = getSlotMeta(slot.id, wardrobe);
                const isSelected = selectedSlotId === slot.id;
                return (
                  <div
                    key={slot.id}
                    className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#1D2E30] border-[#52B3A6]/65 text-[#F7F1E5]'
                        : 'bg-[#0E1617]/60 border-transparent hover:border-white/10 text-[#F7F1E5]/80 hover:bg-[#182526]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSlot(slot.id)}
                      className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
                          style={{
                            backgroundColor: meta.isEquipped ? meta.swatchHex : 'transparent',
                          }}
                        />
                        <span className="text-xs font-medium truncate">{slot.label}</span>
                      </span>
                      <span className="text-[11px] text-[#F7F1E5]/50 shrink-0 truncate max-w-[112px]">
                        {meta.summary}
                      </span>
                    </button>
                    {meta.styleKey && meta.isEquipped && selectedSlotId !== 'bodyArchetype' && (
                      <button
                        type="button"
                        aria-label={`Remove ${slot.label}`}
                        title={`Clear ${slot.label}`}
                        onClick={() => {
                          const patch: Partial<CapsuleWardrobeConfig> = {
                            [meta.styleKey!]: 'none',
                          };
                          if (isPaintableWardrobeSlot(slot.id) && wardrobe.paintedPieces?.[slot.id]) {
                            const nextPainted = { ...(wardrobe.paintedPieces ?? {}) };
                            delete nextPainted[slot.id];
                            patch.paintedPieces = nextPainted;
                          }
                          onUpdateWardrobe(patch);
                        }}
                        className="p-1 rounded text-[#F7F1E5]/40 hover:text-[#F29A7C] hover:bg-white/5 shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {(selectedSlotId === 'garment' || selectedSlotId === 'bottom') && (
              <div className="pt-2 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#F7F1E5]/55">
                  <span>Waist Seam Order</span>
                  <span className="font-mono text-[10px] text-[#7DD4C8]">
                    {wardrobe.tucked ? 'L07a over L07b' : 'L07b over L07a'}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Upper and lower body tuck state"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0E1617] border border-white/[0.06]"
                >
                  <button
                    type="button"
                    onClick={() => onUpdateWardrobe({ tucked: false })}
                    className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      !wardrobe.tucked
                        ? 'bg-[#1D2E30] text-[#F7F1E5]'
                        : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                    }`}
                  >
                    Untucked
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateWardrobe({ tucked: true })}
                    className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      wardrobe.tucked
                        ? 'bg-[#52B3A6]/22 text-[#F7F1E5] border border-[#52B3A6]/50'
                        : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                    }`}
                  >
                    Tucked In
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 5. STYLE PICKER (with quick search for expanded 16–28 silhouette libraries) */}
          {filteredStyles && slotMeta.styles && slotMeta.styleKey && (
            <div className="space-y-2 pt-3 border-t border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#F7F1E5]/55">
                  {selectedSlotId === 'bodyArchetype'
                    ? `Archetypes · ${slotMeta.styles.length} builds`
                    : `Style · ${slotMeta.styles.length - 1} designs`}
                </span>
                {styleSearch && (
                  <button
                    type="button"
                    onClick={() => setStyleSearch('')}
                    className="text-[10.5px] text-[#7DD4C8] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              {selectedSlotId === 'bodyArchetype' && (
                <p className="text-[11px] text-[#F7F1E5]/50 leading-relaxed">
                  {BODY_ARCHETYPE_BY_ID[wardrobe.bodyArchetype ?? 'classic_bean']?.desc}
                </p>
              )}

              {slotMeta.styles.length > 10 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#F7F1E5]/35 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Filter slot styles"
                    value={styleSearch}
                    onChange={(e) => setStyleSearch(e.target.value)}
                    placeholder="Filter designs..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0E1617] border border-white/[0.08] text-xs text-[#F7F1E5] placeholder:text-[#F7F1E5]/35"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto studio-scroll pr-0.5">
                {filteredStyles.map((opt) => {
                  const isChosen = slotMeta.styleValue === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={
                        selectedSlotId === 'bodyArchetype'
                          ? BODY_ARCHETYPE_BY_ID[opt.id as BodyArchetypeId]?.desc
                          : undefined
                      }
                      onClick={() => {
                        if (selectedSlotId === 'bodyArchetype') {
                          onSelectBodyArchetype(opt.id as BodyArchetypeId);
                          return;
                        }
                        const patch: Partial<CapsuleWardrobeConfig> = {
                          [slotMeta.styleKey!]: opt.id,
                        };
                        if (opt.defaultColorHex && slotMeta.colorKey && opt.id !== 'none') {
                          (patch as Record<string, unknown>)[slotMeta.colorKey] = opt.defaultColorHex;
                        }
                        if (opt.defaultAccentHex && slotMeta.accentColorKey && opt.id !== 'none') {
                          (patch as Record<string, unknown>)[slotMeta.accentColorKey] = opt.defaultAccentHex;
                        }
                        if (opt.defaultPattern && slotMeta.patternKey && opt.id !== 'none') {
                          (patch as Record<string, unknown>)[slotMeta.patternKey] = opt.defaultPattern;
                        }
                        onUpdateWardrobe(patch);
                      }}
                      className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-xs text-left transition-colors border ${
                        isChosen
                          ? 'bg-[#52B3A6]/20 border-[#52B3A6] text-[#F7F1E5] font-semibold'
                          : 'bg-[#0E1617]/75 border-white/[0.07] text-[#F7F1E5]/75 hover:bg-[#192627] hover:text-[#F7F1E5]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isChosen && <Check className="w-3.5 h-3.5 text-[#7DD4C8] shrink-0" />}
                    </button>
                  );
                })}
                {filteredStyles.length === 0 && (
                  <p className="col-span-2 py-3 text-center text-xs text-[#F7F1E5]/45">
                    No designs match “{styleSearch}”
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 5B. HANDCRAFTED VECTOR DESIGNS (Live-synced from Asset Maker) */}
          {paintableSlotId && (
            <div
              className="space-y-2 pt-3 border-t border-white/[0.07]"
              data-testid="wardrobe-painted-designs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#F7F1E5]/70">
                  Handcrafted Designs · {slotPaintedPieces.length}
                </span>
                {onOpenInPainter && (
                  <button
                    type="button"
                    data-testid="paint-this-piece-btn"
                    onClick={() =>
                      onOpenInPainter({
                        slotId: paintableSlotId,
                        baseStyleId:
                          slotMeta.styleValue && slotMeta.styleValue !== 'none'
                            ? slotMeta.styleValue
                            : undefined,
                        pieceId: activePaintedPieceId,
                        baseTintHex: slotMeta.swatchHex,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D4603A]/55 bg-[#D4603A]/15 hover:bg-[#D4603A]/25 text-[11px] font-semibold text-[#F7C6A3] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Paintbrush className="w-3 h-3 shrink-0" />
                    <span>{activePaintedPieceId ? 'Edit in Painter' : 'Paint This Piece'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {activePaintedPieceId && (
                  <button
                    type="button"
                    onClick={() => clearPaintedForSlot(paintableSlotId)}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-[#0E1617]/70 hover:bg-[#192627] text-xs text-[#F7F1E5]/75 hover:text-[#F7F1E5] transition-colors cursor-pointer"
                  >
                    <span>Standard Vector (Clear Painted Overlay)</span>
                    <X className="w-3.5 h-3.5 text-[#F7F1E5]/45 shrink-0" />
                  </button>
                )}

                {slotPaintedPieces.length > 0 ? (
                  <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto studio-scroll pr-0.5">
                    {slotPaintedPieces.map((piece) => {
                      const isEquipped = activePaintedPieceId === piece.id;
                      return (
                        <button
                          key={piece.id}
                          type="button"
                          onClick={() =>
                            onUpdateWardrobe(buildEquipPaintedPiecePatch(wardrobe, piece))
                          }
                          title={`${piece.name} · ${piece.resolution}×${piece.resolution} ${piece.vectorize.mode}`}
                          className={`flex flex-col items-start gap-1 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer min-w-0 ${
                            isEquipped
                              ? 'bg-[#D4603A]/18 border-[#D4603A]/75 text-[#F7F1E5]'
                              : 'bg-[#0E1617]/75 border-white/[0.07] text-[#F7F1E5]/80 hover:bg-[#192627] hover:border-white/15'
                          }`}
                        >
                          <span className="w-full flex items-center justify-between gap-1.5 min-w-0">
                            <span className="text-xs font-medium truncate">{piece.name}</span>
                            {isEquipped && <Check className="w-3 h-3 text-[#F7C6A3] shrink-0" />}
                          </span>
                          <span className="w-full flex items-center justify-between gap-1.5 text-[10px] text-[#F7F1E5]/45 font-mono tabular-nums">
                            <span className="flex items-center gap-0.5">
                              {piece.palette.slice(1, 5).map((hex, i) => (
                                <span
                                  key={`${piece.id}-sw-${i}`}
                                  className="w-2 h-2 rounded-[2px] border border-black/40"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>
                              {piece.vectorize.mode === 'smooth' ? 'Smooth' : 'Crisp'} ·{' '}
                              {piece.resolution}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#F7F1E5]/45">
                    No saved painted designs for this slot yet. Use Paint This Piece to craft one.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 6. ROAST & GLOW PRIMARY / ACCENT DYE CHANNELS */}
          {activeColorHex && activeDyeKey && (
            <div className="space-y-3.5 pt-3 border-t border-white/[0.07]">
              {slotMeta.accentColorKey && (
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0E1617] border border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setDyeChannel('primary')}
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      dyeChannel === 'primary'
                        ? 'bg-[#1D2E30] text-[#F7F1E5]'
                        : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                    }`}
                  >
                    Primary Dye
                  </button>
                  <button
                    type="button"
                    onClick={() => setDyeChannel('accent')}
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      dyeChannel === 'accent'
                        ? 'bg-[#1D2E30] text-[#F7F1E5]'
                        : 'text-[#F7F1E5]/55 hover:text-[#F7F1E5]'
                    }`}
                  >
                    Accent Dye
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#F7F1E5]/65 truncate">
                    {matchedSwatch ? matchedSwatch.name : activePalette.label}
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#F7F1E5]/70 cursor-pointer hover:text-[#F7F1E5] shrink-0">
                    <span>{activeColorHex.toUpperCase()}</span>
                    <input
                      type="color"
                      aria-label={`Custom ${dyeChannel} dye color`}
                      value={activeColorHex}
                      onChange={(e) =>
                        onUpdateWardrobe({
                          [activeDyeKey]: e.target.value,
                        } as Partial<CapsuleWardrobeConfig>)
                      }
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Curated Swatch Collections */}
                <div
                  role="tablist"
                  aria-label="Artist swatch collections"
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0E1617] border border-white/[0.06]"
                >
                  {ARTIST_COLOR_PALETTES.map((pal) => {
                    const isPalActive = pal.id === activePalette.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        role="tab"
                        aria-selected={isPalActive}
                        title={`${pal.label} — ${pal.desc}`}
                        onClick={() => setActivePaletteId(pal.id)}
                        className={`py-1 px-1 rounded text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                          isPalActive
                            ? 'bg-[#1D2E30] text-[#F7F1E5]'
                            : 'text-[#F7F1E5]/50 hover:text-[#F7F1E5]'
                        }`}
                      >
                        {pal.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* 8 Roast & Glow Swatches */}
                <div className="grid grid-cols-4 gap-1.5">
                  {activePalette.swatches.map((swatch) => {
                    const isSelected = activeColorHex.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={`${activePalette.id}-${swatch.hex}-${swatch.name}`}
                        type="button"
                        aria-label={`Color ${swatch.name}`}
                        title={swatch.code ? `${swatch.name} (${swatch.hex})` : swatch.name}
                        onClick={() =>
                          onUpdateWardrobe({
                            [activeDyeKey]: swatch.hex,
                          } as Partial<CapsuleWardrobeConfig>)
                        }
                        className={`h-7 rounded-md border transition-transform ${
                          isSelected
                            ? 'border-[#F7F1E5] scale-105 ring-2 ring-[#52B3A6]'
                            : 'border-white/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {activePattern && slotMeta.patternKey && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-[#F7F1E5]/55">Fabric Texture</div>
                  <div className="grid grid-cols-5 gap-1">
                    {VECTOR_PATTERNS.map((pat) => {
                      const active = activePattern === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          title={`${pat.label} — ${pat.desc}`}
                          onClick={() =>
                            onUpdateWardrobe({
                              [slotMeta.patternKey!]: pat.id,
                            } as Partial<CapsuleWardrobeConfig>)
                          }
                          className={`py-1.5 px-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#1D2E30] border-[#52B3A6]/70 text-[#F7F1E5]'
                              : 'bg-[#0E1617]/75 border-white/[0.06] text-[#F7F1E5]/60 hover:text-[#F7F1E5]'
                          }`}
                        >
                          {pat.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
});
