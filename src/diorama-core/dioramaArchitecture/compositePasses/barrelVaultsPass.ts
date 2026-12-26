import { isConservatoryArchetype } from '../boundarySolver';
import {
  decomposeTilesIntoRectangularBays,
  resolveConnectorStyle,
  shouldDissolveSeam,
} from '../../dioramaSpatial/dioramaLayouts/catalog';
import { getLotRect } from '../../dioramaSpatial/gridSolver';
import { isFrontCutawayDir, worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset } from '../../dioramaMaterials/slots';
import type {
  CameraAngle,
  CardinalDir,
  ConnectorStyle,
  LotArchetypeId,
  SolvedWorldGeometry,
} from '../../dioramaSpatial/types';
import type { Z2WallSegment, Z3ArchwayOpening } from './layerContracts';
import { COMPOSITE_METRICS, HALF_WALL_THICKNESS, sKey, vKey } from './metricsAndRamps';
import type { ShiftedCell, Z4BarrelVaultRib, Z4CornerPost } from './structureContracts';

export function runBarrelVaultsAndPostsCleanupPass(params: {
  geometry: SolvedWorldGeometry;
  angle: CameraAngle;
  cx: number;
  cy: number;
  isDirectBoundary: boolean;
  shiftedCells: Map<string, ShiftedCell>;
  walls: Z2WallSegment[];
  archways: Z3ArchwayOpening[];
  cornerPosts: Z4CornerPost[];
  cornerPostVertices: Set<string>;
}): Z4BarrelVaultRib[] {
  const {
    geometry, angle, cx, cy, isDirectBoundary, shiftedCells,
    walls, archways, cornerPosts, cornerPostVertices,
  } = params;
  const hw = HALF_WALL_THICKNESS;
  const fullH = COMPOSITE_METRICS.wallHeightFull;
  const cutH = COMPOSITE_METRICS.wallHeightCutaway;

  const barrelVaults: Z4BarrelVaultRib[] = [];

  const inspectGlassSide = (
    rx: number, ry: number, rw: number, rh: number,
    lotArchetype: LotArchetypeId,
    lotConnectorStyle: ConnectorStyle | undefined,
    side: CardinalDir
  ) => {
    let total = 0;
    let nonGlassCount = 0;
    let glassPortalCount = 0;
    let mergedCount = 0;
    let outerCount = 0;

    const visit = (ix: number, iy: number) => {
      total++;
      const nbr = shiftedCells.get(sKey(ix, iy));
      if (!nbr) outerCount++;
      else if (shouldDissolveSeam(nbr.archetypeId, nbr.connectorStyle, lotArchetype, lotConnectorStyle)) mergedCount++;
      else if (isConservatoryArchetype(nbr.archetypeId, nbr.connectorStyle)) glassPortalCount++;
      else if (getRoomPreset(nbr.archetypeId, nbr.connectorStyle).perimeterProfile === 'full') nonGlassCount++;
    };

    if (side === 'N' || side === 'S') {
      const checkIy = side === 'N' ? ry - 1 : isDirectBoundary ? ry + rh : ry + rh + 1;
      const xEnd = isDirectBoundary ? rx + rw - 1 : rx + rw;
      for (let ix = rx; ix <= xEnd; ix++) visit(ix, checkIy);
    } else {
      const checkIx = side === 'W' ? rx - 1 : isDirectBoundary ? rx + rw : rx + rw + 1;
      const yEnd = isDirectBoundary ? ry + rh - 1 : ry + rh;
      for (let iy = ry; iy <= yEnd; iy++) visit(checkIx, iy);
    }

    return {
      hasNonGlassBulkhead: nonGlassCount > 0 && mergedCount === 0,
      hasGlassPortal: glassPortalCount > 0 && nonGlassCount === 0,
      allMerged: total > 0 && mergedCount === total,
      allOuter: total > 0 && outerCount === total,
    };
  };

  const rearSideY: CardinalDir = isFrontCutawayDir('S', angle) ? 'N' : 'S';
  const rearSideX: CardinalDir = isFrontCutawayDir('E', angle) ? 'W' : 'E';

  for (const lot of geometry.lots) {
    const cStyle = resolveConnectorStyle(lot.archetypeId, lot.connectorStyle);
    const preset = getRoomPreset(lot.archetypeId, cStyle);
    if (preset.roofRibStyle !== 'barrel_vault') continue;
    const bays =
      lot.paintedTiles && lot.paintedTiles.length > 0
        ? decomposeTilesIntoRectangularBays(lot.paintedTiles)
        : [getLotRect(lot)];

    for (let bayIdx = 0; bayIdx < bays.length; bayIdx++) {
      const r = bays[bayIdx];
      const sideInfo = {
        N: inspectGlassSide(r.x, r.y, r.width, r.height, lot.archetypeId, cStyle, 'N'),
        E: inspectGlassSide(r.x, r.y, r.width, r.height, lot.archetypeId, cStyle, 'E'),
        S: inspectGlassSide(r.x, r.y, r.width, r.height, lot.archetypeId, cStyle, 'S'),
        W: inspectGlassSide(r.x, r.y, r.width, r.height, lot.archetypeId, cStyle, 'W'),
      };
      const bulkheadSides = {
        N: sideInfo.N.hasNonGlassBulkhead, E: sideInfo.E.hasNonGlassBulkhead,
        S: sideInfo.S.hasNonGlassBulkhead, W: sideInfo.W.hasNonGlassBulkhead,
      };
      const mergedSides = {
        N: sideInfo.N.allMerged, E: sideInfo.E.allMerged,
        S: sideInfo.S.allMerged, W: sideInfo.W.allMerged,
      };
      const glassPortalSides = {
        N: sideInfo.N.hasGlassPortal, E: sideInfo.E.hasGlassPortal,
        S: sideInfo.S.hasGlassPortal, W: sideInfo.W.hasGlassPortal,
      };

      let eaveSide: CardinalDir;
      if (r.width > r.height) eaveSide = rearSideY;
      else if (r.height > r.width) eaveSide = rearSideX;
      else if (sideInfo[rearSideY].allOuter && !sideInfo[rearSideX].allOuter) eaveSide = rearSideY;
      else if (sideInfo[rearSideX].allOuter && !sideInfo[rearSideY].allOuter) eaveSide = rearSideX;
      else if (!sideInfo[rearSideY].allMerged) eaveSide = rearSideY;
      else eaveSide = rearSideX;

      const minPad = isDirectBoundary ? 0 : -0.5;
      const maxPad = isDirectBoundary ? 0 : 0.5;
      const bulkheadInset = isDirectBoundary ? 0 : hw;
      const uv = worldToCameraUV(r.x + r.width * 0.5, r.y + r.height * 0.5, cx, cy, angle);

      barrelVaults.push({
        id: bays.length > 1 ? `vault-${lot.id}-bay-${bayIdx}` : `vault-${lot.id}`,
        lotId: lot.id, x: r.x, y: r.y, width: r.width, height: r.height,
        clipMinX: bulkheadSides.W ? r.x + minPad + bulkheadInset : r.x + minPad,
        clipMaxX: bulkheadSides.E ? r.x + r.width + maxPad - bulkheadInset : r.x + r.width + maxPad,
        clipMinY: bulkheadSides.N ? r.y + minPad + bulkheadInset : r.y + minPad,
        clipMaxY: bulkheadSides.S ? r.y + r.height + maxPad - bulkheadInset : r.y + r.height + maxPad,
        archAxis: eaveSide === 'N' || eaveSide === 'S' ? 'Y' : 'X',
        eaveSide, eaveIsOuter: sideInfo[eaveSide].allOuter,
        insetN: bulkheadSides.N ? hw : mergedSides.N || glassPortalSides.N ? 0 : 0.05,
        insetS: bulkheadSides.S ? hw : mergedSides.S || glassPortalSides.S ? 0 : 0.05,
        insetW: bulkheadSides.W ? hw : mergedSides.W || glassPortalSides.W ? 0 : 0.05,
        insetE: bulkheadSides.E ? hw : mergedSides.E || glassPortalSides.E ? 0 : 0.05,
        bulkheadSides, mergedSides, glassPortalSides, cutawayEnabled: true,
        eaveZ: fullH, apexZ: fullH + COMPOSITE_METRICS.vaultApexRise,
        frameSlot: preset.slots.structuralFrame, glassSlot: preset.slots.glassPane,
        depth: uv.u + uv.v,
      });
    }
  }
  barrelVaults.sort((a, b) => a.depth - b.depth);

  // Anchor glasshouse barrel-vault corners in unified 0.62T masonry piers
  const vaultCornerKeys = new Set<string>();
  const postHalfM = COMPOSITE_METRICS.pierHalfSize;
  for (const vault of barrelVaults) {
    const corners: Array<[number, number]> = [
      [vault.clipMinX, vault.clipMinY], [vault.clipMaxX, vault.clipMinY],
      [vault.clipMaxX, vault.clipMaxY], [vault.clipMinX, vault.clipMaxY],
    ];
    for (const [cxV, cyV] of corners) {
      const snappedX = Math.round(cxV * 2) / 2;
      const snappedY = Math.round(cyV * 2) / 2;
      const k = vKey(snappedX, snappedY);
      vaultCornerKeys.add(k);

      const isMergedX = (Math.abs(cxV - vault.clipMinX) < 0.05 && vault.mergedSides.W) || (Math.abs(cxV - vault.clipMaxX) < 0.05 && vault.mergedSides.E);
      const isMergedY = (Math.abs(cyV - vault.clipMinY) < 0.05 && vault.mergedSides.N) || (Math.abs(cyV - vault.clipMaxY) < 0.05 && vault.mergedSides.S);
      if (isMergedX || isMergedY) continue;

      const isBulkheadX = (Math.abs(cxV - vault.clipMinX) < 0.05 && vault.bulkheadSides.W) || (Math.abs(cxV - vault.clipMaxX) < 0.05 && vault.bulkheadSides.E);
      const isBulkheadY = (Math.abs(cyV - vault.clipMinY) < 0.05 && vault.bulkheadSides.N) || (Math.abs(cyV - vault.clipMaxY) < 0.05 && vault.bulkheadSides.S);
      if (isBulkheadX && isBulkheadY) continue;

      const isFrontX = (Math.abs(cxV - vault.clipMinX) < 0.05 && isFrontCutawayDir('W', angle)) || (Math.abs(cxV - vault.clipMaxX) < 0.05 && isFrontCutawayDir('E', angle));
      const isFrontY = (Math.abs(cyV - vault.clipMinY) < 0.05 && isFrontCutawayDir('N', angle)) || (Math.abs(cyV - vault.clipMaxY) < 0.05 && isFrontCutawayDir('S', angle));
      const isDeadFrontCorner = isFrontX && isFrontY && !isBulkheadX && !isBulkheadY;

      if (!cornerPostVertices.has(k)) {
        cornerPostVertices.add(k);
        const uv = worldToCameraUV(snappedX, snappedY, cx, cy, angle);
        cornerPosts.push({
          id: isDeadFrontCorner ? `post-glass-cut-${k}` : `post-glass-${k}`,
          vx: snappedX, vy: snappedY,
          x0: snappedX - postHalfM, y0: snappedY - postHalfM,
          x1: snappedX + postHalfM, y1: snappedY + postHalfM,
          height: isDeadFrontCorner ? cutH : fullH,
          isCroppedCutaway: isDeadFrontCorner, isConcave: false,
          slotId: 'umber_timber', plinthBaseSlot: 'cut_stone', depth: uv.u + uv.v,
        });
      }
    }
  }

  // Suppress orphan Z4 corner posts with no supporting beams, vaults, or outer masonry walls
  const supportedPostKeys = new Set<string>(vaultCornerKeys);
  for (const w of walls) {
    if (w.dividerStyle === 'open_slab' || w.dividerStyle === 'low_railing') continue;
    if (w.headerBeam !== null || w.dividerStyle === 'timber_beam' || ((w.dividerStyle === 'solid' || w.dividerStyle === 'cutaway_half') && w.kind === 'outer')) {
      supportedPostKeys.add(vKey(w.x1, w.y1));
      supportedPostKeys.add(vKey(w.x2, w.y2));
    }
  }
  for (const a of archways) {
    if (a.dividerStyle === 'open_slab' || a.dividerStyle === 'low_railing') continue;
    if (a.headerBeam !== null || a.dividerStyle === 'timber_beam' || (a.dividerStyle === 'solid' && a.kind === 'entrance')) {
      supportedPostKeys.add(vKey(a.x1, a.y1));
      supportedPostKeys.add(vKey(a.x2, a.y2));
    }
  }
  for (let i = cornerPosts.length - 1; i >= 0; i--) {
    const pk = vKey(cornerPosts[i].vx, cornerPosts[i].vy);
    if (!supportedPostKeys.has(pk)) {
      cornerPosts.splice(i, 1);
      cornerPostVertices.delete(pk);
    }
  }

  return barrelVaults;
}
