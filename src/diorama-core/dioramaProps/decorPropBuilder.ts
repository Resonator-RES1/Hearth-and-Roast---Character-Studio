/**
 * Hearth & Roast — Unified 3D Decor Prop Builder (`mesh_3d` / `card_animated` / `hybrid_rig`)
 *
 * Compiles all 5 mount domains (`FLOOR_CELL`, `FLOOR_DECAL`, `WALL_CELL`, `SURFACE_SLOT`,
 * `BEAM_OR_RIB`) into sculpted `@pixi/3d` `Container3D` nodes bound to Texture Pack 05A & Pack 02
 * materials, registers zero-allocation animation handles into `PropAnimator`, tags
 * `WALL_CELL` nodes for instant camera-angle culling via `wallPropCuller.ts`, and collects
 * `inkLineMeshes` so the Studio shader panel can toggle outlines cleanly.
 */

import { Container3D, FlatMaterial, Geometry3D, Material3D, Mesh3D } from '@pixi/3d';
import {
  DECOR_PROP_CATALOG,
  PlacedDecorProp,
  collectAllSurfaceSlots,
  resolveWindZoneForRoom,
} from '../dioramaSim/dioramaPlacement';
import { lotArchetypeToRoomArchetype } from '../dioramaSim/dioramaRooms';
import type { RoomArchetype } from '../dioramaSim/dioramaRooms/roomZone';
import { tileKey } from '../dioramaSpatial/gridSolver';
import {
  MaterialRegistry,
  PropMaterialId,
  enforceTranslucentDepthState,
} from '../dioramaMaterials';
import { ISO_3D_Y_SCALE } from '../dioramaSpatial/dioramaCamera/pixi3dCamera';
import type { SmartProp } from '../dioramaSim/dioramaSimTypes';
import type { SolvedWorldGeometry } from '../dioramaSpatial/types';
import {
  CARD_DEPTH_OFFSETS,
  buildCrossedFoliageCluster,
  buildWallCardRig,
} from './cardBuilder';
import { PropAnimator, hashPropPhase } from './propAnimator';
import { PropMeshCollector } from './propFactory';
import { VisibleWallFaceInfo, isWallPropVisible, resolveWallAnchorWorldPose } from './wallPropCuller';

export interface BuiltDecorSubMesh {
  mesh: Mesh3D;
  materialId: PropMaterialId;
  localCentroid: { x: number; y: number; z: number };
}

export interface BuiltDecorPropNode {
  prop: PlacedDecorProp;
  container: Container3D;
}

export interface BuiltDecorPropScene {
  root: Container3D;
  nodes: BuiltDecorPropNode[];
  subMeshes: BuiltDecorSubMesh[];
  inkLineMeshes: Mesh3D[];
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

function finalizeCollectorIntoContainer(
  collector: PropMeshCollector,
  registry: MaterialRegistry,
  target: Container3D,
  ownedGeometries: Geometry3D[],
  inkLineMeshes: Mesh3D[],
  subMeshes?: BuiltDecorSubMesh[]
): void {
  const compiled = collector.finalize();
  for (const batch of compiled.batches) {
    if (batch.vertexCount === 0 || batch.triangleCount === 0) continue;
    const geom = new Geometry3D({
      positions: batch.positions,
      normals: batch.normals,
      uvs: batch.uvs,
      indices: batch.indices,
    });
    ownedGeometries.push(geom);
    const mat = registry.getMaterial(batch.materialId);
    const mesh = new Mesh3D({ geometry: geom, material: mat });
    target.addChild(mesh);
    if (subMeshes) {
      subMeshes.push({
        mesh,
        materialId: batch.materialId,
        localCentroid: computePositionsCentroid(batch.positions),
      });
    }
  }
  if (compiled.inkOuterBatch && compiled.inkOuterBatch.triangleCount > 0) {
    const outerGeom = new Geometry3D({
      positions: compiled.inkOuterBatch.positions,
      normals: compiled.inkOuterBatch.normals,
      uvs: compiled.inkOuterBatch.uvs,
      indices: compiled.inkOuterBatch.indices,
    });
    ownedGeometries.push(outerGeom);
    const outerMesh = new Mesh3D({
      geometry: outerGeom,
      material: registry.getMaterial('ink_line'),
      castShadow: false,
      receiveShadow: false,
    });
    inkLineMeshes.push(outerMesh);
    target.addChild(outerMesh);
  } else if (compiled.inkLines.segmentCount > 0) {
    const lineGeom = new Geometry3D({
      positions: compiled.inkLines.positions,
      topology: 'line-list',
    });
    ownedGeometries.push(lineGeom);
    const lineMesh = new Mesh3D({ geometry: lineGeom, material: registry.getMaterial('ink_line') });
    inkLineMeshes.push(lineMesh);
    target.addChild(lineMesh);
  }
  if (compiled.softSeamLines.segmentCount > 0) {
    const seamGeom = new Geometry3D({
      positions: compiled.softSeamLines.positions,
      topology: 'line-list',
    });
    ownedGeometries.push(seamGeom);
    const seamMesh = new Mesh3D({
      geometry: seamGeom,
      material: registry.getMaterial('ink_soft_seam'),
      castShadow: false,
      receiveShadow: false,
    });
    inkLineMeshes.push(seamMesh);
    target.addChild(seamMesh);
  }
}

function createSmallBoxMesh(
  w: number,
  h: number,
  d: number,
  mat: Material3D | FlatMaterial,
  ownedGeometries: Geometry3D[]
): Mesh3D {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const col = new PropMeshCollector();
  col.addBox('oak_dark', -hw, -hd, -hh / ISO_3D_Y_SCALE, hw, hd, hh / ISO_3D_Y_SCALE);
  const compiled = col.finalize();
  const b = compiled.batches[0];
  const geom = new Geometry3D({
    positions: b.positions,
    normals: b.normals,
    uvs: b.uvs,
    indices: b.indices,
  });
  ownedGeometries.push(geom);
  return new Mesh3D({ geometry: geom, material: mat });
}

function createTeardropMesh(
  radius: number,
  heightT: number,
  mat: Material3D | FlatMaterial,
  ownedGeometries: Geometry3D[],
  inverted = false
): Mesh3D {
  const col = new PropMeshCollector();
  if (inverted) {
    // Hanging Edison bulb teardrop (narrow top collar, rounded wide belly, rounded bottom tip)
    col.addCylinder('oak_dark', 0, 0, -heightT * 0.5, -heightT * 0.25, radius * 0.3, radius * 0.95, 10);
    col.addCylinder('oak_dark', 0, 0, -heightT * 0.25, heightT * 0.15, radius * 0.95, radius * 0.82, 10);
    col.addCylinder('oak_dark', 0, 0, heightT * 0.15, heightT * 0.5, radius * 0.82, radius * 0.42, 10);
  } else {
    // Upright candle flame teardrop (rounded base, tapered glowing tip)
    col.addCylinder('oak_dark', 0, 0, -heightT * 0.4, 0, radius * 0.55, radius, 8);
    col.addCylinder('oak_dark', 0, 0, 0, heightT * 0.35, radius, radius * 0.55, 8);
    col.addCylinder('oak_dark', 0, 0, heightT * 0.35, heightT * 0.65, radius * 0.55, radius * 0.08, 8);
  }
  const compiled = col.finalize();
  const b = compiled.batches[0];
  const geom = new Geometry3D({
    positions: b.positions,
    normals: b.normals,
    uvs: b.uvs,
    indices: b.indices,
  });
  ownedGeometries.push(geom);
  return new Mesh3D({ geometry: geom, material: mat });
}

function resolveRoomArchetypeAt(
  wx: number,
  wy: number,
  geometry: SolvedWorldGeometry
): RoomArchetype | 'exterior' {
  const cell = geometry.tiles.get(tileKey(Math.floor(wx), Math.floor(wy)));
  if (!cell) return 'exterior';
  return lotArchetypeToRoomArchetype(cell.archetypeId);
}

/**
 * Builds the complete `@pixi/3d` décor prop scene graph for all placed `PlacedDecorProp[]`
 * across all 5 mount domains, wiring `PropAnimator` handles and initial wall culling state.
 */
export function buildDecorProps3DScene(options: {
  decorProps: readonly PlacedDecorProp[];
  smartProps: readonly SmartProp[];
  geometry: SolvedWorldGeometry;
  registry: MaterialRegistry;
  animator: PropAnimator;
  visibleWallFaces: ReadonlyMap<string, VisibleWallFaceInfo>;
}): BuiltDecorPropScene {
  const { decorProps, smartProps, geometry, registry, animator, visibleWallFaces } = options;
  const root = new Container3D();
  const nodes: BuiltDecorPropNode[] = [];
  const subMeshes: BuiltDecorSubMesh[] = [];
  const inkLineMeshes: Mesh3D[] = [];
  const ownedGeometries: Geometry3D[] = [];
  const ownedMaterials: Array<Material3D | FlatMaterial> = [];

  animator.clear();
  const resolvedSlots = collectAllSurfaceSlots(smartProps, decorProps);
  const slotMap = new Map(
    resolvedSlots.map((s) => [`${s.parentKind}:${s.parentInstanceId}:${s.slotId}`, s])
  );

  for (const prop of decorProps) {
    const entry = DECOR_PROP_CATALOG[prop.catalogId];
    if (!entry) continue;
    const resolvedStyleId = prop.styleId ?? entry.styleId;

    const container = new Container3D();
    const phaseHash = hashPropPhase(prop.instanceId);

    // 1. Resolve world-space placement & microclimate wind zone
    const swappedFp = prop.rotation === 90 || prop.rotation === 270;
    const fpW = swappedFp ? entry.footprint.height : entry.footprint.width;
    const fpH = swappedFp ? entry.footprint.width : entry.footprint.height;
    let wx = prop.tileX + fpW * 0.5;
    let wy = prop.tileY + fpH * 0.5;
    let wz = 0;
    let yawDeg = -prop.rotation;

    if (prop.mountDomain === 'WALL_CELL' && prop.wallAnchor) {
      const cols = entry.wallSizeCells?.cols ?? 1;
      const rows = entry.wallSizeCells?.rows ?? 1;
      const offsetT = entry.wallOffsetT ?? CARD_DEPTH_OFFSETS.wallBoardT;
      const pose = resolveWallAnchorWorldPose(prop.wallAnchor, cols, rows, offsetT);
      wx = pose.wx;
      wy = pose.wy;
      wz = pose.wz;
      yawDeg = (pose.yawRad * 180) / Math.PI;
    } else if (prop.mountDomain === 'SURFACE_SLOT' && prop.surfaceAnchor) {
      const slot = slotMap.get(
        `${prop.surfaceAnchor.parentKind}:${prop.surfaceAnchor.parentInstanceId}:${prop.surfaceAnchor.slotId}`
      );
      if (slot) {
        wx = slot.worldX;
        wy = slot.worldY;
        wz = slot.elevationZ;
      } else {
        continue;
      }
    } else if (prop.mountDomain === 'BEAM_OR_RIB') {
      wz = prop.beamHeightZ ?? 3.15;
    }

    container.position.set(wx, wz * ISO_3D_Y_SCALE, wy);
    container.angle.set(0, yawDeg, 0);

    const roomArch = resolveRoomArchetypeAt(wx, wy, geometry);
    const windZone = resolveWindZoneForRoom(roomArch);
    const windScale = entry.windSwayScale ?? 1.0;

    // 2. Dispatch sculpted geometry & animated cards by catalogId
    const col = new PropMeshCollector();

    switch (prop.catalogId) {
      case 'burlap_sacks': {
        // Trio of plump burlap coffee-bean sacks: two cinched with rope ties +
        // one rolled-cuff open sack overflowing with glossy roasted beans & scoop.
        // Tall rear sack
        col.addCylinder('prop_burlap', -0.15, -0.11, 0.0, 0.24, 0.22, 0.26, 12, { skipTop: true });
        col.addCylinder('prop_burlap', -0.15, -0.11, 0.24, 0.50, 0.26, 0.16, 12, { skipBottom: true });
        col.addCylinder('oak_dark', -0.15, -0.11, 0.47, 0.52, 0.145, 0.135, 10, { skipBottom: true });
        col.addCylinder('prop_burlap', -0.15, -0.11, 0.52, 0.65, 0.125, 0.185, 10, { inkTop: true, skipBottom: true });
        // Mid-height right sack
        col.addCylinder('prop_burlap', 0.17, -0.02, 0.0, 0.20, 0.20, 0.23, 12, { skipTop: true });
        col.addCylinder('prop_burlap', 0.17, -0.02, 0.20, 0.42, 0.23, 0.145, 12, { skipBottom: true });
        col.addCylinder('oak_dark', 0.17, -0.02, 0.39, 0.435, 0.135, 0.125, 10, { skipBottom: true });
        col.addCylinder('prop_burlap', 0.17, -0.02, 0.435, 0.54, 0.115, 0.165, 10, { inkTop: true, skipBottom: true });
        // Front rolled-cuff open sack filled with roasted coffee beans
        col.addCylinder('prop_burlap', -0.02, 0.18, 0.0, 0.28, 0.18, 0.20, 12, {
          topMat: 'coffee_liquid',
          skipBottom: true,
        });
        // Rolled outer cuff rim
        col.addCylinder('prop_burlap', -0.02, 0.18, 0.24, 0.31, 0.22, 0.225, 12, {
          topMat: 'coffee_liquid',
          inkTop: true,
          skipBottom: true,
        });
        col.addDome('coffee_liquid', -0.02, 0.18, 0.29, 0.18, 0.11, 10, 3);
        // Wooden bean scoop tucked into front sack
        col.addRod('oak_top', 0.02, 0.18, 0.36, 0.16, 0.28, 0.50, 0.018, 0.014, 6);
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'terracotta_planter':
      case 'potted_fiddle_leaf': {
        const isFiddle = prop.catalogId === 'potted_fiddle_leaf';
        const potMat: PropMaterialId = isFiddle ? 'prop_ceramic' : 'prop_terracotta_pot';
        const potH = isFiddle ? 0.48 : 0.42;
        const potR = isFiddle ? 0.22 : 0.23;
        // Matching drip saucer at base
        col.addCylinder(potMat, 0, 0, 0.0, 0.055, potR * 0.88, potR * 0.98, 12, {
          inkTop: true,
          skipBottom: true,
        });
        // Tapered pot body with mid decorative rib band
        col.addCylinder(potMat, 0, 0, 0.05, potH - 0.06, potR * 0.74, potR, 12, { skipBottom: true });
        col.addCylinder(potMat, 0, 0, potH * 0.52, potH * 0.58, potR * 0.92, potR * 0.94, 12, {
          skipTop: true,
          skipBottom: true,
        });
        // Heavy stepped rim collar + rich dark potting soil mound
        col.addCylinder(potMat, 0, 0, potH - 0.075, potH + 0.025, potR + 0.032, potR + 0.038, 12, {
          topMat: 'oak_dark',
          inkTop: true,
          skipBottom: true,
        });
        col.addDome('oak_dark', 0, 0, potH + 0.01, potR * 0.88, 0.06, 10, 2);
        // Woody central stem rising into foliage
        col.addCylinder('oak_dark', 0, 0, potH, potH + (isFiddle ? 0.46 : 0.24), 0.032, 0.02, 8, {
          skipBottom: true,
        });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const foliage = buildCrossedFoliageCluster({
          artId: 'broadleaf_cluster',
          widthT: isFiddle ? 0.96 : 0.82,
          heightT: isFiddle ? 1.22 : 0.88,
          pivotBottom: true,
          styleId: resolvedStyleId,
        });
        foliage.position.set(0, (potH - 0.02) * ISO_3D_Y_SCALE, 0);
        container.addChild(foliage);
        animator.register({
          kind: 'foliage_sway',
          target: foliage,
          phaseHash,
          windZone,
          windSwayScale: windScale,
          baseYawDeg: 0,
          maxAmplitudeDeg: 4.8,
        });
        break;
      }

      case 'a_frame_sign': {
        // Slanted oak A-frame café chalkboard easel with angled legs, brass hinge pins,
        // side chain strut, recessed slate boards & crisp cream border rails!
        // Four slanted outer legs meeting at top ridge
        col.addRod('oak_dark', -0.27, -0.24, 0.0, -0.27, -0.04, 0.92, 0.032, 0.030, 6);
        col.addRod('oak_dark', 0.27, -0.24, 0.0, 0.27, -0.04, 0.92, 0.032, 0.030, 6);
        col.addRod('oak_dark', -0.27, 0.24, 0.0, -0.27, 0.04, 0.92, 0.032, 0.030, 6);
        col.addRod('oak_dark', 0.27, 0.24, 0.0, 0.27, 0.04, 0.92, 0.032, 0.030, 6);
        // Sculpted top ridge cap & brass hinge bolts
        col.addBox('oak_top', -0.31, -0.065, 0.89, 0.31, 0.065, 0.96, { inkTop: true, inkVerts: true });
        col.addCylinderAlongX('prop_brass', -0.33, 0.33, 0, 0.925, 0.018, 0.018, 8);
        // Side brass spreader chains
        col.addRod('prop_brass', -0.27, -0.17, 0.28, -0.27, 0.17, 0.28, 0.01, 0.01, 6);
        col.addRod('prop_brass', 0.27, -0.17, 0.28, 0.27, 0.17, 0.28, 0.01, 0.01, 6);
        // Front & back angled wooden frame rails + recessed slate chalkboard slabs
        col.addBox('oak_top', -0.27, -0.21, 0.18, 0.27, -0.12, 0.24, { inkTop: true });
        col.addBox('oak_top', -0.27, 0.12, 0.18, 0.27, 0.21, 0.24, { inkTop: true });
        // Slanted chalkboard faces built with exact world quads
        col.addWorldQuad(
          'prop_chalkboard',
          [-0.23, 0.20, 0.22],
          [0.23, 0.20, 0.22],
          [0.23, 0.065, 0.86],
          [-0.23, 0.065, 0.86],
          [0, 0.25, 1]
        );
        col.addWorldQuad(
          'prop_chalkboard',
          [0.23, -0.20, 0.22],
          [-0.23, -0.20, 0.22],
          [-0.23, -0.065, 0.86],
          [0.23, -0.065, 0.86],
          [0, 0.25, -1]
        );
        // Backing core between the two angled faces so there's zero see-through
        col.addBox('oak_dark', -0.23, -0.06, 0.24, 0.23, 0.06, 0.86, { skipBottom: true });
        // Chalk ledge with tiny chalk sticks
        col.addBox('cream_panel', -0.12, 0.19, 0.23, -0.02, 0.22, 0.255);
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'outdoor_shrub': {
        // Low circular mossy stone planter edging + dark soil + crossed foliage cluster
        col.addCylinder('prop_terracotta_pot', 0, 0, 0.0, 0.11, 0.34, 0.36, 12, {
          topMat: 'oak_dark',
          inkTop: true,
          skipBottom: true,
        });
        col.addDome('oak_dark', 0, 0, 0.09, 0.31, 0.08, 10, 2);
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const shrub = buildCrossedFoliageCluster({
          artId: 'outdoor_shrub',
          widthT: 0.96,
          heightT: 0.82,
          pivotBottom: true,
          styleId: resolvedStyleId,
        });
        shrub.position.set(0, 0.06 * ISO_3D_Y_SCALE, 0);
        container.addChild(shrub);
        animator.register({
          kind: 'foliage_sway',
          target: shrub,
          phaseHash,
          windZone: 'patio',
          windSwayScale: windScale,
          baseYawDeg: 0,
          maxAmplitudeDeg: 5.5,
        });
        break;
      }

      case 'courtyard_olive_tree': {
        // Mediterranean banded terracotta urn with base plinth, flared lip & gnarled branching trunk
        col.addCylinder('prop_terracotta_pot', 0, 0, 0.0, 0.07, 0.25, 0.23, 12, { skipBottom: true });
        col.addCylinder('prop_terracotta_pot', 0, 0, 0.07, 0.44, 0.22, 0.31, 12, { skipBottom: true });
        col.addCylinder('prop_terracotta_pot', 0, 0, 0.24, 0.29, 0.28, 0.29, 12, {
          skipTop: true,
          skipBottom: true,
        });
        col.addCylinder('prop_terracotta_pot', 0, 0, 0.42, 0.50, 0.33, 0.34, 12, {
          topMat: 'oak_dark',
          inkTop: true,
          skipBottom: true,
        });
        // Gnarled olive trunk splitting into 3 organic limbs
        col.addRod('oak_dark', 0, 0, 0.46, 0.04, 0.02, 0.92, 0.095, 0.072, 8);
        col.addRod('oak_dark', 0.04, 0.02, 0.90, -0.14, 0.08, 1.32, 0.056, 0.036, 7);
        col.addRod('oak_dark', 0.04, 0.02, 0.90, 0.16, -0.06, 1.35, 0.054, 0.034, 7);
        col.addRod('oak_dark', 0.04, 0.02, 0.92, -0.02, -0.12, 1.28, 0.046, 0.03, 6);
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const canopy = buildCrossedFoliageCluster({
          artId: 'olive_canopy',
          widthT: 1.52,
          heightT: 1.40,
          pivotBottom: true,
          styleId: resolvedStyleId,
        });
        canopy.position.set(0, 1.04 * ISO_3D_Y_SCALE, 0);
        container.addChild(canopy);
        animator.register({
          kind: 'foliage_sway',
          target: canopy,
          phaseHash,
          windZone: 'patio',
          windSwayScale: windScale,
          baseYawDeg: 0,
          maxAmplitudeDeg: 4.4,
        });
        break;
      }

      case 'bistro_chair_cushion': {
        // Spacious 2×1-tile Cozy Bean Nest Pod (local x ∈ [-1..1], y ∈ [-0.5..0.5]):
        // wide 1.70T elliptical sculpted oak cradle bowl on 4 squat walnut bun feet,
        // oversized 1.48T cupped terracotta mochi bean-pouf (center basin z ≈ 0.33T),
        // contoured upper honey-oak rear crest, and plush wrap-around butter-cream bolster.
        const bunOffsets: Array<[number, number]> = [
          [-0.54, -0.23],
          [0.54, -0.23],
          [-0.54, 0.23],
          [0.54, 0.23],
        ];
        for (const [bx, by] of bunOffsets) {
          col.addCylinder('oak_dark', bx, by, 0.0, 0.06, 0.075, 0.088, 10, { skipBottom: true });
        }
        // Wide elliptical sculpted roasted-oak cradle base collar (1.60T × 0.82T)
        col.addEllipticalCylinder('oak_dark', 0, 0, 0.05, 0.14, 0.76, 0.38, 0.80, 0.41, 0, 18, {
          topMat: 'oak_top',
          inkTop: true,
          skipBottom: true,
        });
        // Oversized plump tufted terracotta mochi bean-pouf nestled inside the cradle bowl
        // (1.48T wide × 0.76T deep, outer rim 0.38T, cupped nest basin at ~0.325T)
        col.addEllipticalCushionPouf('terracotta_felt', 0, 0.02, 0.13, 0.25, 0.74, 0.38, 0, 18, {
          inkRim: true,
          dipCenter: 0.055,
        });
        // Sweeping elliptical crescent timber nest bowl (1.70T outer width, open front for stub feet)
        const backCenter = -Math.PI * 0.5;
        col.addEllipticalArcWall(
          'oak_dark',
          0,
          0,
          0.11,
          0.44,
          0.70,
          0.35,
          0.82,
          0.44,
          0.72,
          0.36,
          0.85,
          0.46,
          backCenter - Math.PI * 0.62,
          backCenter + Math.PI * 0.62,
          0,
          14,
          { topMat: 'oak_top', inkTop: true, skipBottom: true }
        );
        // Contoured upper honey-oak crescent rear crest sweeping behind the bean's curved back
        col.addEllipticalArcWall(
          'oak_top',
          0,
          0,
          0.44,
          0.60,
          0.72,
          0.36,
          0.85,
          0.46,
          0.74,
          0.37,
          0.86,
          0.465,
          backCenter - Math.PI * 0.42,
          backCenter + Math.PI * 0.42,
          0,
          12,
          { topMat: 'oak_top', inkTop: true, skipBottom: true }
        );
        // Plush wrap-around butter-cream crescent bolster cushion hugging the inner back curve
        col.addEllipticalArcWall(
          'cream_panel',
          0,
          0,
          0.29,
          0.52,
          0.59,
          0.28,
          0.71,
          0.36,
          0.60,
          0.29,
          0.72,
          0.365,
          backCenter - Math.PI * 0.39,
          backCenter + Math.PI * 0.39,
          0,
          12,
          { topMat: 'cream_panel', inkTop: true, inkTier: 'seam', skipBottom: true }
        );
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'woven_lounge_rug':
      case 'entry_welcome_mat': {
        const hw = entry.footprint.width * 0.46;
        const hh = entry.footprint.height * 0.46;
        const isRug = prop.catalogId === 'woven_lounge_rug';
        const matId: PropMaterialId = isRug ? 'prop_rug' : 'prop_burlap';
        const trimMat: PropMaterialId = isRug ? 'terracotta_felt' : 'oak_dark';
        // Outer braided border
        col.addBox(trimMat, -hw, -hh, 0.008, hw, hh, 0.024, { skipBottom: true, inkTop: true });
        // Raised inner woven field
        col.addBox(matId, -hw + 0.08, -hh + 0.08, 0.022, hw - 0.08, hh - 0.08, 0.032, {
          skipBottom: true,
          inkTop: false,
        });
        // Subtle center medallion for lounge rug
        if (isRug) {
          col.addBox('cream_panel', -hw * 0.42, -hh * 0.34, 0.031, hw * 0.42, hh * 0.34, 0.036, {
            skipBottom: true,
          });
          // Woven end fringe tassels along -X and +X edges
          for (let i = -3; i <= 3; i++) {
            const fy = (i / 3.4) * (hh - 0.08);
            col.addBox('cream_panel', -hw - 0.07, fy - 0.022, 0.008, -hw, fy + 0.022, 0.019, { skipBottom: true });
            col.addBox('cream_panel', hw, fy - 0.022, 0.008, hw + 0.07, fy + 0.022, 0.019, { skipBottom: true });
          }
        }
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'menu_chalkboard':
      case 'botanical_frame_art': {
        const cols = entry.wallSizeCells?.cols ?? 2;
        const rows = entry.wallSizeCells?.rows ?? 2;
        const wT = cols * 0.46;
        const hT = rows * 0.46;
        const hw = wT * 0.5;
        const hh = hT * 0.5;
        const frameThick = 0.048;
        const frameDepth = 0.048;
        const frameMat: PropMaterialId = prop.catalogId === 'menu_chalkboard' ? 'oak_dark' : 'oak_top';
        // 3D mitered wooden perimeter frame wrapping the painted wall card
        col.addBox(frameMat, -hw - frameThick, -0.01, -hh - frameThick, hw + frameThick, frameDepth, -hh, {
          inkTop: true,
        });
        col.addBox(frameMat, -hw - frameThick, -0.01, hh, hw + frameThick, frameDepth, hh + frameThick, {
          inkTop: true,
        });
        col.addBox(frameMat, -hw - frameThick, -0.01, -hh, -hw, frameDepth, hh, { inkVerts: true });
        col.addBox(frameMat, hw, -0.01, -hh, hw + frameThick, frameDepth, hh, { inkVerts: true });
        // Solid timber backing board + brass hanging nail & cord above
        col.addBox('oak_dark', -hw, -0.01, -hh, hw, 0.012, hh, { skipBottom: true });
        col.addRod('prop_brass', -hw * 0.38, 0.015, hh + frameThick, 0, 0.022, hh + frameThick + 0.14, 0.008, 0.008, 6);
        col.addRod('prop_brass', hw * 0.38, 0.015, hh + frameThick, 0, 0.022, hh + frameThick + 0.14, 0.008, 0.008, 6);
        col.addCylinderAlongY('prop_brass', 0, -0.01, 0.04, hh + frameThick + 0.14, 0.022, 0.018, 8);
        if (prop.catalogId === 'menu_chalkboard') {
          // Chalk tray lip + two sticks of chalk
          col.addBox('oak_top', -hw, 0.03, -hh - frameThick, hw, 0.095, -hh - 0.005, { inkTop: true });
          col.addBox('cream_panel', -0.14, 0.055, -hh - 0.005, -0.04, 0.08, -hh + 0.022);
          col.addBox('cream_panel', 0.05, 0.055, -hh - 0.005, 0.13, 0.08, -hh + 0.022);
        }
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const rig = buildWallCardRig({
          artId: prop.catalogId,
          widthT: wT,
          heightT: hT,
          wallOffsetT: 0.032,
          pivotTop: false,
          includeContactShadow: true,
          styleId: resolvedStyleId,
        });
        container.addChild(rig.root);
        break;
      }

      case 'floating_oak_shelf': {
        // Thick beveled honey-oak plank + wrought-iron scrolled corbel brackets +
        // varied stoneware canisters with oak knobs, stacked ceramic bowls & hammered copper pot.
        col.addBox('oak_top', -0.48, -0.01, -0.035, 0.48, 0.25, 0.045, {
          topMat: 'oak_top',
          inkTop: true,
          inkVerts: true,
        });
        // Molded front brass edge strip
        col.addBox('prop_brass', -0.48, 0.245, -0.015, 0.48, 0.26, 0.025);
        // Sculpted iron brackets with diagonal scroll braces
        for (const bx of [-0.32, 0.32]) {
          col.addBox('espresso_metal', bx - 0.022, -0.01, -0.22, bx + 0.022, 0.025, -0.035);
          col.addBox('espresso_metal', bx - 0.022, 0.01, -0.075, bx + 0.022, 0.22, -0.035);
          col.addRod('espresso_metal', bx, 0.015, -0.20, bx, 0.19, -0.06, 0.016, 0.016, 6);
        }
        // Tall cream stoneware canister + oak lid & knob
        col.addCylinder('prop_ceramic', -0.30, 0.12, 0.045, 0.27, 0.078, 0.074, 10, { inkTop: true, skipBottom: true });
        col.addCylinder('oak_dark', -0.30, 0.12, 0.27, 0.30, 0.084, 0.078, 10, { skipBottom: true });
        col.addCylinder('oak_top', -0.30, 0.12, 0.30, 0.335, 0.024, 0.03, 8, { skipBottom: true });
        // Stacked twin ceramic bowls in middle
        col.addCylinder('ceramic_white', -0.04, 0.12, 0.045, 0.125, 0.065, 0.095, 10, { inkTop: true, skipBottom: true });
        col.addCylinder('prop_terracotta_pot', -0.04, 0.12, 0.12, 0.20, 0.062, 0.088, 10, {
          inkTop: true,
          skipBottom: true,
        });
        // Small glaze jar + hammered copper spice pot on right
        col.addCylinder('prop_ceramic', 0.17, 0.12, 0.045, 0.19, 0.062, 0.056, 10, { inkTop: true, skipBottom: true });
        col.addCylinder('oak_dark', 0.17, 0.12, 0.19, 0.215, 0.066, 0.06, 10, { skipBottom: true });
        col.addCylinder('prop_copper', 0.34, 0.12, 0.045, 0.23, 0.074, 0.064, 10, { inkTop: true, skipBottom: true });
        col.addDome('prop_brass', 0.34, 0.12, 0.23, 0.064, 0.032, 10, 2);
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'brass_mug_rail': {
        // Chamfered dark-oak wall backplate + turned circular brass rail with spherical finials +
        // curved brass hooks + 4 sculpted ceramic mugs with real C-handles!
        col.addBox('oak_dark', -0.48, -0.01, -0.07, 0.48, 0.032, 0.07, {
          topMat: 'oak_top',
          inkTop: true,
          inkVerts: true,
        });
        // Two turned brass wall standoffs
        for (const sx of [-0.39, 0.39]) {
          col.addCylinderAlongY('prop_brass', sx, 0.025, 0.105, 0.0, 0.034, 0.022, 10);
        }
        // Continuous horizontal turned brass rod + decorative end finials
        col.addCylinderAlongX('prop_brass', -0.45, 0.45, 0.105, 0.0, 0.022, 0.022, 10);
        col.addCylinderAlongX('prop_copper', -0.49, -0.45, 0.105, 0.0, 0.016, 0.032, 10);
        col.addCylinderAlongX('prop_copper', 0.45, 0.49, 0.105, 0.0, 0.032, 0.016, 10);

        const mugGlazes: PropMaterialId[] = [
          'prop_ceramic',
          'ceramic_white',
          'prop_terracotta_pot',
          'prop_copper',
        ];
        const mugXs = [-0.30, -0.10, 0.10, 0.30];
        for (let i = 0; i < mugXs.length; i++) {
          const mx = mugXs[i];
          const mat = mugGlazes[i];
          // Brass S-hook descending from rail
          col.addRod('prop_brass', mx, 0.105, 0.01, mx, 0.115, -0.075, 0.011, 0.01, 6);
          // Mug handle loop hooking onto brass S-hook
          col.addRod(mat, mx, 0.115, -0.065, mx + 0.055, 0.115, -0.105, 0.014, 0.014, 6);
          col.addRod(mat, mx + 0.055, 0.115, -0.105, mx + 0.035, 0.115, -0.17, 0.014, 0.014, 6);
          // Sculpted tapered ceramic mug body hanging slightly angled
          const mugH = i % 2 === 0 ? 0.145 : 0.132;
          col.addCylinder(mat, mx - 0.01, 0.115, -0.075 - mugH, -0.075, 0.052, 0.062, 10, {
            topMat: 'oak_dark',
            inkTop: true,
          });
        }
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'hanging_wall_fern':
      case 'trailing_pothos': {
        const isPothos = prop.catalogId === 'trailing_pothos';
        const potMat: PropMaterialId = isPothos ? 'prop_ceramic' : 'prop_terracotta_pot';
        // Brass wall mounting cleat + curved hook
        col.addBox('oak_dark', -0.07, -0.01, 0.04, 0.07, 0.025, 0.22, { inkTop: true });
        col.addRod('prop_brass', 0, 0.02, 0.17, 0, 0.12, 0.14, 0.014, 0.012, 6);
        // Sculpted ribbed hanging wall planter pot
        col.addCylinder(potMat, 0, 0.10, -0.10, 0.09, 0.088, 0.125, 10, {
          topMat: 'oak_dark',
          inkTop: true,
        });
        col.addCylinder(potMat, 0, 0.10, 0.06, 0.11, 0.138, 0.142, 10, {
          topMat: 'oak_dark',
          inkTop: true,
          skipBottom: true,
        });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const rig = buildWallCardRig({
          artId: prop.catalogId,
          widthT: isPothos ? 0.58 : 0.54,
          heightT: isPothos ? 1.08 : 0.76,
          wallOffsetT: entry.wallOffsetT ?? CARD_DEPTH_OFFSETS.wallFoliageT,
          pivotTop: true,
          includeContactShadow: true,
          styleId: resolvedStyleId,
        });
        rig.root.position.set(0, (isPothos ? -0.34 : -0.19) * ISO_3D_Y_SCALE, 0.06);
        container.addChild(rig.root);

        animator.register({
          kind: 'foliage_sway',
          target: rig.swayPivot,
          phaseHash,
          windZone,
          windSwayScale: windScale,
          baseYawDeg: 0,
          maxAmplitudeDeg: isPothos ? 5.8 : 4.6,
        });
        break;
      }

      case 'cafe_wall_clock': {
        // Genuine 16-sided circular antique brass wall clock (NOT a square box!),
        // stepped bronze/brass bezel, top pocket-watch crown finial, recessed cream porcelain
        // dial, 12 miniature brass hour ticks, center brass pin & live moving hands!
        col.addCylinderAlongY('oak_dark', 0, -0.01, 0.035, 0, 0.255, 0.245, 16, { skipBack: true });
        col.addCylinderAlongY('prop_brass', 0, 0.025, 0.072, 0, 0.245, 0.228, 16, {
          frontMat: 'prop_brass',
          inkFront: true,
          skipBack: true,
        });
        // Recessed cream porcelain clock face
        col.addCylinderAlongY('ceramic_white', 0, 0.065, 0.082, 0, 0.192, 0.192, 16, {
          frontMat: 'ceramic_white',
          skipBack: true,
        });
        // Top pocket-watch crown collar & suspension bow
        col.addCylinder('prop_brass', 0, 0.045, 0.23 / ISO_3D_Y_SCALE, 0.28 / ISO_3D_Y_SCALE, 0.036, 0.028, 8);
        col.addCylinderAlongY('prop_brass', 0, 0.032, 0.058, 0.305 / ISO_3D_Y_SCALE, 0.045, 0.045, 10);
        // 12 miniature brass hour-tick studs around dial perimeter
        const tickR = 0.16;
        for (let h = 0; h < 12; h++) {
          const ang = (h / 12) * Math.PI * 2;
          const isCardinal = h % 3 === 0;
          const tx = Math.sin(ang) * tickR;
          const tz = (Math.cos(ang) * tickR) / ISO_3D_Y_SCALE;
          const rTick = isCardinal ? 0.015 : 0.009;
          col.addCylinderAlongY(isCardinal ? 'oak_dark' : 'prop_brass', tx, 0.078, 0.092, tz, rTick, rTick, 6, {
            skipBack: true,
          });
        }
        // Center brass pin boss
        col.addCylinderAlongY('prop_brass', 0, 0.082, 0.105, 0, 0.022, 0.016, 8, { skipBack: true });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const handMat = registry.getMaterial<FlatMaterial>('ink_line');
        const hourPivot = new Container3D();
        hourPivot.position.set(0, 0, 0.092);
        const hourBar = createSmallBoxMesh(0.022, 0.105 * ISO_3D_Y_SCALE, 0.012, handMat, ownedGeometries);
        hourBar.position.set(0, 0.042 * ISO_3D_Y_SCALE, 0);
        hourPivot.addChild(hourBar);

        const minPivot = new Container3D();
        minPivot.position.set(0, 0, 0.098);
        const minBar = createSmallBoxMesh(0.015, 0.145 * ISO_3D_Y_SCALE, 0.012, handMat, ownedGeometries);
        minBar.position.set(0, 0.062 * ISO_3D_Y_SCALE, 0);
        minPivot.addChild(minBar);

        container.addChild(hourPivot);
        container.addChild(minPivot);
        animator.register({ kind: 'clock', hourHand: hourPivot, minuteHand: minPivot });
        break;
      }

      case 'artisan_espresso_unit':
      case 'copper_pourover_set': {
        if (prop.catalogId === 'artisan_espresso_unit') {
          // Hero tabletop vintage brass & copper lever espresso machine
          // Four short turned feet
          for (const [fx, fy] of [
            [-0.24, -0.16],
            [0.24, -0.16],
            [-0.24, 0.18],
            [0.24, 0.18],
          ]) {
            col.addCylinder('oak_dark', fx, fy, 0.0, 0.038, 0.032, 0.026, 8, { skipBottom: true });
          }
          // Base chassis & slotted front drip tray
          col.addBox('espresso_metal', -0.27, -0.18, 0.032, 0.27, 0.22, 0.085, {
            topMat: 'espresso_metal',
            inkTop: true,
          });
          col.addBox('prop_brass', -0.22, 0.08, 0.082, 0.22, 0.21, 0.102, { topMat: 'prop_brass' });
          for (let g = -2; g <= 2; g++) {
            col.addBox('toe_kick', g * 0.085 - 0.012, 0.095, 0.10, g * 0.085 + 0.012, 0.195, 0.11);
          }
          // Sculpted brass main boiler body + arched copper side cheeks
          col.addBox('prop_brass', -0.25, -0.17, 0.085, 0.25, 0.08, 0.39, {
            topMat: 'prop_brass',
            inkTop: true,
            inkVerts: true,
          });
          col.addBox('prop_copper', -0.28, -0.15, 0.10, -0.245, 0.07, 0.37);
          col.addBox('prop_copper', 0.245, -0.15, 0.10, 0.28, 0.07, 0.37);
          // Stepped front control fascia + circular analog pressure gauge
          col.addBox('prop_brass', -0.22, 0.07, 0.25, 0.22, 0.15, 0.37, { inkTop: true });
          col.addCylinderAlongY('prop_copper', 0.0, 0.14, 0.175, 0.31, 0.044, 0.042, 12, {
            frontMat: 'ceramic_white',
            inkFront: true,
            skipBack: true,
          });
          // Twin side rotary brass steam knobs
          col.addCylinderAlongY('oak_dark', -0.14, 0.14, 0.18, 0.31, 0.024, 0.026, 8, { skipBack: true });
          col.addCylinderAlongY('oak_dark', 0.14, 0.14, 0.18, 0.31, 0.024, 0.026, 8, { skipBack: true });
          // Central brass brew group head + angled walnut portafilter handle
          col.addCylinder('prop_copper', 0.0, 0.15, 0.21, 0.27, 0.056, 0.052, 10, { skipBottom: true });
          col.addCylinder('espresso_metal', 0.0, 0.15, 0.175, 0.215, 0.045, 0.052, 10, { skipBottom: true });
          col.addRod('oak_dark', 0.0, 0.185, 0.195, 0.0, 0.315, 0.17, 0.016, 0.022, 6);
          // Articulated copper steam wand on right
          col.addRod('prop_copper', 0.21, 0.12, 0.30, 0.29, 0.17, 0.23, 0.013, 0.011, 6);
          col.addRod('prop_copper', 0.29, 0.17, 0.23, 0.26, 0.19, 0.12, 0.011, 0.009, 6);
          // Cup-warming brass gallery railing on top deck
          col.addRod('prop_brass', -0.22, -0.14, 0.44, 0.22, -0.14, 0.44, 0.01, 0.01, 6);
          col.addRod('prop_brass', -0.22, -0.14, 0.44, -0.22, 0.06, 0.44, 0.01, 0.01, 6);
          col.addRod('prop_brass', 0.22, -0.14, 0.44, 0.22, 0.06, 0.44, 0.01, 0.01, 6);
          for (const [rx, ry] of [
            [-0.22, -0.14],
            [0.22, -0.14],
            [-0.22, 0.06],
            [0.22, 0.06],
          ]) {
            col.addCylinder('prop_brass', rx, ry, 0.39, 0.445, 0.011, 0.011, 6, { skipBottom: true });
          }
          // Espresso cup brewing on drip tray + 2 warmed cups & glass hopper on top
          col.addCylinder('ceramic_white', 0.0, 0.15, 0.105, 0.165, 0.036, 0.044, 10, {
            topMat: 'coffee_liquid',
            inkTop: true,
            skipBottom: true,
          });
          col.addCylinder('prop_ceramic', -0.13, -0.04, 0.39, 0.465, 0.042, 0.038, 10, { skipBottom: true });
          col.addCylinder('prop_glass', 0.12, -0.04, 0.39, 0.52, 0.056, 0.072, 10, { inkTop: true, skipBottom: true });
          col.addCylinder('coffee_liquid', 0.12, -0.04, 0.395, 0.48, 0.046, 0.058, 10, { skipBottom: true });
          col.addDome('prop_brass', 0.12, -0.04, 0.52, 0.07, 0.025, 10, 2);
        } else {
          // Sculpted artisan copper pour-over set on beveled walnut tray
          col.addBox('oak_dark', -0.24, -0.16, 0.0, 0.24, 0.16, 0.035, {
            topMat: 'oak_top',
            inkTop: true,
            inkVerts: true,
          });
          // Brass pour-over stand arm on right side holding ceramic V60 dripper over glass carafe
          col.addCylinder('prop_brass', 0.17, -0.09, 0.035, 0.31, 0.016, 0.014, 8, { skipBottom: true });
          col.addRod('prop_brass', 0.17, -0.09, 0.295, 0.10, 0.02, 0.295, 0.012, 0.012, 6);
          col.addCylinder('prop_ceramic', 0.10, 0.02, 0.27, 0.38, 0.032, 0.082, 10, {
            topMat: 'coffee_liquid',
            inkTop: true,
            skipBottom: true,
          });
          // Glass carafe + coffee liquid beneath dripper
          col.addCylinder('coffee_liquid', 0.10, 0.02, 0.04, 0.13, 0.068, 0.058, 10, { skipBottom: true });
          col.addCylinder('prop_glass', 0.10, 0.02, 0.035, 0.22, 0.078, 0.052, 10, { inkTop: true, skipBottom: true });
          col.addCylinder('oak_dark', 0.10, 0.02, 0.18, 0.215, 0.058, 0.058, 10, { skipBottom: true });
          // Hammered copper gooseneck kettle on left
          col.addCylinder('prop_copper', -0.11, 0.01, 0.035, 0.21, 0.095, 0.062, 12, {
            topMat: 'prop_copper',
            inkTop: true,
            skipBottom: true,
          });
          col.addDome('prop_copper', -0.11, 0.01, 0.21, 0.06, 0.032, 10, 2);
          col.addCylinder('oak_dark', -0.11, 0.01, 0.24, 0.275, 0.018, 0.022, 8, { skipBottom: true });
          // Swan-neck pouring spout arching toward dripper
          col.addRod('prop_copper', -0.03, 0.01, 0.08, 0.02, 0.01, 0.21, 0.014, 0.010, 6);
          col.addRod('prop_copper', 0.02, 0.01, 0.21, 0.05, 0.01, 0.24, 0.010, 0.008, 6);
          // Carved oak kettle handle
          col.addRod('oak_dark', -0.17, 0.01, 0.18, -0.23, 0.01, 0.15, 0.014, 0.014, 6);
          col.addRod('oak_dark', -0.23, 0.01, 0.15, -0.19, 0.01, 0.07, 0.014, 0.014, 6);
        }
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        // Dual soft rising steam wisps animated via PropAnimator
        const steamMat = new FlatMaterial({
          baseColor: 0xfff8ec,
          alphaMode: 'blend',
          alpha: 0.34,
          doubleSided: true,
        });
        enforceTranslucentDepthState(steamMat, 'normal');
        ownedMaterials.push(steamMat);

        const steamBaseZ = prop.catalogId === 'artisan_espresso_unit' ? 0.44 : 0.36;
        const steamPivot = new Container3D();
        steamPivot.position.set(
          prop.catalogId === 'artisan_espresso_unit' ? 0.0 : 0.1,
          steamBaseZ * ISO_3D_Y_SCALE,
          prop.catalogId === 'artisan_espresso_unit' ? 0.12 : 0.02
        );
        const puffA = createTeardropMesh(0.036, 0.075, steamMat, ownedGeometries, false);
        const puffB = createTeardropMesh(0.028, 0.06, steamMat, ownedGeometries, false);
        puffB.position.set(0.03, 0.055 * ISO_3D_Y_SCALE, -0.02);
        steamPivot.addChild(puffA);
        steamPivot.addChild(puffB);
        container.addChild(steamPivot);
        animator.register({
          kind: 'steam',
          target: steamPivot,
          baseY: steamBaseZ * ISO_3D_Y_SCALE,
          phaseHash,
        });
        break;
      }

      case 'ceramic_jar_trio': {
        // Beveled walnut display tray + 3 varied stoneware & copper canisters with turned
        // cork/oak knobbed lids, brass label badges & a wooden scoop.
        col.addBox('oak_dark', -0.24, -0.15, 0.0, 0.24, 0.15, 0.032, {
          topMat: 'oak_top',
          inkTop: true,
        });
        // Tall glazed stoneware jar
        col.addCylinder('prop_ceramic', -0.13, -0.01, 0.032, 0.24, 0.072, 0.066, 12, { inkTop: true, skipBottom: true });
        col.addCylinder('oak_dark', -0.13, -0.01, 0.24, 0.27, 0.076, 0.07, 12, { skipBottom: true });
        col.addCylinder('oak_top', -0.13, -0.01, 0.27, 0.305, 0.022, 0.028, 8, { skipBottom: true });
        col.addBox('prop_brass', -0.165, 0.058, 0.11, -0.095, 0.074, 0.165);
        // Mid cream ceramic canister
        col.addCylinder('ceramic_white', 0.02, 0.03, 0.032, 0.20, 0.064, 0.060, 12, { inkTop: true, skipBottom: true });
        col.addCylinder('oak_dark', 0.02, 0.03, 0.20, 0.228, 0.068, 0.062, 12, { skipBottom: true });
        col.addCylinder('oak_top', 0.02, 0.03, 0.228, 0.258, 0.020, 0.025, 8, { skipBottom: true });
        col.addBox('prop_brass', -0.01, 0.086, 0.09, 0.05, 0.098, 0.14);
        // Hammered copper spice canister
        col.addCylinder('prop_copper', 0.15, -0.04, 0.032, 0.175, 0.058, 0.052, 12, { inkTop: true, skipBottom: true });
        col.addDome('prop_brass', 0.15, -0.04, 0.175, 0.054, 0.026, 10, 2);
        col.addCylinder('prop_brass', 0.15, -0.04, 0.20, 0.228, 0.014, 0.02, 8, { skipBottom: true });
        // Mini wooden coffee scoop resting along front of tray
        col.addRod('oak_top', -0.04, 0.115, 0.048, 0.12, 0.115, 0.048, 0.012, 0.01, 6);
        col.addCylinder('oak_top', -0.06, 0.115, 0.032, 0.062, 0.024, 0.028, 8, { skipBottom: true });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'counter_pastry_cloche': {
        // Turned ceramic pedestal cake stand + sculpted golden pastries +
        // true hemispherical translucent glass dome cloche crowned with glass finial!
        // Turned pedestal foot & stem
        col.addCylinder('ceramic_white', 0, 0, 0.0, 0.03, 0.115, 0.068, 12, { skipBottom: true });
        col.addCylinder('prop_ceramic', 0, 0, 0.03, 0.09, 0.042, 0.056, 10, { skipBottom: true });
        // Scalloped porcelain platter deck
        col.addCylinder('ceramic_white', 0, 0, 0.09, 0.125, 0.17, 0.215, 14, { inkTop: true, skipBottom: true });
        // Three sculpted golden patisserie pastries inside
        col.addDome('pastry_gold', -0.06, 0.03, 0.125, 0.072, 0.095, 10, 3);
        col.addDome('pastry_gold', 0.065, 0.02, 0.125, 0.066, 0.088, 10, 3);
        col.addDome('pastry_gold', 0.0, -0.065, 0.125, 0.062, 0.085, 10, 3);
        // Cream glaze drizzle caps
        col.addDome('cream_panel', -0.06, 0.03, 0.205, 0.034, 0.022, 8, 2);
        col.addDome('cream_panel', 0.065, 0.02, 0.198, 0.030, 0.020, 8, 2);
        // Translucent domed glass cloche with top handle finial
        col.addCylinder('prop_glass', 0, 0, 0.125, 0.24, 0.188, 0.182, 14, { skipTop: true, skipBottom: true });
        col.addDome('prop_glass', 0, 0, 0.24, 0.182, 0.115, 14, 3);
        col.addCylinder('prop_glass', 0, 0, 0.35, 0.405, 0.022, 0.038, 10, { inkTop: true, skipBottom: true });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);
        break;
      }

      case 'tabletop_candle': {
        // Fluted antique brass chamberstick holder with curved finger ring, turned candle cup,
        // cream pillar candle with melted wax drip lip, dark wick, sculpted teardrop flame & glow.
        col.addCylinder('prop_brass', 0, 0, 0.0, 0.022, 0.115, 0.132, 14, { inkTop: true, skipBottom: true });
        // Raised brass saucer rim lip
        col.addCylinder('prop_brass', 0, 0, 0.018, 0.042, 0.132, 0.140, 14, {
          topMat: 'prop_brass',
          inkTop: true,
          skipBottom: true,
        });
        // Curved brass chamberstick finger-loop handle on side
        col.addRod('prop_brass', 0.12, 0, 0.032, 0.19, 0, 0.068, 0.014, 0.014, 6);
        col.addRod('prop_brass', 0.19, 0, 0.068, 0.17, 0, 0.115, 0.014, 0.012, 6);
        col.addRod('prop_brass', 0.17, 0, 0.115, 0.115, 0, 0.075, 0.012, 0.012, 6);
        // Center turned brass sconce cup
        col.addCylinder('prop_copper', 0, 0, 0.02, 0.065, 0.068, 0.076, 12, { skipBottom: true });
        // Sculpted beeswax pillar candle + melted wax drip beads
        col.addCylinder('cream_panel', 0, 0, 0.06, 0.215, 0.056, 0.052, 12, { inkTop: true, skipBottom: true });
        col.addCylinder('cream_panel', 0.046, 0.012, 0.14, 0.21, 0.014, 0.016, 6, { skipBottom: true });
        col.addCylinder('cream_panel', -0.038, 0.032, 0.16, 0.21, 0.012, 0.014, 6, { skipBottom: true });
        // Charred wick
        col.addCylinder('toe_kick', 0, 0, 0.215, 0.238, 0.007, 0.006, 6, { skipBottom: true });
        finalizeCollectorIntoContainer(col, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const flameMat = new Material3D({
          baseColor: 0xffe49e,
          roughness: 0.35,
          metallic: 0,
          alphaMode: 'opaque',
          emissive: { color: 0xffc85a, strength: 1.4 },
        });
        ownedMaterials.push(flameMat);
        const flameMesh = createTeardropMesh(0.026, 0.082, flameMat, ownedGeometries, false);
        flameMesh.position.set(0, 0.268 * ISO_3D_Y_SCALE, 0);
        container.addChild(flameMesh);

        const glowMat = new FlatMaterial({
          baseColor: 0xffcf70,
          baseColorTexture: registry.getDecalTexture('radial_glow'),
          alphaMode: 'blend',
          alpha: 0.18,
          doubleSided: true,
        });
        enforceTranslucentDepthState(glowMat, 'add');
        ownedMaterials.push(glowMat);
        const glowQuad = new Mesh3D({
          geometry: new Geometry3D({
            positions: new Float32Array([-0.42, 0, -0.42, 0.42, 0, -0.42, 0.42, 0, 0.42, -0.42, 0, 0.42]),
            normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
            uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
            indices: new Uint32Array([0, 3, 2, 0, 2, 1]),
          }),
          material: glowMat,
        });
        ownedGeometries.push(glowQuad.geometry);
        glowQuad.position.set(0, 0.025 * ISO_3D_Y_SCALE, 0);
        container.addChild(glowQuad);

        animator.register({
          kind: 'candle_flicker',
          flameMesh,
          glowQuad,
          emissiveMat: flameMat,
          glowMat,
          phaseHash,
          baseGlowAlpha: 0.36,
          baseEmissiveStrength: 2.2,
        });
        break;
      }

      case 'sleeping_ginger_cat': {
        // Woven sage mini sleeping mat + curled marmalade house cat with breathing torso,
        // sculpted head, cream cheeks & paws, twin pointed ears, and sweeping curled tail.
        const matCol = new PropMeshCollector();
        matCol.addCylinder('sage_fabric', 0, 0, 0.0, 0.022, 0.27, 0.265, 14, { inkTop: true, skipBottom: true });
        finalizeCollectorIntoContainer(matCol, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const bodyPivot = new Container3D();
        // Rounded curled marmalade torso
        col.addDome('terracotta_felt', -0.02, -0.02, 0.02, 0.20, 0.165, 12, 3);
        // Subtle darker ginger tabby saddle stripe
        col.addDome('prop_copper', -0.04, -0.04, 0.07, 0.145, 0.12, 10, 2);
        // Tucked cat head with cream muzzle & twin pointed triangular ears
        col.addDome('terracotta_felt', 0.12, 0.07, 0.03, 0.105, 0.135, 10, 3);
        col.addDome('cream_panel', 0.16, 0.11, 0.03, 0.062, 0.065, 8, 2);
        // Left & right pointed ears
        col.addCylinder('terracotta_felt', 0.08, 0.03, 0.145, 0.225, 0.034, 0.006, 6, { skipBottom: true });
        col.addCylinder('terracotta_felt', 0.16, 0.03, 0.145, 0.225, 0.034, 0.006, 6, { skipBottom: true });
        // Tucked cream front paws
        col.addCylinder('cream_panel', 0.06, 0.15, 0.02, 0.068, 0.044, 0.038, 8, { skipBottom: true });
        col.addCylinder('cream_panel', 0.14, 0.15, 0.02, 0.068, 0.042, 0.036, 8, { skipBottom: true });
        // Curled segmented tail wrapping around flank with cream tip
        col.addRod('terracotta_felt', -0.17, -0.08, 0.055, -0.20, 0.08, 0.052, 0.034, 0.030, 8);
        col.addRod('terracotta_felt', -0.20, 0.08, 0.052, -0.09, 0.18, 0.048, 0.030, 0.026, 8);
        col.addRod('cream_panel', -0.09, 0.18, 0.048, 0.0, 0.19, 0.046, 0.026, 0.020, 8);
        finalizeCollectorIntoContainer(col, registry, bodyPivot, ownedGeometries, inkLineMeshes, subMeshes);
        container.addChild(bodyPivot);
        animator.register({
          kind: 'cat_breathe',
          bodyPivot,
          phaseHash,
          baseScaleY: 1,
        });
        break;
      }

      case 'glasshouse_hanging_basket': {
        // Brass ceiling canopy rose + 3 angled brass hanger chains meeting a ribbed terracotta
        // hanging bowl with stepped lip, rich potting soil & lush swaying vine canopy!
        const swayPivot = new Container3D();
        swayPivot.position.set(0, 0.10 * ISO_3D_Y_SCALE, 0);

        const basketCol = new PropMeshCollector();
        // Top brass suspension ring & short drop stem
        basketCol.addCylinder('prop_brass', 0, 0, -0.10, 0.02, 0.036, 0.052, 10);
        // Three angled brass hanger rods fanning out to pot rim
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
          const rx = Math.cos(ang) * 0.215;
          const ry = Math.sin(ang) * 0.215;
          basketCol.addRod('prop_brass', 0, 0, -0.08, rx, ry, -0.54, 0.011, 0.010, 6);
          basketCol.addCylinder('prop_brass', rx, ry, -0.57, -0.53, 0.02, 0.02, 6);
        }
        // Sculpted ribbed hanging terracotta bowl + decorative bottom finial + stepped rim
        basketCol.addCylinder('prop_terracotta_pot', 0, 0, -0.82, -0.76, 0.04, 0.13, 12, { skipTop: true });
        basketCol.addCylinder('prop_terracotta_pot', 0, 0, -0.76, -0.56, 0.13, 0.22, 12, { skipBottom: true });
        basketCol.addCylinder('prop_terracotta_pot', 0, 0, -0.58, -0.52, 0.235, 0.245, 12, {
          topMat: 'oak_dark',
          inkTop: true,
          skipBottom: true,
        });
        basketCol.addDome('oak_dark', 0, 0, -0.53, 0.21, 0.06, 10, 2);
        finalizeCollectorIntoContainer(basketCol, registry, swayPivot, ownedGeometries, inkLineMeshes, subMeshes);

        const vines = buildCrossedFoliageCluster({
          artId: 'hanging_basket_vines',
          widthT: 0.90,
          heightT: 0.84,
          pivotBottom: false,
          styleId: resolvedStyleId,
        });
        vines.position.set(0, -0.64 * ISO_3D_Y_SCALE, 0);
        swayPivot.addChild(vines);
        container.addChild(swayPivot);

        animator.register({
          kind: 'foliage_sway',
          target: swayPivot,
          phaseHash,
          windZone,
          windSwayScale: windScale,
          baseYawDeg: 0,
          maxAmplitudeDeg: 5.0,
        });
        break;
      }

      case 'glasshouse_string_lights': {
        // Brass end mounting cleats + smooth catenary wire + 5 turned brass Edison lamp sockets
        // + 5 sculpted teardrop Edison bulbs that glow warmly at Golden Hour & Twilight!
        const span = prop.spanTiles ?? entry.footprint.width;
        const bulbCount = 5;
        const cordCol = new PropMeshCollector();
        // End mounting cleats
        cordCol.addCylinder('prop_brass', -span * 0.5, 0, -0.05, 0.05, 0.032, 0.032, 8);
        cordCol.addCylinder('prop_brass', span * 0.5, 0, -0.05, 0.05, 0.032, 0.032, 8);
        // Smooth 12-segment catenary cord using thin solid espresso rods
        const segs = 12;
        for (let i = 0; i < segs; i++) {
          const f0 = i / segs - 0.5;
          const f1 = (i + 1) / segs - 0.5;
          const sag0 = -Math.cos(f0 * Math.PI) * 0.24;
          const sag1 = -Math.cos(f1 * Math.PI) * 0.24;
          cordCol.addRod('espresso_metal', f0 * span, 0, sag0, f1 * span, 0, sag1, 0.011, 0.011, 6);
        }
        // Turned brass sockets hanging along the catenary
        for (let i = 0; i < bulbCount; i++) {
          const f = (i + 0.5) / bulbCount - 0.5;
          const sag = -Math.cos(f * Math.PI) * 0.24;
          const bx = f * span;
          cordCol.addCylinder('prop_brass', bx, 0, sag - 0.065, sag + 0.01, 0.026, 0.022, 8);
        }
        finalizeCollectorIntoContainer(cordCol, registry, container, ownedGeometries, inkLineMeshes, subMeshes);

        const bulbMat = new Material3D({
          baseColor: 0xffe5a8,
          roughness: 0.25,
          metallic: 0,
          alphaMode: 'opaque',
          emissive: { color: 0xffce6b, strength: 1.0 },
        });
        ownedMaterials.push(bulbMat);

        const bulbGlowMat = new FlatMaterial({
          baseColor: 0xffd47d,
          baseColorTexture: registry.getDecalTexture('radial_glow'),
          alphaMode: 'blend',
          alpha: 0.14,
          doubleSided: true,
        });
        enforceTranslucentDepthState(bulbGlowMat, 'add');
        ownedMaterials.push(bulbGlowMat);

        for (let i = 0; i < bulbCount; i++) {
          const f = (i + 0.5) / bulbCount - 0.5;
          const sag = -Math.cos(f * Math.PI) * 0.24 - 0.115;
          const bx = f * span;
          const bulb = createTeardropMesh(0.042, 0.115, bulbMat, ownedGeometries, true);
          bulb.position.set(bx, sag * ISO_3D_Y_SCALE, 0);
          container.addChild(bulb);
        }

        // Shared canopy warm glow quad beneath string lights
        const glowQuad = new Mesh3D({
          geometry: new Geometry3D({
            positions: new Float32Array([
              -span * 0.55, 0, -0.65,
               span * 0.55, 0, -0.65,
               span * 0.55, 0,  0.65,
              -span * 0.55, 0,  0.65,
            ]),
            normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
            uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
            indices: new Uint32Array([0, 3, 2, 0, 2, 1]),
          }),
          material: bulbGlowMat,
        });
        ownedGeometries.push(glowQuad.geometry);
        glowQuad.position.set(0, -0.25 * ISO_3D_Y_SCALE, 0);
        container.addChild(glowQuad);

        animator.register({
          kind: 'candle_flicker',
          flameMesh: null,
          glowQuad,
          emissiveMat: bulbMat,
          glowMat: bulbGlowMat,
          phaseHash,
          baseGlowAlpha: 0.28,
          baseEmissiveStrength: 2.0,
        });
        break;
      }
    }

    // Apply initial camera-aware wall culling for WALL_CELL props
    container.visible = isWallPropVisible(prop, visibleWallFaces);
    root.addChild(container);
    nodes.push({ prop, container });
  }

  return {
    root,
    nodes,
    subMeshes,
    inkLineMeshes,
    ownedGeometries,
    ownedMaterials,
    dispose() {
      animator.clear();
      for (const g of ownedGeometries) {
        try {
          g.destroy?.();
        } catch {
          // Non-fatal
        }
      }
      for (const m of ownedMaterials) {
        try {
          m.destroy?.();
        } catch {
          // Non-fatal
        }
      }
      ownedGeometries.length = 0;
      ownedMaterials.length = 0;
      inkLineMeshes.length = 0;
      subMeshes.length = 0;
      root.destroy({ children: true });
    },
  };
}

/**
 * Fast visibility sync when the player rotates the camera (`SE / SW / NW / NE`):
 * toggles `.visible` on `WALL_CELL` containers without rebuilding any geometry.
 */
export function syncWallPropCullingVisibility(
  scene: BuiltDecorPropScene | null,
  visibleWallFaces: ReadonlyMap<string, VisibleWallFaceInfo>
): void {
  if (!scene) return;
  for (let i = 0; i < scene.nodes.length; i++) {
    const node = scene.nodes[i];
    if (node.prop.mountDomain === 'WALL_CELL') {
      node.container.visible = isWallPropVisible(node.prop, visibleWallFaces);
    }
  }
}
