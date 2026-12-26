/**
 * Hearth & Roast — @pixi/3d Specimen Mesh Bridge, 0.5T Sub-Grid & Adaptive Pedestals
 *
 * Translates compiled `diorama-core` geometry buffers into `@pixi/3d` `Mesh3D` nodes
 * while tracking every owned `Geometry3D`, `FlatMaterial`, and `inkLineMeshes` for
 * deterministic GPU disposal and instant ink-outline toggling.
 */

import {
  Container3D,
  CylinderGeometry,
  FlatMaterial,
  Geometry3D,
  Material3D,
  Mesh3D,
} from '@pixi/3d';
import {
  dioramaArchitecture,
  dioramaMaterials,
  dioramaPixi3DCamera,
  dioramaPlacement,
  dioramaProps,
  type CompiledCompositeScene,
  type MaterialRegistry,
} from '../../diorama-core';
import type {
  Compiled3DWorldMeshes,
  CompiledAuxiliaryMeshBatch,
} from '../../diorama-core/dioramaArchitecture';
import type { CanonicalWallSegmentDescriptor } from '../../diorama-core/dioramaSim/dioramaPlacement';
import type { SmartProp } from '../../diorama-core/dioramaSim/dioramaSimTypes';
import type { VisibleWallFaceInfo } from '../../diorama-core/dioramaProps/wallPropCuller';
import type { PedestalKind } from '../dioramaLogic/dioramaSpecimens';

const { ISO_3D_Y_SCALE, worldToPixi3D } = dioramaPixi3DCamera;
const { enforceTranslucentDepthState } = dioramaMaterials;

export interface MountedBlueprintSubMesh {
  sourceMaterialKey: string;
  mesh: Mesh3D;
  basePos: { x: number; y: number; z: number };
  localCentroid: { x: number; y: number; z: number };
  companionMeshes?: Array<{ mesh: Mesh3D; basePos: { x: number; y: number; z: number } }>;
}

export interface MountedSpecimenGroup {
  root: Container3D;
  inkLineMeshes: Mesh3D[];
  blueprintSubMeshes: MountedBlueprintSubMesh[];
  nonExplodeAuxMeshes: Mesh3D[];
  ownedGeometries: Geometry3D[];
  ownedMaterials: Array<Material3D | FlatMaterial>;
  dispose(): void;
}

function computePositionsCentroid(positions: Float32Array): { x: number; y: number; z: number } {
  const len = positions.length;
  if (len < 3) return { x: 0, y: 0, z: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < len; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
    z: (minZ + maxZ) * 0.5,
  };
}

/**
 * Picks an actual surface vertex/centroid on a merged room architectural batch
 * biased onto either the screen-left or screen-right visible wing (in SE
 * isometric coordinates where screen-right aligns with `+x - z`). This ensures
 * blueprint anchor pins land directly on real wall/post/dado/floor surfaces
 * instead of floating in empty air at the room's geometric center.
 */
const LEFT_RAIL_ROOM_SLOTS = new Set<string>([
  'umber_timber',
  'sage_metal',
  'window_glass',
  'cut_stone',
  'plaster_cap',
]);

function computeRoomSurfaceAnchor(
  slotKey: string,
  positions: Float32Array,
  indices: Uint16Array | Uint32Array
): { x: number; y: number; z: number } {
  const triCount = Math.floor(indices.length / 3);
  if (triCount === 0 || positions.length < 9) {
    return computePositionsCentroid(positions);
  }

  const preferLeft = LEFT_RAIL_ROOM_SLOTS.has(slotKey);
  const stride = Math.max(1, Math.floor(triCount / 360));
  const samples: Array<{ x: number; y: number; z: number; lateral: number }> = [];

  for (let t = 0; t < triCount; t += stride) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;
    if (i0 + 2 >= positions.length || i1 + 2 >= positions.length || i2 + 2 >= positions.length) {
      continue;
    }
    const cx = (positions[i0] + positions[i1] + positions[i2]) / 3;
    const cy = (positions[i0 + 1] + positions[i1 + 1] + positions[i2 + 1]) / 3;
    const cz = (positions[i0 + 2] + positions[i1 + 2] + positions[i2 + 2]) / 3;
    // In SE isometric view, screen-right aligns with (+x - z)
    const lateral = cx - cz;
    samples.push({ x: cx, y: cy, z: cz, lateral });
  }

  if (samples.length === 0) return computePositionsCentroid(positions);

  // Sort by lateral axis so we pick a crisp ~78% outward point on the intended wing
  samples.sort((a, b) => (preferLeft ? a.lateral - b.lateral : b.lateral - a.lateral));
  const bandStart = Math.floor(samples.length * 0.14);
  const bandEnd = Math.max(bandStart + 1, Math.floor(samples.length * 0.34));
  const band = samples.slice(bandStart, bandEnd);

  // Within the outward band, pick a mid-elevation representative point
  band.sort((a, b) => b.y - a.y);
  const chosen = band[Math.floor(band.length * 0.42)] ?? samples[0];
  return { x: chosen.x, y: chosen.y, z: chosen.z };
}

function createDisposableGroup(): {
  root: Container3D;
  inkLineMeshes: Mesh3D[];
  blueprintSubMeshes: MountedBlueprintSubMesh[];
  nonExplodeAuxMeshes: Mesh3D[];
  ownedGeometries: Geometry3D[];
  ownedMaterials: Array<Material3D | FlatMaterial>;
  finalize(): MountedSpecimenGroup;
} {
  const root = new Container3D();
  const inkLineMeshes: Mesh3D[] = [];
  const blueprintSubMeshes: MountedBlueprintSubMesh[] = [];
  const nonExplodeAuxMeshes: Mesh3D[] = [];
  const ownedGeometries: Geometry3D[] = [];
  const ownedMaterials: Array<Material3D | FlatMaterial> = [];
  return {
    root,
    inkLineMeshes,
    blueprintSubMeshes,
    nonExplodeAuxMeshes,
    ownedGeometries,
    ownedMaterials,
    finalize() {
      let disposed = false;
      return {
        root,
        inkLineMeshes,
        blueprintSubMeshes,
        nonExplodeAuxMeshes,
        ownedGeometries,
        ownedMaterials,
        dispose() {
          if (disposed) return;
          disposed = true;
          root.removeChildren();
          for (const g of ownedGeometries) {
            try {
              g.destroy();
            } catch {
              // Ignore already-destroyed geometries
            }
          }
          for (const m of ownedMaterials) {
            try {
              m.destroy();
            } catch {
              // Ignore already-destroyed materials
            }
          }
          ownedGeometries.length = 0;
          ownedMaterials.length = 0;
          inkLineMeshes.length = 0;
          blueprintSubMeshes.length = 0;
          nonExplodeAuxMeshes.length = 0;
        },
      };
    },
  };
}

function mountAuxBatch(
  batch: CompiledAuxiliaryMeshBatch | null | undefined,
  material: Material3D | FlatMaterial,
  target: Container3D,
  ownedGeometries: Geometry3D[],
  castShadow = true,
  receiveShadow = true
): Mesh3D | null {
  if (!batch || batch.vertexCount === 0 || batch.triangleCount === 0) return null;
  const geom = new Geometry3D({
    positions: batch.positions,
    normals: batch.normals,
    uvs: batch.uvs,
    indices: batch.indices,
  });
  ownedGeometries.push(geom);
  const mesh = new Mesh3D({
    geometry: geom,
    material,
    castShadow,
    receiveShadow,
  });
  target.addChild(mesh);
  return mesh;
}

/**
 * Mounts a full `Compiled3DWorldMeshes` room architecture bundle into `@pixi/3d`.
 */
export function mountCompiledRoomMeshes(
  meshes: Compiled3DWorldMeshes,
  registry: MaterialRegistry,
  enableShadows: boolean,
  showInkLines = true
): MountedSpecimenGroup {
  const group = createDisposableGroup();

  // 1. Primary architectural material batches (plaster, oak, stone, iron, etc.)
  for (const batch of meshes.batches) {
    if (batch.vertexCount === 0 || batch.triangleCount === 0) continue;
    const geom = new Geometry3D({
      positions: batch.positions,
      normals: batch.normals,
      uvs: batch.uvs,
      indices: batch.indices,
    });
    group.ownedGeometries.push(geom);
    const mat = registry.getMaterial(batch.slotId);
    const isGlass = batch.slotId === 'tinted_glass';
    const mesh = new Mesh3D({
      geometry: geom,
      material: mat,
      castShadow: enableShadows && !isGlass,
      receiveShadow: enableShadows && !isGlass,
    });
    group.root.addChild(mesh);
    group.blueprintSubMeshes.push({
      sourceMaterialKey: batch.slotId,
      mesh,
      basePos: { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
      localCentroid: computeRoomSurfaceAnchor(batch.slotId, batch.positions, batch.indices),
    });
  }

  // 2. Auxiliary architectural batches (glass glazing, brass sconces, bulbs, baseboard AO)
  const windowGlassMesh = mountAuxBatch(
    meshes.windowGlassBatch,
    registry.getMaterial('window_glass'),
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (windowGlassMesh && meshes.windowGlassBatch) {
    group.blueprintSubMeshes.push({
      sourceMaterialKey: 'window_glass',
      mesh: windowGlassMesh,
      basePos: { x: windowGlassMesh.position.x, y: windowGlassMesh.position.y, z: windowGlassMesh.position.z },
      localCentroid: computeRoomSurfaceAnchor(
        'window_glass',
        meshes.windowGlassBatch.positions,
        meshes.windowGlassBatch.indices
      ),
    });
  }

  const sconceBrassMesh = mountAuxBatch(
    meshes.sconceBrassBatch,
    registry.getMaterial('sconce_brass'),
    group.root,
    group.ownedGeometries,
    enableShadows,
    enableShadows
  );
  const sconceBulbMesh = mountAuxBatch(
    meshes.sconceBulbBatch,
    registry.getMaterial('sconce_bulb'),
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (sconceBrassMesh && meshes.sconceBrassBatch) {
    group.blueprintSubMeshes.push({
      sourceMaterialKey: 'sconce_brass',
      mesh: sconceBrassMesh,
      basePos: { x: sconceBrassMesh.position.x, y: sconceBrassMesh.position.y, z: sconceBrassMesh.position.z },
      localCentroid: computeRoomSurfaceAnchor(
        'sconce_brass',
        meshes.sconceBrassBatch.positions,
        meshes.sconceBrassBatch.indices
      ),
      companionMeshes: sconceBulbMesh
        ? [{ mesh: sconceBulbMesh, basePos: { x: sconceBulbMesh.position.x, y: sconceBulbMesh.position.y, z: sconceBulbMesh.position.z } }]
        : undefined,
    });
  }

  const sconceGlowMesh = mountAuxBatch(
    meshes.sconceGlowBatch,
    registry.getMaterial('sconce_glow'),
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (sconceGlowMesh) {
    group.nonExplodeAuxMeshes.push(sconceGlowMesh);
  }

  const baseboardAoMesh = mountAuxBatch(
    meshes.baseboardAoBatch,
    registry.getMaterial('baseboard_ao'),
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (baseboardAoMesh) {
    group.nonExplodeAuxMeshes.push(baseboardAoMesh);
  }

  // 3. 3-Tier Ligne Claire ink stroke batches:
  //    - Tier 1 Heavy (0.036T, opaque ink_line) strictly for outer architectural silhouettes
  //    - Tier 2 Soft Seam (0.011T, translucent ink_soft_seam) for interior structural seams
  //    - Tier 3 Hairline (1px WebGL line-list, whisper-soft ink_hairline) for floor grids
  const inkLineMat = registry.getMaterial('ink_line');
  const inkSoftSeamMat = registry.getMaterial('ink_soft_seam');
  const inkHeavyMesh = mountAuxBatch(
    meshes.inkHeavyBatch,
    inkLineMat,
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (inkHeavyMesh) {
    inkHeavyMesh.visible = showInkLines;
    group.inkLineMeshes.push(inkHeavyMesh);
  }
  const inkMediumMesh = mountAuxBatch(
    meshes.inkMediumBatch,
    inkSoftSeamMat,
    group.root,
    group.ownedGeometries,
    false,
    false
  );
  if (inkMediumMesh) {
    inkMediumMesh.visible = showInkLines;
    group.inkLineMeshes.push(inkMediumMesh);
  }
  if (meshes.inkLines.segmentCount > 0) {
    const lineGeom = new Geometry3D({
      positions: meshes.inkLines.positions,
      topology: 'line-list',
    });
    group.ownedGeometries.push(lineGeom);
    const lineMesh = new Mesh3D({
      geometry: lineGeom,
      material: registry.getMaterial('ink_hairline'),
      castShadow: false,
      receiveShadow: false,
    });
    lineMesh.visible = showInkLines;
    group.inkLineMeshes.push(lineMesh);
    group.root.addChild(lineMesh);
  }

  return group.finalize();
}

export interface SubGridOverlayOptions {
  showSubGrid: boolean;
  showSemanticBands: boolean;
  showOccupancyReserves: boolean;
  showBaseboardHighlight: boolean;
}

/**
 * Projects the 0.5T × 0.5T architectural wall sub-grid (Columns u=0..1, Rows v=0..7),
 * semantic band dividers, architectural opening reserves, and baseboard trim directly
 * onto visible full-height room walls in 3D space.
 */
export function buildWallSubGridOverlay(
  _scene: CompiledCompositeScene,
  canonicalWalls: readonly CanonicalWallSegmentDescriptor[],
  visibleWallFaces: ReadonlyMap<string, VisibleWallFaceInfo>,
  options: SubGridOverlayOptions
): MountedSpecimenGroup {
  const group = createDisposableGroup();
  if (!options.showSubGrid) return group.finalize();

  const gridLineVerts: number[] = [];
  const bandLineVerts: number[] = [];
  const reserveLineVerts: number[] = [];
  const baseboardLineVerts: number[] = [];

  const pushSeg = (
    arr: number[],
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) => {
    const pa = worldToPixi3D(ax, ay, az);
    const pb = worldToPixi3D(bx, by, bz);
    arr.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
  };

  const subGridClearance = 0.024;

  for (const seg of canonicalWalls) {
    const key = dioramaPlacement.canonicalEdgeKey(seg.edge);
    const face = visibleWallFaces.get(key);
    if (!face || !face.visible) continue;

    const { nx, ny } = dioramaPlacement.canonicalEdgeNormal(seg.edge);
    const isN = seg.edge.axis === 'N';

    const toWallPt = (uTile: number, wz: number): [number, number, number] => {
      if (isN) {
        return [seg.edge.x + uTile, face.planeCoord + ny * subGridClearance, wz];
      }
      return [face.planeCoord + nx * subGridClearance, seg.edge.y + uTile, wz];
    };

    for (const u of [0, 0.5, 1.0]) {
      const [ax, ay, az] = toWallPt(u, 0.02);
      const [bx, by, bz] = toWallPt(u, 3.98);
      pushSeg(gridLineVerts, ax, ay, az, bx, by, bz);
    }

    for (let v = 0; v <= 8; v++) {
      const wz = v * 0.5;
      const [ax, ay, az] = toWallPt(0, wz);
      const [bx, by, bz] = toWallPt(1, wz);
      const isMajorBand = options.showSemanticBands && (v === 1 || v === 2 || v === 5 || v === 7);
      pushSeg(isMajorBand ? bandLineVerts : gridLineVerts, ax, ay, az, bx, by, bz);
    }

    if (options.showBaseboardHighlight) {
      const [a0x, a0y, a0z] = toWallPt(0, 0.03);
      const [b0x, b0y, b0z] = toWallPt(1, 0.03);
      const [a1x, a1y, a1z] = toWallPt(0, 0.24);
      const [b1x, b1y, b1z] = toWallPt(1, 0.24);
      pushSeg(baseboardLineVerts, a0x, a0y, a0z, b0x, b0y, b0z);
      pushSeg(baseboardLineVerts, a1x, a1y, a1z, b1x, b1y, b1z);
      pushSeg(baseboardLineVerts, a0x, a0y, a0z, b1x, b1y, b1z);
    }

    if (options.showOccupancyReserves && seg.openings.length > 0) {
      for (const op of seg.openings) {
        if (op.kind === 'baseboard' || op.kind === 'wall_plate') continue;
        const u0 = op.uStart * 0.5;
        const u1 = (op.uStart + op.uSpan) * 0.5;
        const z0 = op.vStart * 0.5;
        const z1 = (op.vStart + op.vSpan) * 0.5;
        const p00 = toWallPt(u0, z0);
        const p10 = toWallPt(u1, z0);
        const p11 = toWallPt(u1, z1);
        const p01 = toWallPt(u0, z1);
        pushSeg(reserveLineVerts, p00[0], p00[1], p00[2], p10[0], p10[1], p10[2]);
        pushSeg(reserveLineVerts, p10[0], p10[1], p10[2], p11[0], p11[1], p11[2]);
        pushSeg(reserveLineVerts, p11[0], p11[1], p11[2], p01[0], p01[1], p01[2]);
        pushSeg(reserveLineVerts, p01[0], p01[1], p01[2], p00[0], p00[1], p00[2]);
        pushSeg(reserveLineVerts, p00[0], p00[1], p00[2], p11[0], p11[1], p11[2]);
      }
    }
  }

  const addLineLayer = (verts: number[], color: number, alpha: number) => {
    if (verts.length === 0) return;
    const geom = new Geometry3D({
      positions: new Float32Array(verts),
      topology: 'line-list',
    });
    const mat = new FlatMaterial({ baseColor: color, alpha });
    enforceTranslucentDepthState(mat, 'normal');
    group.ownedGeometries.push(geom);
    group.ownedMaterials.push(mat);
    group.root.addChild(
      new Mesh3D({
        geometry: geom,
        material: mat,
        castShadow: false,
        receiveShadow: false,
      })
    );
  };

  addLineLayer(gridLineVerts, 0x3fa89b, 0.52);
  addLineLayer(bandLineVerts, 0xe8b55a, 0.78);
  addLineLayer(reserveLineVerts, 0xe06844, 0.85);
  addLineLayer(baseboardLineVerts, 0xd4603a, 0.82);

  return group.finalize();
}

/**
 * Mounts compiled functional SmartProps (`buildSmartProps3DMeshBatches`) into `@pixi/3d`.
 */
export function mountCompiledSmartProps(
  smartProps: readonly SmartProp[],
  registry: MaterialRegistry,
  enableShadows: boolean,
  showInkLines = true
): MountedSpecimenGroup {
  const group = createDisposableGroup();
  if (smartProps.length === 0) return group.finalize();

  const compiled = dioramaProps.buildSmartProps3DMeshBatches(smartProps, new Map(), null, null);
  for (const batch of compiled.batches) {
    if (batch.vertexCount === 0 || batch.triangleCount === 0) continue;
    const geom = new Geometry3D({
      positions: batch.positions,
      normals: batch.normals,
      uvs: batch.uvs,
      indices: batch.indices,
    });
    group.ownedGeometries.push(geom);
    const mat = registry.getMaterial(batch.materialId);
    const isGlass = batch.materialId === 'prop_glass';
    const mesh = new Mesh3D({
      geometry: geom,
      material: mat,
      castShadow: enableShadows && !isGlass,
      receiveShadow: enableShadows && !isGlass,
    });
    group.root.addChild(mesh);
    group.blueprintSubMeshes.push({
      sourceMaterialKey: batch.materialId,
      mesh,
      basePos: { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
      localCentroid: computePositionsCentroid(batch.positions),
    });
  }

  if (compiled.inkOuterBatch && compiled.inkOuterBatch.triangleCount > 0) {
    const outerMesh = mountAuxBatch(
      compiled.inkOuterBatch,
      registry.getMaterial('ink_line'),
      group.root,
      group.ownedGeometries,
      false,
      false
    );
    if (outerMesh) {
      outerMesh.visible = showInkLines;
      group.inkLineMeshes.push(outerMesh);
    }
  } else if (compiled.inkLines.segmentCount > 0) {
    const lineGeom = new Geometry3D({
      positions: compiled.inkLines.positions,
      topology: 'line-list',
    });
    group.ownedGeometries.push(lineGeom);
    const lineMesh = new Mesh3D({
      geometry: lineGeom,
      material: registry.getMaterial('ink_line'),
      castShadow: false,
      receiveShadow: false,
    });
    lineMesh.visible = showInkLines;
    group.inkLineMeshes.push(lineMesh);
    group.root.addChild(lineMesh);
  }

  if (compiled.softSeamLines.segmentCount > 0) {
    const seamGeom = new Geometry3D({
      positions: compiled.softSeamLines.positions,
      topology: 'line-list',
    });
    group.ownedGeometries.push(seamGeom);
    const seamMesh = new Mesh3D({
      geometry: seamGeom,
      material: registry.getMaterial('ink_soft_seam'),
      castShadow: false,
      receiveShadow: false,
    });
    seamMesh.visible = showInkLines;
    group.inkLineMeshes.push(seamMesh);
    group.root.addChild(seamMesh);
  }

  return group.finalize();
}

/**
 * Builds an adaptive museum-grade architectural staging pedestal matching the selected prop's
 * mount domain:
 * - `floor_plinth`: beveled cut-stone + walnut collar + honey-oak turntable with brass trim
 * - `surface_counter` (compact): intimate sculpted walnut & honey-oak display plinth for small tabletop items
 * - `surface_counter` (host): full floor turntable beneath the counter host
 * - `wall_swatch`: proportioned butter-cream plaster vignette framed in umber timber with 0.5T sub-grid
 * - `overhead_beam`: conservatory timber & iron gallows bracket arm with diagonal knee brace
 */
export function buildAdaptivePropPedestal(
  pedestalKind: PedestalKind,
  footprint: { width: number; height: number },
  registry: MaterialRegistry,
  enableShadows: boolean,
  options?: { surfaceCompact?: boolean; showInkLines?: boolean }
): MountedSpecimenGroup {
  const group = createDisposableGroup();
  const isCompactSurface = pedestalKind === 'surface_counter' && Boolean(options?.surfaceCompact);
  const showInkLines = options?.showInkLines ?? true;
  const cx = footprint.width * 0.5;
  const cy = footprint.height * 0.5;
  const plinthRadius = isCompactSurface
    ? 0.56
    : Math.max(1.08, Math.max(footprint.width, footprint.height) * 0.68 + 0.32);

  // 1. Stepped Cut-Stone, Dark Walnut & Honey-Oak Circular Museum Plinth
  const stoneHeight = isCompactSurface ? 0.085 : 0.15;
  const woodHeight = isCompactSurface ? 0.055 : 0.085;
  const stoneGeom = new CylinderGeometry({
    radiusTop: plinthRadius,
    radiusBottom: plinthRadius + (isCompactSurface ? 0.045 : 0.075),
    height: stoneHeight,
    radialSegments: 40,
  });
  const woodGeom = new CylinderGeometry({
    radiusTop: plinthRadius - (isCompactSurface ? 0.035 : 0.055),
    radiusBottom: plinthRadius - (isCompactSurface ? 0.02 : 0.032),
    height: woodHeight,
    radialSegments: 40,
  });
  const brassRimGeom = new CylinderGeometry({
    radiusTop: plinthRadius - (isCompactSurface ? 0.022 : 0.042),
    radiusBottom: plinthRadius - (isCompactSurface ? 0.022 : 0.042),
    height: 0.018,
    radialSegments: 40,
  });
  group.ownedGeometries.push(stoneGeom, woodGeom, brassRimGeom);

  const stoneBase = new Mesh3D({
    geometry: stoneGeom,
    material: registry.getMaterial(isCompactSurface ? 'umber_timber' : 'cut_stone'),
    position: { x: cx, y: -(woodHeight + stoneHeight * 0.5), z: cy },
    castShadow: enableShadows,
    receiveShadow: enableShadows,
  });
  const oakDeck = new Mesh3D({
    geometry: woodGeom,
    material: registry.getMaterial('oak_floorboards'),
    position: { x: cx, y: -woodHeight * 0.5 - 0.002, z: cy },
    castShadow: enableShadows,
    receiveShadow: enableShadows,
  });
  const brassRim = new Mesh3D({
    geometry: brassRimGeom,
    material: registry.getMaterial('prop_brass'),
    position: { x: cx, y: -woodHeight - 0.004, z: cy },
    castShadow: false,
    receiveShadow: enableShadows,
  });
  group.root.addChild(stoneBase, brassRim, oakDeck);

  // 2. Domain-Specific Structural Mount Rig via PropMeshCollector
  const collector = new dioramaProps.PropMeshCollector();
  const subGridVerts: number[] = [];
  const pushGrid = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) => {
    const pa = worldToPixi3D(ax, ay, az);
    const pb = worldToPixi3D(bx, by, bz);
    subGridVerts.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
  };

  if (pedestalKind === 'wall_swatch') {
    const wallHalf = dioramaArchitecture.CANONICAL_WALL_HALF_T; // 0.225T (0.45T wall)
    const dadoFace = wallHalf + 0.018; // 0.243T flush dado relief
    const eaveHalf = 0.27; // 0.54T eave header
    const pierHalf = 0.31; // 0.62T flanking piers
    // Proportioned butter-cream plaster wall vignette spanning x in [-0.62, 1.62], y in [-0.225, +0.225], z in [0, 3.35]
    collector.addBox('cream_panel', -0.62, -wallHalf, 0.0, 1.62, wallHalf, 3.32, {
      inkVerts: true,
      inkTier: 'seam',
    });
    // Continuous 0.54T top eave header & flat 1.00T lower dado band (zero chair rail)
    collector.addBox('oak_dark', -0.68, -eaveHalf, 3.32, 1.68, eaveHalf, 3.52, {
      topMat: 'oak_top',
      inkTop: true,
      inkTier: 'seam',
    });
    collector.addBox('oak_dark', -0.62, -dadoFace, 0.0, 1.62, dadoFace, 1.0);
    // Flanking 0.62T framing piers
    collector.addBox('oak_dark', -0.78, -pierHalf, 0.0, -0.58, pierHalf, 3.52, {
      inkVerts: true,
      inkTier: 'seam',
    });
    collector.addBox('oak_dark', 1.58, -pierHalf, 0.0, 1.78, pierHalf, 3.52, {
      inkVerts: true,
      inkTier: 'seam',
    });

    // Subtle 0.5T x 0.5T wall sub-grid reference lines flush at 0.225T + 0.024T
    const faceY = wallHalf + 0.024;
    for (let x = -0.5; x <= 1.501; x += 0.5) {
      pushGrid(x, faceY, 0.02, x, faceY, 3.28);
    }
    for (let z = 0.0; z <= 3.001; z += 0.5) {
      pushGrid(-0.5, faceY, z, 1.5, faceY, z);
    }
  } else if (pedestalKind === 'overhead_beam') {
    // Conservatory timber & wrought-iron gallows arm suspending BEAM_OR_RIB props cleanly
    const postX = cx - Math.max(0.95, footprint.width * 0.52 + 0.45);
    const beamEndX = cx + Math.max(0.75, footprint.width * 0.52 + 0.30);
    // Cut-stone post footing + vertical umber timber post
    collector.addBox('espresso_metal', postX - 0.14, cy - 0.14, 0.0, postX + 0.14, cy + 0.14, 0.16);
    collector.addBox('oak_dark', postX - 0.11, cy - 0.11, 0.16, postX + 0.11, cy + 0.11, 2.66, {
      inkVerts: true,
      inkTier: 'seam',
    });
    // Overhead horizontal honey-oak cantilever beam
    collector.addBox('oak_top', postX - 0.15, cy - 0.10, 2.48, beamEndX, cy + 0.10, 2.66, {
      inkTop: true,
      inkVerts: true,
      inkTier: 'seam',
    });
    // True diagonal oak knee brace using addRod
    collector.addRod('oak_dark', postX + 0.06, cy, 1.98, postX + 0.56, cy, 2.50, 0.068, 0.068, 6);
    // Wrought-iron corner strap + brass suspension collar at prop center
    collector.addBox('espresso_metal', postX - 0.13, cy - 0.125, 2.46, postX + 0.13, cy + 0.125, 2.68);
    collector.addBox('prop_brass', cx - 0.08, cy - 0.12, 2.45, cx + 0.08, cy + 0.12, 2.69, {
      inkTop: true,
      inkTier: 'seam',
    });
  }

  const compiledRig = collector.finalize();
  for (const batch of compiledRig.batches) {
    if (batch.vertexCount === 0 || batch.triangleCount === 0) continue;
    const geom = new Geometry3D({
      positions: batch.positions,
      normals: batch.normals,
      uvs: batch.uvs,
      indices: batch.indices,
    });
    group.ownedGeometries.push(geom);
    group.root.addChild(
      new Mesh3D({
        geometry: geom,
        material: registry.getMaterial(batch.materialId),
        castShadow: enableShadows,
        receiveShadow: enableShadows,
      })
    );
  }

  if (compiledRig.inkOuterBatch && compiledRig.inkOuterBatch.triangleCount > 0) {
    const outerMesh = mountAuxBatch(
      compiledRig.inkOuterBatch,
      registry.getMaterial('ink_line'),
      group.root,
      group.ownedGeometries,
      false,
      false
    );
    if (outerMesh) {
      outerMesh.visible = showInkLines;
      group.inkLineMeshes.push(outerMesh);
    }
  }
  if (compiledRig.softSeamLines.segmentCount > 0) {
    const seamGeom = new Geometry3D({
      positions: compiledRig.softSeamLines.positions,
      topology: 'line-list',
    });
    group.ownedGeometries.push(seamGeom);
    const seamMesh = new Mesh3D({
      geometry: seamGeom,
      material: registry.getMaterial('ink_soft_seam'),
      castShadow: false,
      receiveShadow: false,
    });
    seamMesh.visible = showInkLines;
    group.inkLineMeshes.push(seamMesh);
    group.root.addChild(seamMesh);
  }

  if (subGridVerts.length > 0) {
    const sgGeom = new Geometry3D({
      positions: new Float32Array(subGridVerts),
      topology: 'line-list',
    });
    const sgMat = new FlatMaterial({ baseColor: 0x52b3a6, alpha: 0.32 });
    enforceTranslucentDepthState(sgMat, 'normal');
    group.ownedGeometries.push(sgGeom);
    group.ownedMaterials.push(sgMat);
    group.root.addChild(
      new Mesh3D({
        geometry: sgGeom,
        material: sgMat,
        castShadow: false,
        receiveShadow: false,
      })
    );
  }

  return group.finalize();
}

/**
 * Builds a subtle blueprint compass ring + cardinal crosshair sitting cleanly in the XZ plane
 * beneath the active diorama specimen.
 */
export function buildStageCompassRing(
  centerX: number,
  centerY: number,
  radius: number
): MountedSpecimenGroup {
  const group = createDisposableGroup();
  const outerVerts: number[] = [];
  const innerVerts: number[] = [];

  const segments = 64;
  const rOuter = radius;
  const rInner = radius * 0.86;
  const yPlane = -0.24 * ISO_3D_Y_SCALE;

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    outerVerts.push(
      centerX + Math.cos(a0) * rOuter,
      yPlane,
      centerY + Math.sin(a0) * rOuter,
      centerX + Math.cos(a1) * rOuter,
      yPlane,
      centerY + Math.sin(a1) * rOuter
    );
    if (i % 2 === 0) {
      innerVerts.push(
        centerX + Math.cos(a0) * rInner,
        yPlane,
        centerY + Math.sin(a0) * rInner,
        centerX + Math.cos(a1) * rInner,
        yPlane,
        centerY + Math.sin(a1) * rInner
      );
    }
  }

  const tickIn = rInner * 0.94;
  const tickOut = rOuter * 1.1;
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    outerVerts.push(
      centerX + c * tickIn,
      yPlane,
      centerY + s * tickIn,
      centerX + c * tickOut,
      yPlane,
      centerY + s * tickOut
    );
  }

  const outerGeom = new Geometry3D({
    positions: new Float32Array(outerVerts),
    topology: 'line-list',
  });
  const outerMat = new FlatMaterial({ baseColor: 0x52b3a6, alpha: 0.24 });
  enforceTranslucentDepthState(outerMat, 'normal');

  const innerGeom = new Geometry3D({
    positions: new Float32Array(innerVerts),
    topology: 'line-list',
  });
  const innerMat = new FlatMaterial({ baseColor: 0xd4a472, alpha: 0.18 });
  enforceTranslucentDepthState(innerMat, 'normal');

  group.ownedGeometries.push(outerGeom, innerGeom);
  group.ownedMaterials.push(outerMat, innerMat);

  group.root.addChild(
    new Mesh3D({ geometry: outerGeom, material: outerMat, castShadow: false, receiveShadow: false }),
    new Mesh3D({ geometry: innerGeom, material: innerMat, castShadow: false, receiveShadow: false })
  );

  return group.finalize();
}
