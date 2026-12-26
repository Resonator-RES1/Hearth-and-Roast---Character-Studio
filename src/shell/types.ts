/**
 * Shared Studio Shell primitives & contracts.
 *
 * Domain-agnostic so workbenches (Puppet Studio, Rooms/Buildings, Props, Asset Maker)
 * share the exact same orientation, clamping, and workbench routing types.
 */

export type StudioWorkbenchId = 'PUPPET' | 'ROOMS' | 'PROPS' | 'ASSET_MAKER';

export type StudioRouteId = 'HUB' | StudioWorkbenchId;

export type Direction4 = 'NE' | 'NW' | 'SE' | 'SW';

export interface StudioHubStatItem {
  id: string;
  label: string;
  value: number;
  detail: string;
  targetWorkbench: StudioWorkbenchId;
}

export interface StudioHubRecentItem {
  id: string;
  kind: 'painted_piece' | 'painted_set' | 'custom_character';
  title: string;
  subtitle: string;
  swatches: string[];
  updatedAt?: number;
  targetWorkbench: StudioWorkbenchId;
  payload: {
    slotId?: string;
    pieceId?: string;
    setId?: string;
    presetId?: string;
  };
}

export interface StudioHubSummary {
  lastWorkbench: StudioWorkbenchId;
  stats: StudioHubStatItem[];
  recentItems: StudioHubRecentItem[];
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
