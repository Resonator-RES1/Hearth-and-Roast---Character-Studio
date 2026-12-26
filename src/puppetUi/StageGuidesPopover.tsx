import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  SlidersHorizontal,
} from 'lucide-react';
import { LAYER_MANIFEST } from '../puppetEngine/constants';
import type { IsoStageOverlays } from '../puppetEngine/isoWorldGrid';
import type { ActiveViewFilter, CapsuleLayerId } from '../puppetEngine/types';

const VIEW_OPTIONS: { id: ActiveViewFilter; label: string }[] = [
  { id: 'ALL', label: 'All 4' },
  { id: 'SE', label: 'SE' },
  { id: 'SW', label: 'SW' },
  { id: 'NW', label: 'NW' },
  { id: 'NE', label: 'NE' },
];

export interface StageGuidesPopoverProps {
  activeView: ActiveViewFilter;
  onSelectView: (view: ActiveViewFilter) => void;
  isoOverlays: IsoStageOverlays;
  onToggleIsoOverlay: (key: keyof IsoStageOverlays) => void;
  linkedCamera: boolean;
  onToggleLinkedCamera: () => void;
  showRig: boolean;
  onToggleRig: () => void;
  showGhosts: boolean;
  onToggleGhosts: () => void;
  useStickerFilter: boolean;
  onToggleSticker: () => void;
  hiddenLayers: Set<CapsuleLayerId>;
  onToggleLayerHidden: (id: CapsuleLayerId) => void;
  onResetLayers: () => void;
}

/**
 * Compact stage header popover consolidating isometric viewport guides, rig
 * overlays, paper cutout toggle, and L01-L16 layer visibility eye-toggles.
 * Replaces the full-width Test and Layers tabs.
 */
export const StageGuidesPopover: React.FC<StageGuidesPopoverProps> = ({
  activeView,
  onSelectView,
  isoOverlays,
  onToggleIsoOverlay,
  linkedCamera,
  onToggleLinkedCamera,
  showRig,
  onToggleRig,
  showGhosts,
  onToggleGhosts,
  useStickerFilter,
  onToggleSticker,
  hiddenLayers,
  onToggleLayerHidden,
  onResetLayers,
}) => {
  const [open, setOpen] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const hiddenCount = hiddenLayers.size;

  const guideItems: {
    id: string;
    label: string;
    active: boolean;
    onToggle: () => void;
  }[] = [
    {
      id: 'grid',
      label: 'Isometric Grid',
      active: isoOverlays.isometricGrid,
      onToggle: () => onToggleIsoOverlay('isometricGrid'),
    },
    {
      id: 'footprint',
      label: 'Tile Footprint',
      active: isoOverlays.tileFootprint,
      onToggle: () => onToggleIsoOverlay('tileFootprint'),
    },
    {
      id: 'ruler',
      label: 'Height Ruler',
      active: isoOverlays.heightRuler,
      onToggle: () => onToggleIsoOverlay('heightRuler'),
    },
    {
      id: 'counter',
      label: 'Counter Reference',
      active: isoOverlays.ghostWorkstation,
      onToggle: () => onToggleIsoOverlay('ghostWorkstation'),
    },
    {
      id: 'root',
      label: 'Master Root Ring',
      active: isoOverlays.masterRootRing,
      onToggle: () => onToggleIsoOverlay('masterRootRing'),
    },
    {
      id: 'camera',
      label: 'Linked Camera',
      active: linkedCamera,
      onToggle: onToggleLinkedCamera,
    },
    {
      id: 'rig',
      label: 'Skeleton & Bones',
      active: showRig,
      onToggle: onToggleRig,
    },
    {
      id: 'ghosts',
      label: 'Motion Ghost',
      active: showGhosts,
      onToggle: onToggleGhosts,
    },
    {
      id: 'cutout',
      label: 'Paper Cutout',
      active: useStickerFilter,
      onToggle: onToggleSticker,
    },
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="puppet-guides-toggle"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
          open
            ? 'bg-[#1A2D2E] border-[#52B3A6]/65 text-[#F7F1E5]'
            : 'bg-[#10191A] border-white/[0.1] text-[#F7F1E5]/75 hover:text-[#F7F1E5] hover:border-white/20'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#7DD4C8]" />
        <span>Guides</span>
        {hiddenCount > 0 && (
          <span className="text-[10px] font-mono tabular-nums text-[#E8A586]">
            · {hiddenCount} off
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Stage Guides & Layer Visibility"
          data-testid="puppet-guides-popover"
          className="absolute right-0 top-[calc(100%+6px)] z-40 w-[280px] rounded-xl bg-[#0D1718] border border-[#243B3A] shadow-[0_18px_48px_rgba(0,0,0,0.65)] overflow-hidden"
        >
          {/* Camera Quadrant Filter */}
          <div className="p-3 border-b border-[#1D302F] space-y-2">
            <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
              <span>Stage Angle</span>
              <span className="font-mono text-[#678280]">{activeView}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {VIEW_OPTIONS.map((opt) => {
                const active = activeView === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectView(opt.id)}
                    className={`py-1 rounded text-[10.5px] font-mono font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D4603A] text-[#FFF8F0]'
                        : 'bg-[#091212] border border-[#1E3130] text-[#8FA8A7] hover:text-[#F7F1E5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Overlays */}
          <div className="p-3 border-b border-[#1D302F] space-y-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7] mb-1">
              Stage Guides
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {guideItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.active}
                  onClick={item.onToggle}
                  className={`px-2 py-1.5 rounded-md border text-[11px] font-medium text-left truncate transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-[#52B3A6]/18 border-[#52B3A6]/65 text-[#D8F5F0]'
                      : 'bg-[#091212] border-[#1E3130] text-[#7D9896] hover:text-[#EAE4D6]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Layer Visibility (L01-L16) */}
          <div>
            <button
              type="button"
              onClick={() => setShowLayers((v) => !v)}
              aria-expanded={showLayers}
              className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-[#132223] transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-semibold text-[#D6E1DF]">
                Layer Visibility (L01–L16)
              </span>
              <div className="flex items-center gap-2">
                {hiddenCount > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-[#E8A586]">
                    {hiddenCount} hidden
                  </span>
                )}
                {showLayers ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#789391]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#789391]" />
                )}
              </div>
            </button>

            {showLayers && (
              <div className="px-3 pb-3 pt-1 border-t border-[#1D302F] space-y-1.5">
                {hiddenCount > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onResetLayers}
                      className="text-[10.5px] font-medium text-[#7DD4C8] hover:underline cursor-pointer"
                    >
                      Show all layers
                    </button>
                  </div>
                )}
                <div className="max-h-[210px] overflow-y-auto studio-scroll space-y-0.5 pr-0.5">
                  {LAYER_MANIFEST.map((layer) => {
                    const isHidden = hiddenLayers.has(layer.id);
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => onToggleLayerHidden(layer.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                          isHidden
                            ? 'text-[#678280] bg-[#081010] line-through'
                            : 'text-[#DCE6E4] hover:bg-[#142324]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] text-[#7D9896] shrink-0">
                            {layer.id}
                          </span>
                          <span className="truncate">{layer.label}</span>
                        </span>
                        {isHidden ? (
                          <EyeOff className="w-3.5 h-3.5 text-[#678280] shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-[#7DD4C8] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
