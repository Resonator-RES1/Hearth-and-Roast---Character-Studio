import {
  classifyWallDividerStyle,
  isConservatoryArchetype,
  isOutdoorArchetype,
  resolvePartitionMaterial,
} from '../boundarySolver';
import { isFrontCutawayDir } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset, type RoomArchetypePreset } from '../../dioramaMaterials/slots';
import type {
  CameraAngle,
  CardinalDir,
  ConnectorStyle,
  EdgeOrientation,
  LotArchetypeId,
} from '../../dioramaSpatial/types';
import type { Z3WindowAperture } from './layerContracts';
import {
  COMPOSITE_METRICS,
  HALF_WALL_THICKNESS,
  vKey,
  type WallDividerStyle,
} from './metricsAndRamps';
import type {
  ArchSpanSpec,
  EntranceDoorInfo,
  GraphVertex,
  RawGraphEdge,
  UnitBoundaryEdge,
} from './structureContracts';

export interface WallGraphResult {
  rawGraphEdges: RawGraphEdge[];
  graphVertices: Map<string, GraphVertex>;
  getEdgePreset: (e: RawGraphEdge) => { archetypeId: LotArchetypeId; preset: RoomArchetypePreset };
  isPrimaryPatioEntryEdge: (e: RawGraphEdge) => boolean;
  getEdgeDividerStyle: (e: RawGraphEdge) => WallDividerStyle;
  getEdgeNaturalHeight: (e: RawGraphEdge) => number;
}

export function runWallGraphPass(params: {
  unitWallEdges: UnitBoundaryEdge[];
  internalArchSpecs: ArchSpanSpec[];
  entranceDoorInfo: EntranceDoorInfo | null;
  isDirectBoundary: boolean;
  angle: CameraAngle;
}): WallGraphResult {
  const { unitWallEdges, internalArchSpecs, entranceDoorInfo, isDirectBoundary, angle } = params;

  const vLinesAt = new Map<number, Array<[number, number]>>();
  const hLinesAt = new Map<number, Array<[number, number]>>();
  for (const u of unitWallEdges) {
    if (u.orientation === 'H') {
      const arr = hLinesAt.get(u.lineCoord);
      if (arr) arr.push([u.s0, u.s1]);
      else hLinesAt.set(u.lineCoord, [[u.s0, u.s1]]);
    } else {
      const arr = vLinesAt.get(u.lineCoord);
      if (arr) arr.push([u.s0, u.s1]);
      else vLinesAt.set(u.lineCoord, [[u.s0, u.s1]]);
    }
  }

  const hasPerpAt = (orientation: EdgeOrientation, vx: number, vy: number): boolean => {
    const spans = orientation === 'H' ? vLinesAt.get(vx) : hLinesAt.get(vy);
    if (!spans) return false;
    const coord = orientation === 'H' ? vy : vx;
    return spans.some(([a, b]) => coord >= a - 1e-4 && coord <= b + 1e-4);
  };

  interface CollinearChunk {
    orientation: EdgeOrientation;
    lineCoord: number;
    s0: number;
    s1: number;
    kind: 'outer' | 'divider';
    outwardDir: CardinalDir | null;
    archetypeA: LotArchetypeId | null;
    connectorStyleA?: ConnectorStyle;
    archetypeB: LotArchetypeId | null;
    connectorStyleB?: ConnectorStyle;
    lotAId: string | null;
    lotBId: string | null;
    primaryArch: LotArchetypeId;
    primaryStyle?: ConnectorStyle;
    isCutaway: boolean;
  }

  const rawChunks: CollinearChunk[] = unitWallEdges.map((u) => {
    const resolved =
      u.kind === 'divider'
        ? resolvePartitionMaterial(u.archetypeA, u.connectorStyleA, u.archetypeB, u.connectorStyleB)
        : {
            archetypeId: u.archetypeA ?? u.archetypeB ?? 'entry_courtyard',
            connectorStyle: u.archetypeA ? u.connectorStyleA : u.connectorStyleB,
          };
    const isCutaway = u.kind === 'outer' && isFrontCutawayDir(u.outwardDir, angle);
    return {
      ...u,
      primaryArch: resolved.archetypeId,
      primaryStyle: resolved.connectorStyle,
      isCutaway,
    };
  });

  const subtractInterval = (chunk: CollinearChunk, cutA: number, cutB: number): CollinearChunk[] => {
    if (cutB <= chunk.s0 + 1e-4 || cutA >= chunk.s1 - 1e-4) return [chunk];
    const out: CollinearChunk[] = [];
    if (cutA > chunk.s0 + 1e-4) out.push({ ...chunk, s1: Math.min(chunk.s1, cutA) });
    if (cutB < chunk.s1 - 1e-4) out.push({ ...chunk, s0: Math.max(chunk.s0, cutB) });
    return out;
  };

  const carvedChunks: CollinearChunk[] = [];
  for (const ch of rawChunks) {
    let pieces = [ch];
    if (ch.kind === 'divider') {
      for (const arch of internalArchSpecs) {
        if (arch.orientation === ch.orientation && Math.abs(arch.lineCoord - ch.lineCoord) < 1e-4) {
          pieces = pieces.flatMap((p) => subtractInterval(p, arch.spanStart, arch.spanEnd));
        }
      }
    } else if (
      ch.kind === 'outer' &&
      entranceDoorInfo &&
      entranceDoorInfo.orientation === ch.orientation &&
      entranceDoorInfo.outwardDir === ch.outwardDir &&
      Math.abs(entranceDoorInfo.lineCoord - ch.lineCoord) < 1e-4
    ) {
      pieces = pieces.flatMap((p) => subtractInterval(p, entranceDoorInfo.spanStart, entranceDoorInfo.spanEnd));
    }
    carvedChunks.push(...pieces);
  }

  const chunkBuckets = new Map<string, CollinearChunk[]>();
  for (const ch of carvedChunks) {
    const preset = getRoomPreset(ch.primaryArch, ch.primaryStyle);
    const mergeKey =
      ch.isCutaway && preset.slots.wallBody === 'butter_cream_plaster'
        ? 'plaster_cutaway'
        : `${ch.primaryArch}:${ch.primaryStyle ?? ''}`;
    const bKey = `${ch.orientation}:${ch.lineCoord}:${ch.kind}:${ch.outwardDir ?? 'none'}:${mergeKey}:${ch.isCutaway ? 1 : 0}`;
    const list = chunkBuckets.get(bKey);
    if (list) list.push(ch);
    else chunkBuckets.set(bKey, [ch]);
  }

  const rawGraphEdges: RawGraphEdge[] = [];
  let edgeSeq = 0;

  for (const list of chunkBuckets.values()) {
    list.sort((a, b) => a.s0 - b.s0);
    let run = { ...list[0] };
    const pushRun = (r: CollinearChunk) => {
      if (r.s1 - r.s0 < 1e-4) return;
      const isH = r.orientation === 'H';
      rawGraphEdges.push({
        id: `wall-${r.orientation}-${r.lineCoord}-${r.s0}-${r.s1}-${edgeSeq++}`,
        orientation: r.orientation,
        x1: isH ? r.s0 : r.lineCoord,
        y1: isH ? r.lineCoord : r.s0,
        x2: isH ? r.s1 : r.lineCoord,
        y2: isH ? r.lineCoord : r.s1,
        kind: r.kind,
        outwardDir: r.outwardDir,
        archetypeA: r.archetypeA,
        connectorStyleA: r.connectorStyleA,
        archetypeB: r.archetypeB,
        connectorStyleB: r.connectorStyleB,
        lotAId: r.lotAId,
        lotBId: r.lotBId,
        isEntranceDoor: false,
      });
    };
    for (let i = 1; i < list.length; i++) {
      const next = list[i];
      const contiguous = Math.abs(next.s0 - run.s1) < 1e-4;
      const jx = run.orientation === 'H' ? next.s0 : run.lineCoord;
      const jy = run.orientation === 'H' ? run.lineCoord : next.s0;
      if (contiguous && !hasPerpAt(run.orientation, jx, jy)) {
        run.s1 = next.s1;
      } else {
        pushRun(run);
        run = { ...next };
      }
    }
    pushRun(run);
  }

  for (const arch of internalArchSpecs) {
    const isH = arch.orientation === 'H';
    rawGraphEdges.push({
      id: `arch-${arch.id}`,
      orientation: arch.orientation,
      x1: isH ? arch.spanStart : arch.lineCoord,
      y1: isH ? arch.lineCoord : arch.spanStart,
      x2: isH ? arch.spanEnd : arch.lineCoord,
      y2: isH ? arch.lineCoord : arch.spanEnd,
      kind: 'archway',
      outwardDir: null,
      archetypeA: arch.archetypeA,
      connectorStyleA: arch.connectorStyleA,
      archetypeB: arch.archetypeB,
      connectorStyleB: arch.connectorStyleB,
      lotAId: arch.lotAId,
      lotBId: arch.lotBId,
      isEntranceDoor: false,
    });
  }

  if (entranceDoorInfo) {
    rawGraphEdges.push({
      id: `entrance-${entranceDoorInfo.id}`,
      orientation: entranceDoorInfo.orientation,
      x1: entranceDoorInfo.x1,
      y1: entranceDoorInfo.y1,
      x2: entranceDoorInfo.x2,
      y2: entranceDoorInfo.y2,
      kind: 'entrance',
      outwardDir: entranceDoorInfo.outwardDir,
      archetypeA: entranceDoorInfo.archetypeId,
      connectorStyleA: entranceDoorInfo.connectorStyle,
      archetypeB: null,
      lotAId: null,
      lotBId: null,
      isEntranceDoor: true,
    });
  }

  const graphVertices = new Map<string, GraphVertex>();
  const getOrCreateVertex = (x: number, y: number): GraphVertex => {
    const k = vKey(x, y);
    let v = graphVertices.get(k);
    if (!v) {
      v = { key: k, x, y, edges: [], dirEdges: {}, height: COMPOSITE_METRICS.wallHeightFull, kind: 'End' };
      graphVertices.set(k, v);
    }
    return v;
  };

  for (const e of rawGraphEdges) {
    if (e.kind === 'entrance' && isFrontCutawayDir(e.outwardDir, angle)) continue;
    const vA = getOrCreateVertex(e.x1, e.y1);
    const vB = getOrCreateVertex(e.x2, e.y2);
    vA.edges.push(e);
    vB.edges.push(e);
    if (e.orientation === 'H') {
      vA.dirEdges.E = e;
      vB.dirEdges.W = e;
    } else {
      vA.dirEdges.S = e;
      vB.dirEdges.N = e;
    }
  }

  const getEdgePreset = (e: RawGraphEdge): { archetypeId: LotArchetypeId; preset: RoomArchetypePreset } => {
    const resolved =
      e.kind === 'divider' || e.kind === 'archway'
        ? resolvePartitionMaterial(e.archetypeA, e.connectorStyleA, e.archetypeB, e.connectorStyleB)
        : {
            archetypeId: e.archetypeA ?? e.archetypeB ?? 'entry_courtyard',
            connectorStyle: e.archetypeA ? e.connectorStyleA : e.connectorStyleB,
          };
    return { archetypeId: resolved.archetypeId, preset: getRoomPreset(resolved.archetypeId, resolved.connectorStyle) };
  };

  const hasBrewPatioSeam = rawGraphEdges.some(
    (e) =>
      (e.kind === 'archway' || e.kind === 'divider') &&
      ((e.archetypeA === 'brew_hall' && isOutdoorArchetype(e.archetypeB)) ||
        (isOutdoorArchetype(e.archetypeA) && e.archetypeB === 'brew_hall'))
  );
  const fallbackPatioEntryLotPair = !hasBrewPatioSeam
    ? (() => {
        const candidate = rawGraphEdges.find(
          (e) =>
            e.kind === 'archway' &&
            ((isOutdoorArchetype(e.archetypeA) &&
              e.archetypeB !== null &&
              !isOutdoorArchetype(e.archetypeB) &&
              !isConservatoryArchetype(e.archetypeB, e.connectorStyleB)) ||
              (isOutdoorArchetype(e.archetypeB) &&
                e.archetypeA !== null &&
                !isOutdoorArchetype(e.archetypeA) &&
                !isConservatoryArchetype(e.archetypeA, e.connectorStyleA)))
        );
        return candidate ? [candidate.lotAId ?? '', candidate.lotBId ?? ''].sort().join('|') : null;
      })()
    : null;

  const isPrimaryPatioEntryEdge = (e: RawGraphEdge): boolean => {
    const isBrewPatio =
      (e.archetypeA === 'brew_hall' && isOutdoorArchetype(e.archetypeB)) ||
      (isOutdoorArchetype(e.archetypeA) && e.archetypeB === 'brew_hall');
    if (isBrewPatio) return true;
    if (!fallbackPatioEntryLotPair) return false;
    return [e.lotAId ?? '', e.lotBId ?? ''].sort().join('|') === fallbackPatioEntryLotPair;
  };

  const getEdgeDividerStyle = (e: RawGraphEdge): WallDividerStyle => {
    const isCut = (e.kind === 'outer' || e.kind === 'entrance') && isFrontCutawayDir(e.outwardDir, angle);
    return classifyWallDividerStyle(
      e.kind, isCut, e.archetypeA, e.connectorStyleA, e.archetypeB, e.connectorStyleB,
      e.orientation, angle, isDirectBoundary, isPrimaryPatioEntryEdge(e)
    );
  };

  const getEdgeNaturalHeight = (e: RawGraphEdge): number => {
    const style = getEdgeDividerStyle(e);
    if (style === 'open_slab') return 0;
    if (style === 'low_railing') return COMPOSITE_METRICS.openRailingHeight;
    if (style === 'cutaway_half') return COMPOSITE_METRICS.wallHeightCutaway;
    return COMPOSITE_METRICS.wallHeightFull;
  };

  for (const v of graphVertices.values()) {
    const hasN = Boolean(v.dirEdges.N);
    const hasE = Boolean(v.dirEdges.E);
    const hasS = Boolean(v.dirEdges.S);
    const hasW = Boolean(v.dirEdges.W);
    const deg = (hasN ? 1 : 0) + (hasE ? 1 : 0) + (hasS ? 1 : 0) + (hasW ? 1 : 0);

    if (deg <= 1) v.kind = 'End';
    else if (deg === 2) v.kind = (hasN && hasS) || (hasE && hasW) ? 'Straight' : 'L';
    else if (deg === 3) v.kind = 'T';
    else v.kind = 'X';

    const activeHeights = v.edges.map((e) => getEdgeNaturalHeight(e));
    const maxH = activeHeights.length > 0 ? Math.max(...activeHeights) : 0;
    if (maxH >= COMPOSITE_METRICS.wallHeightFull - 0.01) v.height = COMPOSITE_METRICS.wallHeightFull;
    else if (maxH >= COMPOSITE_METRICS.wallHeightCutaway - 0.01) v.height = COMPOSITE_METRICS.wallHeightCutaway;
    else if (maxH >= COMPOSITE_METRICS.openRailingHeight - 0.01) v.height = COMPOSITE_METRICS.openRailingHeight;
    else v.height = 0;
  }

  return { rawGraphEdges, graphVertices, getEdgePreset, isPrimaryPatioEntryEdge, getEdgeDividerStyle, getEdgeNaturalHeight };
}

/**
 * Places windows on a rear outer wall while strictly enforcing the 1.0-tile T-junction
 * & corner-post buffer and suppressing any window when the unobstructed span is < 2.5 tiles.
 */
export function buildClearedWindowsForWall(
  wallId: string,
  orientation: EdgeOrientation,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  kind: 'outer' | 'divider',
  isCutaway: boolean,
  preset: RoomArchetypePreset,
  obstructionCoords: number[],
  hasObstructionA: boolean,
  hasObstructionB: boolean,
  tallPerpOccludingA = false,
  tallPerpOccludingB = false
): Z3WindowAperture[] {
  if (kind !== 'outer' || isCutaway) return [];
  if (preset.windowLayout === 'none' || preset.windowLayout === 'glazed_shell') return [];

  const s0 = orientation === 'H' ? x1 : y1;
  const s1 = orientation === 'H' ? x2 : y2;
  const totalLen = s1 - s0;
  if (totalLen < COMPOSITE_METRICS.windowMinClearSpan) return [];

  const buffer = COMPOSITE_METRICS.windowJunctionBuffer;
  const winW = COMPOSITE_METRICS.windowWidth;
  const minClear = COMPOSITE_METRICS.windowMinClearSpan;
  const tallOcclusionExtra = 2.25;

  const internalObs = obstructionCoords.filter((c) => c > s0 + 0.05 && c < s1 - 0.05).sort((a, b) => a - b);
  const splitPts: Array<{ coord: number; obstructed: boolean; tallOccluding: boolean }> = [
    { coord: s0, obstructed: hasObstructionA, tallOccluding: tallPerpOccludingA },
  ];
  for (const c of internalObs) {
    if (c - splitPts[splitPts.length - 1].coord > 0.05) {
      splitPts.push({ coord: c, obstructed: true, tallOccluding: false });
    }
  }
  splitPts.push({ coord: s1, obstructed: hasObstructionB, tallOccluding: tallPerpOccludingB });

  const windows: Z3WindowAperture[] = [];
  let winIdx = 0;

  for (let i = 0; i < splitPts.length - 1; i++) {
    const a = splitPts[i];
    const b = splitPts[i + 1];
    const rawSpan = b.coord - a.coord;
    const clearStart = a.coord + (a.obstructed ? HALF_WALL_THICKNESS : 0);
    const clearEnd = b.coord - (b.obstructed ? HALF_WALL_THICKNESS : 0);
    if (clearEnd - clearStart < minClear - 1e-6) continue;

    const safeStart = a.coord + (a.obstructed ? HALF_WALL_THICKNESS + buffer + (a.tallOccluding ? tallOcclusionExtra : 0) : HALF_WALL_THICKNESS);
    const safeEnd = b.coord - (b.obstructed ? HALF_WALL_THICKNESS + buffer + (b.tallOccluding ? tallOcclusionExtra : 0) : HALF_WALL_THICKNESS);
    const usableSpan = safeEnd - safeStart;
    if (usableSpan < winW - 1e-6) continue;

    const centers: number[] = [];
    if (rawSpan >= 13.0) {
      const bayPitch = preset.windowLayout === 'double' ? 4.4 : 6.0;
      const maxFit = Math.max(1, Math.floor((usableSpan + 1.1) / (winW + 1.1)));
      const targetCount = Math.min(maxFit, Math.max(2, Math.round(rawSpan / bayPitch)));
      const step = usableSpan / targetCount;
      for (let wi = 0; wi < targetCount; wi++) centers.push(safeStart + step * (wi + 0.5));
    } else if (preset.windowLayout === 'double' && usableSpan >= winW * 2 + 1.35 && rawSpan >= 6.0) {
      const offset = Math.min(usableSpan * 0.27, (usableSpan - winW) * 0.5);
      const mid = (safeStart + safeEnd) * 0.5;
      const c1 = mid - Math.max(winW * 0.5 + 0.45, offset);
      const c2 = mid + Math.max(winW * 0.5 + 0.45, offset);
      if (c1 - winW * 0.5 >= safeStart - 1e-6 && c2 + winW * 0.5 <= safeEnd + 1e-6) centers.push(c1, c2);
      else centers.push(mid);
    } else {
      centers.push((safeStart + safeEnd) * 0.5);
    }

    for (const centerCoord of centers) {
      windows.push({
        id: `${wallId}-win-${winIdx++}`,
        centerFrac: (centerCoord - s0) / totalLen,
        centerCoord,
        widthTiles: winW,
        heightTiles: COMPOSITE_METRICS.windowHeight,
        sillZ: COMPOSITE_METRICS.windowSillZ,
        frameSlot: preset.slots.windowFrame,
        mullionSlot: preset.slots.mullionGrid,
        glassSlot: preset.slots.glassPane,
      });
    }
  }
  return windows;
}
