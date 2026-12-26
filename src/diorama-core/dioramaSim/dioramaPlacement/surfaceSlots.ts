/**
 * Hearth & Roast — Surface Slot Parenting & Resolution (Pure Simulation)
 *
 * Manages `SURFACE_SLOT` mounts on both functional `SmartProp` counters/tables
 * and decorative host props (e.g. woven rugs, bean nests, floating oak shelves).
 */

import type { SmartProp } from '../dioramaSimTypes';
import { DECOR_PROP_CATALOG } from './decorPropCatalog';
import {
  DecorPropId,
  PlacedDecorProp,
  SMART_PROP_SURFACE_SLOTS,
  SurfaceSlotDefinition,
} from './propTypes';
import { getSmartPropFootprint } from './smartPropCatalog';

export interface ResolvedSurfaceSlot {
  parentInstanceId: string;
  parentKind: 'smart_prop' | 'decor_prop';
  slotId: string;
  worldX: number;
  worldY: number;
  elevationZ: number;
  acceptedTags?: readonly string[];
  occupiedByInstanceId: string | null;
}

function rotateLocalOffset(
  lx: number,
  ly: number,
  rotation: 0 | 90 | 180 | 270
): { dx: number; dy: number } {
  switch (rotation) {
    case 90:
      return { dx: -ly, dy: lx };
    case 180:
      return { dx: -lx, dy: -ly };
    case 270:
      return { dx: ly, dy: -lx };
    case 0:
    default:
      return { dx: lx, dy: ly };
  }
}

/**
 * Enumerates every available and occupied `SURFACE_SLOT` across both functional
 * `SmartProp`s and decorative host props (`PlacedDecorProp`).
 */
export function collectAllSurfaceSlots(
  smartProps: readonly SmartProp[],
  decorProps: readonly PlacedDecorProp[]
): ResolvedSurfaceSlot[] {
  const occupiedLookup = new Map<string, string>();
  for (const dp of decorProps) {
    if (dp.mountDomain === 'SURFACE_SLOT' && dp.surfaceAnchor) {
      const k = `${dp.surfaceAnchor.parentKind}:${dp.surfaceAnchor.parentInstanceId}:${dp.surfaceAnchor.slotId}`;
      occupiedLookup.set(k, dp.instanceId);
    }
  }

  const slots: ResolvedSurfaceSlot[] = [];

  for (const sp of smartProps) {
    const defs = SMART_PROP_SURFACE_SLOTS[sp.archetypeId];
    if (!defs || defs.length === 0) continue;
    const fp = getSmartPropFootprint(sp.archetypeId, sp.rotation);
    const rot = ((((sp.rotation % 4) + 4) % 4) * 90) as 0 | 90 | 180 | 270;
    for (const def of defs) {
      const { dx, dy } = rotateLocalOffset(def.localX, def.localY, rot);
      const k = `smart_prop:${sp.id}:${def.slotId}`;
      slots.push({
        parentInstanceId: sp.id,
        parentKind: 'smart_prop',
        slotId: def.slotId,
        worldX: sp.tile.x + fp.width * 0.5 + dx,
        worldY: sp.tile.y + fp.height * 0.5 + dy,
        elevationZ: def.elevationZ,
        acceptedTags: def.acceptedTags,
        occupiedByInstanceId: occupiedLookup.get(k) ?? null,
      });
    }
  }

  for (const dp of decorProps) {
    const entry = DECOR_PROP_CATALOG[dp.catalogId];
    const defs: readonly SurfaceSlotDefinition[] | undefined = entry.surfaceSlots;
    if (!defs || defs.length === 0) continue;

    // Wall-mounted shelves compute world position relative to their wall anchor
    const baseZ =
      dp.mountDomain === 'WALL_CELL' && dp.wallAnchor
        ? dp.wallAnchor.v * 0.5 + 0.14
        : 0;

    const swapped = dp.rotation === 90 || dp.rotation === 270;
    const fpW = swapped ? entry.footprint.height : entry.footprint.width;
    const fpH = swapped ? entry.footprint.width : entry.footprint.height;
    let cx = dp.tileX + fpW * 0.5;
    let cy = dp.tileY + fpH * 0.5;

    if (dp.mountDomain === 'WALL_CELL' && dp.wallAnchor) {
      const { edge, u } = dp.wallAnchor;
      const spanHalfT = (entry.wallSizeCells?.cols ?? 1) * 0.25;
      const faceDist = 0.225 + (entry.wallOffsetT ?? 0.08);
      if (edge.axis === 'N') {
        const ny = edge.side === 'A' ? 1 : -1;
        cx = edge.x + u * 0.5 + spanHalfT;
        cy = edge.y + ny * faceDist;
      } else {
        const nx = edge.side === 'A' ? 1 : -1;
        cx = edge.x + nx * faceDist;
        cy = edge.y + u * 0.5 + spanHalfT;
      }
    }

    for (const def of defs) {
      const { dx, dy } = rotateLocalOffset(def.localX, def.localY, dp.rotation);
      const k = `decor_prop:${dp.instanceId}:${def.slotId}`;
      slots.push({
        parentInstanceId: dp.instanceId,
        parentKind: 'decor_prop',
        slotId: def.slotId,
        worldX: cx + dx,
        worldY: cy + dy,
        elevationZ: baseZ + def.elevationZ,
        acceptedTags: def.acceptedTags,
        occupiedByInstanceId: occupiedLookup.get(k) ?? null,
      });
    }
  }

  return slots;
}

/** Checks if a `SURFACE_SLOT` catalog item is compatible with a specific slot */
export function isSurfacePropCompatibleWithSlot(
  catalogId: DecorPropId,
  slot: ResolvedSurfaceSlot,
  ignoreInstanceId?: string
): boolean {
  const entry = DECOR_PROP_CATALOG[catalogId];
  if (entry.mountDomain !== 'SURFACE_SLOT') return false;
  if (
    slot.occupiedByInstanceId !== null &&
    slot.occupiedByInstanceId !== ignoreInstanceId
  ) {
    return false;
  }
  if (!slot.acceptedTags || slot.acceptedTags.length === 0) return true;
  if (!entry.surfaceTag) return true;
  return slot.acceptedTags.includes(entry.surfaceTag);
}

/** Finds the closest compatible unoccupied surface slot to a world `(wx, wy)` point */
export function findNearestCompatibleSurfaceSlot(
  catalogId: DecorPropId,
  wx: number,
  wy: number,
  slots: readonly ResolvedSurfaceSlot[],
  maxDistTiles = 1.1,
  ignoreInstanceId?: string
): ResolvedSurfaceSlot | null {
  let best: ResolvedSurfaceSlot | null = null;
  let bestDistSq = maxDistTiles * maxDistTiles;

  for (const slot of slots) {
    if (!isSurfacePropCompatibleWithSlot(catalogId, slot, ignoreInstanceId)) continue;
    const dx = slot.worldX - wx;
    const dy = slot.worldY - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestDistSq) {
      bestDistSq = d2;
      best = slot;
    }
  }

  return best;
}
