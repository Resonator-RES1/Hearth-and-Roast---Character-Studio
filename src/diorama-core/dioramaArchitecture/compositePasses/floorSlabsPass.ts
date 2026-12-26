import { decomposeTilesIntoRectangularBays } from '../../dioramaSpatial/dioramaLayouts/catalog';
import { getLotRect } from '../../dioramaSpatial/gridSolver';
import { worldToCameraUV } from '../../dioramaSpatial/dioramaCamera/isoProjection';
import { getRoomPreset } from '../../dioramaMaterials/slots';
import type { CameraAngle, SolvedWorldGeometry } from '../../dioramaSpatial/types';
import type { Z1FloorSkirt, Z1FloorTile, Z1SubfloorSlab } from './layerContracts';
import { HALF_WALL_THICKNESS } from './metricsAndRamps';

/**
 * Pass 3: Builds Z1 subfloor slabs, floor skirts, and depth-sorted floor tiles.
 */
export function buildFloorSystem(
  geometry: SolvedWorldGeometry,
  angle: CameraAngle,
  isDirectBoundary: boolean
): {
  subfloorSlabs: Z1SubfloorSlab[];
  floorSkirts: Z1FloorSkirt[];
  floorTiles: Z1FloorTile[];
} {
  const cx = geometry.bounds.centerX;
  const cy = geometry.bounds.centerY;
  const hw = HALF_WALL_THICKNESS;
  const subfloorSlabs: Z1SubfloorSlab[] = [];
  const floorSkirts: Z1FloorSkirt[] = [];
  const skirtPad = isDirectBoundary ? 0 : 0.5 - hw;

  for (const lot of geometry.lots) {
    const preset = getRoomPreset(lot.archetypeId, lot.connectorStyle);
    const bays =
      lot.paintedTiles && lot.paintedTiles.length > 0
        ? decomposeTilesIntoRectangularBays(lot.paintedTiles)
        : [getLotRect(lot)];
    for (const r of bays) {
      subfloorSlabs.push({
        lotId: lot.id,
        archetypeId: lot.archetypeId,
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        floorSlot: preset.slots.floorSurface,
      });
      floorSkirts.push({
        lotId: lot.id,
        x: r.x - skirtPad,
        y: r.y - skirtPad,
        width: r.width + skirtPad * 2,
        height: r.height + skirtPad * 2,
        floorSlot: preset.slots.floorSurface,
      });
    }
  }

  for (const cell of geometry.tiles.values()) {
    if (cell.role === 'interior') continue;
    const preset = getRoomPreset(cell.archetypeId, cell.connectorStyle);
    subfloorSlabs.push({
      lotId: cell.lotId,
      archetypeId: cell.archetypeId,
      x: cell.x,
      y: cell.y,
      width: 1,
      height: 1,
      floorSlot: preset.slots.floorSurface,
    });
  }

  const floorTiles: Z1FloorTile[] = Array.from(geometry.tiles.values())
    .map((cell) => {
      const uv = worldToCameraUV(cell.x + 0.5, cell.y + 0.5, cx, cy, angle);
      const preset = getRoomPreset(cell.archetypeId, cell.connectorStyle);
      return { cell, floorSlot: preset.slots.floorSurface, depth: uv.u + uv.v };
    })
    .sort((a, b) => a.depth - b.depth);

  return { subfloorSlabs, floorSkirts, floorTiles };
}
