import { getLotDimensions } from '../../dioramaSpatial/dioramaLayouts/lotCatalog';
import type { GridCoord, LotArchetypeId, PlacedLot } from '../../dioramaSpatial/types';

export type RoomArchetype = 'pantry' | 'brew_hall' | 'lounge' | 'glasshouse' | 'patio';

export const ALL_ROOM_ARCHETYPES: readonly RoomArchetype[] = [
  'pantry',
  'brew_hall',
  'lounge',
  'glasshouse',
  'patio',
] as const;

export interface RoomArchetypeMeta {
  id: RoomArchetype;
  lotArchetypeId: LotArchetypeId;
  label: string;
  shortLabel: string;
  roleTag: string;
  summary: string;
  swatchColor: string;
  accentColor: string;
  tilePaintCost: number;
  tileEraseRefund: number;
}

export const ROOM_ARCHETYPE_META: Record<RoomArchetype, RoomArchetypeMeta> = {
  pantry: {
    id: 'pantry',
    lotArchetypeId: 'pantry_boh',
    label: 'Pantry',
    shortLabel: 'Pantry',
    roleTag: 'Supply · Prep',
    summary: 'Cream-tiled back-of-house pantry for crates, kegs, and sinks.',
    swatchColor: '#E8DAC2',
    accentColor: '#9D6238',
    tilePaintCost: 15,
    tileEraseRefund: 10,
  },
  brew_hall: {
    id: 'brew_hall',
    lotArchetypeId: 'brew_hall',
    label: 'Brew Hall',
    shortLabel: 'Brew Hall',
    roleTag: 'Espresso · Service',
    summary: 'Honey-oak service floor for espresso bars, registers, and pastry counters.',
    swatchColor: '#C59A67',
    accentColor: '#A94F2A',
    tilePaintCost: 18,
    tileEraseRefund: 12,
  },
  lounge: {
    id: 'lounge',
    lotArchetypeId: 'hearth_lounge',
    label: 'Lounge',
    shortLabel: 'Lounge',
    roleTag: 'Seating · Hearth',
    summary: 'Warm timber parlor for low tables, bean-nest pods, and lingering regulars.',
    swatchColor: '#B88959',
    accentColor: '#D67B3A',
    tilePaintCost: 16,
    tileEraseRefund: 10,
  },
  glasshouse: {
    id: 'glasshouse',
    lotArchetypeId: 'glasshouse',
    label: 'Glasshouse',
    shortLabel: 'Glasshouse',
    roleTag: 'Botanical · Skylight',
    summary: 'Dark-sage wrought-iron conservatory with hipped skylights and terracotta tile.',
    swatchColor: '#C98763',
    accentColor: '#3C5042',
    tilePaintCost: 20,
    tileEraseRefund: 12,
  },
  patio: {
    id: 'patio',
    lotArchetypeId: 'entry_courtyard',
    label: 'Patio',
    shortLabel: 'Patio',
    roleTag: 'Entry · Terrace',
    summary: 'Flagstone entry terrace connecting the café to the cobbled sidewalk.',
    swatchColor: '#C8BFB0',
    accentColor: '#766E62',
    tilePaintCost: 12,
    tileEraseRefund: 8,
  },
};

export interface OwnedLandRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function createStarterOwnedLand(originX = 16, originY = 16, size = 16): OwnedLandRect[] {
  return [{ id: 'starter-parcel', x: originX, y: originY, width: size, height: size }];
}

export function createOwnedLandFromParcels(
  parcels: ReadonlyArray<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    status: string;
  }>
): OwnedLandRect[] {
  return parcels
    .filter((p) => p.status === 'owned_buildable')
    .map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
    }));
}

export function isTileInOwnedLand(
  tile: GridCoord,
  ownedLand: readonly OwnedLandRect[]
): boolean {
  const x = Math.round(tile.x);
  const y = Math.round(tile.y);
  return ownedLand.some(
    (rect) =>
      x >= rect.x &&
      x < rect.x + rect.width &&
      y >= rect.y &&
      y < rect.y + rect.height
  );
}

export interface RoomZone {
  id: string;
  archetype: RoomArchetype;
  /** Integer-locked world grid coordinates owned by this contiguous room polygon */
  tiles: GridCoord[];
  /** Marks the street-connected entry patio anchor */
  isPrimaryEntry?: boolean;
}

export type FreeformBuildToolMode = 'rect' | 'brush' | 'erase';

export type TileMutationOp =
  | {
      kind: 'paint_tiles';
      archetype: RoomArchetype;
      tiles: readonly GridCoord[];
    }
  | {
      kind: 'erase_tiles';
      tiles: readonly GridCoord[];
    };

export type TileMutationFailureReason =
  | 'OUT_OF_BOUNDS'
  | 'THICKNESS_UNDER_2X2'
  | 'DISCONNECTED_ROOM'
  | 'PROP_CONFLICT';

export interface FreeformTilePreview {
  tool: FreeformBuildToolMode;
  archetype: RoomArchetype;
  targetTiles: GridCoord[];
  valid: boolean;
  reason?: TileMutationFailureReason;
  tooltip: string;
  invalidTiles: GridCoord[];
  costDelta: number;
}

export function tileKey(x: number, y: number): string {
  return `${Math.round(x)},${Math.round(y)}`;
}

export function roomArchetypeToLotArchetype(
  archetype: RoomArchetype,
  isPrimaryEntry = false
): LotArchetypeId {
  if (archetype === 'patio') {
    return isPrimaryEntry ? 'entry_courtyard' : 'stone_patio';
  }
  return ROOM_ARCHETYPE_META[archetype].lotArchetypeId;
}

export function lotArchetypeToRoomArchetype(lotArch: LotArchetypeId): RoomArchetype {
  switch (lotArch) {
    case 'pantry_boh':
      return 'pantry';
    case 'brew_hall':
      return 'brew_hall';
    case 'hearth_lounge':
      return 'lounge';
    case 'glasshouse':
      return 'glasshouse';
    case 'entry_courtyard':
    case 'stone_patio':
      return 'patio';
    case 'connector':
    default:
      return 'lounge';
  }
}

export function deduplicateTiles(tiles: readonly GridCoord[]): GridCoord[] {
  const seen = new Set<string>();
  const out: GridCoord[] = [];
  for (const t of tiles) {
    const x = Math.round(t.x);
    const y = Math.round(t.y);
    const k = `${x},${y}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ x, y });
  }
  out.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  return out;
}

/**
 * Builds an integer-locked inclusive rectangle of tiles between two corners.
 */
export function buildRectangleTiles(a: GridCoord, b: GridCoord): GridCoord[] {
  const x0 = Math.min(Math.round(a.x), Math.round(b.x));
  const x1 = Math.max(Math.round(a.x), Math.round(b.x));
  const y0 = Math.min(Math.round(a.y), Math.round(b.y));
  const y1 = Math.max(Math.round(a.y), Math.round(b.y));
  const out: GridCoord[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      out.push({ x, y });
    }
  }
  return out;
}

/**
 * Builds a 2×2 brush stamp anchored at `(anchor.x, anchor.y)`.
 */
export function buildBrush2x2Tiles(anchor: GridCoord): GridCoord[] {
  const x = Math.round(anchor.x);
  const y = Math.round(anchor.y);
  return [
    { x, y },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x + 1, y: y + 1 },
  ];
}

interface TileOwnership {
  x: number;
  y: number;
  archetype: RoomArchetype;
  sourceId: string | null;
  wasPrimaryEntry: boolean;
}

const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Automatic Archetype Fusion & Split:
 * - Any orthogonally adjacent tiles of the same `RoomArchetype` automatically fuse into
 *   one single contiguous `RoomZone`.
 * - Any disconnected islands of the same archetype (e.g. after erasing a bridge) cleanly
 *   split into separate `RoomZone`s with deterministic stable IDs.
 */
export function normalizeAndFuseRoomZones(zones: readonly RoomZone[]): RoomZone[] {
  const map = new Map<string, TileOwnership>();
  for (const zone of zones) {
    for (const raw of zone.tiles) {
      const x = Math.round(raw.x);
      const y = Math.round(raw.y);
      map.set(`${x},${y}`, {
        x,
        y,
        archetype: zone.archetype,
        sourceId: zone.id,
        wasPrimaryEntry: Boolean(zone.isPrimaryEntry),
      });
    }
  }

  return fuseOwnershipMap(map);
}

function fuseOwnershipMap(map: Map<string, TileOwnership>): RoomZone[] {
  const visited = new Set<string>();
  const usedIds = new Set<string>();
  const sortedKeys = [...map.keys()].sort((ka, kb) => {
    const a = map.get(ka)!;
    const b = map.get(kb)!;
    return a.y !== b.y ? a.y - b.y : a.x - b.x;
  });

  const result: RoomZone[] = [];

  for (const startKey of sortedKeys) {
    if (visited.has(startKey)) continue;
    const start = map.get(startKey)!;
    const component: TileOwnership[] = [];
    const queue: TileOwnership[] = [start];
    visited.add(startKey);

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      component.push(curr);
      for (const [dx, dy] of CARDINAL_DIRS) {
        const nk = `${curr.x + dx},${curr.y + dy}`;
        if (visited.has(nk)) continue;
        const neighbor = map.get(nk);
        if (neighbor && neighbor.archetype === start.archetype) {
          visited.add(nk);
          queue.push(neighbor);
        }
      }
    }

    component.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));

    // Pick the dominant contributing sourceId for stable identity across paint/erase strokes
    const idCounts = new Map<string, number>();
    let hasPrimaryEntry = false;
    for (const cell of component) {
      if (cell.wasPrimaryEntry) hasPrimaryEntry = true;
      if (cell.sourceId) {
        idCounts.set(cell.sourceId, (idCounts.get(cell.sourceId) ?? 0) + 1);
      }
    }

    let chosenId: string | null = null;
    let bestCount = -1;
    for (const [candidateId, count] of idCounts.entries()) {
      if (usedIds.has(candidateId)) continue;
      if (count > bestCount || (count === bestCount && candidateId < (chosenId ?? ''))) {
        bestCount = count;
        chosenId = candidateId;
      }
    }

    if (!chosenId) {
      const anchor = component[0];
      let baseId = `zone-${start.archetype}-${anchor.x}-${anchor.y}`;
      let suffix = 2;
      while (usedIds.has(baseId)) {
        baseId = `zone-${start.archetype}-${anchor.x}-${anchor.y}-${suffix++}`;
      }
      chosenId = baseId;
    }
    usedIds.add(chosenId);

    result.push({
      id: chosenId,
      archetype: start.archetype,
      tiles: component.map((c) => ({ x: c.x, y: c.y })),
      ...(hasPrimaryEntry && start.archetype === 'patio' ? { isPrimaryEntry: true } : {}),
    });
  }

  // Ensure at most one primary entry patio (prefer existing flag, else southernmost patio)
  const patios = result.filter((z) => z.archetype === 'patio');
  if (patios.length > 0 && !patios.some((p) => p.isPrimaryEntry)) {
    let bestPatio = patios[0];
    let bestMaxY = -Infinity;
    for (const p of patios) {
      const maxY = p.tiles.reduce((m, t) => Math.max(m, t.y), -Infinity);
      if (maxY > bestMaxY) {
        bestMaxY = maxY;
        bestPatio = p;
      }
    }
    bestPatio.isPrimaryEntry = true;
  }

  return result;
}

/**
 * Applies a tile paint or erase mutation and automatically fuses/splits affected zones.
 */
export function applyTileMutation(
  zones: readonly RoomZone[],
  op: TileMutationOp
): { nextZones: RoomZone[]; affectedRoomIds: string[]; changedTiles: GridCoord[] } {
  const map = new Map<string, TileOwnership>();
  for (const zone of zones) {
    for (const raw of zone.tiles) {
      const x = Math.round(raw.x);
      const y = Math.round(raw.y);
      map.set(`${x},${y}`, {
        x,
        y,
        archetype: zone.archetype,
        sourceId: zone.id,
        wasPrimaryEntry: Boolean(zone.isPrimaryEntry),
      });
    }
  }

  const touchedSourceIds = new Set<string>();
  const changedTiles: GridCoord[] = [];
  const targetTiles = deduplicateTiles(op.tiles);

  if (op.kind === 'paint_tiles') {
    for (const t of targetTiles) {
      const k = `${t.x},${t.y}`;
      const prev = map.get(k);
      if (prev && prev.archetype === op.archetype) continue;
      if (prev?.sourceId) touchedSourceIds.add(prev.sourceId);
      changedTiles.push(t);
      map.set(k, {
        x: t.x,
        y: t.y,
        archetype: op.archetype,
        sourceId: prev && prev.archetype === op.archetype ? prev.sourceId : null,
        wasPrimaryEntry: Boolean(prev?.wasPrimaryEntry && op.archetype === 'patio'),
      });
    }
  } else {
    for (const t of targetTiles) {
      const k = `${t.x},${t.y}`;
      const prev = map.get(k);
      if (!prev) continue;
      if (prev.sourceId) touchedSourceIds.add(prev.sourceId);
      changedTiles.push(t);
      map.delete(k);
    }
  }

  const nextZones = fuseOwnershipMap(map);

  // Collect IDs of all zones that contain any changed tile or lost tiles from touchedSourceIds
  const changedKeySet = new Set(changedTiles.map((t) => `${t.x},${t.y}`));
  const affected = new Set<string>(touchedSourceIds);
  for (const z of nextZones) {
    if (z.tiles.some((t) => changedKeySet.has(`${t.x},${t.y}`))) {
      affected.add(z.id);
    }
  }

  return {
    nextZones,
    affectedRoomIds: [...affected],
    changedTiles,
  };
}

/**
 * Losslessly converts legacy or freeform `PlacedLot[]` into contiguous `RoomZone[]`.
 */
export function placedLotsToRoomZones(lots: readonly PlacedLot[]): RoomZone[] {
  const rawZones: RoomZone[] = [];
  for (const lot of lots) {
    const archetype = lotArchetypeToRoomArchetype(lot.archetypeId);
    let tiles: GridCoord[];
    if (lot.paintedTiles && lot.paintedTiles.length > 0) {
      tiles = deduplicateTiles(lot.paintedTiles);
    } else {
      const dims = getLotDimensions(lot.archetypeId, lot.rotation, lot.spanLength);
      tiles = [];
      const rx = Math.round(lot.x);
      const ry = Math.round(lot.y);
      for (let dy = 0; dy < dims.height; dy++) {
        for (let dx = 0; dx < dims.width; dx++) {
          tiles.push({ x: rx + dx, y: ry + dy });
        }
      }
    }
    if (tiles.length === 0) continue;
    rawZones.push({
      id: lot.id,
      archetype,
      tiles,
      isPrimaryEntry: Boolean(lot.isEntranceHub || lot.archetypeId === 'entry_courtyard'),
    });
  }
  return normalizeAndFuseRoomZones(rawZones);
}

/**
 * Converts freeform `RoomZone[]` into `PlacedLot[]` for the 3D geometry solver,
 * preserving exact painted tile footprints with zero 8×8 cap.
 */
export function roomZonesToPlacedLots(
  zones: readonly RoomZone[],
  existingLots?: readonly PlacedLot[]
): PlacedLot[] {
  const existingById = new Map<string, PlacedLot>();
  if (existingLots) {
    for (const lot of existingLots) {
      existingById.set(lot.id, lot);
    }
  }

  const normalized = normalizeAndFuseRoomZones(zones);
  return normalized.map((zone) => {
    const prev = existingById.get(zone.id);
    let minX = Infinity;
    let minY = Infinity;
    for (const t of zone.tiles) {
      if (t.x < minX) minX = t.x;
      if (t.y < minY) minY = t.y;
    }
    const isPrimary = Boolean(zone.isPrimaryEntry && zone.archetype === 'patio');
    const archetypeId = roomArchetypeToLotArchetype(zone.archetype, isPrimary);
    return {
      id: zone.id,
      archetypeId,
      x: Number.isFinite(minX) ? minX : 0,
      y: Number.isFinite(minY) ? minY : 0,
      rotation: prev?.rotation ?? 0,
      ...(isPrimary ? { isEntranceHub: true, locked: true } : {}),
      paintedTiles: zone.tiles.map((t) => ({ x: t.x, y: t.y })),
    };
  });
}
