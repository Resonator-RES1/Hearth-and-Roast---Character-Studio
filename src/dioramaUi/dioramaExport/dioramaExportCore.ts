/**
 * Hearth & Roast — Pure Headless Diorama Export Center Core (Rooms & Props)
 *
 * Zero React, DOM, or Vite `?raw` dependencies so every serializer, parser,
 * Wavefront OBJ exporter, CRC-32 manifest, and STORE ZIP assembler is 100%
 * verifiable in automated `node:test` suites.
 */

import { dioramaProps, dioramaStyles, dioramaSwatches } from '../../diorama-core';
import type { TexturePackConfig } from '../../diorama-core/dioramaMaterials';
import type { WindZoneId } from '../../diorama-core/dioramaSim/dioramaPlacement';
import type { CameraAngle, LotRotation } from '../../diorama-core/dioramaSpatial/types';
import type { StylePackId, SwatchOverridesRecord } from '../../diorama-core/swatches';
import {
  buildStoreZip,
  computeCrc32,
  type ZipEntryInput,
} from '../../shell/zipStore';
import type { ExportModuleRecord, RecentRevisionHint } from '../../shell/exportDelta';
import {
  serializeBlueprintComposite,
  type BlueprintMaterialSlot,
  type BlueprintSlotOverridesMap,
} from '../dioramaBlueprint/materialSlot';
import {
  LIGHTING_RIG_PRESETS,
  SHADER_MODE_OPTIONS,
  type DioramaLightingPresetId,
  type EvaluatedLightingRig,
  type UnifiedLightingShaderConfig,
} from '../dioramaLogic/dioramaShaderSystem';
import {
  ROOM_SPECIMEN_OPTIONS,
  buildPropConfigJson,
  buildRoomConfigJson,
  buildUnifiedPropCatalog,
  type CompiledRoomSpecimen,
  type PedestalKind,
  type PropSpecimenSceneInputs,
  type RoomFootprintPreset,
  type RoomSpecimenConfig,
  type RoomSpecimenPresetId,
  type UnifiedPropItem,
} from '../dioramaLogic/dioramaSpecimens';
import type { DioramaShaderMode } from '../../diorama-core/dioramaMaterials';

export { buildStoreZip, computeCrc32, type ZipEntryInput };

export const DIORAMA_ENGINE_VERSION = 'diorama-engine-2026.12.9' as const;

export type DioramaExportDomain = 'rooms' | 'props';

// ============================================================================
// 1. Wavefront OBJ 3D Geometry Serializer
// ============================================================================

export interface ObjMeshBatchInput {
  groupName: string;
  positions: Float32Array | ArrayLike<number>;
  normals?: Float32Array | ArrayLike<number> | null;
  uvs?: Float32Array | ArrayLike<number> | null;
  indices?: Uint16Array | Uint32Array | ArrayLike<number> | null;
  offset?: { x: number; y: number; z: number };
}

function fmtObjNum(v: number): string {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-6) return '0';
  return Number(v.toFixed(5)).toString();
}

function sanitizeObjGroup(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'mesh';
}

/**
 * Serializes one or more indexed or non-indexed triangle mesh batches into a
 * clean Wavefront `.obj` string grouped by material/component slot.
 */
export function serializeMeshBatchesToObj(
  assetName: string,
  batches: readonly ObjMeshBatchInput[]
): string {
  const lines: string[] = [
    `# Hearth & Roast Diorama Studio — Wavefront OBJ Export`,
    `# Asset: ${assetName}`,
    `# Engine: ${DIORAMA_ENGINE_VERSION}`,
    `o ${sanitizeObjGroup(assetName)}`,
  ];

  let vOffset = 1;
  let vnOffset = 1;
  let vtOffset = 1;

  for (const batch of batches) {
    const pos = batch.positions;
    const vertCount = Math.floor(pos.length / 3);
    if (vertCount === 0) continue;

    const ox = batch.offset?.x ?? 0;
    const oy = batch.offset?.y ?? 0;
    const oz = batch.offset?.z ?? 0;

    const grp = sanitizeObjGroup(batch.groupName);
    lines.push('', `g ${grp}`, `usemtl ${grp}`);

    for (let i = 0; i < vertCount; i++) {
      const idx = i * 3;
      lines.push(
        `v ${fmtObjNum(pos[idx] + ox)} ${fmtObjNum(pos[idx + 1] + oy)} ${fmtObjNum(pos[idx + 2] + oz)}`
      );
    }

    const hasNormals = Boolean(batch.normals && batch.normals.length >= vertCount * 3);
    if (hasNormals && batch.normals) {
      for (let i = 0; i < vertCount; i++) {
        const idx = i * 3;
        lines.push(
          `vn ${fmtObjNum(batch.normals[idx])} ${fmtObjNum(batch.normals[idx + 1])} ${fmtObjNum(batch.normals[idx + 2])}`
        );
      }
    }

    const hasUvs = Boolean(batch.uvs && batch.uvs.length >= vertCount * 2);
    if (hasUvs && batch.uvs) {
      for (let i = 0; i < vertCount; i++) {
        const idx = i * 2;
        lines.push(`vt ${fmtObjNum(batch.uvs[idx])} ${fmtObjNum(batch.uvs[idx + 1])}`);
      }
    }

    const formatVert = (localIdx: number): string => {
      const vi = vOffset + localIdx;
      if (hasUvs && hasNormals) return `${vi}/${vtOffset + localIdx}/${vnOffset + localIdx}`;
      if (hasUvs) return `${vi}/${vtOffset + localIdx}`;
      if (hasNormals) return `${vi}//${vnOffset + localIdx}`;
      return `${vi}`;
    };

    if (batch.indices && batch.indices.length >= 3) {
      const triCount = Math.floor(batch.indices.length / 3);
      for (let t = 0; t < triCount; t++) {
        const a = batch.indices[t * 3];
        const b = batch.indices[t * 3 + 1];
        const c = batch.indices[t * 3 + 2];
        lines.push(`f ${formatVert(a)} ${formatVert(b)} ${formatVert(c)}`);
      }
    } else {
      const triCount = Math.floor(vertCount / 3);
      for (let t = 0; t < triCount; t++) {
        const a = t * 3;
        lines.push(`f ${formatVert(a)} ${formatVert(a + 1)} ${formatVert(a + 2)}`);
      }
    }

    vOffset += vertCount;
    if (hasNormals) vnOffset += vertCount;
    if (hasUvs) vtOffset += vertCount;
  }

  return `${lines.join('\n')}\n`;
}

export function exportRoomSpecimenToObj(specimen: CompiledRoomSpecimen): string {
  const batches: ObjMeshBatchInput[] = [];
  for (const batch of specimen.meshes.batches) {
    if (batch.vertexCount === 0 || batch.triangleCount === 0) continue;
    batches.push({
      groupName: batch.slotId,
      positions: batch.positions,
      normals: batch.normals,
      uvs: batch.uvs,
      indices: batch.indices,
    });
  }
  if (specimen.meshes.windowGlassBatch && specimen.meshes.windowGlassBatch.triangleCount > 0) {
    batches.push({
      groupName: 'window_glass',
      positions: specimen.meshes.windowGlassBatch.positions,
      normals: specimen.meshes.windowGlassBatch.normals,
      uvs: specimen.meshes.windowGlassBatch.uvs,
      indices: specimen.meshes.windowGlassBatch.indices,
    });
  }
  if (specimen.meshes.sconceBrassBatch && specimen.meshes.sconceBrassBatch.triangleCount > 0) {
    batches.push({
      groupName: 'sconce_brass',
      positions: specimen.meshes.sconceBrassBatch.positions,
      normals: specimen.meshes.sconceBrassBatch.normals,
      uvs: specimen.meshes.sconceBrassBatch.uvs,
      indices: specimen.meshes.sconceBrassBatch.indices,
    });
  }
  if (specimen.meshes.sconceBulbBatch && specimen.meshes.sconceBulbBatch.triangleCount > 0) {
    batches.push({
      groupName: 'sconce_bulb',
      positions: specimen.meshes.sconceBulbBatch.positions,
      normals: specimen.meshes.sconceBulbBatch.normals,
      uvs: specimen.meshes.sconceBulbBatch.uvs,
      indices: specimen.meshes.sconceBulbBatch.indices,
    });
  }
  return serializeMeshBatchesToObj(specimen.option.id, batches);
}

export function exportSmartPropSpecimenToObj(inputs: PropSpecimenSceneInputs): string | null {
  if (inputs.smartProps.length === 0) return null;
  const compiled = dioramaProps.buildSmartProps3DMeshBatches(
    inputs.smartProps,
    new Map(),
    null,
    null
  );
  const batches: ObjMeshBatchInput[] = compiled.batches
    .filter((b) => b.vertexCount > 0 && b.triangleCount > 0)
    .map((b) => ({
      groupName: b.materialId,
      positions: b.positions,
      normals: b.normals,
      uvs: b.uvs,
      indices: b.indices,
    }));
  if (batches.length === 0) return null;
  return serializeMeshBatchesToObj(inputs.item.id, batches);
}

// ============================================================================
// 2. Code-Ready TypeScript Presets, Material Overrides & Catalog Manifests
// ============================================================================

function toPascalIdent(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join('');
  return cleaned.length > 0 && /^[A-Za-z]/.test(cleaned) ? cleaned : `Asset${cleaned}`;
}

export function slugifyAssetFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'diorama-asset'
  );
}

export interface RoomExportSnapshot {
  config: RoomSpecimenConfig;
  lightingConfig: UnifiedLightingShaderConfig;
  evaluatedRig: EvaluatedLightingRig;
  specimen: CompiledRoomSpecimen;
  activePackId: StylePackId;
  swatchOverrides: SwatchOverridesRecord;
  blueprintSlots: readonly BlueprintMaterialSlot[];
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
}

export interface PropExportSnapshot {
  item: UnifiedPropItem;
  pedestalKind: PedestalKind;
  windZone: WindZoneId;
  cameraAngle: CameraAngle;
  propRotation: LotRotation;
  lightingConfig: UnifiedLightingShaderConfig;
  evaluatedRig: EvaluatedLightingRig;
  activePackId: StylePackId;
  swatchOverrides: SwatchOverridesRecord;
  activeSwatchId: string;
  blueprintSlots: readonly BlueprintMaterialSlot[];
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
}

export function buildRoomTsModule(snapshot: RoomExportSnapshot): string {
  const ident = `${toPascalIdent(snapshot.config.presetId)}RoomPreset`;
  const configObj = JSON.parse(
    buildRoomConfigJson(
      {
        ...snapshot.config,
        ...(snapshot.styleId ? { styleId: snapshot.styleId } : {}),
        ...(snapshot.styleOverride ? { styleOverride: snapshot.styleOverride } : {}),
      },
      snapshot.evaluatedRig,
      snapshot.specimen,
      snapshot.blueprintSlots
    )
  );
  const fullPayload = {
    ...configObj,
    activePackId: snapshot.activePackId,
    engineVersion: DIORAMA_ENGINE_VERSION,
  };
  return `/**
 * Hearth & Roast — Exported Room Specimen Preset (${snapshot.specimen.option.label})
 * Generated by Buildings & Rooms Export Center (${DIORAMA_ENGINE_VERSION}).
 */

export const ${ident} = ${JSON.stringify(fullPayload, null, 2)} as const;

export type ${ident}Type = typeof ${ident};
`;
}

export function buildPropTsModule(snapshot: PropExportSnapshot): string {
  const ident = `${toPascalIdent(snapshot.item.id)}PropPreset`;
  const configObj = JSON.parse(
    buildPropConfigJson({
      item: snapshot.item,
      pedestalKind: snapshot.pedestalKind,
      windZone: snapshot.windZone,
      cameraAngle: snapshot.cameraAngle,
      propRotation: snapshot.propRotation,
      lighting: snapshot.evaluatedRig,
      activeSwatchId: snapshot.activeSwatchId,
      blueprintSlots: snapshot.blueprintSlots,
      styleId: snapshot.styleId,
      styleOverride: snapshot.styleOverride,
    })
  );
  const fullPayload = {
    ...configObj,
    activePackId: snapshot.activePackId,
    engineVersion: DIORAMA_ENGINE_VERSION,
  };
  return `/**
 * Hearth & Roast — Exported Prop Specimen Preset (${snapshot.item.name})
 * Generated by Props & Assets Export Center (${DIORAMA_ENGINE_VERSION}).
 */

export const ${ident} = ${JSON.stringify(fullPayload, null, 2)} as const;

export type ${ident}Type = typeof ${ident};
`;
}

export function buildBlueprintOverridesJson(
  domain: DioramaExportDomain,
  assetId: string,
  assetLabel: string,
  activePackId: StylePackId,
  slots: readonly BlueprintMaterialSlot[]
): string {
  const serialized = serializeBlueprintComposite(slots);
  return JSON.stringify(
    {
      schema: 'hearth-roast-blueprint-overrides-v1',
      engineVersion: DIORAMA_ENGINE_VERSION,
      domain,
      assetId,
      assetLabel,
      activePackId,
      modifiedCount: serialized.filter((s) => s.modified).length,
      slots: serialized,
    },
    null,
    2
  );
}

export function buildStylePackExportJson(
  packId: StylePackId,
  swatchOverrides?: SwatchOverridesRecord
): string {
  const pack = dioramaSwatches.getStylePack(packId);
  const resolvedSwatches = dioramaSwatches.getSwatchesByCategory(
    'all',
    packId,
    swatchOverrides
  );
  return JSON.stringify(
    {
      schema: 'hearth-roast-swatch-pack-v1',
      engineVersion: DIORAMA_ENGINE_VERSION,
      packId: pack.id,
      name: pack.name,
      shortLabel: pack.shortLabel,
      description: pack.description,
      swatchCount: resolvedSwatches.length,
      swatches: resolvedSwatches,
    },
    null,
    2
  );
}

export function buildRoomsCatalogManifestJson(): string {
  return JSON.stringify(
    {
      schema: 'hearth-roast-rooms-catalog-v1',
      engineVersion: DIORAMA_ENGINE_VERSION,
      standaloneCount: ROOM_SPECIMEN_OPTIONS.filter((o) => !o.isComposite).length,
      compositeCount: ROOM_SPECIMEN_OPTIONS.filter((o) => o.isComposite).length,
      presets: ROOM_SPECIMEN_OPTIONS,
    },
    null,
    2
  );
}

export function buildPropsCatalogManifestJson(): string {
  const catalog = buildUnifiedPropCatalog();
  return JSON.stringify(
    {
      schema: 'hearth-roast-props-catalog-v1',
      engineVersion: DIORAMA_ENGINE_VERSION,
      totalCount: catalog.length,
      smartPropCount: catalog.filter((c) => c.source === 'smart').length,
      decorPropCount: catalog.filter((c) => c.source === 'decor').length,
      props: catalog,
    },
    null,
    2
  );
}

// ============================================================================
// 3. Safe Config & Blueprint Override Importers
// ============================================================================

const VALID_ANGLES = new Set<CameraAngle>(['SE', 'SW', 'NW', 'NE']);
const VALID_FOOTPRINTS = new Set<RoomFootprintPreset>(['4x4', '6x6', '8x8']);
const VALID_WIND_ZONES = new Set<WindZoneId>(['indoor', 'glasshouse', 'patio']);
const VALID_SHADER_MODES = new Set<DioramaShaderMode>(
  SHADER_MODE_OPTIONS.map((m) => m.id)
);

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function extractBlueprintOverrides(rawSlots: unknown): BlueprintSlotOverridesMap | undefined {
  if (!Array.isArray(rawSlots)) return undefined;
  const overrides: BlueprintSlotOverridesMap = Object.create(null);
  for (const entry of rawSlots) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const slotId = typeof obj.slotId === 'string' ? obj.slotId : null;
    const swatchId = typeof obj.swatchId === 'string' ? obj.swatchId : null;
    const defaultSwatchId =
      typeof obj.defaultSwatchId === 'string' ? obj.defaultSwatchId : null;
    if (!slotId || !swatchId || FORBIDDEN_OBJECT_KEYS.has(slotId)) continue;

    const procRaw = obj.proceduralOverride;
    let proceduralOverride:
      | { brushGrain?: number; seamContrast?: number; roughness?: number }
      | undefined;
    if (procRaw && typeof procRaw === 'object') {
      const p = procRaw as Record<string, unknown>;
      const nextProc: { brushGrain?: number; seamContrast?: number; roughness?: number } = {};
      if (typeof p.brushGrain === 'number' && Number.isFinite(p.brushGrain)) {
        nextProc.brushGrain = Math.max(0, Math.min(2, p.brushGrain));
      }
      if (typeof p.seamContrast === 'number' && Number.isFinite(p.seamContrast)) {
        nextProc.seamContrast = Math.max(0, Math.min(2, p.seamContrast));
      }
      if (typeof p.roughness === 'number' && Number.isFinite(p.roughness)) {
        nextProc.roughness = Math.max(0.05, Math.min(1, p.roughness));
      }
      if (Object.keys(nextProc).length > 0) {
        proceduralOverride = nextProc;
      }
    }

    const isModified =
      obj.modified === true ||
      (defaultSwatchId !== null && swatchId !== defaultSwatchId) ||
      proceduralOverride !== undefined;

    if (isModified) {
      overrides[slotId] = {
        swatchId,
        ...(proceduralOverride ? { proceduralOverride } : {}),
      };
    }
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

export interface ImportedRoomPresetPatch {
  presetId?: RoomSpecimenPresetId;
  footprint?: RoomFootprintPreset;
  cameraAngle?: CameraAngle;
  cutawayEnabled?: boolean;
  showSubGrid?: boolean;
  showSemanticBands?: boolean;
  showOccupancyReserves?: boolean;
  showBaseboardHighlight?: boolean;
  grainIntensity?: number;
  seamOpacityScale?: number;
  seedOffset?: number;
  lightingPresetId?: DioramaLightingPresetId;
  shaderMode?: DioramaShaderMode;
  activePackId?: StylePackId;
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
  blueprintOverrides?: BlueprintSlotOverridesMap;
}

export function parseImportedRoomConfig(jsonText: string): ImportedRoomPresetPatch {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse JSON. Check for syntax errors and try again.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a room configuration or Blueprint overrides JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  const schema = typeof obj.schema === 'string' ? obj.schema : '';

  if (
    schema &&
    schema !== 'hearth-roast-room-specimen-v2' &&
    schema !== 'hearth-roast-blueprint-overrides-v1' &&
    schema !== 'hearth-roast-blueprint-slot-v1'
  ) {
    throw new Error(`Unsupported room schema "${schema}". Expected a Room Specimen or Blueprint JSON file.`);
  }

  const patch: ImportedRoomPresetPatch = {};

  const presetCandidate =
    typeof obj.presetId === 'string'
      ? obj.presetId
      : typeof obj.assetId === 'string'
        ? obj.assetId
        : null;
  if (
    presetCandidate &&
    ROOM_SPECIMEN_OPTIONS.some((o) => o.id === presetCandidate)
  ) {
    patch.presetId = presetCandidate as RoomSpecimenPresetId;
  }

  if (typeof obj.footprint === 'string' && VALID_FOOTPRINTS.has(obj.footprint as RoomFootprintPreset)) {
    patch.footprint = obj.footprint as RoomFootprintPreset;
  }
  if (typeof obj.cameraAngle === 'string' && VALID_ANGLES.has(obj.cameraAngle as CameraAngle)) {
    patch.cameraAngle = obj.cameraAngle as CameraAngle;
  }
  if (typeof obj.cutawayEnabled === 'boolean') {
    patch.cutawayEnabled = obj.cutawayEnabled;
  }

  if (obj.overlays && typeof obj.overlays === 'object') {
    const ov = obj.overlays as Record<string, unknown>;
    if (typeof ov.wallSubGrid05T === 'boolean') patch.showSubGrid = ov.wallSubGrid05T;
    if (typeof ov.semanticBands === 'boolean') patch.showSemanticBands = ov.semanticBands;
    if (typeof ov.occupancyReserves === 'boolean') patch.showOccupancyReserves = ov.occupancyReserves;
    if (typeof ov.baseboardHighlight === 'boolean') patch.showBaseboardHighlight = ov.baseboardHighlight;
  }

  if (obj.texturePack && typeof obj.texturePack === 'object') {
    const tp = obj.texturePack as Record<string, unknown>;
    if (typeof tp.grainIntensity === 'number' && Number.isFinite(tp.grainIntensity)) {
      patch.grainIntensity = Math.max(0.3, Math.min(1.7, tp.grainIntensity));
    }
    if (typeof tp.seamOpacityScale === 'number' && Number.isFinite(tp.seamOpacityScale)) {
      patch.seamOpacityScale = Math.max(0.25, Math.min(1.55, tp.seamOpacityScale));
    }
    if (typeof tp.seedOffset === 'number' && Number.isFinite(tp.seedOffset)) {
      patch.seedOffset = Math.max(0, Math.min(12, Math.round(tp.seedOffset)));
    }
  }

  if (obj.lightingAndShader && typeof obj.lightingAndShader === 'object') {
    const ls = obj.lightingAndShader as Record<string, unknown>;
    if (typeof ls.preset === 'string' && ls.preset in LIGHTING_RIG_PRESETS) {
      patch.lightingPresetId = ls.preset as DioramaLightingPresetId;
    }
    if (typeof ls.shaderMode === 'string' && VALID_SHADER_MODES.has(ls.shaderMode as DioramaShaderMode)) {
      patch.shaderMode = ls.shaderMode as DioramaShaderMode;
    }
  }

  if (typeof obj.activePackId === 'string') {
    const validPack = dioramaSwatches.getStylePacks().some((p) => p.id === obj.activePackId);
    if (validPack) {
      patch.activePackId = obj.activePackId as StylePackId;
    }
  }

  const rawRoomStyleId =
    typeof obj.styleId === 'string'
      ? obj.styleId
      : obj.artStyle && typeof obj.artStyle === 'object'
        ? (obj.artStyle as Record<string, unknown>).styleId
        : undefined;
  if (typeof rawRoomStyleId === 'string') {
    patch.styleId = dioramaStyles.normalizeStyleId(rawRoomStyleId);
  }
  const sanitizedRoomOverride = dioramaStyles.sanitizeStyleOverridePatch(obj.styleOverride);
  if (sanitizedRoomOverride) {
    patch.styleOverride = sanitizedRoomOverride;
  }

  if (schema === 'hearth-roast-blueprint-slot-v1') {
    patch.blueprintOverrides = extractBlueprintOverrides([obj]);
  } else {
    patch.blueprintOverrides = extractBlueprintOverrides(
      obj.blueprintMaterialComposite ?? obj.slots
    );
  }

  if (Object.keys(patch).length === 0) {
    throw new Error('No recognizable room configuration fields were found in this JSON.');
  }

  return patch;
}

export interface ImportedPropPresetPatch {
  uid?: string;
  windZone?: WindZoneId;
  cameraAngle?: CameraAngle;
  propRotation?: LotRotation;
  lightingPresetId?: DioramaLightingPresetId;
  shaderMode?: DioramaShaderMode;
  activePackId?: StylePackId;
  styleId?: dioramaStyles.StudioArtStyleId;
  styleOverride?: dioramaStyles.StyleOverridePatch;
  blueprintOverrides?: BlueprintSlotOverridesMap;
}

export function parseImportedPropConfig(jsonText: string): ImportedPropPresetPatch {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse JSON. Check for syntax errors and try again.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a prop configuration or Blueprint overrides JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  const schema = typeof obj.schema === 'string' ? obj.schema : '';

  if (
    schema &&
    schema !== 'hearth-roast-prop-specimen-v2' &&
    schema !== 'hearth-roast-blueprint-overrides-v1' &&
    schema !== 'hearth-roast-blueprint-slot-v1'
  ) {
    throw new Error(`Unsupported prop schema "${schema}". Expected a Prop Specimen or Blueprint JSON file.`);
  }

  const catalog = buildUnifiedPropCatalog();
  const patch: ImportedPropPresetPatch = {};

  if (typeof obj.uid === 'string' && catalog.some((c) => c.uid === obj.uid)) {
    patch.uid = obj.uid;
  } else if (typeof obj.id === 'string' || typeof obj.assetId === 'string') {
    const lookupId = (typeof obj.id === 'string' ? obj.id : obj.assetId) as string;
    const match = catalog.find((c) => c.id === lookupId || c.uid === lookupId);
    if (match) patch.uid = match.uid;
  }

  if (obj.animation && typeof obj.animation === 'object') {
    const anim = obj.animation as Record<string, unknown>;
    if (typeof anim.windZone === 'string' && VALID_WIND_ZONES.has(anim.windZone as WindZoneId)) {
      patch.windZone = anim.windZone as WindZoneId;
    }
  }

  if (obj.stage && typeof obj.stage === 'object') {
    const st = obj.stage as Record<string, unknown>;
    if (typeof st.cameraAngle === 'string' && VALID_ANGLES.has(st.cameraAngle as CameraAngle)) {
      patch.cameraAngle = st.cameraAngle as CameraAngle;
    }
    if (typeof st.propRotationDeg === 'number' && Number.isFinite(st.propRotationDeg)) {
      const steps = ((Math.round(st.propRotationDeg / 90) % 4) + 4) % 4;
      patch.propRotation = steps as LotRotation;
    }
    if (typeof st.lightingPreset === 'string' && st.lightingPreset in LIGHTING_RIG_PRESETS) {
      patch.lightingPresetId = st.lightingPreset as DioramaLightingPresetId;
    }
    if (typeof st.shaderMode === 'string' && VALID_SHADER_MODES.has(st.shaderMode as DioramaShaderMode)) {
      patch.shaderMode = st.shaderMode as DioramaShaderMode;
    }
  }

  if (typeof obj.activePackId === 'string') {
    const validPack = dioramaSwatches.getStylePacks().some((p) => p.id === obj.activePackId);
    if (validPack) {
      patch.activePackId = obj.activePackId as StylePackId;
    }
  }

  const rawPropStyleId =
    typeof obj.styleId === 'string'
      ? obj.styleId
      : obj.artStyle && typeof obj.artStyle === 'object'
        ? (obj.artStyle as Record<string, unknown>).styleId
        : undefined;
  if (typeof rawPropStyleId === 'string') {
    patch.styleId = dioramaStyles.normalizeStyleId(rawPropStyleId);
  }
  const sanitizedPropOverride = dioramaStyles.sanitizeStyleOverridePatch(obj.styleOverride);
  if (sanitizedPropOverride) {
    patch.styleOverride = sanitizedPropOverride;
  }

  if (schema === 'hearth-roast-blueprint-slot-v1') {
    patch.blueprintOverrides = extractBlueprintOverrides([obj]);
  } else {
    patch.blueprintOverrides = extractBlueprintOverrides(
      obj.blueprintMaterialComposite ?? obj.slots
    );
  }

  if (Object.keys(patch).length === 0) {
    throw new Error('No recognizable prop configuration fields were found in this JSON.');
  }

  return patch;
}

// ============================================================================
// 4. Diorama Runtime Starter Kit & Core System Update ZIP Assemblers
// ============================================================================

export interface DioramaSourceModuleEntry {
  /** Path relative to `diorama-core/` (e.g. `dioramaArchitecture/wallBuilder.ts`) */
  relativePath: string;
  role: string;
  content: string;
}

export interface DioramaSystemModuleSummary {
  file: string;
  role: string;
  bytes: number;
  crc32: string;
}

export interface DioramaSystemUpdateManifest {
  engineVersion: string;
  domain: DioramaExportDomain;
  packageFolder: string;
  preservesHostPresets: boolean;
  totalBytes: number;
  modules: DioramaSystemModuleSummary[];
}

export function inferDioramaModuleRole(relativePath: string): string {
  if (relativePath === 'index.ts') return 'Diorama core barrel exports';
  if (relativePath.startsWith('dioramaArchitecture/')) {
    return '3D architectural topology, Ligne Claire walls, timber & glasshouse compiler';
  }
  if (relativePath.startsWith('dioramaProps/')) {
    return '3D SmartProp/DecorProp builders, counter fuser, wall culler & animator';
  }
  if (relativePath.startsWith('dioramaMaterials/')) {
    return 'Procedural canvas texture packs & centralized @pixi/3d MaterialRegistry';
  }
  if (relativePath.startsWith('swatches/')) {
    return 'Unified 15-pack Swatch Registry, Ligne Claire abstraction & painter';
  }
  if (relativePath.startsWith('dioramaSpatial/')) {
    return 'Tile grid solver, isometric @pixi/3d camera math & layout catalogs';
  }
  if (relativePath.startsWith('dioramaStyles/')) {
    return 'Configurable Studio art style presets, palette lock & cutout grounding contract';
  }
  if (relativePath.startsWith('dioramaSim/')) {
    return 'Pure headless room zones, slot ledger & prop placement rules';
  }
  return 'Diorama core runtime module';
}

export function filterModulesForDomain(
  domain: DioramaExportDomain,
  allModules: readonly DioramaSourceModuleEntry[]
): DioramaSourceModuleEntry[] {
  return allModules.filter((m) => {
    if (domain === 'rooms') {
      // Rooms Starter Kit includes architecture, materials, swatches, spatial, sim, and root index
      return !m.relativePath.startsWith('dioramaProps/');
    }
    // Props Starter Kit includes full diorama-core since wallPropCuller & decorPropBuilder reference architecture/spatial/materials
    return true;
  });
}

export const ROOMS_RECENT_REVISION_HINTS: Readonly<Record<string, RecentRevisionHint>> = {
  'dioramaStyles/stylePresets.ts': {
    status: 'added',
    reason: 'Configurable Studio Art Rules default preset, palette lock & lot style contract',
  },
  'dioramaStyles/cutoutContract.ts': {
    status: 'added',
    reason: 'Isometric cutaway & floor-grounding contract for room exports',
  },
  'dioramaStyles/index.ts': {
    status: 'added',
    reason: 'Barrel exports for swappable style presets & cutout contracts',
  },
  'dioramaMaterials/materialRegistry.ts': {
    status: 'modified',
    reason: 'Bound configurable style preset palette & per-lot material overrides',
  },
  'index.ts': {
    status: 'modified',
    reason: 'Re-exported dioramaStyles namespace from diorama-core barrel',
  },
};

export const PROPS_RECENT_REVISION_HINTS: Readonly<Record<string, RecentRevisionHint>> = {
  'dioramaStyles/stylePresets.ts': {
    status: 'added',
    reason: 'Configurable Studio Art Rules default preset & Blocky Toy-Diorama foliage override',
  },
  'dioramaStyles/cutoutContract.ts': {
    status: 'added',
    reason: 'Isometric prop cutout & grounding visual contract',
  },
  'dioramaStyles/index.ts': {
    status: 'added',
    reason: 'Barrel exports for swappable style presets & cutout contracts',
  },
  'dioramaMaterials/materialRegistry.ts': {
    status: 'modified',
    reason: 'Bound configurable style preset palette & per-prop override resolution',
  },
  'dioramaProps/cardBuilder.ts': {
    status: 'modified',
    reason: 'Applied configurable style preset ink & palette lock to billboard prop cards',
  },
  'dioramaProps/worldPropRegistry.ts': {
    status: 'modified',
    reason: 'Persisted per-prop styleId/styleOverride metadata for mixed-style scenes',
  },
  'dioramaSim/dioramaPlacement/propTypes.ts': {
    status: 'modified',
    reason: 'Extended prop contract with optional styleId and styleOverride fields',
  },
  'index.ts': {
    status: 'modified',
    reason: 'Re-exported dioramaStyles namespace from diorama-core barrel',
  },
};

export function getDioramaRecentRevisionHints(
  domain: DioramaExportDomain
): Readonly<Record<string, RecentRevisionHint>> {
  return domain === 'rooms' ? ROOMS_RECENT_REVISION_HINTS : PROPS_RECENT_REVISION_HINTS;
}

export function buildDioramaExportModuleRecords(
  sources: readonly DioramaSourceModuleEntry[]
): ExportModuleRecord[] {
  const encoder = new TextEncoder();
  const sorted = [...sources].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return sorted.map((src) => {
    const encoded = encoder.encode(src.content);
    return {
      file: src.relativePath,
      role: src.role || inferDioramaModuleRole(src.relativePath),
      bytes: encoded.byteLength,
      crc32: computeCrc32(encoded).toString(16).toUpperCase().padStart(8, '0'),
      content: src.content,
    };
  });
}

export function buildDioramaSystemUpdateManifest(
  domain: DioramaExportDomain,
  sources: readonly DioramaSourceModuleEntry[]
): DioramaSystemUpdateManifest {
  const records = buildDioramaExportModuleRecords(sources);
  const totalBytes = records.reduce((acc, rec) => acc + rec.bytes, 0);

  return {
    engineVersion: DIORAMA_ENGINE_VERSION,
    domain,
    packageFolder:
      domain === 'rooms' ? 'diorama-rooms-system-update' : 'diorama-props-system-update',
    preservesHostPresets: true,
    totalBytes,
    modules: records.map(({ file, role, bytes, crc32 }) => ({ file, role, bytes, crc32 })),
  };
}

export function buildDioramaIntegrationPrompt(domain: DioramaExportDomain): string {
  const isRooms = domain === 'rooms';
  const folder = isRooms ? 'diorama-rooms-runtime' : 'diorama-props-runtime';
  const title = isRooms ? 'Room Architect' : 'Object Gallery';

  return `# Hearth & Roast — ${title} Runtime Integration Plan (${DIORAMA_ENGINE_VERSION})

Copy the unzipped \`${folder}/\` folder into your main game repository at:
\`src/diorama-core/\` (or merge its \`diorama-core/\` subfolder directly).

---

## Prompt for Main-Game Coding Assistant

Integrate the exported **${title}** package from \`${folder}/\` into the Hearth & Roast PixiJS v8 + \`@pixi/3d\` world stage.

### 1. Package Contents
- \`diorama-core/\` — Self-contained TypeScript engine (zero React/DOM imports; depends only on \`pixi.js\` and \`@pixi/3d\`, including \`dioramaStyles/\` configurable art rulesets).
- \`SYSTEM_UPDATE.json\` — CRC-32 baseline manifest for future selective delta updates in Studio.
- \`preset.json\` — Active ${isRooms ? 'Room / Multi-Room Composite' : 'SmartProp / DecorProp'} configuration including Blueprint material overrides, active \`styleId\`, & lighting/shader parameters.
- \`preset.ts\` — Typed constant module ready to import directly into game code.
- \`blueprint-overrides.json\` — Per-slot swatch & procedural finish overrides.
- \`style-pack.json\` — Active 16-swatch Style Pack definition with user tuning baked in.
- \`style-presets.json\` — Configurable Studio Art Rules presets & palette lock definitions.
- \`catalog.json\` — Complete ${isRooms ? 'standalone & composite room archetypes' : 'unified SmartProp & DecorProp catalog'} manifest.
${isRooms ? '- `model.obj` — Compiled Wavefront OBJ geometry of the active room specimen.\n' : '- `model.obj` (when available) — Compiled Wavefront OBJ geometry of the active prop.\n'}
### 2. Core Integration Steps
${
  isRooms
    ? `1. Compile any room or composite lot layout with \`compileCompositeScene(geometry, cameraAngle, cutawayEnabled)\` and \`buildCafe3DMeshBatches(scene)\`.
2. Instantiate a shared \`MaterialRegistry({ shaderMode: 'ligne_claire' })\` to bind all architectural material slots, sky-cyan translucent glass, and 3-tier ink strokes.
3. Apply per-slot overrides from \`blueprint-overrides.json\` via \`registry.getSwatchMaterial(swatch, proceduralOverride)\` using the active Style Pack from \`dioramaSwatches\` and style preset config from \`dioramaStyles\`.`
    : `1. Compile placed stations via \`buildSmartProps3DMeshBatches(smartProps, ...)\` and decor props across all 5 mount domains (\`FLOOR_CELL\`, \`FLOOR_DECAL\`, \`WALL_CELL\`, \`SURFACE_SLOT\`, \`BEAM_OR_RIB\`) via \`buildDecorProps3DScene(...)\`.
2. Drive wind sway, steam puffs, candle flicker, and clock hands each frame via \`PropAnimator.tick(dtSec, phase01, nightWarmth)\`.
3. Cull \`WALL_CELL\` props cleanly across \`SE / SW / NW / NE\` camera rotations via \`extractCanonicalWallsFromScene\` and \`isWallPropVisible\`, and resolve per-prop \`styleOverride\` rules via \`dioramaStyles\`.`
}

### 3. Verification Checklist
- [ ] Run \`npx tsc --noEmit\` with zero errors.
- [ ] Verify \`MaterialRegistry.dispose()\` and specimen \`Geometry3D.destroy()\` run on scene unmount with zero leaked WebGL contexts.
- [ ] Confirm Blueprint swatch overrides, \`dioramaStyles\` presets, and \`ligne_claire\` shader mode match the Studio preview across all 4 quadrants (\`SE / SW / NW / NE\`).
`;
}

export function buildDioramaSystemUpdatePrompt(domain: DioramaExportDomain): string {
  const isRooms = domain === 'rooms';
  const folder = isRooms
    ? 'diorama-rooms-system-update'
    : 'diorama-props-system-update';
  const label = isRooms ? 'Room Architect' : 'Object Gallery';

  return `# Hearth & Roast — ${label} Core Engine Update (${DIORAMA_ENGINE_VERSION})

This update pack refreshes **only the \`diorama-core/\` engine code** in your main game repository while keeping your saved room layouts, placed props, and custom Blueprint presets untouched.

Target folder in main game:
\`src/diorama-core/\`

## Prompt for Main-Game Coding Assistant

Apply the engine update from \`${folder}/diorama-core/\` into \`src/diorama-core/\`:

1. **Replace engine source modules** listed in \`SYSTEM_UPDATE.json\` (preserve your host save files and custom layouts).${
    isRooms
      ? '\n   - Note: `dioramaProps/` is intentionally untouched by Room Architect updates; keep your existing `src/diorama-core/dioramaProps/` folder in place so `index.ts` re-exports resolve cleanly.'
      : ''
  }
2. **Verify CRC-32 checksums** against \`SYSTEM_UPDATE.json\` after copying (including \`dioramaStyles/\` configurable art ruleset modules).
3. **Run verification**:
   - Execute \`npx tsc --noEmit\` and confirm zero type errors across \`src/diorama-core/\` and callers.
   - Verify canonical \`0.45T\` wall alignment, 4-quadrant cutaways (\`SE / SW / NW / NE\`), and \`ligne_claire\` / \`studio_pbr\` material binding.
`;
}

export function assembleRoomRuntimeBundleEntries(
  snapshot: RoomExportSnapshot,
  sources: readonly DioramaSourceModuleEntry[]
): ZipEntryInput[] {
  const root = 'diorama-rooms-runtime';
  const configJson = buildRoomConfigJson(
    {
      ...snapshot.config,
      ...(snapshot.styleId ? { styleId: snapshot.styleId } : {}),
      ...(snapshot.styleOverride ? { styleOverride: snapshot.styleOverride } : {}),
    },
    snapshot.evaluatedRig,
    snapshot.specimen,
    snapshot.blueprintSlots
  );
  const tsSource = buildRoomTsModule(snapshot);
  const overridesJson = buildBlueprintOverridesJson(
    'rooms',
    snapshot.config.presetId,
    snapshot.specimen.option.label,
    snapshot.activePackId,
    snapshot.blueprintSlots
  );
  const packJson = buildStylePackExportJson(
    snapshot.activePackId,
    snapshot.swatchOverrides
  );
  const stylePresetsJson = dioramaStyles.serializeStylePresetsJson();
  const catalogJson = buildRoomsCatalogManifestJson();
  const objContent = exportRoomSpecimenToObj(snapshot.specimen);
  const manifest = buildDioramaSystemUpdateManifest('rooms', sources);

  const entries: ZipEntryInput[] = [
    { path: `${root}/INTEGRATION_PLAN.md`, content: buildDioramaIntegrationPrompt('rooms') },
    { path: `${root}/SYSTEM_UPDATE.json`, content: JSON.stringify(manifest, null, 2) },
    { path: `${root}/preset.json`, content: configJson },
    { path: `${root}/preset.ts`, content: tsSource },
    { path: `${root}/blueprint-overrides.json`, content: overridesJson },
    { path: `${root}/style-pack.json`, content: packJson },
    { path: `${root}/style-presets.json`, content: stylePresetsJson },
    { path: `${root}/catalog.json`, content: catalogJson },
    { path: `${root}/model.obj`, content: objContent },
  ];

  const sortedSources = [...sources].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
  for (const mod of sortedSources) {
    entries.push({
      path: `${root}/diorama-core/${mod.relativePath}`,
      content: mod.content,
    });
  }

  return entries;
}

export function assemblePropRuntimeBundleEntries(
  snapshot: PropExportSnapshot,
  sources: readonly DioramaSourceModuleEntry[],
  objContent?: string | null
): ZipEntryInput[] {
  const root = 'diorama-props-runtime';
  const configJson = buildPropConfigJson({
    item: snapshot.item,
    pedestalKind: snapshot.pedestalKind,
    windZone: snapshot.windZone,
    cameraAngle: snapshot.cameraAngle,
    propRotation: snapshot.propRotation,
    lighting: snapshot.evaluatedRig,
    activeSwatchId: snapshot.activeSwatchId,
    blueprintSlots: snapshot.blueprintSlots,
    styleId: snapshot.styleId,
    styleOverride: snapshot.styleOverride,
  });
  const tsSource = buildPropTsModule(snapshot);
  const overridesJson = buildBlueprintOverridesJson(
    'props',
    snapshot.item.id,
    snapshot.item.name,
    snapshot.activePackId,
    snapshot.blueprintSlots
  );
  const packJson = buildStylePackExportJson(
    snapshot.activePackId,
    snapshot.swatchOverrides
  );
  const stylePresetsJson = dioramaStyles.serializeStylePresetsJson();
  const catalogJson = buildPropsCatalogManifestJson();
  const manifest = buildDioramaSystemUpdateManifest('props', sources);

  const entries: ZipEntryInput[] = [
    { path: `${root}/INTEGRATION_PLAN.md`, content: buildDioramaIntegrationPrompt('props') },
    { path: `${root}/SYSTEM_UPDATE.json`, content: JSON.stringify(manifest, null, 2) },
    { path: `${root}/preset.json`, content: configJson },
    { path: `${root}/preset.ts`, content: tsSource },
    { path: `${root}/blueprint-overrides.json`, content: overridesJson },
    { path: `${root}/style-pack.json`, content: packJson },
    { path: `${root}/style-presets.json`, content: stylePresetsJson },
    { path: `${root}/catalog.json`, content: catalogJson },
  ];

  if (objContent) {
    entries.push({ path: `${root}/model.obj`, content: objContent });
  }

  const sortedSources = [...sources].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
  for (const mod of sortedSources) {
    entries.push({
      path: `${root}/diorama-core/${mod.relativePath}`,
      content: mod.content,
    });
  }

  return entries;
}

export function assembleDioramaSystemUpdateEntries(
  domain: DioramaExportDomain,
  sources: readonly DioramaSourceModuleEntry[]
): ZipEntryInput[] {
  const manifest = buildDioramaSystemUpdateManifest(domain, sources);
  const root = manifest.packageFolder;

  const entries: ZipEntryInput[] = [
    { path: `${root}/SYSTEM_UPDATE.json`, content: JSON.stringify(manifest, null, 2) },
    { path: `${root}/UPDATE_GUIDE.md`, content: buildDioramaSystemUpdatePrompt(domain) },
  ];

  const sortedSources = [...sources].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
  for (const mod of sortedSources) {
    entries.push({
      path: `${root}/diorama-core/${mod.relativePath}`,
      content: mod.content,
    });
  }

  return entries;
}
