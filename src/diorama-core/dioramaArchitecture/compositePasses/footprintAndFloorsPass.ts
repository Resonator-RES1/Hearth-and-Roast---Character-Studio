import {
  getLotInteriorTiles,
  resolveConnectorStyle,
  shouldDissolveSeam,
} from '../../dioramaSpatial/dioramaLayouts/catalog';
import { getLotRect } from '../../dioramaSpatial/gridSolver';
import { isFrontCutawayDir, worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset, type MaterialSlotId } from '../../dioramaMaterials/slots';
import { buildFloorSystem } from './floorSlabsPass';
import type { CameraAngle, CardinalDir, SolvedWorldGeometry } from '../../dioramaSpatial/types';
import type {
  Z0EntranceSteps,
  Z0GroundShadow,
  Z0PerimeterLoop,
  Z0PerimeterVertex,
  Z0PlinthQueueItem,
  Z0PlinthSegment,
  Z1FloorSkirt,
  Z1FloorTile,
  Z1SubfloorSlab,
} from './layerContracts';
import {
  COMPOSITE_METRICS,
  HALF_WALL_THICKNESS,
  miterOffset,
  sKey,
  vKey,
} from './metricsAndRamps';
import type {
  ArchSpanSpec,
  DirectedPerimStep,
  EntranceDoorInfo,
  OuterCornerInfo,
  ShiftedCell,
  UnitBoundaryEdge,
} from './structureContracts';

export interface FootprintAndFloorsResult {
  isDirectBoundary: boolean;
  shiftedCells: Map<string, ShiftedCell>;
  entranceDoorInfo: EntranceDoorInfo | null;
  internalArchSpecs: ArchSpanSpec[];
  unitWallEdges: UnitBoundaryEdge[];
  outerCornerInfo: Map<string, OuterCornerInfo>;
  groundShadows: Z0GroundShadow[];
  perimeterLoops: Z0PerimeterLoop[];
  plinthQueue: Z0PlinthQueueItem[];
  entranceSteps: Z0EntranceSteps | null;
  subfloorSlabs: Z1SubfloorSlab[];
  floorSkirts: Z1FloorSkirt[];
  floorTiles: Z1FloorTile[];
}

export function runFootprintAndFloorsPass(
  geometry: SolvedWorldGeometry,
  angle: CameraAngle
): FootprintAndFloorsResult {
  const cx = geometry.bounds.centerX;
  const cy = geometry.bounds.centerY;
  const hw = HALF_WALL_THICKNESS;
  const plinthOuterDist = hw + COMPOSITE_METRICS.plinthOverhangExtra;
  const plinthBotDist = plinthOuterDist + 0.055;
  const apronOuterDist = plinthBotDist + COMPOSITE_METRICS.exteriorApronWidth;

  const isDirectBoundary = Boolean(geometry.isDirectBoundaryLayout);
  const cellMinOff = isDirectBoundary ? 0 : -0.5;
  const cellMaxOff = isDirectBoundary ? 1 : 0.5;

  const shiftedCells = new Map<string, ShiftedCell>();
  for (const lot of geometry.lots) {
    const cStyle = resolveConnectorStyle(lot.archetypeId, lot.connectorStyle);
    if (isDirectBoundary) {
      for (const t of getLotInteriorTiles(lot)) {
        const k = sKey(t.x, t.y);
        if (!shiftedCells.has(k)) {
          shiftedCells.set(k, {
            ix: t.x,
            iy: t.y,
            lotId: lot.id,
            archetypeId: lot.archetypeId,
            connectorStyle: cStyle,
          });
        }
      }
    } else {
      const r = getLotRect(lot);
      for (let iy = r.y; iy <= r.y + r.height; iy++) {
        for (let ix = r.x; ix <= r.x + r.width; ix++) {
          const k = sKey(ix, iy);
          if (!shiftedCells.has(k)) {
            shiftedCells.set(k, {
              ix,
              iy,
              lotId: lot.id,
              archetypeId: lot.archetypeId,
              connectorStyle: cStyle,
            });
          }
        }
      }
    }
  }

  const entranceEdge0 = geometry.edges.find((e) => e.isEntranceDoor && e.archPart === 0) ?? null;
  const entranceDoorInfo: EntranceDoorInfo | null =
    entranceEdge0 && entranceEdge0.outwardDir
      ? (() => {
          const isH = entranceEdge0.orientation === 'H';
          const outDir = entranceEdge0.outwardDir;
          const lineCoord = isDirectBoundary
            ? isH
              ? entranceEdge0.y
              : entranceEdge0.x
            : isH
              ? outDir === 'N'
                ? entranceEdge0.y - 0.5
                : entranceEdge0.y + 0.5
              : outDir === 'W'
                ? entranceEdge0.x - 0.5
                : entranceEdge0.x + 0.5;
          const spanStart = isH ? entranceEdge0.x : entranceEdge0.y;
          const spanEnd = spanStart + 2.0;
          return {
            id: entranceEdge0.id,
            orientation: entranceEdge0.orientation,
            outwardDir: outDir,
            lineCoord,
            spanStart,
            spanEnd,
            x1: isH ? spanStart : lineCoord,
            y1: isH ? lineCoord : spanStart,
            x2: isH ? spanEnd : lineCoord,
            y2: isH ? lineCoord : spanEnd,
            archetypeId: entranceEdge0.archetypeA ?? entranceEdge0.archetypeB ?? 'entry_courtyard',
            connectorStyle: entranceEdge0.connectorStyleA ?? entranceEdge0.connectorStyleB,
          };
        })()
      : null;

  const internalArchSpecs: ArchSpanSpec[] = [];
  for (const edge of geometry.edges) {
    if (edge.kind === 'archway' && edge.archPart === 0) {
      const nextX = edge.orientation === 'H' ? edge.x + 1 : edge.x;
      const nextY = edge.orientation === 'V' ? edge.y + 1 : edge.y;
      const mate = geometry.edgeMap.get(`${edge.orientation}:${nextX},${nextY}`);
      const isH = edge.orientation === 'H';
      const lineCoord = edge.isDirectBoundary
        ? isH
          ? edge.y
          : edge.x
        : isH
          ? edge.y + 0.5
          : edge.x + 0.5;
      const spanStart = isH ? edge.x : edge.y;
      const spanEnd = spanStart + (mate ? 2.0 : 1.0);
      internalArchSpecs.push({
        id: edge.id,
        orientation: edge.orientation,
        lineCoord,
        spanStart,
        spanEnd,
        archetypeA: edge.archetypeA,
        connectorStyleA: edge.connectorStyleA,
        archetypeB: edge.archetypeB,
        connectorStyleB: edge.connectorStyleB,
        lotAId: edge.lotAId,
        lotBId: edge.lotBId,
      });
    }
  }

  // Pass 1: Extract Directed Outer Perimeter Steps & Unified Internal Divider Steps
  const directedPerimSteps: DirectedPerimStep[] = [];
  const unitWallEdges: UnitBoundaryEdge[] = [];
  const seenInternalKey = new Set<string>();

  const pushDividerEdge = (
    orientation: 'H' | 'V',
    lineCoord: number,
    s0: number,
    s1: number,
    cellA: ShiftedCell,
    cellB: ShiftedCell
  ) => {
    if (shouldDissolveSeam(cellA.archetypeId, cellA.connectorStyle, cellB.archetypeId, cellB.connectorStyle)) {
      return;
    }
    const ik = `${orientation}:${lineCoord}:${s0}`;
    if (seenInternalKey.has(ik)) return;
    seenInternalKey.add(ik);
    unitWallEdges.push({
      orientation,
      lineCoord,
      s0,
      s1,
      kind: 'divider',
      outwardDir: null,
      archetypeA: cellA.archetypeId,
      connectorStyleA: cellA.connectorStyle,
      archetypeB: cellB.archetypeId,
      connectorStyleB: cellB.connectorStyle,
      lotAId: cellA.lotId,
      lotBId: cellB.lotId,
    });
  };

  for (const cell of shiftedCells.values()) {
    const { ix, iy, lotId, archetypeId, connectorStyle } = cell;
    const wx0 = ix + cellMinOff;
    const wx1 = ix + cellMaxOff;
    const wy0 = iy + cellMinOff;
    const wy1 = iy + cellMaxOff;

    const nCell = shiftedCells.get(sKey(ix, iy - 1));
    if (!nCell) {
      directedPerimSteps.push({
        x1: wx0, y1: wy0, x2: wx1, y2: wy0, dx: 1, dy: 0, nx: 0, ny: -1,
        outwardDir: 'N', archetypeId, connectorStyle, lotId,
      });
      unitWallEdges.push({
        orientation: 'H', lineCoord: wy0, s0: wx0, s1: wx1, kind: 'outer', outwardDir: 'N',
        archetypeA: null, archetypeB: archetypeId, connectorStyleB: connectorStyle, lotAId: null, lotBId: lotId,
      });
    } else {
      pushDividerEdge('H', wy0, wx0, wx1, nCell, cell);
    }

    const sCell = shiftedCells.get(sKey(ix, iy + 1));
    if (!sCell) {
      directedPerimSteps.push({
        x1: wx1, y1: wy1, x2: wx0, y2: wy1, dx: -1, dy: 0, nx: 0, ny: 1,
        outwardDir: 'S', archetypeId, connectorStyle, lotId,
      });
      unitWallEdges.push({
        orientation: 'H', lineCoord: wy1, s0: wx0, s1: wx1, kind: 'outer', outwardDir: 'S',
        archetypeA: archetypeId, connectorStyleA: connectorStyle, archetypeB: null, lotAId: lotId, lotBId: null,
      });
    } else {
      pushDividerEdge('H', wy1, wx0, wx1, cell, sCell);
    }

    const wCell = shiftedCells.get(sKey(ix - 1, iy));
    if (!wCell) {
      directedPerimSteps.push({
        x1: wx0, y1: wy1, x2: wx0, y2: wy0, dx: 0, dy: -1, nx: -1, ny: 0,
        outwardDir: 'W', archetypeId, connectorStyle, lotId,
      });
      unitWallEdges.push({
        orientation: 'V', lineCoord: wx0, s0: wy0, s1: wy1, kind: 'outer', outwardDir: 'W',
        archetypeA: null, archetypeB: archetypeId, connectorStyleB: connectorStyle, lotAId: null, lotBId: lotId,
      });
    } else {
      pushDividerEdge('V', wx0, wy0, wy1, wCell, cell);
    }

    const eCell = shiftedCells.get(sKey(ix + 1, iy));
    if (!eCell) {
      directedPerimSteps.push({
        x1: wx1, y1: wy0, x2: wx1, y2: wy1, dx: 0, dy: 1, nx: 1, ny: 0,
        outwardDir: 'E', archetypeId, connectorStyle, lotId,
      });
      unitWallEdges.push({
        orientation: 'V', lineCoord: wx1, s0: wy0, s1: wy1, kind: 'outer', outwardDir: 'E',
        archetypeA: archetypeId, connectorStyleA: connectorStyle, archetypeB: null, lotAId: lotId, lotBId: null,
      });
    } else {
      pushDividerEdge('V', wx1, wy0, wy1, cell, eCell);
    }
  }

  // Pass 2: Z0 Closed-Loop Outer Perimeter Polylines & Miter Plinth + Flush Steps
  const groundShadows: Z0GroundShadow[] = geometry.lots.map((lot) => {
    const r = getLotRect(lot);
    return { lotId: lot.id, x: r.x, y: r.y, width: r.width, height: r.height };
  });

  const outStepMap = new Map<string, DirectedPerimStep[]>();
  for (const step of directedPerimSteps) {
    const k = vKey(step.x1, step.y1);
    const arr = outStepMap.get(k);
    if (arr) arr.push(step);
    else outStepMap.set(k, [step]);
  }

  const usedStep = new Set<DirectedPerimStep>();
  const perimeterLoops: Z0PerimeterLoop[] = [];
  const outerCornerInfo = new Map<string, OuterCornerInfo>();

  let loopIdx = 0;
  for (const startStep of directedPerimSteps) {
    if (usedStep.has(startStep)) continue;
    const rawSteps: DirectedPerimStep[] = [];
    let curr: DirectedPerimStep | undefined = startStep;
    let guard = 0;
    while (curr && !usedStep.has(curr) && guard < 10000) {
      guard++;
      usedStep.add(curr);
      rawSteps.push(curr);
      const nextList: DirectedPerimStep[] | undefined = outStepMap
        .get(vKey(curr.x2, curr.y2))
        ?.filter((s) => !usedStep.has(s));
      if (!nextList || nextList.length === 0) break;
      if (nextList.length === 1) {
        curr = nextList[0];
      } else {
        const prevDx = curr.dx;
        const prevDy = curr.dy;
        nextList.sort((a, b) => (prevDx * b.dy - prevDy * b.dx) - (prevDx * a.dy - prevDy * a.dx));
        curr = nextList[0];
      }
    }
    if (rawSteps.length < 4) continue;

    interface RawPerimSpan {
      x1: number; y1: number; x2: number; y2: number;
      dx: number; dy: number; nx: number; ny: number;
      outwardDir: CardinalDir; slotId: MaterialSlotId; isEntranceNotch: boolean;
    }

    const splitUnitSteps: RawPerimSpan[] = [];
    for (const st of rawSteps) {
      const slotId = getRoomPreset(st.archetypeId).slots.foundationPlinth;
      const isH = st.dy === 0;
      if (
        entranceDoorInfo &&
        entranceDoorInfo.outwardDir === st.outwardDir &&
        Math.abs((isH ? st.y1 : st.x1) - entranceDoorInfo.lineCoord) < 1e-4
      ) {
        const minC = isH ? Math.min(st.x1, st.x2) : Math.min(st.y1, st.y2);
        const maxC = isH ? Math.max(st.x1, st.x2) : Math.max(st.y1, st.y2);
        const cuts = [minC, maxC];
        if (entranceDoorInfo.spanStart > minC + 1e-4 && entranceDoorInfo.spanStart < maxC - 1e-4) {
          cuts.push(entranceDoorInfo.spanStart);
        }
        if (entranceDoorInfo.spanEnd > minC + 1e-4 && entranceDoorInfo.spanEnd < maxC - 1e-4) {
          cuts.push(entranceDoorInfo.spanEnd);
        }
        cuts.sort((a, b) => (isH ? (st.dx > 0 ? a - b : b - a) : st.dy > 0 ? a - b : b - a));
        for (let ci = 0; ci < cuts.length - 1; ci++) {
          const cA = cuts[ci];
          const cB = cuts[ci + 1];
          const mid = (cA + cB) * 0.5;
          const inDoor = mid > entranceDoorInfo.spanStart + 1e-4 && mid < entranceDoorInfo.spanEnd - 1e-4;
          splitUnitSteps.push({
            x1: isH ? cA : st.x1, y1: isH ? st.y1 : cA,
            x2: isH ? cB : st.x2, y2: isH ? st.y2 : cB,
            dx: st.dx, dy: st.dy, nx: st.nx, ny: st.ny,
            outwardDir: st.outwardDir, slotId, isEntranceNotch: inDoor,
          });
        }
      } else {
        splitUnitSteps.push({
          x1: st.x1, y1: st.y1, x2: st.x2, y2: st.y2,
          dx: st.dx, dy: st.dy, nx: st.nx, ny: st.ny,
          outwardDir: st.outwardDir, slotId, isEntranceNotch: false,
        });
      }
    }

    const mergedSpans: RawPerimSpan[] = [];
    for (const sp of splitUnitSteps) {
      const prev = mergedSpans[mergedSpans.length - 1];
      if (prev && prev.outwardDir === sp.outwardDir && prev.slotId === sp.slotId && prev.isEntranceNotch === sp.isEntranceNotch) {
        prev.x2 = sp.x2;
        prev.y2 = sp.y2;
      } else {
        mergedSpans.push({ ...sp });
      }
    }
    if (
      mergedSpans.length > 1 &&
      mergedSpans[0].outwardDir === mergedSpans[mergedSpans.length - 1].outwardDir &&
      mergedSpans[0].slotId === mergedSpans[mergedSpans.length - 1].slotId &&
      mergedSpans[0].isEntranceNotch === mergedSpans[mergedSpans.length - 1].isEntranceNotch
    ) {
      const last = mergedSpans.pop()!;
      mergedSpans[0].x1 = last.x1;
      mergedSpans[0].y1 = last.y1;
    }

    const loopVerts: Z0PerimeterVertex[] = [];
    const n = mergedSpans.length;
    for (let i = 0; i < n; i++) {
      const prev = mergedSpans[(i - 1 + n) % n];
      const next = mergedSpans[i];
      const vx = next.x1;
      const vy = next.y1;
      const cross = prev.dx * next.dy - prev.dy * next.dx;
      const isConvex = cross > 0;
      const isConcave = cross < 0;

      const wallOuter = miterOffset(vx, vy, prev.nx, prev.ny, next.nx, next.ny, hw);
      const plinthTop = miterOffset(vx, vy, prev.nx, prev.ny, next.nx, next.ny, plinthOuterDist);
      const plinthBot = miterOffset(vx, vy, prev.nx, prev.ny, next.nx, next.ny, plinthBotDist);
      const apronOuter = miterOffset(vx, vy, prev.nx, prev.ny, next.nx, next.ny, apronOuterDist);

      loopVerts.push({
        x: vx, y: vy, nxPrev: prev.nx, nyPrev: prev.ny, nxNext: next.nx, nyNext: next.ny,
        wallOuterX: wallOuter.x, wallOuterY: wallOuter.y,
        plinthTopX: plinthTop.x, plinthTopY: plinthTop.y,
        plinthBotX: plinthBot.x, plinthBotY: plinthBot.y,
        apronOuterX: apronOuter.x, apronOuterY: apronOuter.y,
        isConvex, isConcave,
      });

      if (isConvex || isConcave) {
        outerCornerInfo.set(vKey(vx, vy), {
          isConvex, isConcave, nxPrev: prev.nx, nyPrev: prev.ny, nxNext: next.nx, nyNext: next.ny,
        });
      }
    }

    const loopSegments: Z0PlinthSegment[] = [];
    for (let i = 0; i < n; i++) {
      const sp = mergedSpans[i];
      const vA = loopVerts[i];
      const vB = loopVerts[(i + 1) % n];
      const uv = worldToCameraUV((vA.plinthTopX + vB.plinthTopX) * 0.5, (vA.plinthTopY + vB.plinthTopY) * 0.5, cx, cy, angle);
      loopSegments.push({
        id: `plinth-loop-${loopIdx}-seg-${i}`,
        x1: sp.x1, y1: sp.y1, x2: sp.x2, y2: sp.y2,
        inA: { x: vA.wallOuterX, y: vA.wallOuterY }, inB: { x: vB.wallOuterX, y: vB.wallOuterY },
        topA: { x: vA.plinthTopX, y: vA.plinthTopY }, topB: { x: vB.plinthTopX, y: vB.plinthTopY },
        botA: { x: vA.plinthBotX, y: vA.plinthBotY }, botB: { x: vB.plinthBotX, y: vB.plinthBotY },
        apronA: { x: vA.apronOuterX, y: vA.apronOuterY }, apronB: { x: vB.apronOuterX, y: vB.apronOuterY },
        outwardDir: sp.outwardDir,
        length: Math.hypot(sp.x2 - sp.x1, sp.y2 - sp.y1),
        slotId: sp.slotId,
        isCameraFront: isFrontCutawayDir(sp.outwardDir, angle),
        isEntranceNotch: sp.isEntranceNotch,
        concaveA: vA.isConcave, concaveB: vB.isConcave,
        convexA: vA.isConvex, convexB: vB.isConvex,
        exposedEndA: false, exposedEndB: false,
        depth: uv.u + uv.v,
      });
    }

    perimeterLoops.push({ id: `perimeter-loop-${loopIdx++}`, vertices: loopVerts, segments: loopSegments });
  }

  let entranceSteps: Z0EntranceSteps | null = null;
  if (entranceDoorInfo) {
    const ux = entranceDoorInfo.outwardDir === 'E' ? 1 : entranceDoorInfo.outwardDir === 'W' ? -1 : 0;
    const uy = entranceDoorInfo.outwardDir === 'S' ? 1 : entranceDoorInfo.outwardDir === 'N' ? -1 : 0;
    const uv = worldToCameraUV(
      (entranceDoorInfo.x1 + entranceDoorInfo.x2) * 0.5 + ux * (plinthOuterDist + 0.45),
      (entranceDoorInfo.y1 + entranceDoorInfo.y2) * 0.5 + uy * (plinthOuterDist + 0.45),
      cx, cy, angle
    );
    entranceSteps = {
      id: `entrance-steps-${entranceDoorInfo.id}`,
      orientation: entranceDoorInfo.orientation,
      x1: entranceDoorInfo.x1, y1: entranceDoorInfo.y1,
      x2: entranceDoorInfo.x2, y2: entranceDoorInfo.y2,
      outwardDir: entranceDoorInfo.outwardDir,
      slotId: getRoomPreset(entranceDoorInfo.archetypeId).slots.foundationPlinth,
      isCameraFront: isFrontCutawayDir(entranceDoorInfo.outwardDir, angle),
      depth: uv.u + uv.v,
    };
  }

  for (const loop of perimeterLoops) {
    const segs = loop.segments;
    for (let i = 0; i < segs.length; i++) {
      const prevSeg = segs[(i - 1 + segs.length) % segs.length];
      const nextSeg = segs[(i + 1) % segs.length];
      segs[i].exposedEndA = Boolean(prevSeg.isEntranceNotch && (!entranceSteps || entranceSteps.isCameraFront));
      segs[i].exposedEndB = Boolean(nextSeg.isEntranceNotch && (!entranceSteps || entranceSteps.isCameraFront));
    }
  }

  const plinthQueue: Z0PlinthQueueItem[] = [];
  for (const loop of perimeterLoops) {
    for (const seg of loop.segments) {
      if (seg.isEntranceNotch && (!entranceSteps || entranceSteps.isCameraFront)) continue;
      plinthQueue.push({ kind: 'plinth_seg', depth: seg.depth, segment: seg });
    }
  }
  if (entranceSteps && entranceSteps.isCameraFront) {
    plinthQueue.push({ kind: 'steps', depth: entranceSteps.depth, steps: entranceSteps });
  }
  plinthQueue.sort((a, b) => a.depth - b.depth);

  // Pass 3: Z1 Floor System
  const { subfloorSlabs, floorSkirts, floorTiles } = buildFloorSystem(geometry, angle, isDirectBoundary);

  return {
    isDirectBoundary, shiftedCells, entranceDoorInfo, internalArchSpecs, unitWallEdges,
    outerCornerInfo, groundShadows, perimeterLoops, plinthQueue, entranceSteps,
    subfloorSlabs, floorSkirts, floorTiles,
  };
}
