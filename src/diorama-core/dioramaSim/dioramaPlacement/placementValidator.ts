/**
 * Hearth & Roast — Unified Prop Placement Validator & Room-Mutation Reconciler (Pure Sim)
 *
 * Validates placement across all 5 mount domains (`FLOOR_CELL`, `FLOOR_DECAL`,
 * `WALL_CELL`, `SURFACE_SLOT`, `BEAM_OR_RIB`) and reconciles placed décor props
 * whenever Pass A freeform room zones merge, split, or erase:
 * - Props on surviving canonical wall edges stay cleanly anchored.
 * - Props on dissolved seams, newly punched openings, or erased floors auto-stash
 *   with an explicit `stashReason` for free re-placement from the Stash drawer.
 */

import type { SmartProp } from '../dioramaSimTypes';
import {
  OwnedLandRect,
  RoomArchetype,
  RoomZone,
  isTileInOwnedLand,
  tileKey,
} from '../dioramaRooms/roomZone';
import { DECOR_PROP_CATALOG } from './decorPropCatalog';
import {
  CanonicalWallSegmentDescriptor,
  DecorPlacementValidationResult,
  DecorPropId,
  PlacedDecorProp,
  PropStashReason,
  StashedDecorProp,
  WallSubGridAnchor,
  canonicalEdgeKey,
} from './propTypes';
import {
  collectAllSurfaceSlots,
  isSurfacePropCompatibleWithSlot,
} from './surfaceSlots';
import { getSmartPropOccupiedTiles } from './smartPropCatalog';
import { buildWallOccupancyGrid, WallOccupancyGrid } from './wallOccupancy';

export interface PropValidationWorldContext {
  rooms: readonly RoomZone[];
  ownedLand?: readonly OwnedLandRect[];
  wallSegments: readonly CanonicalWallSegmentDescriptor[];
  smartProps: readonly SmartProp[];
  decorProps: readonly PlacedDecorProp[];
  /** Optional pre-built occupancy grid to avoid rebuilding during rapid hover moves */
  wallGrid?: WallOccupancyGrid;
}

export function buildRoomTileLookup(
  rooms: readonly RoomZone[]
): Map<string, { roomId: string; archetype: RoomArchetype }> {
  const map = new Map<string, { roomId: string; archetype: RoomArchetype }>();
  for (const r of rooms) {
    for (const t of r.tiles) {
      map.set(tileKey(t.x, t.y), { roomId: r.id, archetype: r.archetype });
    }
  }
  return map;
}

/**
 * Derive canonical architectural wall segments directly from `RoomZone[]` for pure-sim
 * validation and reconciliation tests (zero renderer dependencies).
 *
 * Matches Pass A's seam transition matrix:
 * - Same archetype -> dissolved seam (no wall)
 * - Interior <-> Unbuilt -> solid exterior wall (supports interior wall props)
 * - Pantry <-> Brew Hall/Lounge -> solid plaster divider (supports wall props on both sides)
 * - Brew Hall <-> Lounge -> open timber beam (no full solid wall)
 * - Any <-> Glasshouse -> wrought-iron glazing frame (no solid plaster wall)
 * - Patio <-> Unbuilt -> low stone railing (no full solid wall)
 */
export function deriveCanonicalWallSegmentsFromRooms(
  rooms: readonly RoomZone[],
  openingsByEdge?: ReadonlyMap<string, CanonicalWallSegmentDescriptor['openings']>
): CanonicalWallSegmentDescriptor[] {
  const tileLookup = buildRoomTileLookup(rooms);
  const out: CanonicalWallSegmentDescriptor[] = [];
  const emitted = new Set<string>();

  const isSolidPlasterPair = (
    a: RoomArchetype | null,
    b: RoomArchetype | null
  ): boolean => {
    if (a === b) return false;
    if (a === 'patio' && b === null) return false;
    if (b === 'patio' && a === null) return false;
    if (a === 'glasshouse' || b === 'glasshouse') return false;
    // Exterior plaster perimeter for Pantry / Brew Hall / Lounge
    if (a === null || b === null) {
      const present = a ?? b;
      return present === 'pantry' || present === 'brew_hall' || present === 'lounge';
    }
    // Pantry <-> Brew Hall / Lounge solid divider
    if (a === 'pantry' || b === 'pantry') {
      return a !== 'patio' && b !== 'patio';
    }
    // Primary Interior <-> Patio entry wall
    if (
      (a === 'brew_hall' && b === 'patio') ||
      (b === 'brew_hall' && a === 'patio')
    ) {
      return true;
    }
    return false;
  };

  for (const room of rooms) {
    for (const t of room.tiles) {
      // Check all 4 edges around tile (t.x, t.y)
      const checks: Array<{
        edge: { x: number; y: number; axis: 'N' | 'W'; side: 'A' | 'B' };
        neighbor: RoomArchetype | null;
      }> = [
        // North edge of (x, y) — side 'A' faces South into (x, y)
        {
          edge: { x: t.x, y: t.y, axis: 'N', side: 'A' },
          neighbor: tileLookup.get(tileKey(t.x, t.y - 1))?.archetype ?? null,
        },
        // South edge of (x, y) is North edge of (x, y+1) — side 'B' faces North into (x, y)
        {
          edge: { x: t.x, y: t.y + 1, axis: 'N', side: 'B' },
          neighbor: tileLookup.get(tileKey(t.x, t.y + 1))?.archetype ?? null,
        },
        // West edge of (x, y) — side 'A' faces East into (x, y)
        {
          edge: { x: t.x, y: t.y, axis: 'W', side: 'A' },
          neighbor: tileLookup.get(tileKey(t.x - 1, t.y))?.archetype ?? null,
        },
        // East edge of (x, y) is West edge of (x+1, y) — side 'B' faces West into (x, y)
        {
          edge: { x: t.x + 1, y: t.y, axis: 'W', side: 'B' },
          neighbor: tileLookup.get(tileKey(t.x + 1, t.y))?.archetype ?? null,
        },
      ];

      for (const chk of checks) {
        if (!isSolidPlasterPair(room.archetype, chk.neighbor)) continue;
        const key = canonicalEdgeKey(chk.edge);
        if (emitted.has(key)) continue;
        emitted.add(key);
        out.push({
          edge: chk.edge,
          supportsWallProps: room.archetype !== 'patio',
          openings: openingsByEdge?.get(key) ?? [],
          facingRoomArchetype: room.archetype,
        });
      }
    }
  }

  return out;
}

/**
 * Validate placement of any décor prop across all 5 mount domains.
 */
export function validateDecorPropPlacement(
  candidate: {
    catalogId: DecorPropId;
    tileX: number;
    tileY: number;
    rotation?: 0 | 90 | 180 | 270;
    wallAnchor?: WallSubGridAnchor;
    surfaceAnchor?: PlacedDecorProp['surfaceAnchor'];
    ignoreInstanceId?: string;
  },
  ctx: PropValidationWorldContext
): DecorPlacementValidationResult {
  const entry = DECOR_PROP_CATALOG[candidate.catalogId];
  const tileLookup = buildRoomTileLookup(ctx.rooms);

  // ── WALL_CELL ────────────────────────────────────────────────────────────────
  if (entry.mountDomain === 'WALL_CELL') {
    if (!candidate.wallAnchor) {
      return {
        valid: false,
        reason: 'NO_WALL_SURFACE',
        tooltip: 'Aim at an interior plaster wall to snap to the 0.5T grid',
      };
    }
    const wallGrid =
      ctx.wallGrid ?? buildWallOccupancyGrid(ctx.wallSegments, ctx.decorProps);
    const edgeDesc = wallGrid.getEdgeDescriptor(candidate.wallAnchor.edge);
    if (
      edgeDesc?.facingRoomArchetype &&
      entry.allowedRooms &&
      !entry.allowedRooms.includes(edgeDesc.facingRoomArchetype)
    ) {
      return {
        valid: false,
        reason: 'ROOM_ARCHETYPE_DISALLOWED',
        tooltip: `${entry.shortLabel} cannot be mounted in this room`,
      };
    }
    return wallGrid.canPlaceWallProp(
      candidate.catalogId,
      candidate.wallAnchor,
      candidate.ignoreInstanceId
    );
  }

  // ── SURFACE_SLOT ─────────────────────────────────────────────────────────────
  if (entry.mountDomain === 'SURFACE_SLOT') {
    if (!candidate.surfaceAnchor) {
      return {
        valid: false,
        reason: 'SURFACE_SLOT_UNAVAILABLE',
        tooltip: `Requires a counter, table, shelf, or rug surface slot`,
      };
    }
    const slots = collectAllSurfaceSlots(ctx.smartProps, ctx.decorProps);
    const target = slots.find(
      (s) =>
        s.parentInstanceId === candidate.surfaceAnchor!.parentInstanceId &&
        s.parentKind === candidate.surfaceAnchor!.parentKind &&
        s.slotId === candidate.surfaceAnchor!.slotId
    );
    if (
      !target ||
      !isSurfacePropCompatibleWithSlot(
        candidate.catalogId,
        target,
        candidate.ignoreInstanceId
      )
    ) {
      return {
        valid: false,
        reason: 'SURFACE_SLOT_UNAVAILABLE',
        tooltip: 'Surface slot is occupied or incompatible',
      };
    }
    return {
      valid: true,
      tooltip: `Place ${entry.shortLabel} on surface`,
    };
  }

  // ── FLOOR_CELL / FLOOR_DECAL / BEAM_OR_RIB ───────────────────────────────────
  const rot = candidate.rotation ?? 0;
  const w = rot === 90 || rot === 270 ? entry.footprint.height : entry.footprint.width;
  const h = rot === 90 || rot === 270 ? entry.footprint.width : entry.footprint.height;

  const occupiedFloorCells = new Set<string>();
  if (entry.mountDomain === 'FLOOR_CELL') {
    for (const sp of ctx.smartProps) {
      for (const t of getSmartPropOccupiedTiles(sp)) {
        occupiedFloorCells.add(tileKey(t.x, t.y));
      }
    }
    for (const dp of ctx.decorProps) {
      if (dp.instanceId === candidate.ignoreInstanceId) continue;
      if (dp.mountDomain !== 'FLOOR_CELL') continue;
      const dEntry = DECOR_PROP_CATALOG[dp.catalogId];
      const dw = dp.rotation === 90 || dp.rotation === 270 ? dEntry.footprint.height : dEntry.footprint.width;
      const dh = dp.rotation === 90 || dp.rotation === 270 ? dEntry.footprint.width : dEntry.footprint.height;
      for (let dy = 0; dy < dh; dy++) {
        for (let dx = 0; dx < dw; dx++) {
          occupiedFloorCells.add(tileKey(dp.tileX + dx, dp.tileY + dy));
        }
      }
    }
  } else if (entry.mountDomain === 'FLOOR_DECAL') {
    for (const dp of ctx.decorProps) {
      if (dp.instanceId === candidate.ignoreInstanceId) continue;
      if (dp.mountDomain !== 'FLOOR_DECAL') continue;
      const dEntry = DECOR_PROP_CATALOG[dp.catalogId];
      const dw = dp.rotation === 90 || dp.rotation === 270 ? dEntry.footprint.height : dEntry.footprint.width;
      const dh = dp.rotation === 90 || dp.rotation === 270 ? dEntry.footprint.width : dEntry.footprint.height;
      for (let dy = 0; dy < dh; dy++) {
        for (let dx = 0; dx < dw; dx++) {
          occupiedFloorCells.add(tileKey(dp.tileX + dx, dp.tileY + dy));
        }
      }
    }
  }

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = Math.round(candidate.tileX + dx);
      const ty = Math.round(candidate.tileY + dy);
      const k = tileKey(tx, ty);

      if (ctx.ownedLand && !isTileInOwnedLand({ x: tx, y: ty }, ctx.ownedLand)) {
        return {
          valid: false,
          reason: 'OUT_OF_BOUNDS',
          tooltip: 'Outside owned café parcel',
        };
      }

      const roomHit = tileLookup.get(k);
      const effectiveRoom: RoomArchetype | 'exterior' = roomHit ? roomHit.archetype : 'exterior';

      if (entry.mountDomain === 'BEAM_OR_RIB' && !roomHit) {
        return {
          valid: false,
          reason: 'BEAM_UNAVAILABLE',
          tooltip: 'Needs a roofed glasshouse rib or timber beam bay',
        };
      }

      if (entry.allowedRooms && !entry.allowedRooms.includes(effectiveRoom)) {
        return {
          valid: false,
          reason: 'ROOM_ARCHETYPE_DISALLOWED',
          tooltip: `${entry.shortLabel} cannot be placed here`,
        };
      }

      if (
        (entry.mountDomain === 'FLOOR_CELL' || entry.mountDomain === 'FLOOR_DECAL') &&
        occupiedFloorCells.has(k)
      ) {
        return {
          valid: false,
          reason: 'FLOOR_OCCUPIED',
          tooltip:
            entry.mountDomain === 'FLOOR_DECAL'
              ? 'Another rug or mat is already here'
              : 'Floor tile is occupied',
        };
      }
    }
  }

  return {
    valid: true,
    tooltip: `Place ${entry.shortLabel}`,
  };
}

export interface RoomMutationPropReconcileResult {
  survivingProps: PlacedDecorProp[];
  stashedProps: StashedDecorProp[];
}

function stashReasonMessage(reason: PropStashReason): string {
  switch (reason) {
    case 'WALL_DISSOLVED':
      return 'Parent wall dissolved during room merge';
    case 'WALL_OPENING_BLOCKED':
      return 'Wall spot replaced by an archway, window, or sconce';
    case 'FLOOR_REMOVED':
      return 'Underlying floor tiles were erased or changed';
    case 'BEAM_REMOVED':
      return 'Overhead beam or conservatory rib removed';
    case 'PARENT_STASHED':
      return 'Host furniture or shelf was stashed';
    case 'ROOM_ARCHETYPE_INVALID':
      return 'Room archetype changed';
    case 'MANUAL_STASH':
    default:
      return 'Moved to stash';
  }
}

/**
 * Reconciles all placed décor props after a Pass A freeform room mutation:
 * - Props on surviving canonical edges remain in place (zero drift across room merges/splits).
 * - Props on dissolved seams, newly blocked openings, erased floors, or removed parents
 *   auto-stash cleanly with an explicit `stashReason`.
 */
export function reconcilePropsAfterRoomMutation(
  props: readonly PlacedDecorProp[],
  _prevWalls: readonly CanonicalWallSegmentDescriptor[],
  nextWalls: readonly CanonicalWallSegmentDescriptor[],
  nextRooms: readonly RoomZone[],
  nextSmartProps: readonly SmartProp[] = []
): RoomMutationPropReconcileResult {
  const roomLookup = buildRoomTileLookup(nextRooms);
  const nextWallGrid = new WallOccupancyGrid(nextWalls);

  const survivingNonSurface: PlacedDecorProp[] = [];
  const surfaceCandidates: PlacedDecorProp[] = [];
  const stashedProps: StashedDecorProp[] = [];

  const pushStash = (prop: PlacedDecorProp, reason: PropStashReason) => {
    stashedProps.push({
      instanceId: prop.instanceId,
      catalogId: prop.catalogId,
      mountDomain: prop.mountDomain,
      stashReason: reason,
      reasonDetail: stashReasonMessage(reason),
    });
  };

  // Pass 1: Reconcile FLOOR_CELL, FLOOR_DECAL, BEAM_OR_RIB, and WALL_CELL
  for (const prop of props) {
    if (prop.mountDomain === 'SURFACE_SLOT') {
      surfaceCandidates.push(prop);
      continue;
    }

    const entry = DECOR_PROP_CATALOG[prop.catalogId];

    if (prop.mountDomain === 'WALL_CELL') {
      if (!prop.wallAnchor) {
        pushStash(prop, 'WALL_DISSOLVED');
        continue;
      }
      const check = nextWallGrid.canPlaceWallProp(
        prop.catalogId,
        prop.wallAnchor,
        prop.instanceId
      );
      if (check.valid) {
        nextWallGrid.occupyWallProp(prop);
        survivingNonSurface.push(prop);
      } else if (check.reason === 'NO_WALL_SURFACE') {
        pushStash(prop, 'WALL_DISSOLVED');
      } else {
        pushStash(prop, 'WALL_OPENING_BLOCKED');
      }
      continue;
    }

    // FLOOR_CELL / FLOOR_DECAL / BEAM_OR_RIB
    const w =
      prop.rotation === 90 || prop.rotation === 270
        ? entry.footprint.height
        : entry.footprint.width;
    const h =
      prop.rotation === 90 || prop.rotation === 270
        ? entry.footprint.width
        : entry.footprint.height;

    let failReason: PropStashReason | null = null;
    for (let dy = 0; dy < h && !failReason; dy++) {
      for (let dx = 0; dx < w && !failReason; dx++) {
        const hit = roomLookup.get(tileKey(prop.tileX + dx, prop.tileY + dy));
        const effective: RoomArchetype | 'exterior' = hit ? hit.archetype : 'exterior';
        if (prop.mountDomain === 'BEAM_OR_RIB' && !hit) {
          failReason = 'BEAM_REMOVED';
        } else if (entry.allowedRooms && !entry.allowedRooms.includes(effective)) {
          failReason =
            prop.mountDomain === 'BEAM_OR_RIB'
              ? 'BEAM_REMOVED'
              : effective === 'exterior'
                ? 'FLOOR_REMOVED'
                : 'ROOM_ARCHETYPE_INVALID';
        }
      }
    }

    if (failReason) {
      pushStash(prop, failReason);
    } else {
      survivingNonSurface.push(prop);
    }
  }

  // Pass 2: Reconcile SURFACE_SLOT props against surviving parents
  const survivingSmartIds = new Set(nextSmartProps.map((s) => s.id));
  const survivingDecorIds = new Set(survivingNonSurface.map((d) => d.instanceId));
  const survivingProps: PlacedDecorProp[] = [...survivingNonSurface];

  for (const sp of surfaceCandidates) {
    const anchor = sp.surfaceAnchor;
    if (!anchor) {
      pushStash(sp, 'PARENT_STASHED');
      continue;
    }
    const parentAlive =
      anchor.parentKind === 'smart_prop'
        ? survivingSmartIds.has(anchor.parentInstanceId)
        : survivingDecorIds.has(anchor.parentInstanceId);
    if (!parentAlive) {
      pushStash(sp, 'PARENT_STASHED');
    } else {
      survivingProps.push(sp);
    }
  }

  return { survivingProps, stashedProps };
}
