import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Package,
  Paintbrush,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  isStudioAudioMuted,
  playStudioSfx,
  setStudioAudioMuted,
  unlockStudioAudio,
} from './stage/studioAudio';
import type { StudioRouteId, StudioWorkbenchId } from './types';

interface StudioTopBarProps {
  activeWorkbench: StudioWorkbenchId;
  onNavigate: (route: StudioRouteId) => void;
  onPrefetchWorkbench?: (id: StudioWorkbenchId) => void;
}

const WORKBENCH_NAV_ITEMS: readonly {
  id: StudioWorkbenchId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'ASSET_MAKER', label: 'Asset Maker', shortLabel: 'Assets', icon: Paintbrush },
  { id: 'PUPPET', label: 'Cast Stage', shortLabel: 'Cast', icon: UserRound },
  { id: 'ROOMS', label: 'Room Architect', shortLabel: 'Rooms', icon: Building2 },
  { id: 'PROPS', label: 'Object Gallery', shortLabel: 'Objects', icon: Package },
];

/**
 * Compact persistent navigation bar hosted at the top of every workbench.
 * Strictly domain-agnostic so `src/shell/` remains isolated from domain engines.
 */
export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  activeWorkbench,
  onNavigate,
  onPrefetchWorkbench,
}) => {
  const [muted, setMuted] = useState<boolean>(() => isStudioAudioMuted());

  const handleToggleAudio = () => {
    unlockStudioAudio();
    const next = !muted;
    setStudioAudioMuted(next);
    setMuted(next);
    if (!next) {
      playStudioSfx('switch_mode', 0.85);
    }
  };

  const handleSelect = (route: StudioRouteId) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.8);
    onNavigate(route);
  };

  return (
    <header
      className="h-12 shrink-0 bg-[#0B1415] border-b border-[#1D2E2D] px-3 sm:px-4 flex items-center justify-between gap-2 select-none z-40"
      data-testid="studio-top-bar"
    >
      {/* Left: Brand + Back to Hub */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => handleSelect('HUB')}
          className="text-left group focus:outline-none cursor-pointer"
          title="Return to Studio Hub"
        >
          <span className="text-[14px] font-bold tracking-tight text-[#F7F1E5] group-hover:text-[#F6B48C] transition-colors whitespace-nowrap">
            Hearth &amp; Roast
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelect('HUB')}
          data-testid="nav-back-hub"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#243937] bg-[#101C1D] hover:bg-[#172829] hover:border-[#3A5A56] text-[11px] font-semibold text-[#A6BDBC] hover:text-[#F7F1E5] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3 h-3 shrink-0" />
          <span className="hidden sm:inline">Back to Hub</span>
          <span className="sm:hidden">Hub</span>
        </button>
      </div>

      {/* Center: Subsystem Navigation */}
      <nav
        aria-label="Studio Workbenches"
        className="flex items-center gap-1 bg-[#0E1819] border border-[#1E302F] rounded-lg p-0.5"
      >
        {WORKBENCH_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeWorkbench === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              onPointerEnter={() => onPrefetchWorkbench?.(item.id)}
              onFocus={() => onPrefetchWorkbench?.(item.id)}
              data-testid={`nav-workbench-${item.id.toLowerCase()}`}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#D4603A]/18 text-[#F7C6A3] border border-[#D4603A]/65 shadow-[inset_0_1px_0_rgba(255,220,190,0.14)]'
                  : 'text-[#8FA8A7] hover:text-[#E7EFEA] border border-transparent hover:bg-[#152425]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{item.label}</span>
              <span className="md:hidden">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Studio Audio Mute */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleToggleAudio}
          data-testid="studio-audio-toggle"
          title={muted ? 'Unmute studio foley audio' : 'Mute studio foley audio'}
          aria-label={muted ? 'Unmute studio audio' : 'Mute studio audio'}
          className={`w-8 h-8 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? 'bg-[#101A1B] border-[#213332] text-[#6E8685] hover:text-[#C8D8D6]'
              : 'bg-[#132223] border-[#2B4341] text-[#D8B28E] hover:border-[#D4603A]/60 hover:text-[#F7F1E5]'
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
