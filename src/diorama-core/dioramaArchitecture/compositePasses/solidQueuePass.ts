import { worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import type { MaterialSlotId } from '../../dioramaMaterials/slots';
import type { CameraAngle, CardinalDir } from '../../dioramaSpatial/types';
import type {
  Z2CapJunction,
  Z2CapRibbon,
  Z2WallSegment,
  Z3ArchwayOpening,
} from './layerContracts';
import { HALF_WALL_THICKNESS, WALL_THICKNESS, sKey, vKey } from './metricsAndRamps';
import type {
  CompiledSolidItem,
  CompiledStructureItem,
  GraphVertex,
  ShiftedCell,
  SolidJunctionSideInfo,
  Z4CornerPost,
} from './structureContracts';

export function runSolidQueuePass(params: {
  cx: number;
  cy: number;
  angle: CameraAngle;
  shiftedCells: Map<string, ShiftedCell>;
  graphVertices: Map<string, GraphVertex>;
  walls: Z2WallSegment[];
  archways: Z3ArchwayOpening[];
  cornerPosts: Z4CornerPost[];
  capJunctions: Z2CapJunction[];
  capRibbons: Z2CapRibbon[];
  junctionSlotByKey: Map<string, MaterialSlotId>;
  wallById: Map<string, Z2WallSegment>;
  archById: Map<string, Z3ArchwayOpening>;
}): { structureQueue: CompiledStructureItem[]; solidQueue: CompiledSolidItem[] } {
  const {
    cx, cy, angle, shiftedCells, graphVertices, walls, archways, cornerPosts,
    capJunctions, capRibbons, junctionSlotByKey, wallById, archById,
  } = params;
  const hw = HALF_WALL_THICKNESS;
  const wallT = WALL_THICKNESS;

  const structureQueue: CompiledStructureItem[] = [
    ...walls.map((wall) => ({ kind: 'z2_wall' as const, depth: wall.depth, layerOrder: wall.layerOrder, wall })),
    ...archways.map((archway) => ({ kind: 'z3_archway' as const, depth: archway.depth, layerOrder: archway.layerOrder, archway })),
    ...cornerPosts.map((post) => ({ kind: 'z4_corner_post' as const, depth: post.depth, layerOrder: post.isCroppedCutaway ? 3 : 2, post })),
  ];
  structureQueue.sort((a, b) => (Math.abs(a.depth - b.depth) > 0.001 ? a.depth - b.depth : a.layerOrder - b.layerOrder));

  const computeWorldBoxUV = (x0: number, y0: number, x1: number, y1: number) => {
    const c0 = worldToCameraUV(x0, y0, cx, cy, angle);
    const c1 = worldToCameraUV(x1, y0, cx, cy, angle);
    const c2 = worldToCameraUV(x1, y1, cx, cy, angle);
    const c3 = worldToCameraUV(x0, y1, cx, cy, angle);
    const uMin = Math.min(c0.u, c1.u, c2.u, c3.u);
    const uMax = Math.max(c0.u, c1.u, c2.u, c3.u);
    const vMin = Math.min(c0.v, c1.v, c2.v, c3.v);
    const vMax = Math.max(c0.v, c1.v, c2.v, c3.v);
    return { uMin, uMax, vMin, vMax, depth: (uMin + uMax + vMin + vMax) * 0.5 };
  };

  const ribbonByEdgeId = new Map<string, Z2CapRibbon>();
  for (const r of capRibbons) ribbonByEdgeId.set(r.id.slice(4), r);

  const junctionByVKey = new Map<string, Z2CapJunction>();
  for (const j of capJunctions) junctionByVKey.set(vKey(j.vx, j.vy), j);

  const postByVKey = new Map<string, Z4CornerPost>();
  for (const p of cornerPosts) postByVKey.set(vKey(p.vx, p.vy), p);

  const rawSolids: CompiledSolidItem[] = [];

  // Solid junction columns
  const junctionKeys = new Set<string>([...junctionByVKey.keys(), ...postByVKey.keys()]);
  for (const k of junctionKeys) {
    const j = junctionByVKey.get(k) ?? null;
    const p = postByVKey.get(k) ?? null;
    const v = graphVertices.get(k);
    const vx = j?.vx ?? p?.vx ?? 0;
    const vy = j?.vy ?? p?.vy ?? 0;
    const x0 = vx - hw;
    const y0 = vy - hw;
    const x1 = vx + hw;
    const y1 = vy + hw;

    const buildSide = (dir: CardinalDir): SolidJunctionSideInfo => {
      const de = v?.dirEdges[dir];
      const w = de ? wallById.get(de.id) : undefined;
      const a = de ? archById.get(de.id) : undefined;
      const hasWall = Boolean(de);
      let wallHeight = 0;
      let wallBodySlot: MaterialSlotId | null = null;
      let wallCapSlot: MaterialSlotId | null = null;
      if (w) {
        wallHeight = Math.hypot(w.x1 - vx, w.y1 - vy) < 1e-4 ? w.heightA : w.heightB;
        wallBodySlot = w.wallBodySlot;
        wallCapSlot = w.wallCapSlot;
      } else if (a) {
        wallHeight = a.wallHeight;
        wallBodySlot = a.wallBodySlot;
        wallCapSlot = a.headerBeam ? a.headerBeam.slotId : a.wallCapSlot;
      }

      let isExteriorFace = false;
      if (!hasWall) {
        const sampleX = dir === 'E' ? vx + 0.5 : dir === 'W' ? vx - 0.5 : vx;
        const sampleY = dir === 'S' ? vy + 0.5 : dir === 'N' ? vy - 0.5 : vy;
        isExteriorFace =
          dir === 'N' || dir === 'S'
            ? !shiftedCells.has(sKey(Math.round(sampleX - 0.5), Math.round(sampleY))) &&
              !shiftedCells.has(sKey(Math.round(sampleX + 0.5), Math.round(sampleY)))
            : !shiftedCells.has(sKey(Math.round(sampleX), Math.round(sampleY - 0.5))) &&
              !shiftedCells.has(sKey(Math.round(sampleX), Math.round(sampleY + 0.5)));
      }

      const perpNegDir: CardinalDir = dir === 'N' || dir === 'S' ? 'W' : 'N';
      const perpPosDir: CardinalDir = dir === 'N' || dir === 'S' ? 'E' : 'S';
      const eNeg = v?.dirEdges[perpNegDir];
      const ePos = v?.dirEdges[perpPosDir];
      const wNeg = eNeg ? wallById.get(eNeg.id) : undefined;
      const wPos = ePos ? wallById.get(ePos.id) : undefined;
      const aNeg = eNeg ? archById.get(eNeg.id) : undefined;
      const aPos = ePos ? archById.get(ePos.id) : undefined;
      const jBody = j?.wallBodySlot ?? 'butter_cream_plaster';
      const headerBeam = wNeg?.headerBeam ?? wPos?.headerBeam ?? aNeg?.headerBeam ?? aPos?.headerBeam ?? null;

      return {
        hasWall, wallHeight, wallBodySlot, wallCapSlot, isExteriorFace,
        coplanarNeg: Boolean(!p && ((wNeg && wNeg.wallBodySlot === jBody) || (aNeg && aNeg.wallBodySlot === jBody))),
        coplanarPos: Boolean(!p && ((wPos && wPos.wallBodySlot === jBody) || (aPos && aPos.wallBodySlot === jBody))),
        hasHeaderBeam: headerBeam !== null && isExteriorFace,
        headerSlot: headerBeam?.slotId ?? null,
      };
    };

    rawSolids.push({
      kind: 'solid_junction', id: `solid-junc-${k}`, vx, vy, x0, y0, x1, y1, junction: j, post: p,
      sides: { N: buildSide('N'), E: buildSide('E'), S: buildSide('S'), W: buildSide('W') },
      ...computeWorldBoxUV(x0, y0, x1, y1), layerOrder: p ? 1 : 0,
    });
  }

  // Solid wall prisms
  for (const w of walls) {
    if (w.dividerStyle === 'open_slab') continue;
    const kA = vKey(w.x1, w.y1);
    const kB = vKey(w.x2, w.y2);
    const ribbon: Z2CapRibbon = ribbonByEdgeId.get(w.id) ?? {
      id: `frame-cap-${w.id}`, orientation: w.orientation, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2,
      length: w.length, trimStart: junctionSlotByKey.has(kA) ? hw : 0, trimEnd: junctionSlotByKey.has(kB) ? hw : 0,
      thickness: wallT, heightA: w.heightA, heightB: w.heightB, baseHeight: w.baseHeight,
      isCutaway: w.isCutaway, rampAtA: 'none', rampAtB: 'none', wallCapSlot: w.wallCapSlot,
      isTimberTop: w.dividerStyle === 'timber_beam', isArchwayCap: false,
      isOuter: w.kind === 'outer', outwardDir: w.outwardDir,
      fusedA: junctionSlotByKey.has(kA), fusedB: junctionSlotByKey.has(kB),
      sameMatA: false, sameMatB: false, passBucket: 'unified', depth: w.depth,
    };
    const isH = w.orientation === 'H';
    const x0 = isH ? w.x1 + ribbon.trimStart : w.x1 - hw;
    const x1 = isH ? w.x2 - ribbon.trimEnd : w.x1 + hw;
    const y0 = isH ? w.y1 - hw : w.y1 + ribbon.trimStart;
    const y1 = isH ? w.y1 + hw : w.y2 - ribbon.trimEnd;
    if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4) continue;
    rawSolids.push({ kind: 'solid_wall', id: `solid-${w.id}`, wall: w, ribbon, ...computeWorldBoxUV(x0, y0, x1, y1), layerOrder: w.layerOrder });
  }

  // Solid archway prisms
  for (const a of archways) {
    if (a.dividerStyle === 'open_slab' || (a.isEntranceDoor && a.isCutaway)) continue;
    const ribbon = ribbonByEdgeId.get(a.id) ?? null;
    const trimS = ribbon?.trimStart ?? (junctionSlotByKey.has(vKey(a.x1, a.y1)) ? hw : 0);
    const trimE = ribbon?.trimEnd ?? (junctionSlotByKey.has(vKey(a.x2, a.y2)) ? hw : 0);
    const isH = a.orientation === 'H';
    const x0 = isH ? a.x1 + trimS : a.x1 - hw;
    const x1 = isH ? a.x2 - trimE : a.x1 + hw;
    const y0 = isH ? a.y1 - hw : a.y1 + trimS;
    const y1 = isH ? a.y1 + hw : a.y2 - trimE;
    if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4) continue;
    rawSolids.push({ kind: 'solid_archway', id: `solid-${a.id}`, archway: a, ribbon, ...computeWorldBoxUV(x0, y0, x1, y1), layerOrder: a.layerOrder });
  }

  // Guibas-Yao 2D isometric visibility DAG topological sort
  const nSolids = rawSolids.length;
  const adj: number[][] = Array.from({ length: nSolids }, () => []);
  const inDegree = new Int32Array(nSolids);
  const EPS = 1e-4;

  for (let i = 0; i < nSolids; i++) {
    const a = rawSolids[i];
    const sxA0 = a.uMin - a.vMax;
    const sxA1 = a.uMax - a.vMin;
    for (let j = i + 1; j < nSolids; j++) {
      const b = rawSolids[j];
      const sxB0 = b.uMin - b.vMax;
      const sxB1 = b.uMax - b.vMin;
      if (sxA1 <= sxB0 + EPS || sxB1 <= sxA0 + EPS) continue;
      const aBehindB = a.uMax <= b.uMin + EPS || a.vMax <= b.vMin + EPS;
      const bBehindA = b.uMax <= a.uMin + EPS || b.vMax <= a.vMin + EPS;
      if (aBehindB && !bBehindA) { adj[i].push(j); inDegree[j]++; }
      else if (bBehindA && !aBehindB) { adj[j].push(i); inDegree[i]++; }
    }
  }

  const ready: number[] = [];
  for (let i = 0; i < nSolids; i++) if (inDegree[i] === 0) ready.push(i);
  const sortReady = () => {
    ready.sort((ia, ib) => {
      const a = rawSolids[ia];
      const b = rawSolids[ib];
      return Math.abs(a.depth - b.depth) > 0.001 ? a.depth - b.depth : a.layerOrder - b.layerOrder;
    });
  };

  const solidQueue: CompiledSolidItem[] = [];
  const emitted = new Uint8Array(nSolids);
  sortReady();

  while (ready.length > 0) {
    const curr = ready.shift()!;
    emitted[curr] = 1;
    solidQueue.push(rawSolids[curr]);
    let pushed = false;
    for (const next of adj[curr]) {
      inDegree[next]--;
      if (inDegree[next] === 0) { ready.push(next); pushed = true; }
    }
    if (pushed) sortReady();
  }

  if (solidQueue.length < nSolids) {
    const remaining: CompiledSolidItem[] = [];
    for (let i = 0; i < nSolids; i++) if (!emitted[i]) remaining.push(rawSolids[i]);
    remaining.sort((a, b) => a.depth - b.depth || a.layerOrder - b.layerOrder);
    solidQueue.push(...remaining);
  }

  return { structureQueue, solidQueue };
}
