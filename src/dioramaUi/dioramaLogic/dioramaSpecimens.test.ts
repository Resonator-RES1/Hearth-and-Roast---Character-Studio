import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOM_SPECIMEN_OPTIONS,
  buildPropConfigJson,
  buildPropSpecimenInputs,
  buildRoomConfigJson,
  buildUnifiedPropCatalog,
  compileRoomSpecimen,
  computeDioramaLighting,
  filterPropCatalog,
  getPedestalKindForDomain,
} from './dioramaSpecimens';
import {
  LIGHTING_RIG_PRESET_LIST,
  SHADER_MODE_OPTIONS,
  applyLightingPreset,
  createDefaultLightingShaderConfig,
  evaluateUnifiedLightingRig,
} from './dioramaShaderSystem';
import {
  STUDIO_LIGHTING_PRESET_LIST,
  applyStudioLightingPreset,
  createDefaultStudioLightingConfig,
  evaluateStudioLightVectors,
} from '../../shell/studioLighting';
import {
  MIN_PROP_STRUCTURAL_GAUGE,
  PROP_OUTER_INK_HALF_RADIUS,
  PropMeshCollector,
  buildSmartProps3DMeshBatches,
  clampPropGaugeRadius,
} from '../../diorama-core/dioramaProps/propFactory';
import { STUDIO_STYLE_PRESET_LIST } from '../../diorama-core/dioramaStyles/stylePresets';
import {
  ROOM_BLUEPRINT_SLOT_META,
  applySlotSwatchOverride,
  countModifiedBlueprintSlots,
  resetBlueprintSlot,
  resolvePropBlueprintSlots,
  resolveRoomBlueprintSlots,
  serializeBlueprintComposite,
  serializeBlueprintSlotJson,
} from '../dioramaBlueprint/materialSlot';
import { computeBlueprintCalloutLayout } from '../dioramaBlueprint/blueprintLayout';
import {
  buildCafe3DMeshBatches,
  compileCompositeScene,
  dioramaArchitecture,
  dioramaGrid,
  dioramaMaterials,
  dioramaPlacement,
  dioramaProps,
} from '../../diorama-core';
import type { CameraAngle, PlacedLot } from '../../diorama-core/dioramaSpatial/types';
import {
  DEFAULT_STYLE_PACK_ID,
  LIGNE_CLAIRE_GLASS_HEX,
  LIGNE_CLAIRE_ROUGHNESS_MAX,
  LIGNE_CLAIRE_ROUGHNESS_MIN,
  SWATCH_CATEGORIES,
  applyLigneClaireSwatchAbstraction,
  getStylePack,
  getStylePacks,
  getSwatch,
  getSwatchUsageReferences,
  getSwatchesByCategory,
  isGlassSwatch,
  makeSwatchOverrideKey,
  resolveLegacySwatchId,
  searchSwatches,
} from '../../diorama-core/swatches';
import {
  DIORAMA_ENGINE_VERSION,
  assembleDioramaSystemUpdateEntries,
  assemblePropRuntimeBundleEntries,
  assembleRoomRuntimeBundleEntries,
  buildBlueprintOverridesJson,
  buildDioramaSystemUpdateManifest,
  buildPropTsModule,
  buildPropsCatalogManifestJson,
  buildRoomTsModule,
  buildRoomsCatalogManifestJson,
  buildStoreZip,
  buildStylePackExportJson,
  computeCrc32,
  exportRoomSpecimenToObj,
  exportSmartPropSpecimenToObj,
  filterModulesForDomain,
  parseImportedPropConfig,
  parseImportedRoomConfig,
} from '../dioramaExport/dioramaExportCore';

test('compileRoomSpecimen compiles every room archetype across 4x4/6x6/8x8 and 4 camera angles', () => {
  const angles: CameraAngle[] = ['SE', 'SW', 'NW', 'NE'];

  for (const opt of ROOM_SPECIMEN_OPTIONS) {
    const specimen = compileRoomSpecimen(opt.id, '4x4', 'SE', true);
    assert.ok(
      specimen.metrics.triangles > 0,
      `${opt.id} should emit positive triangle count, got ${specimen.metrics.triangles}`
    );
    assert.ok(
      specimen.metrics.floorTiles > 0,
      `${opt.id} should emit floor tiles`
    );
    assert.ok(
      specimen.activeMaterialSlots.length > 0,
      `${opt.id} should report active material slots`
    );
  }

  // Verify cutaway rotates cleanly across all 4 isometric quadrants for Brew Hall
  const wallSnapshots = new Set<string>();
  for (const angle of angles) {
    const s = compileRoomSpecimen('brew_hall', '4x4', angle, true);
    const sig = s.scene.z2.walls.map((w) => `${w.id}:${w.isCutaway ? 1 : 0}`).join('|');
    wallSnapshots.add(sig);
    assert.ok(s.metrics.fullWallSegments > 0, `angle ${angle} should have full back walls`);
    assert.ok(s.metrics.cutawayWallSegments > 0, `angle ${angle} should have cutaway front walls`);
  }
  assert.equal(wallSnapshots.size, 4, 'all 4 camera rotations should produce distinct cutaway faces');

  // Verify disabling cutaway elevates front walls
  const fullEnclosure = compileRoomSpecimen('brew_hall', '4x4', 'SE', false);
  assert.equal(
    fullEnclosure.metrics.cutawayWallSegments,
    0,
    'full enclosure preview should have zero cutaway wall segments'
  );
});

test('buildUnifiedPropCatalog indexes all SmartProps and DecorProps cleanly with accurate filtering', () => {
  const catalog = buildUnifiedPropCatalog();
  assert.ok(catalog.length >= 30, `expected >= 30 total props, got ${catalog.length}`);

  const uids = new Set(catalog.map((c) => c.uid));
  assert.equal(uids.size, catalog.length, 'every catalog prop must have a unique uid');

  const smartOnly = filterPropCatalog(catalog, 'smart', 'ALL');
  assert.equal(smartOnly.length, 11, 'should include all 11 placeable SmartProps');

  const decorOnly = filterPropCatalog(catalog, 'decor', 'ALL');
  assert.ok(decorOnly.length >= 20, 'should include all DecorProps');

  const foliageOnly = filterPropCatalog(catalog, 'foliage', 'ALL');
  assert.ok(foliageOnly.length >= 5, 'should include multiple foliage items');

  const wallProps = filterPropCatalog(catalog, 'all', 'WALL_CELL');
  assert.ok(wallProps.length >= 6, 'should include WALL_CELL props');

  const beamProps = filterPropCatalog(catalog, 'all', 'BEAM_OR_RIB');
  assert.ok(beamProps.length >= 2, 'should include BEAM_OR_RIB props');

  const surfaceProps = filterPropCatalog(catalog, 'all', 'SURFACE_SLOT');
  assert.ok(surfaceProps.length >= 5, 'should include SURFACE_SLOT props');
});

test('buildPropSpecimenInputs adapts pedestal & scene geometry for every mount domain', () => {
  const catalog = buildUnifiedPropCatalog();

  assert.equal(getPedestalKindForDomain('FLOOR_CELL'), 'floor_plinth');
  assert.equal(getPedestalKindForDomain('FLOOR_DECAL'), 'floor_plinth');
  assert.equal(getPedestalKindForDomain('WALL_CELL'), 'wall_swatch');
  assert.equal(getPedestalKindForDomain('SURFACE_SLOT'), 'surface_counter');
  assert.equal(getPedestalKindForDomain('BEAM_OR_RIB'), 'overhead_beam');

  const sampleWall = catalog.find((p) => p.mountDomain === 'WALL_CELL')!;
  const wallInputs = buildPropSpecimenInputs(sampleWall, 'indoor', 0);
  assert.equal(wallInputs.pedestalKind, 'wall_swatch');
  assert.equal(wallInputs.decorProps.length, 1);
  assert.ok(wallInputs.decorProps[0].wallAnchor, 'WALL_CELL specimen must supply wallAnchor');
  assert.equal(wallInputs.visibleWallFaces.size, 1, 'WALL_CELL specimen must expose visible wall face');

  const sampleSurface = catalog.find((p) => p.mountDomain === 'SURFACE_SLOT')!;
  const compactSurface = buildPropSpecimenInputs(sampleSurface, 'glasshouse', 1, 'compact_plinth');
  assert.equal(compactSurface.pedestalKind, 'surface_counter');
  assert.equal(compactSurface.smartProps.length, 0, 'compact_plinth omits full counter host');
  assert.equal(compactSurface.decorProps.length, 1);
  assert.ok(compactSurface.heroTileHalfW > 130, 'compact_plinth zooms closer to hero prop');

  const hostSurface = buildPropSpecimenInputs(sampleSurface, 'glasshouse', 1, 'host_counter');
  assert.equal(hostSurface.pedestalKind, 'surface_counter');
  assert.equal(hostSurface.smartProps.length, 1, 'host_counter provides a host SmartProp');
  assert.equal(hostSurface.decorProps.length, 1);
  assert.ok(hostSurface.decorProps[0].surfaceAnchor, 'host_counter must bind surfaceAnchor');

  const sampleBeam = catalog.find((p) => p.mountDomain === 'BEAM_OR_RIB')!;
  const beamInputs = buildPropSpecimenInputs(sampleBeam, 'patio', 0);
  assert.equal(beamInputs.pedestalKind, 'overhead_beam');
  assert.ok(beamInputs.decorProps[0].beamHeightZ && beamInputs.decorProps[0].beamHeightZ > 1.5);
});

test('unified lighting shader system evaluates all presets and shader modes deterministically', () => {
  const base = createDefaultLightingShaderConfig('golden_hour', 'studio_pbr');
  assert.equal(base.presetId, 'golden_hour');
  assert.equal(base.shaderMode, 'studio_pbr');

  for (const preset of LIGHTING_RIG_PRESET_LIST) {
    const updated = applyLightingPreset(base, preset.id);
    assert.equal(updated.presetId, preset.id);
    assert.equal(updated.shaderMode, 'studio_pbr', 'preset switch must preserve active shaderMode');
    const rig = evaluateUnifiedLightingRig(updated);
    assert.ok(rig.exposure >= 0.45 && rig.exposure <= 1.65);
    assert.ok(rig.keyIntensity > 0);
    assert.ok(rig.ambientIntensity > 0);
    assert.ok(Number.isFinite(rig.keyPosition.x) && Number.isFinite(rig.keyPosition.y));
  }

  for (const mode of SHADER_MODE_OPTIONS) {
    const rig = evaluateUnifiedLightingRig({ ...base, shaderMode: mode.id });
    assert.equal(rig.shaderMode, mode.id);
    assert.ok(rig.keyIntensity > 0.5 && rig.keyIntensity < 5.0);
  }
});

test('computeDioramaLighting and JSON exporters produce valid deterministic outputs', () => {
  const dawn = computeDioramaLighting(0);
  const midday = computeDioramaLighting(0.35);
  const golden = computeDioramaLighting(0.68);
  const night = computeDioramaLighting(1.0);

  assert.equal(dawn.phaseName, 'Dawn');
  assert.equal(midday.phaseName, 'Midday');
  assert.equal(golden.phaseName, 'Golden Hour');
  assert.equal(night.phaseName, 'Night');
  assert.equal(midday.nightWarmth, 0);
  assert.equal(night.nightWarmth, 1);

  const evaluatedRig = evaluateUnifiedLightingRig(
    createDefaultLightingShaderConfig('golden_hour', 'studio_pbr')
  );

  const specimen = compileRoomSpecimen('glasshouse', '4x4', 'SE', true);
  const roomJson = buildRoomConfigJson(
    {
      presetId: 'glasshouse',
      footprint: '4x4',
      cameraAngle: 'SE',
      cutawayEnabled: true,
      showSubGrid: true,
      showSemanticBands: true,
      showOccupancyReserves: false,
      showBaseboardHighlight: false,
      textureConfig: {
        tileSize: 256,
        seedOffset: 0,
        seamOpacityScale: 1,
        grainIntensity: 1,
        toonBands: 3,
        shaderMode: 'studio_pbr',
        roughnessScale: 1,
        rimScale: 1,
      },
    },
    evaluatedRig,
    specimen
  );
  const parsedRoom = JSON.parse(roomJson);
  assert.equal(parsedRoom.schema, 'hearth-roast-room-specimen-v2');
  assert.equal(parsedRoom.archetypeId, 'glasshouse');
  assert.equal(parsedRoom.lightingAndShader.shaderMode, 'studio_pbr');
  assert.ok(parsedRoom.compositeMetrics.barrelVaults > 0);

  const item = buildUnifiedPropCatalog()[0];
  const propJson = buildPropConfigJson({
    item,
    pedestalKind: 'floor_plinth',
    windZone: 'glasshouse',
    cameraAngle: 'SE',
    propRotation: 0,
    lighting: evaluatedRig,
    activeSwatchId: 'prop_brass',
  });
  const parsedProp = JSON.parse(propJson);
  assert.equal(parsedProp.schema, 'hearth-roast-prop-specimen-v2');
  assert.equal(parsedProp.uid, item.uid);
  assert.equal(parsedProp.stage.shaderMode, 'studio_pbr');
});

test('blueprint material slot contract resolves rooms & props, applies single/batch overrides, resets cleanly, and serializes into JSON', () => {
  const roomSlotsDefault = resolveRoomBlueprintSlots(
    ['cut_stone', 'oak_floorboards', 'butter_cream_plaster', 'umber_timber', 'sconce_brass'],
    {}
  );
  assert.equal(roomSlotsDefault.length, 5);
  assert.equal(roomSlotsDefault[2].slotId, 'walls');
  assert.equal(roomSlotsDefault[2].swatchId, 'butter_cream_plaster');
  assert.equal(countModifiedBlueprintSlots(roomSlotsDefault), 0);

  // Swap walls swatch + procedural override
  const roomOverrides1 = applySlotSwatchOverride(
    roomSlotsDefault,
    {},
    'walls',
    'terracotta_brick',
    { proceduralOverride: { roughness: 0.72, brushGrain: 1.3 } }
  );
  const roomSlotsUpdated = resolveRoomBlueprintSlots(
    ['cut_stone', 'oak_floorboards', 'butter_cream_plaster', 'umber_timber', 'sconce_brass'],
    roomOverrides1
  );
  assert.equal(countModifiedBlueprintSlots(roomSlotsUpdated), 1);
  const wallsSlot = roomSlotsUpdated.find((s) => s.slotId === 'walls')!;
  assert.equal(wallsSlot.swatchId, 'terracotta_brick');
  assert.equal(wallsSlot.proceduralOverride?.roughness, 0.72);

  // Reset slot returns to default
  const roomOverridesReset = resetBlueprintSlot(roomOverrides1, 'walls');
  const roomSlotsReset = resolveRoomBlueprintSlots(
    ['cut_stone', 'oak_floorboards', 'butter_cream_plaster', 'umber_timber', 'sconce_brass'],
    roomOverridesReset
  );
  assert.equal(countModifiedBlueprintSlots(roomSlotsReset), 0);

  // Prop hero slot mapping + Apply to All Matching
  const propSlots = resolvePropBlueprintSlots(
    'artisan_espresso_unit',
    ['prop_brass', 'prop_copper', 'espresso_metal', 'oak_dark', 'prop_glass'],
    {}
  );
  assert.equal(propSlots[0].slotId, 'boiler_casing');
  assert.equal(propSlots[0].label, 'Boiler & Top Rail');

  // Set two slots to share prop_copper, then applyToAllMatching to prop_ceramic
  const ov1 = applySlotSwatchOverride(propSlots, {}, 'boiler_casing', 'prop_copper');
  const midSlots = resolvePropBlueprintSlots(
    'artisan_espresso_unit',
    ['prop_brass', 'prop_copper', 'espresso_metal', 'oak_dark', 'prop_glass'],
    ov1
  );
  const ovBatch = applySlotSwatchOverride(midSlots, ov1, 'boiler_casing', 'prop_ceramic', {
    applyToAllMatching: true,
  });
  const finalSlots = resolvePropBlueprintSlots(
    'artisan_espresso_unit',
    ['prop_brass', 'prop_copper', 'espresso_metal', 'oak_dark', 'prop_glass'],
    ovBatch
  );
  assert.equal(finalSlots.find((s) => s.slotId === 'boiler_casing')?.swatchId, 'prop_ceramic');
  assert.equal(finalSlots.find((s) => s.slotId === 'copper_panels')?.swatchId, 'prop_ceramic');

  // Verify serialization into buildPropConfigJson
  const composite = serializeBlueprintComposite(finalSlots);
  assert.equal(composite.length, 5);
  assert.equal(composite.filter((c) => c.modified).length, 2);

  // Verify single-slot JSON serializer
  const slotJson = JSON.parse(serializeBlueprintSlotJson('prop', finalSlots[0]));
  assert.equal(slotJson.schema, 'hearth-roast-blueprint-slot-v1');
  assert.equal(slotJson.slotId, 'boiler_casing');
  assert.equal(slotJson.swatchId, 'prop_ceramic');
  assert.equal(slotJson.modified, true);

  const evaluatedRig = evaluateUnifiedLightingRig(
    createDefaultLightingShaderConfig('golden_hour', 'studio_pbr')
  );
  const espressoItem = buildUnifiedPropCatalog().find((c) => c.id === 'artisan_espresso_unit')!;
  const json = buildPropConfigJson({
    item: espressoItem,
    pedestalKind: 'surface_counter',
    windZone: 'indoor',
    cameraAngle: 'SE',
    propRotation: 0,
    lighting: evaluatedRig,
    activeSwatchId: 'prop_ceramic',
    blueprintSlots: finalSlots,
  });
  const parsed = JSON.parse(json);
  assert.equal(parsed.blueprintMaterialComposite.length, 5);
  assert.equal(parsed.blueprintMaterialComposite[0].swatchId, 'prop_ceramic');
});

test('computeBlueprintCalloutLayout pins Left/Right rails 16px from edges by centerX with >=12px gap and non-crossing elbows', () => {
  // 8 clustered anchors straddling viewport centerX = 450 on a 900x760 stage
  const anchors = [
    { slotId: 'l1', anchorX: 390, anchorY: 360, visible: true },
    { slotId: 'l2', anchorX: 412, anchorY: 365, visible: true },
    { slotId: 'l3', anchorX: 432, anchorY: 370, visible: true },
    { slotId: 'l4', anchorX: 448, anchorY: 372, visible: true },
    { slotId: 'r1', anchorX: 450, anchorY: 375, visible: true },
    { slotId: 'r2', anchorX: 468, anchorY: 378, visible: true },
    { slotId: 'r3', anchorX: 492, anchorY: 382, visible: true },
    { slotId: 'r4', anchorX: 520, anchorY: 388, visible: true },
  ];

  const nodes = computeBlueprintCalloutLayout(anchors, {
    width: 900,
    height: 760,
    cardWidth: 196,
    cardHeight: 48,
    sideMargin: 16,
    minVerticalGap: 12,
    topSafeMargin: 84,
    bottomSafeMargin: 118,
  });

  assert.equal(nodes.length, 8);
  const leftNodes = nodes.filter((n) => n.side === 'left').sort((a, b) => a.cardY - b.cardY);
  const rightNodes = nodes.filter((n) => n.side === 'right').sort((a, b) => a.cardY - b.cardY);

  // Strictly partitioned by screenX < 450 vs screenX >= 450
  assert.deepEqual(
    leftNodes.map((n) => n.slotId),
    ['l1', 'l2', 'l3', 'l4']
  );
  assert.deepEqual(
    rightNodes.map((n) => n.slotId),
    ['r1', 'r2', 'r3', 'r4']
  );

  // Exact 16px rail pinning and >=12px vertical gap in both columns
  for (const n of leftNodes) {
    assert.equal(n.cardX, 16);
    assert.equal(n.connectX, 16 + 196);
    assert.ok(n.elbowX > n.connectX && n.elbowX < n.anchorX, 'left elbow stays between rail and anchor');
  }
  for (const n of rightNodes) {
    assert.equal(n.cardX, 900 - 16 - 196);
    assert.equal(n.connectX, n.cardX);
    assert.ok(n.elbowX < n.connectX && n.elbowX > n.anchorX, 'right elbow stays between rail and anchor');
  }

  for (const col of [leftNodes, rightNodes]) {
    for (let i = 1; i < col.length; i++) {
      const prevBottom = col[i - 1].cardY + col[i - 1].cardHeight;
      assert.ok(
        col[i].cardY >= prevBottom + 11.99,
        `callout gap < 12px: prevBottom=${prevBottom}, nextTop=${col[i].cardY}`
      );
    }
  }
  for (const n of nodes) {
    assert.ok(Number.isFinite(n.elbowX) && Number.isFinite(n.elbowY));
    assert.ok(n.cardY >= 84 && n.cardY + n.cardHeight <= 760 - 118);
  }
});

test('unified Swatch Registry provides Packs 01-15, valid hex/PBR/2D ranges, search, overrides, legacy aliases, and Used By references', () => {
  const packs = getStylePacks();
  assert.equal(packs.length, 15, 'Expected exactly 15 Style Packs (Packs 01-15)');
  assert.equal(packs[0].id, DEFAULT_STYLE_PACK_ID);
  assert.equal(SWATCH_CATEGORIES.length, 6);

  const hexPattern = /^#[0-9A-Fa-f]{6}$/;
  const flat2dPackIds = new Set([
    'pack_11_watercolor_ink',
    'pack_12_riso_pastel',
    'pack_13_pencil_sketch',
    'pack_14_cut_paper',
    'pack_15_chalk_milk_paint',
  ]);

  for (const pack of packs) {
    const resolvedPack = getStylePack(pack.id);
    assert.equal(resolvedPack.id, pack.id);
    const swatchList = Object.values(pack.swatches);
    assert.ok(
      swatchList.length >= 16,
      `${pack.id} should define at least 16 swatches, got ${swatchList.length}`
    );

    if (flat2dPackIds.has(pack.id)) {
      assert.equal(pack.shadingDefault, 'flat_2d', `${pack.id} must default to flat_2d`);
    }

    // Every category should have at least 1 swatch in every pack
    for (const cat of SWATCH_CATEGORIES) {
      const catSwatches = getSwatchesByCategory(cat.id, pack.id);
      assert.ok(
        catSwatches.length >= 1,
        `${pack.id} missing swatches for category ${cat.id}`
      );
    }

    const seenIds = new Set<string>();
    for (const sw of swatchList) {
      assert.ok(!seenIds.has(sw.id), `Duplicate swatch ID ${sw.id} in ${pack.id}`);
      seenIds.add(sw.id);
      assert.ok(sw.id.includes('.'), `Swatch ID ${sw.id} must be dot-namespaced`);
      assert.ok(hexPattern.test(sw.baseColor), `Invalid baseColor ${sw.baseColor} on ${sw.id}`);
      assert.ok(sw.roughness >= 0 && sw.roughness <= 1);
      assert.ok(sw.metalness >= 0 && sw.metalness <= 1);
      assert.ok(sw.proceduralParams.brushGrain >= 0);
      assert.ok(sw.proceduralParams.seamContrast >= 0);
      assert.ok(sw.proceduralParams.stippleDensity >= 0);
      assert.ok(sw.proceduralParams.inkWeight >= 0);
      if (flat2dPackIds.has(pack.id)) {
        assert.equal(sw.shadingModel, 'flat_2d', `${sw.id} in ${pack.id} must use flat_2d`);
        assert.equal(sw.metalness, 0, `${sw.id} flat_2d swatch must have zero metalness`);
        assert.ok(
          (sw.proceduralParams.flatness ?? 0) >= 0.9,
          `${sw.id} flat_2d swatch should default to high flatness`
        );
        assert.ok(
          (sw.proceduralParams.paperTexture ?? 0) > 0,
          `${sw.id} flat_2d swatch should define paperTexture`
        );
      }
    }
  }

  // Direct lookup + live procedural/roughness override merge (3D pack)
  const basePlaster = getSwatch('plaster.mottled_cream', 'pack_01_core_hybrid');
  assert.ok(basePlaster);
  assert.equal(basePlaster.category, 'plaster');

  const overrideKey = makeSwatchOverrideKey('pack_01_core_hybrid', 'plaster.mottled_cream');
  const tunedPlaster = getSwatch('plaster.mottled_cream', 'pack_01_core_hybrid', {
    [overrideKey]: {
      roughness: 0.42,
      proceduralParams: { brushGrain: 1.55, inkWeight: 1.4 },
    },
  });
  assert.ok(tunedPlaster);
  assert.equal(tunedPlaster.roughness, 0.42);
  assert.equal(tunedPlaster.proceduralParams.brushGrain, 1.55);
  assert.equal(tunedPlaster.proceduralParams.inkWeight, 1.4);
  assert.equal(
    tunedPlaster.proceduralParams.seamContrast,
    basePlaster.proceduralParams.seamContrast
  );

  // Live 2D flatness & paperTexture override merge (Pack 11 Watercolor)
  const wcKey = makeSwatchOverrideKey('pack_11_watercolor_ink', 'plaster.rosewater_wash');
  const tunedWc = getSwatch('plaster.rosewater_wash', 'pack_11_watercolor_ink', {
    [wcKey]: {
      proceduralParams: { flatness: 0.54, paperTexture: 1.65 },
    },
  });
  assert.ok(tunedWc);
  assert.equal(tunedWc.shadingModel, 'flat_2d');
  assert.equal(tunedWc.proceduralParams.flatness, 0.54);
  assert.equal(tunedWc.proceduralParams.paperTexture, 1.65);

  // Search filtering by label, ID, and tag across Packs 01-15
  const glassMatches = searchSwatches('verdigris', 'all', 'pack_05_victorian_glasshouse');
  assert.ok(glassMatches.length >= 1, 'Expected verdigris matches in Pack 05');
  const jazzMatches = searchSwatches('terrazzo', 'all', 'pack_10_midnight_jazz');
  assert.ok(jazzMatches.length >= 1, 'Expected terrazzo matches in Pack 10');
  const risoMatches = searchSwatches('coral', 'all', 'pack_12_riso_pastel');
  assert.ok(risoMatches.length >= 1, 'Expected coral matches in Pack 12');
  const chalkMatches = searchSwatches('lace', 'all', 'pack_15_chalk_milk_paint');
  assert.ok(chalkMatches.length >= 1, 'Expected lace matches in Pack 15');

  // Backward-compatible legacy alias resolution across 3D and 2D packs
  assert.equal(
    resolveLegacySwatchId('butter_cream_plaster', 'pack_01_core_hybrid'),
    'plaster.mottled_cream'
  );
  assert.equal(
    resolveLegacySwatchId('prop_brass', 'pack_01_core_hybrid'),
    'metal.brass_antique'
  );
  for (const pack of packs) {
    const resolvedPlaster = resolveLegacySwatchId('butter_cream_plaster', pack.id);
    assert.ok(
      getSwatch(resolvedPlaster, pack.id),
      `Legacy butter_cream_plaster must resolve cleanly in ${pack.id}`
    );
    const resolvedTimber = resolveLegacySwatchId('oak_floorboards', pack.id);
    assert.ok(
      getSwatch(resolvedTimber, pack.id),
      `Legacy oak_floorboards must resolve cleanly in ${pack.id}`
    );
  }

  // Used By references list populated for core & expansion swatches
  const plasterRefs = getSwatchUsageReferences('plaster.mottled_cream');
  assert.ok(plasterRefs.length >= 2, 'Expected Brew Hall & Pantry references for plaster.mottled_cream');
  const brassRefs = getSwatchUsageReferences('metal.brass_antique');
  assert.ok(brassRefs.some((r) => r.domain === 'prop'));
  const jazzRefs = getSwatchUsageReferences('timber.dark_walnut_burl', 'pack_10_midnight_jazz');
  assert.ok(jazzRefs.length >= 1, 'Expected Used By references for Pack 10 walnut burl');
});

test('Pass 1 — Canonical 0.45T wall thickness, 4-quadrant S-curve cutaway continuity, and zero floating wall props on 8x8 rooms', () => {
  // 1. Canonical wall thickness single source of truth
  assert.equal(dioramaArchitecture.CANONICAL_WALL_THICKNESS, 0.45);
  assert.equal(dioramaArchitecture.CANONICAL_WALL_HALF_T, 0.225);
  assert.equal(dioramaArchitecture.VISUAL_WALL_HALF_T, 0.225);
  assert.equal(dioramaArchitecture.UNIFORM_WALL_PLATE_TOP_Z, 4.0);
  assert.equal(dioramaArchitecture.UNIFORM_WALL_PLATE_BOT_Z, 3.55);
  assert.equal(dioramaArchitecture.CONTINUOUS_BASEBOARD_H, 1.0);

  // Verify WALL_CELL prop anchor solver binds directly to CANONICAL_WALL_HALF_T (0.225T)
  const wallPose = dioramaProps.resolveWallAnchorWorldPose(
    { edge: { x: 2, y: 0, axis: 'N', side: 'A' }, u: 0, v: 3 },
    2,
    2,
    0.05
  );
  assert.ok(
    Math.abs(wallPose.wy - (0.225 + 0.05)) < 1e-6,
    `Expected wall anchor wy = 0.275, got ${wallPose.wy}`
  );

  // Verify Props Workbench WALL_CELL specimen binds visible wall face to 0.225T
  const wallPropItem = buildUnifiedPropCatalog().find((p) => p.mountDomain === 'WALL_CELL')!;
  const wallSpecimen = buildPropSpecimenInputs(wallPropItem, 'indoor', 0);
  const firstFace = Array.from(wallSpecimen.visibleWallFaces.values())[0];
  assert.ok(firstFace);
  assert.equal(firstFace.planeCoord, 0.225);

  // 2. Verify standalone 8x8 Brew Hall across all 4 camera quadrants (SE / SW / NW / NE)
  // Note: 8x8 master module = 7x7 (49) walkable interior tiles + 0.5T perimeter walls on all sides (stride 8)
  const angles: CameraAngle[] = ['SE', 'SW', 'NW', 'NE'];
  for (const angle of angles) {
    const s = compileRoomSpecimen('brew_hall', '8x8', angle, true);
    assert.equal(s.metrics.floorTiles, 49, `8x8 Brew Hall master module should have 49 walkable interior tiles (${angle})`);
    assert.equal(s.scene.z4.kneeBraces.length, 0, 'Ornate diagonal knee braces must be stripped');

    // Foundation Plinth (#1) + Exterior Perimeter Apron (#2) mitered loops
    // (6 segments on entry-eligible Brew Hall because South entrance doorway splits the South run)
    assert.equal(s.scene.z0.perimeterLoops.length, 1);
    const loop = s.scene.z0.perimeterLoops[0];
    assert.ok(loop.segments.length >= 4, `${angle} perimeter loop should have >= 4 segments`);
    for (const seg of loop.segments) {
      const apronOffset = Math.hypot(seg.apronA.x - seg.botA.x, seg.apronA.y - seg.botA.y);
      assert.ok(
        apronOffset >= 0.55 - 1e-4,
        `Exterior perimeter apron must project >= 0.55T outward (got ${apronOffset})`
      );
    }

    // Front walls MUST be 'cutaway_half' (1.20T with 4.00T->1.20T S-curve ramps), NEVER deleted 'open_slab'
    const solidWalls = s.scene.z2.walls.filter((w) => w.dividerStyle === 'solid');
    const cutawayWalls = s.scene.z2.walls.filter((w) => w.dividerStyle === 'cutaway_half');
    const openSlabWalls = s.scene.z2.walls.filter((w) => w.dividerStyle === 'open_slab');
    const isSouthFront = angle === 'SE' || angle === 'SW';
    assert.equal(solidWalls.length, isSouthFront ? 2 : 3, `${angle} solid rear wall count mismatch`);
    assert.equal(cutawayWalls.length, isSouthFront ? 3 : 2, `${angle} cutaway front wall count mismatch`);
    assert.equal(openSlabWalls.length, 0, `${angle} must not delete solid front walls as open_slab`);

    let totalSCurveRamps = 0;
    for (const cw of cutawayWalls) {
      assert.equal(cw.thickness, 0.45);
      assert.equal(cw.baseHeight, 1.2);
      if (cw.rampAtA === 'rise_to_full') totalSCurveRamps++;
      if (cw.rampAtB === 'rise_to_full') totalSCurveRamps++;
    }
    assert.equal(
      totalSCurveRamps,
      2,
      `${angle} standalone 8x8 Brew Hall must emit exactly 2 S-curve ramps bridging rear 4.00T piers to front 1.20T cutaway walls`
    );

    if (!isSouthFront) {
      assert.equal(
        s.scene.z3.archways.length,
        1,
        `${angle} rear South entrance must emit a full Portal Doorway Arch (#11)`
      );
    }

    // Corner piers (#9): 3 full 4.00T piers + 1 cropped 1.20T cutaway front corner pier
    const fullPiers = s.scene.z4.cornerPosts.filter((p) => !p.isCroppedCutaway && p.height === 4.0);
    const croppedPiers = s.scene.z4.cornerPosts.filter((p) => p.isCroppedCutaway && p.height === 1.2);
    assert.equal(fullPiers.length, 3, `${angle} should have 3 full 4.00T corner piers`);
    assert.equal(croppedPiers.length, 1, `${angle} should have 1 cropped 1.20T cutaway corner pier`);

    // Wall-mounted props MUST stay hidden on cutaway front walls (zero floating props)
    let visibleFaceCount = 0;
    let hiddenFaceCount = 0;
    for (const face of s.visibleWallFaces.values()) {
      if (face.visible) visibleFaceCount++;
      else hiddenFaceCount++;
    }
    assert.ok(visibleFaceCount > 0, `${angle} should expose visible rear wall faces`);
    assert.ok(hiddenFaceCount > 0, `${angle} must hide cutaway front wall faces`);

    // Enclosed plaster_cap batch must be emitted for cutaway cross-section caps (#8)
    const capBatch = s.meshes.batches.find((b) => b.slotId === 'plaster_cap');
    assert.ok(capBatch && capBatch.triangleCount > 0, `${angle} must emit plaster_cap cutaway caps`);
  }
});

test('Pass 1 — Multi-room structural skeleton emits T-junction piers (#10), double-faced partitions (#12), floor inlays (#6), thresholds (#5), and vault bulkheads (#15)', () => {
  // Flush adjacency stride for 7x7 interior + 1-tile shared seam = 8
  const lots: PlacedLot[] = [
    { id: 'brew', archetypeId: 'brew_hall', x: 0, y: 0, rotation: 0 },
    { id: 'pantry', archetypeId: 'pantry_boh', x: 8, y: 0, rotation: 0 },
    { id: 'lounge', archetypeId: 'hearth_lounge', x: 0, y: 8, rotation: 0 },
    { id: 'glass', archetypeId: 'glasshouse', x: 8, y: 8, rotation: 0 },
  ];
  const geometry = dioramaGrid.solveWorldGeometry(lots);
  const scene = compileCompositeScene(geometry, 'SE');
  const meshes = buildCafe3DMeshBatches(scene);

  // T-/X-Junction Piers (#10)
  const txJunctions = scene.z2.capGraph.junctions.filter(
    (j) => j.vertexKind === 'T' || j.vertexKind === 'X'
  );
  assert.ok(txJunctions.length >= 2, 'Multi-room layout must emit T-/X-junction piers');

  // Doorway Threshold Strips (#5) & Open-Zone Floor Inlay Borders (#6)
  assert.ok(scene.z1.thresholdSaddles.length > 0, 'Multi-room layout must emit doorway threshold strips');
  assert.ok(
    scene.z1.floorInlays.length > 0,
    'Brew Hall <-> Hearth Lounge open seam must emit open-zone floor inlay borders'
  );

  // Vault Bulkheads (#15) where Glasshouse abuts Pantry & Lounge
  assert.ok(scene.z4.barrelVaults.length > 0, 'Glasshouse wing must compile barrel vault');
  const hasBulkheadSide = scene.z4.barrelVaults.some(
    (v) => v.bulkheadSides.N || v.bulkheadSides.S || v.bulkheadSides.E || v.bulkheadSides.W
  );
  assert.ok(hasBulkheadSide, 'Adjacent Glasshouse must detect masonry Roof-to-Wall Vault Bulkhead sides');
  assert.ok(meshes.totalTriangles > 1000, 'Compiled multi-room composite must emit rich 3D geometry');
});

test('Pass 2 — Tier 3 (#16–#19) & Tier 4 (#20–#22): arched windows, unified masonry-anchored Glasshouse cutaway collar across SE/SW/NW/NE, geometric sconces + glow pools, station rails, and blanking plugs', () => {
  const angles: CameraAngle[] = ['SE', 'SW', 'NW', 'NE'];

  // 1. Standalone 8x8 Glasshouse across all 4 quadrants (Cutaway ON vs Full Enclosure)
  for (const angle of angles) {
    const cut = compileRoomSpecimen('glasshouse', '8x8', angle, true);
    const full = compileRoomSpecimen('glasshouse', '8x8', angle, false);

    assert.equal(cut.metrics.barrelVaults, 1, `Glasshouse must compile 1 barrel vault (${angle})`);
    assert.ok(
      cut.metrics.cutawayCollars >= 3,
      `Glasshouse cutaway (${angle}) must emit front glass & vault cutaway collars (#19), got ${cut.metrics.cutawayCollars}`
    );
    assert.equal(
      full.metrics.cutawayCollars,
      0,
      `Glasshouse full enclosure (${angle}) must emit 0 cutaway collars`
    );

    // Unified 0.62T masonry corner piers & 0.54T eave headers must be present on Glasshouse
    const plasterBatch = cut.meshes.batches.find((b) => b.slotId === 'butter_cream_plaster');
    const timberBatch = cut.meshes.batches.find((b) => b.slotId === 'umber_timber');
    const glassBatch = cut.meshes.batches.find((b) => b.slotId === 'tinted_glass');
    assert.ok(plasterBatch && plasterBatch.triangleCount > 0, `Glasshouse (${angle}) must anchor in 0.62T masonry corner piers`);
    assert.ok(timberBatch && timberBatch.triangleCount > 0, `Glasshouse (${angle}) must emit 0.54T continuous eave headers & pier capitals`);
    assert.ok(glassBatch && glassBatch.triangleCount > 0, `Glasshouse (${angle}) must emit translucent glazing`);
    // Cutaway vault must clip obstructing front half cleanly (fewer triangles than full enclosure)
    assert.ok(
      cut.meshes.totalTriangles < full.meshes.totalTriangles,
      `Glasshouse cutaway (${angle}) must have fewer triangles than full enclosure`
    );

    // Verify resolveVaultCutawayClip clips to exact half-arc [0, π/2] or [π/2, π]
    const v = cut.scene.z4.barrelVaults[0];
    const clip = dioramaArchitecture.resolveVaultCutawayClip(
      v,
      angle,
      v.clipMinX,
      v.clipMaxX,
      v.clipMinY,
      v.clipMaxY
    );
    assert.equal(clip.isHalfClipped, true, `Glasshouse vault (${angle}) must half-clip along arch axis`);
    assert.ok(
      Math.abs((clip.thetaEnd - clip.thetaStart) - Math.PI * 0.5) < 1e-6,
      `Glasshouse vault (${angle}) retained arc must span exactly π/2`
    );
  }

  // 2. Brew Hall 8x8: Arched Windows (#16/#17), Geometric Sconces + Glow Pools (#20), Station Toe-Kicks & Rails (#21)
  const brew = compileRoomSpecimen('brew_hall', '8x8', 'SE', true);
  assert.ok(brew.meshes.fixtureMetrics.archedWindows >= 2, 'Brew Hall must emit simplified arched windows (#16/#17)');
  assert.ok(brew.meshes.fixtureMetrics.sconces > 0, 'Brew Hall must emit simplified geometric sconces (#20)');
  assert.ok(
    brew.meshes.sconceGlowBatch && brew.meshes.sconceGlowBatch.triangleCount > 0,
    'Geometric wall sconces must emit warm additive radial wall glow pools'
  );
  assert.ok(
    brew.meshes.fixtureMetrics.stationToeKicks > 0 && brew.meshes.fixtureMetrics.stationRails > 0,
    'Brew Hall must emit station toe-kick plinths & interior wall rails (#21)'
  );
  // Every sconce must live strictly on full rear walls (never on clipped cutaway walls)
  for (const anchor of brew.meshes.sconceAnchors) {
    assert.ok(anchor.worldZ >= 2.0, `Sconce ${anchor.id} must sit on a full rear wall (z=${anchor.worldZ})`);
  }

  // 3. Pantry & Prep 8x8: rear outer walls emit Module Blanking Plugs (#22) + Station Rails (#21)
  const pantry = compileRoomSpecimen('pantry_boh', '8x8', 'SE', true);
  assert.ok(
    pantry.meshes.fixtureMetrics.blankingPlugs >= 2,
    `Pantry rear outer walls must seal unused 2.00T portal sockets with blanking plugs (#22), got ${pantry.meshes.fixtureMetrics.blankingPlugs}`
  );
  assert.ok(
    pantry.meshes.fixtureMetrics.stationRails >= 2,
    'Pantry full rear walls must emit interior utility wall rails (#21)'
  );
});

test('Pass 2 — All 3 Multi-Room Composite Presets compile cleanly across SE/SW/NW/NE with expected structural features', () => {
  const angles: CameraAngle[] = ['SE', 'SW', 'NW', 'NE'];

  // 1. Full Café Composite (5 rooms: Entry Courtyard + Brew Hall + Pantry + Hearth Lounge + Glasshouse L-Wing)
  for (const angle of angles) {
    const fullCafe = compileRoomSpecimen('composite_full_cafe', '8x8', angle, true);
    assert.equal(fullCafe.lots.length, 5, 'Full Café Composite must contain 5 lots');
    assert.ok(fullCafe.metrics.barrelVaults >= 1, `Full Café (${angle}) must compile Glasshouse L-Wing vault`);
    assert.ok(fullCafe.metrics.cutawayCollars >= 2, `Full Café (${angle}) must emit Glasshouse cutaway collars (#19)`);
    assert.ok(fullCafe.metrics.archways >= 1, `Full Café (${angle}) must emit shared Portal Doorway Arches (#11)`);
    assert.ok(fullCafe.metrics.thresholdSaddles >= 2, `Full Café (${angle}) must emit doorway threshold strips (#5)`);
    assert.ok(fullCafe.metrics.floorInlays >= 1, `Full Café (${angle}) must emit open-zone floor inlay borders (#6)`);
    assert.ok(fullCafe.metrics.blankingPlugs >= 1, `Full Café (${angle}) must emit Pantry module blanking plugs (#22)`);
    assert.ok(fullCafe.meshes.totalTriangles > 1500, `Full Café (${angle}) must emit complete 3D geometry`);
  }

  // 2. Brew Hall + Glasshouse Conservatory (vault bulkheads, cutaway collar, shared portal arch, threshold strip)
  for (const angle of angles) {
    const bg = compileRoomSpecimen('composite_brew_glasshouse', '8x8', angle, true);
    assert.equal(bg.lots.length, 2, 'Brew Hall + Glasshouse preset must contain 2 lots');
    assert.equal(bg.metrics.barrelVaults, 1, `Brew + Glasshouse (${angle}) must have 1 barrel vault`);
    assert.equal(bg.scene.z4.barrelVaults[0].bulkheadSides.W, true, 'Glasshouse West seam must emit Roof-to-Wall Vault Bulkhead (#15)');
    assert.ok(bg.metrics.cutawayCollars >= 2, `Brew + Glasshouse (${angle}) must emit Glasshouse cutaway collars (#19)`);
    assert.ok(bg.metrics.archways >= 1, `Brew + Glasshouse (${angle}) must emit shared Portal Doorway Arch (#11)`);
    assert.ok(bg.metrics.thresholdSaddles >= 1, `Brew + Glasshouse (${angle}) must emit shared Threshold Strip (#5)`);
  }

  // 3. Pantry & Hearth Shared-Partition Suite (T-junction piers, double-faced dado partitions, floor inlay border, blanking plugs)
  for (const angle of angles) {
    const ph = compileRoomSpecimen('composite_pantry_hearth', '8x8', angle, true);
    assert.equal(ph.lots.length, 3, 'Pantry & Hearth Suite must contain 3 lots');
    const tJunctions = ph.scene.z2.capGraph.junctions.filter(
      (j) => j.vertexKind === 'T' || j.vertexKind === 'X'
    );
    assert.ok(tJunctions.length >= 2, `Pantry & Hearth (${angle}) must emit T-junction piers (#10)`);
    const sharedPartitions = ph.scene.z2.walls.filter(
      (w) => w.kind === 'divider' && (w.dividerStyle === 'solid' || w.dividerStyle === 'cutaway_half')
    );
    assert.ok(sharedPartitions.length >= 1, `Pantry & Hearth (${angle}) must emit shared dado partitions (#12)`);
    assert.ok(ph.metrics.floorInlays >= 1, `Pantry & Hearth (${angle}) must emit open-zone floor inlay border (#6)`);
    assert.ok(ph.metrics.blankingPlugs >= 1, `Pantry & Hearth (${angle}) must emit Pantry module blanking plugs (#22)`);
  }
});

test('Pass 3 — ligne_claire is default Studio shader mode with all 5 modes selectable and bright even ambient + warm sconce lighting', () => {
  const defaultCfg = createDefaultLightingShaderConfig();
  assert.equal(defaultCfg.shaderMode, 'ligne_claire', 'Default Studio shader mode must be ligne_claire');
  assert.equal(
    dioramaMaterials.DEFAULT_TEXTURE_PACK_CONFIG.shaderMode,
    'ligne_claire',
    'Default TexturePackConfig shaderMode must be ligne_claire'
  );

  // All 5 shader modes selectable (ligne_claire first, followed by storybook_toon, studio_pbr, gouache_phong, clay_matte)
  const modeIds = SHADER_MODE_OPTIONS.map((m) => m.id);
  assert.deepEqual(modeIds, [
    'ligne_claire',
    'storybook_toon',
    'studio_pbr',
    'gouache_phong',
    'clay_matte',
  ]);

  // Lighting rig calibration: ligne_claire boosts even ambient fill and warm sconce pools vs PBR
  const lcRig = evaluateUnifiedLightingRig({ ...defaultCfg, shaderMode: 'ligne_claire' });
  const pbrRig = evaluateUnifiedLightingRig({ ...defaultCfg, shaderMode: 'studio_pbr' });
  assert.equal(lcRig.shaderMode, 'ligne_claire');
  assert.ok(
    lcRig.ambientIntensity > pbrRig.ambientIntensity,
    `ligne_claire ambientIntensity (${lcRig.ambientIntensity}) should exceed studio_pbr (${pbrRig.ambientIntensity})`
  );
  assert.ok(
    lcRig.warmLampIntensity >= 1.2,
    `ligne_claire warm sconce intensity must stay >= 1.2 (got ${lcRig.warmLampIntensity})`
  );
});

test('Pass 3 — Zero Micro-Noise Vector Abstraction Pass auto-flattens all 15 Swatch Packs strictly in ligne_claire mode', () => {
  const packs = getStylePacks();
  assert.equal(packs.length, 15, 'Expected all 15 Swatch Packs (Packs 01–15)');

  let totalChecked = 0;
  let glassChecked = 0;
  for (const pack of packs) {
    for (const sw of Object.values(pack.swatches)) {
      totalChecked++;
      // Non-ligne_claire modes MUST return the exact untouched procedural swatch
      const preserved = applyLigneClaireSwatchAbstraction(sw, false);
      assert.strictEqual(
        preserved,
        sw,
        `Non-ligne_claire mode must preserve full procedural swatch untouched (${pack.id}/${sw.id})`
      );

      // ligne_claire mode MUST zero micro-noise, clamp opaque roughness to [0.86, 0.96], and upgrade glass to #8FD9EE
      const flattened = applyLigneClaireSwatchAbstraction(sw, true);
      assert.equal(flattened.proceduralParams.brushGrain, 0, `${sw.id} brushGrain must be 0 in ligne_claire`);
      assert.equal(flattened.proceduralParams.stippleDensity, 0, `${sw.id} stippleDensity must be 0 in ligne_claire`);
      assert.equal(flattened.proceduralParams.patina, 0, `${sw.id} patina must be 0 in ligne_claire`);
      assert.equal(flattened.proceduralParams.paperTexture, 0, `${sw.id} paperTexture must be 0 in ligne_claire`);
      assert.equal(flattened.proceduralParams.flatness, 1, `${sw.id} flatness must be 1 in ligne_claire`);
      assert.equal(flattened.metalness, 0, `${sw.id} metalness must be 0 in ligne_claire`);

      if (isGlassSwatch(sw)) {
        glassChecked++;
        assert.equal(
          flattened.baseColor,
          LIGNE_CLAIRE_GLASS_HEX,
          `Glass swatch ${sw.id} must adopt translucent sky-cyan ${LIGNE_CLAIRE_GLASS_HEX} in ligne_claire`
        );
      } else {
        assert.ok(
          flattened.roughness >= LIGNE_CLAIRE_ROUGHNESS_MIN &&
            flattened.roughness <= LIGNE_CLAIRE_ROUGHNESS_MAX,
          `Opaque swatch ${sw.id} roughness (${flattened.roughness}) must clamp into [${LIGNE_CLAIRE_ROUGHNESS_MIN}, ${LIGNE_CLAIRE_ROUGHNESS_MAX}]`
        );
      }
    }
  }
  assert.ok(totalChecked >= 150, `Expected >= 150 swatches across 15 packs, checked ${totalChecked}`);
  assert.ok(glassChecked >= 15, `Expected >= 15 glass swatches across 15 packs, checked ${glassChecked}`);
});

test('Pass 3 — 3-Tier Curve-Safe 3D Ink Ribbons (twist-free frames, 1.8x clamped miters, +0.006T bias) & Hairline floor grids', () => {
  // 1. Direct mathematical verification on a 12-segment S-curve cutaway ramp
  const sCurvePts: Array<[number, number, number]> = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const z = 1.2 + (4.0 - 1.2) * 0.5 * (1 + Math.cos(Math.PI * t));
    sCurvePts.push([t * 2.4, 0.225, z]);
  }
  const sRibbon = dioramaArchitecture.buildCurveInkRibbonGeometry(
    sCurvePts,
    [0, 1, 0],
    dioramaArchitecture.INK_HEAVY_HALF_RADIUS
  );
  assert.equal(sRibbon.ringCount, 13, '12-segment S-curve ramp must produce 13 ribbon rings');
  assert.ok(
    sRibbon.maxMiterScale <= dioramaArchitecture.INK_MAX_MITER_SCALE + 1e-6,
    `S-curve miter scale (${sRibbon.maxMiterScale}) must clamp <= ${dioramaArchitecture.INK_MAX_MITER_SCALE}`
  );
  assert.ok(sRibbon.indices.length >= 12 * 8 * 3, 'S-curve 4-sided chamfered ribbon must emit 8 tris/segment + caps');
  for (let i = 0; i < sRibbon.positions.length; i++) {
    assert.ok(Number.isFinite(sRibbon.positions[i]), 'S-curve ink ribbon vertex must be finite');
    assert.ok(Number.isFinite(sRibbon.normals[i]), 'S-curve ink ribbon normal must be finite');
  }

  // 2. Direct mathematical verification on a 14-segment barrel-vault arch [0, π] & cutaway half-arch [0, π/2]
  for (const [thetaEnd, label] of [
    [Math.PI, 'full arch'],
    [Math.PI * 0.5, 'half cutaway arch'],
  ] as const) {
    const archPts: Array<[number, number, number]> = [];
    for (let k = 0; k <= 14; k++) {
      const th = (thetaEnd * k) / 14;
      archPts.push([4 * (th / Math.PI), 0, 4.0 + Math.sin(th) * 1.4]);
    }
    const archRibbon = dioramaArchitecture.buildCurveInkRibbonGeometry(
      archPts,
      [0, 1, 0],
      dioramaArchitecture.INK_MEDIUM_HALF_RADIUS
    );
    assert.equal(archRibbon.ringCount, 15, `14-segment ${label} must produce 15 ribbon rings`);
    assert.ok(
      archRibbon.maxMiterScale <= dioramaArchitecture.INK_MAX_MITER_SCALE + 1e-6,
      `${label} miter scale must stay clamped <= ${dioramaArchitecture.INK_MAX_MITER_SCALE}`
    );
    for (let i = 0; i < archRibbon.positions.length; i++) {
      assert.ok(Number.isFinite(archRibbon.positions[i]), `${label} ink ribbon vertex must be finite`);
    }
  }

  // 3. Compiled room & composite specimens emit all 3 tiers (Heavy, Medium, Hairline) + curved ribbons
  for (const id of ['brew_hall', 'glasshouse', 'composite_full_cafe'] as const) {
    const s = compileRoomSpecimen(id, '8x8', 'SE', true);
    assert.ok(
      s.meshes.inkHeavyBatch && s.meshes.inkMetrics.heavyTriangles > 0,
      `${id} must emit Tier 1 Heavy (0.036T) 3D ink ribbon batch`
    );
    assert.ok(
      s.meshes.inkMediumBatch && s.meshes.inkMetrics.mediumTriangles > 0,
      `${id} must emit Tier 2 Medium (0.018T) 3D ink ribbon batch`
    );
    assert.ok(
      s.meshes.inkLines.segmentCount > 0 && s.meshes.inkMetrics.hairlineSegments > 0,
      `${id} must emit Tier 3 Hairline (1px) floor tile grid line-list`
    );
    assert.ok(
      s.meshes.inkMetrics.curvedRibbons > 0,
      `${id} must emit continuous curve-safe 3D ink ribbons on S-curves / arches / vault ribs`
    );
  }
});

test('Pass 3 — Blueprint semantic slot labels preserve 100% backward compatibility for slotIds, SwatchDefinition bindings, and JSON exports', () => {
  // Verify every canonical slotId remains unchanged while exposing updated semantic labels
  assert.equal(ROOM_BLUEPRINT_SLOT_META.cut_stone.slotId, 'foundation');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.cut_stone.label, 'Plinth, Apron & Steps');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.butter_cream_plaster.slotId, 'walls');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.plaster_cap.slotId, 'wall_cap');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.umber_timber.slotId, 'timber_framing');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.sage_metal.slotId, 'iron_framing');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.tinted_glass.slotId, 'conservatory_glass');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.window_glass.slotId, 'window_glazing');
  assert.equal(ROOM_BLUEPRINT_SLOT_META.sconce_brass.slotId, 'windows_sconces');

  const composite = compileRoomSpecimen('composite_full_cafe', '8x8', 'SE', true);
  const presentKeys = [
    ...composite.meshes.batches.map((b) => b.slotId),
    ...(composite.meshes.windowGlassBatch ? (['window_glass'] as const) : []),
    ...(composite.meshes.sconceBrassBatch ? (['sconce_brass'] as const) : []),
  ];
  const slots = resolveRoomBlueprintSlots(presentKeys, {});
  const slotIds = new Set(slots.map((s) => s.slotId));
  for (const expectedId of [
    'foundation',
    'floor',
    'dado_trim',
    'walls',
    'wall_cap',
    'timber_framing',
    'iron_framing',
    'conservatory_glass',
    'window_glazing',
    'windows_sconces',
  ]) {
    assert.ok(slotIds.has(expectedId), `Composite Blueprint slots must preserve backward-compatible slotId '${expectedId}'`);
  }

  const serializedSlots = serializeBlueprintComposite(slots);
  assert.equal(serializedSlots.length, slots.length);
  assert.ok(serializedSlots.every((entry) => typeof entry.slotId === 'string' && typeof entry.swatchId === 'string'));

  const lcRig = evaluateUnifiedLightingRig(createDefaultLightingShaderConfig());
  const roomJson = JSON.parse(
    buildRoomConfigJson(
      {
        presetId: 'composite_full_cafe',
        footprint: '8x8',
        cameraAngle: 'SE',
        cutawayEnabled: true,
        showSubGrid: false,
        showSemanticBands: false,
        showOccupancyReserves: false,
        showBaseboardHighlight: false,
        textureConfig: { ...dioramaMaterials.DEFAULT_TEXTURE_PACK_CONFIG },
      },
      lcRig,
      composite,
      slots
    )
  );
  assert.equal(roomJson.schema, 'hearth-roast-room-specimen-v2');
  assert.equal(roomJson.texturePack.shaderMode, 'ligne_claire');
  assert.equal(roomJson.lightingAndShader.shaderMode, 'ligne_claire');
  assert.equal(roomJson.blueprintMaterialComposite.length, slots.length);
});

test('Export Center — Wavefront OBJ & TypeScript presets serialize rooms and smart props cleanly', () => {
  const room = compileRoomSpecimen('brew_hall', '8x8', 'SE', true);
  const roomObj = exportRoomSpecimenToObj(room);
  assert.ok(roomObj.includes('o brew_hall'), 'Room OBJ must include object header');
  assert.ok(roomObj.includes('\ng '), 'Room OBJ must emit material groups');
  assert.ok(roomObj.includes('\nv '), 'Room OBJ must emit vertex positions');
  assert.ok(roomObj.includes('\nvn '), 'Room OBJ must emit vertex normals');
  assert.ok(roomObj.includes('\nvt '), 'Room OBJ must emit texture coordinates');
  assert.ok(roomObj.includes('\nf '), 'Room OBJ must emit indexed triangle faces');

  const catalog = buildUnifiedPropCatalog();
  const smartItem = catalog.find((c) => c.source === 'smart');
  assert.ok(smartItem, 'Catalog must contain at least one SmartProp');
  const propInputs = buildPropSpecimenInputs(smartItem, 'glasshouse', 0, 'compact_plinth');
  const propObj = exportSmartPropSpecimenToObj(propInputs);
  assert.ok(propObj && propObj.includes(`o ${smartItem.id}`), 'SmartProp OBJ must include object header');
  assert.ok(propObj.includes('\nv ') && propObj.includes('\nf '), 'SmartProp OBJ must emit geometry');

  const lightingConfig = createDefaultLightingShaderConfig();
  const evaluatedRig = evaluateUnifiedLightingRig(lightingConfig);
  const roomSlots = resolveRoomBlueprintSlots(
    room.meshes.batches.map((b) => b.slotId),
    {}
  );
  const roomTs = buildRoomTsModule({
    config: {
      presetId: 'brew_hall',
      footprint: '8x8',
      cameraAngle: 'SE',
      cutawayEnabled: true,
      showSubGrid: false,
      showSemanticBands: true,
      showOccupancyReserves: true,
      showBaseboardHighlight: false,
      textureConfig: { ...dioramaMaterials.DEFAULT_TEXTURE_PACK_CONFIG },
    },
    lightingConfig,
    evaluatedRig,
    specimen: room,
    activePackId: DEFAULT_STYLE_PACK_ID,
    swatchOverrides: {},
    blueprintSlots: roomSlots,
  });
  assert.ok(roomTs.includes('export const BrewHallRoomPreset ='), 'Room TS preset must export typed constant');
  assert.ok(roomTs.includes(DIORAMA_ENGINE_VERSION), 'Room TS preset must embed engine version');

  const propSlots = resolvePropBlueprintSlots(smartItem.id, smartItem.materials, {});
  const propTs = buildPropTsModule({
    item: smartItem,
    pedestalKind: propInputs.pedestalKind,
    windZone: 'glasshouse',
    cameraAngle: 'SE',
    propRotation: 0,
    lightingConfig,
    evaluatedRig,
    activePackId: DEFAULT_STYLE_PACK_ID,
    swatchOverrides: {},
    activeSwatchId: propSlots[0]?.swatchId ?? 'metal.brass_antique',
    blueprintSlots: propSlots,
  });
  assert.ok(propTs.includes('PropPreset ='), 'Prop TS preset must export typed constant');
  assert.ok(propTs.includes(DIORAMA_ENGINE_VERSION), 'Prop TS preset must embed engine version');
});

test('Export Center — JSON config & Blueprint override importers round-trip and reject invalid schemas', () => {
  const room = compileRoomSpecimen('glasshouse', '6x6', 'NW', false);
  const baseSlots = resolveRoomBlueprintSlots(
    room.meshes.batches.map((b) => b.slotId),
    {}
  );
  const overrides = applySlotSwatchOverride(
    baseSlots,
    {},
    baseSlots[0].slotId,
    'plaster.terracotta_warm',
    { applyToAllMatching: false }
  );
  const customizedSlots = resolveRoomBlueprintSlots(
    room.meshes.batches.map((b) => b.slotId),
    overrides
  );
  const lighting = applyLightingPreset(createDefaultLightingShaderConfig(), 'golden_hour');
  const rig = evaluateUnifiedLightingRig({ ...lighting, shaderMode: 'studio_pbr' });

  const roomJson = buildRoomConfigJson(
    {
      presetId: 'glasshouse',
      footprint: '6x6',
      cameraAngle: 'NW',
      cutawayEnabled: false,
      showSubGrid: true,
      showSemanticBands: false,
      showOccupancyReserves: true,
      showBaseboardHighlight: true,
      textureConfig: {
        ...dioramaMaterials.DEFAULT_TEXTURE_PACK_CONFIG,
        grainIntensity: 1.25,
        seamOpacityScale: 0.85,
        seedOffset: 4,
        shaderMode: 'studio_pbr',
      },
    },
    rig,
    room,
    customizedSlots
  );

  const importedRoom = parseImportedRoomConfig(roomJson);
  assert.equal(importedRoom.presetId, 'glasshouse');
  assert.equal(importedRoom.footprint, '6x6');
  assert.equal(importedRoom.cameraAngle, 'NW');
  assert.equal(importedRoom.cutawayEnabled, false);
  assert.equal(importedRoom.showSubGrid, true);
  assert.equal(importedRoom.grainIntensity, 1.25);
  assert.equal(importedRoom.lightingPresetId, 'golden_hour');
  assert.equal(importedRoom.shaderMode, 'studio_pbr');
  assert.equal(
    importedRoom.blueprintOverrides?.[baseSlots[0].slotId]?.swatchId,
    'plaster.terracotta_warm'
  );

  const overridesJson = buildBlueprintOverridesJson(
    'rooms',
    'glasshouse',
    'Glasshouse',
    'pack_05_victorian_glasshouse',
    customizedSlots
  );
  const importedOverrides = parseImportedRoomConfig(overridesJson);
  assert.equal(importedOverrides.presetId, 'glasshouse');
  assert.equal(importedOverrides.activePackId, 'pack_05_victorian_glasshouse');
  assert.equal(
    importedOverrides.blueprintOverrides?.[baseSlots[0].slotId]?.swatchId,
    'plaster.terracotta_warm'
  );

  const catalog = buildUnifiedPropCatalog();
  const targetProp = catalog.find((c) => c.id === 'artisan_espresso_unit') ?? catalog[0];
  const propSlots = resolvePropBlueprintSlots(targetProp.id, targetProp.materials, {});
  const propJson = buildPropConfigJson({
    item: targetProp,
    pedestalKind: getPedestalKindForDomain(targetProp.mountDomain),
    windZone: 'patio',
    cameraAngle: 'SW',
    propRotation: 2,
    lighting: rig,
    activeSwatchId: 'metal.brass_antique',
    blueprintSlots: propSlots,
  });
  const importedProp = parseImportedPropConfig(propJson);
  assert.equal(importedProp.uid, targetProp.uid);
  assert.equal(importedProp.windZone, 'patio');
  assert.equal(importedProp.cameraAngle, 'SW');
  assert.equal(importedProp.propRotation, 2);
  assert.equal(importedProp.lightingPresetId, 'golden_hour');
  assert.equal(importedProp.shaderMode, 'studio_pbr');

  assert.throws(
    () => parseImportedRoomConfig(JSON.stringify({ schema: 'unsupported-v99' })),
    /Unsupported room schema/
  );
  assert.throws(
    () => parseImportedPropConfig(JSON.stringify({ schema: 'unsupported-v99' })),
    /Unsupported prop schema/
  );
});

test('Export Center — Starter Kit ZIPs, System Update CRC-32 manifests, and Catalog/Pack manifests are valid', () => {
  const sampleSources = [
    { relativePath: 'index.ts', role: 'Diorama core barrel exports', content: 'export const ok = true;\n' },
    { relativePath: 'dioramaArchitecture/wallBuilder.ts', role: 'Walls', content: 'export const wall = 0.45;\n' },
    { relativePath: 'dioramaProps/propFactory.ts', role: 'Props', content: 'export const prop = 1;\n' },
  ];

  const roomsFiltered = filterModulesForDomain('rooms', sampleSources);
  assert.ok(!roomsFiltered.some((m) => m.relativePath.startsWith('dioramaProps/')));
  const propsFiltered = filterModulesForDomain('props', sampleSources);
  assert.equal(propsFiltered.length, sampleSources.length);

  const manifest = buildDioramaSystemUpdateManifest('rooms', roomsFiltered);
  assert.equal(manifest.engineVersion, DIORAMA_ENGINE_VERSION);
  assert.equal(manifest.preservesHostPresets, true);
  assert.equal(manifest.modules.length, roomsFiltered.length);
  const expectedCrc = computeCrc32(new TextEncoder().encode('export const ok = true;\n'))
    .toString(16)
    .toUpperCase()
    .padStart(8, '0');
  const idxEntry = manifest.modules.find((m) => m.file === 'index.ts');
  assert.equal(idxEntry?.crc32, expectedCrc);

  const lightingConfig = createDefaultLightingShaderConfig();
  const evaluatedRig = evaluateUnifiedLightingRig(lightingConfig);
  const room = compileRoomSpecimen('brew_hall', '8x8', 'SE', true);
  const roomEntries = assembleRoomRuntimeBundleEntries(
    {
      config: {
        presetId: 'brew_hall',
        footprint: '8x8',
        cameraAngle: 'SE',
        cutawayEnabled: true,
        showSubGrid: false,
        showSemanticBands: true,
        showOccupancyReserves: true,
        showBaseboardHighlight: false,
        textureConfig: { ...dioramaMaterials.DEFAULT_TEXTURE_PACK_CONFIG },
      },
      lightingConfig,
      evaluatedRig,
      specimen: room,
      activePackId: DEFAULT_STYLE_PACK_ID,
      swatchOverrides: {},
      blueprintSlots: resolveRoomBlueprintSlots(
        room.meshes.batches.map((b) => b.slotId),
        {}
      ),
    },
    sampleSources
  );
  const roomPaths = new Set(roomEntries.map((e) => e.path));
  assert.ok(roomPaths.has('diorama-rooms-runtime/INTEGRATION_PLAN.md'));
  assert.ok(roomPaths.has('diorama-rooms-runtime/preset.json'));
  assert.ok(roomPaths.has('diorama-rooms-runtime/preset.ts'));
  assert.ok(roomPaths.has('diorama-rooms-runtime/model.obj'));
  assert.ok(roomPaths.has('diorama-rooms-runtime/diorama-core/index.ts'));
  const roomZip = buildStoreZip(roomEntries);
  assert.equal(roomZip[0], 0x50); // 'P'
  assert.equal(roomZip[1], 0x4b); // 'K'
  assert.equal(roomZip[2], 0x03);
  assert.equal(roomZip[3], 0x04);

  const catalog = buildUnifiedPropCatalog();
  const smartItem = catalog.find((c) => c.source === 'smart')!;
  const propInputs = buildPropSpecimenInputs(smartItem, 'indoor', 0, 'compact_plinth');
  const propEntries = assemblePropRuntimeBundleEntries(
    {
      item: smartItem,
      pedestalKind: propInputs.pedestalKind,
      windZone: 'indoor',
      cameraAngle: 'SE',
      propRotation: 0,
      lightingConfig,
      evaluatedRig,
      activePackId: DEFAULT_STYLE_PACK_ID,
      swatchOverrides: {},
      activeSwatchId: 'metal.brass_antique',
      blueprintSlots: resolvePropBlueprintSlots(smartItem.id, smartItem.materials, {}),
    },
    sampleSources,
    exportSmartPropSpecimenToObj(propInputs)
  );
  const propZip = buildStoreZip(propEntries);
  assert.equal(propZip[0], 0x50);
  assert.equal(propZip[1], 0x4b);

  const updateEntries = assembleDioramaSystemUpdateEntries('props', propsFiltered);
  assert.ok(updateEntries.some((e) => e.path.endsWith('/SYSTEM_UPDATE.json')));
  assert.ok(updateEntries.some((e) => e.path.endsWith('/UPDATE_GUIDE.md')));

  const roomsCat = JSON.parse(buildRoomsCatalogManifestJson());
  const propsCat = JSON.parse(buildPropsCatalogManifestJson());
  const packExport = JSON.parse(buildStylePackExportJson(DEFAULT_STYLE_PACK_ID));
  assert.equal(roomsCat.presets.length, ROOM_SPECIMEN_OPTIONS.length);
  assert.equal(propsCat.totalCount, catalog.length);
  assert.equal(packExport.swatchCount, 16);
  assert.ok(roomPaths.has('diorama-rooms-runtime/SYSTEM_UPDATE.json'));
  assert.ok(roomPaths.has('diorama-rooms-runtime/style-presets.json'));
});

test('Buildings & Assets Export Audit — live diorama-core archives have complete import closure and include dioramaStyles', () => {
  const coreRoot = path.resolve(process.cwd(), 'src/diorama-core');
  const walkTs = (dir: string, out: string[] = []): string[] => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkTs(full, out);
      else if (ent.name.endsWith('.ts') && !ent.name.endsWith('.test.ts') && !ent.name.endsWith('.d.ts')) {
        out.push(full);
      }
    }
    return out;
  };

  const liveSources = walkTs(coreRoot)
    .sort()
    .map((abs) => {
      const relativePath = path.relative(coreRoot, abs).split(path.sep).join('/');
      return {
        relativePath,
        role: 'core',
        content: fs.readFileSync(abs, 'utf8'),
      };
    });

  assert.ok(liveSources.some((s) => s.relativePath === 'dioramaStyles/stylePresets.ts'));
  assert.ok(liveSources.some((s) => s.relativePath === 'dioramaStyles/cutoutContract.ts'));

  const verifyImportClosure = (
    label: string,
    entries: Array<{ path: string; content: string | Uint8Array }>,
    prefix: string,
    allowRootBarrelPropsRef = false
  ) => {
    const tsFiles = new Map<string, string>();
    for (const e of entries) {
      if (e.path.startsWith(prefix) && e.path.endsWith('.ts') && typeof e.content === 'string') {
        tsFiles.set(e.path.slice(prefix.length), e.content);
      }
    }
    assert.ok(tsFiles.size >= 50, `${label} should package full diorama-core module graph`);
    for (const [file, code] of tsFiles.entries()) {
      const specs = [...code.matchAll(/(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g)].map(
        (m) => m[1]
      );
      for (const spec of specs) {
        if (!spec.startsWith('.')) continue;
        if (allowRootBarrelPropsRef && file === 'index.ts' && spec === './dioramaProps') {
          continue;
        }
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        const hasFile =
          tsFiles.has(resolved) ||
          tsFiles.has(`${resolved}.ts`) ||
          tsFiles.has(`${resolved}/index.ts`);
        assert.ok(hasFile, `${label}: ${file} imports "${spec}" -> missing "${resolved}" in archive`);
      }
    }
  };

  const propsUpdate = assembleDioramaSystemUpdateEntries(
    'props',
    filterModulesForDomain('props', liveSources)
  );
  verifyImportClosure(
    'Props System Update',
    propsUpdate,
    'diorama-props-system-update/diorama-core/'
  );

  const roomsUpdate = assembleDioramaSystemUpdateEntries(
    'rooms',
    filterModulesForDomain('rooms', liveSources)
  );
  verifyImportClosure(
    'Rooms System Update',
    roomsUpdate,
    'diorama-rooms-system-update/diorama-core/',
    true
  );
});

test('Architectural Geometry Regression — watertight wall ends, seated patio railings, flush interior corners, clear station rails, contained floors, and centered bulkheads', () => {
  // 1. Full Enclosure composite_full_cafe keeps outdoor patio fronts as 0.85T low railings (never 4.0T walls)
  //    and restores interior Pantry doorway from open_slab to a solid 4.0T archway.
  const fullCafe = compileRoomSpecimen('composite_full_cafe', '8x8', 'SE', false);
  const patioWalls = fullCafe.scene.z2.walls.filter((w) => w.archetypeId === 'entry_courtyard');
  assert.ok(patioWalls.length >= 4, 'composite_full_cafe must include entry_courtyard perimeter walls');
  for (const pw of patioWalls) {
    assert.equal(
      pw.dividerStyle,
      'low_railing',
      `Full Enclosure patio wall ${pw.id} must remain low_railing, got ${pw.dividerStyle}`
    );
    assert.ok(pw.baseHeight <= 1.0, `Patio wall ${pw.id} height must stay <= 1.0T, got ${pw.baseHeight}`);
  }
  const pantryArch = fullCafe.scene.z3.archways.find((a) => a.archetypeId === 'pantry_boh');
  assert.ok(pantryArch, 'Full Enclosure composite_full_cafe must include Pantry doorway archway');
  assert.equal(pantryArch.dividerStyle, 'solid', 'Full Enclosure Pantry doorway must elevate to solid archway');
  assert.equal(pantryArch.wallHeight, 4.0, 'Full Enclosure Pantry doorway must elevate to 4.0T');

  // 2. Interior room corners (Brew Hall / Hearth Lounge) must never protrude cut_stone footings
  //    or exterior terracotta_brick dado past the 0.225T inner wall face into the room interior.
  for (const roomId of ['brew_hall', 'hearth_lounge'] as const) {
    const room = compileRoomSpecimen(roomId, '8x8', 'SE', true);
    const cutStone = room.meshes.batches.find((b) => b.slotId === 'cut_stone');
    assert.ok(cutStone, `${roomId} must emit cut_stone plinth`);
    let intrudingStoneVerts = 0;
    for (let i = 0; i < cutStone.positions.length; i += 3) {
      const wx = cutStone.positions[i];
      const wz = cutStone.positions[i + 1];
      const wy = cutStone.positions[i + 2];
      // Room interior bounds sit strictly inside (-0.225 .. 7.225) in legacy 8x8 layout (walls at -0.5 and 7.5)
      if (wx > -0.22 && wx < 7.22 && wy > -0.22 && wy < 7.22 && wz > 0.02) {
        intrudingStoneVerts += 1;
      }
    }
    assert.equal(
      intrudingStoneVerts,
      0,
      `${roomId} must have zero cut_stone pier footing vertices protruding into room interior`
    );
  }

  // 3. Shared partition doorway floor tiles must not bleed Pantry cream_checker_tile past the
  //    7.725T threshold face into Hearth Lounge's oak_floorboards above z = 0.0.
  const pantryHearth = compileRoomSpecimen('composite_pantry_hearth', '8x8', 'SE', false);
  const checkerBatch = pantryHearth.meshes.batches.find((b) => b.slotId === 'cream_checker_tile');
  assert.ok(checkerBatch, 'composite_pantry_hearth must emit cream_checker_tile');
  let bleedingCheckerVerts = 0;
  for (let i = 0; i < checkerBatch.positions.length; i += 3) {
    const wx = checkerBatch.positions[i];
    const wy3d = checkerBatch.positions[i + 1];
    if (wx > 7.52 && wy3d >= -0.0005) {
      bleedingCheckerVerts += 1;
    }
  }
  assert.equal(
    bleedingCheckerVerts,
    0,
    'Pantry cream_checker_tile must never bleed past the shared divider centerline above floor level'
  );

  // 4. Pantry station wall rails must never intersect a centered full-height blanking plug frame.
  const pantry = compileRoomSpecimen('pantry_boh', '8x8', 'SE', true);
  assert.ok(pantry.meshes.fixtureMetrics.blankingPlugs >= 1, 'Pantry must emit blanking plug');
  const sconceBrass = pantry.meshes.sconceBrassBatch;
  if (sconceBrass) {
    // Pantry West rear wall is at x = -0.5, y in [-0.5..7.5], midY = 3.5 -> blanking plug spans y in [2.5..4.5]
    // Station rail sits at z = 1.65T (y3d ≈ 1.65 * ISO_3D_Y_SCALE) along the inner wall face x ≈ -0.225
    let collidingRailVerts = 0;
    for (let i = 0; i < sconceBrass.positions.length; i += 3) {
      const wx = sconceBrass.positions[i];
      const wy3d = sconceBrass.positions[i + 1];
      const wy = sconceBrass.positions[i + 2];
      // Rail height z ≈ 1.65T (well below sconce z ≈ 2.42T)
      if (wx < 0.0 && wy3d > 1.2 && wy3d < 1.9 && wy > 2.6 && wy < 4.4) {
        collidingRailVerts += 1;
      }
    }
    assert.equal(
      collidingRailVerts,
      0,
      'Pantry station wall brass rail must not collide across centered full-height blanking plug'
    );
  }

  // 5. Glasshouse masonry vault bulkhead coping must center on the 7.50T shared wall centerline
  //    (never shifted +0.225T off-center into the glasshouse bay beyond 7.77T).
  const brewGlass = compileRoomSpecimen('composite_brew_glasshouse', '8x8', 'SE', true);
  const plasterCap = brewGlass.meshes.batches.find((b) => b.slotId === 'plaster_cap');
  assert.ok(plasterCap, 'composite_brew_glasshouse must emit plaster_cap bulkhead coping');
  let offsetBulkheadVerts = 0;
  for (let i = 0; i < plasterCap.positions.length; i += 3) {
    const wx = plasterCap.positions[i];
    const wy3d = plasterCap.positions[i + 1];
    // Bulkhead coping sits above eaveZ = 4.0T (y3d > 3.6) along the shared wall at x = 7.5 (within [7.24..7.76])
    if (wy3d > 3.8 && (wx > 7.77 || wx < 7.23)) {
      offsetBulkheadVerts += 1;
    }
  }
  assert.equal(
    offsetBulkheadVerts,
    0,
    'Glasshouse gable bulkhead coping must sit centered on the 7.50T shared masonry wall (within [7.23..7.77])'
  );
});

test('Prop gauge floor, 8x8 tile footprint alignment, and shared Studio lighting vector parity', () => {
  // 1. Domain 2 minimum structural gauge clamp on thin prop rods/handles
  assert.equal(MIN_PROP_STRUCTURAL_GAUGE, 0.016);
  assert.equal(clampPropGaugeRadius(0.004), MIN_PROP_STRUCTURAL_GAUGE);
  assert.equal(clampPropGaugeRadius(0.032), 0.032);

  const collector = new PropMeshCollector();
  collector.addRod('prop_brass', 0, 0, 0, 0, 0, 1, 0.003);
  const compiled = collector.finalize();
  assert.equal(compiled.batches.length, 1);
  assert.ok(compiled.totalTriangles > 0);
  // Every radial vertex around (0,0,z) must sit at >= MIN_PROP_STRUCTURAL_GAUGE radius
  const pos = compiled.batches[0].positions;
  let maxRadius = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const r = Math.hypot(pos[i], pos[i + 2]);
    if (r > maxRadius) maxRadius = r;
  }
  assert.ok(
    maxRadius >= MIN_PROP_STRUCTURAL_GAUGE - 1e-4,
    `Expected rod radius >= ${MIN_PROP_STRUCTURAL_GAUGE}, got ${maxRadius}`
  );

  // 2. Shared shell studioLighting contract matches Diorama lighting system identically across all 5 rigs
  const shellDefault = createDefaultStudioLightingConfig();
  const dioramaDefault = createDefaultLightingShaderConfig();
  assert.deepStrictEqual(shellDefault, dioramaDefault);
  assert.equal(STUDIO_LIGHTING_PRESET_LIST.length, LIGHTING_RIG_PRESET_LIST.length);

  for (const preset of STUDIO_LIGHTING_PRESET_LIST) {
    const cfg = applyStudioLightingPreset(shellDefault, preset.id);
    const shellVec = evaluateStudioLightVectors(cfg);
    const dioramaRig = evaluateUnifiedLightingRig(cfg);
    assert.deepStrictEqual(shellVec.keyPosition, dioramaRig.keyPosition);
    assert.deepStrictEqual(shellVec.rimPosition, dioramaRig.rimPosition);
    assert.equal(shellVec.keyColorHex, dioramaRig.keyColorHex);
    assert.equal(shellVec.exposure, dioramaRig.exposure);
  }

  // 3. Unified prop catalog fits cleanly on the 8x8 tile world grid with finite, positive footprints
  const catalog = buildUnifiedPropCatalog();
  assert.ok(catalog.length >= 20);
  for (const entry of catalog) {
    assert.ok(
      entry.footprint.width > 0 && entry.footprint.width <= 8,
      `Prop ${entry.id} width ${entry.footprint.width} exceeds 8x8 grid`
    );
    assert.ok(
      entry.footprint.height > 0 && entry.footprint.height <= 8,
      `Prop ${entry.id} height ${entry.footprint.height} exceeds 8x8 grid`
    );
  }
});

test('Bean-ergonomic multi-tile café seating geometry, 2-tile footprints, seat-to-table clearance, and Blueprint metadata', () => {
  // 1. Curved elliptical & circular cradle shell + cupped mochi pouf primitives emit finite geometry + ink lines
  const col = new PropMeshCollector();
  col.addEllipticalCylinder('oak_dark', 0, 0, 0.0, 0.09, 0.78, 0.39, 0.76, 0.38, 0, 18, {
    topMat: 'oak_top',
    inkTop: true,
    skipBottom: true,
  });
  col.addEllipticalArcWall(
    'oak_dark',
    0,
    0,
    0.1,
    0.45,
    0.70,
    0.35,
    0.82,
    0.44,
    0.71,
    0.36,
    0.83,
    0.45,
    -Math.PI,
    0,
    0,
    12,
    { topMat: 'oak_top', inkTop: true, skipBottom: true }
  );
  col.addEllipticalCushionPouf('terracotta_felt', 0, 0, 0.08, 0.2, 0.72, 0.36, 0, 16, {
    inkRim: true,
    dipCenter: 0.055,
  });
  const primCompiled = col.finalize();
  assert.ok(primCompiled.totalTriangles >= 180, 'Expected sculpted curved elliptical arc + pouf geometry');
  assert.ok(
    primCompiled.inkOuterBatch && primCompiled.inkOuterBatch.triangleCount > 0,
    'Expected thick 3D outer silhouette ribbon along curved cradle exterior'
  );
  assert.ok(
    primCompiled.softSeamLines.segmentCount >= 24,
    'Expected soft inner seams for inner cradle rim & mochi cushion basin'
  );
  assert.ok(
    primCompiled.inkLines.segmentCount + primCompiled.softSeamLines.segmentCount >= 40,
    'Expected combined outer contour + soft seam espresso ink segments'
  );
  for (const batch of primCompiled.batches) {
    for (let i = 0; i < batch.positions.length; i++) {
      assert.ok(Number.isFinite(batch.positions[i]), 'All vertex coordinates must be finite');
    }
  }

  // 2. lounge_seat (2x2: 2-tile chair + 2-tile table) & break_nook (2x1) compile cleanly across all 4 rotations
  for (const archetypeId of ['lounge_seat', 'break_nook'] as const) {
    const expectedTileCount = archetypeId === 'lounge_seat' ? 4 : 2;
    for (const rot of [0, 1, 2, 3] as const) {
      const prop = dioramaPlacement.createSmartProp(
        `test-${archetypeId}-${rot}`,
        archetypeId,
        'lot-1',
        { x: 0, y: 0 },
        { rotation: rot }
      );
      const fp = dioramaPlacement.getSmartPropFootprint(archetypeId, rot);
      const occupied = dioramaPlacement.getSmartPropOccupiedTiles(prop);
      assert.equal(occupied.length, expectedTileCount, `${archetypeId} rot=${rot} tile count`);
      if (archetypeId === 'lounge_seat') {
        assert.deepEqual(fp, { width: 2, height: 2 });
      } else {
        assert.deepEqual(fp, rot === 1 || rot === 3 ? { width: 1, height: 2 } : { width: 2, height: 1 });
      }

      // Stand tile must stay strictly outside all occupied multi-tile cells across all 4 rotations
      const standRole = archetypeId === 'lounge_seat' ? 'patron' : 'barista';
      const stand = dioramaPlacement.resolvePropStandTile(prop, standRole);
      assert.ok(
        !occupied.some((t) => t.x === stand.x && t.y === stand.y),
        `${archetypeId} rot=${rot} stand tile (${stand.x},${stand.y}) overlaps occupied footprint`
      );

      const compiled = buildSmartProps3DMeshBatches([prop], new Map());
      assert.ok(compiled.totalTriangles > 150, `${archetypeId} rot=${rot} should compile sculpted meshes`);
      assert.ok(compiled.inkLines.segmentCount > 30, `${archetypeId} rot=${rot} should emit espresso ink lines`);

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const batch of compiled.batches) {
        for (let i = 0; i < batch.positions.length; i += 3) {
          const x = batch.positions[i];
          const y = batch.positions[i + 1];
          const z = batch.positions[i + 2];
          assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
      assert.ok(minY >= -1e-4 && minY <= 0.02, `${archetypeId} must be grounded at floor y=0 (got ${minY})`);
      assert.ok(maxY < 0.72, `${archetypeId} must stay low for bean ergonomics (got maxY=${maxY})`);
      // Geometry must remain inside its rotated multi-tile footprint and fill the generous 2-tile span
      assert.ok(minX >= -0.02 && maxX <= fp.width + 0.02, `${archetypeId} X bounds [${minX}, ${maxX}] outside [0, ${fp.width}]`);
      assert.ok(minZ >= -0.02 && maxZ <= fp.height + 0.02, `${archetypeId} Y bounds [${minZ}, ${maxZ}] outside [0, ${fp.height}]`);
      const spanLong = Math.max(maxX - minX, maxZ - minZ);
      assert.ok(spanLong >= 1.55, `${archetypeId} rot=${rot} should span wide 2-tile width (>=1.55T, got ${spanLong})`);

      // For lounge_seat, verify chair seat anchor & table_center slot stay separated by > 1.0T across rotations
      if (archetypeId === 'lounge_seat') {
        const seatAnchor = dioramaPlacement.resolveSmartPropSeatAnchor(prop);
        assert.ok(seatAnchor, 'lounge_seat must expose a resolved seat anchor');
        const slots = dioramaPlacement.collectAllSurfaceSlots([prop], []);
        const tableSlot = slots.find((s) => s.slotId === 'table_center');
        assert.ok(tableSlot, 'lounge_seat must expose table_center surface slot');
        assert.equal(tableSlot.elevationZ, 0.58);
        const seatToTableDist = Math.hypot(
          tableSlot.worldX - seatAnchor.worldX,
          tableSlot.worldY - seatAnchor.worldY
        );
        assert.ok(
          seatToTableDist >= 1.05,
          `lounge_seat rot=${rot} seat-to-table center separation must be >=1.05T (got ${seatToTableDist})`
        );
      }
    }
  }

  // 3. Surface slots & catalog footprints match 2x2 lounge_seat, 2x1 break_nook, and 2x1 Cozy Bean Nest Pod
  const loungeSlots = dioramaPlacement.SMART_PROP_SURFACE_SLOTS.lounge_seat;
  assert.ok(loungeSlots && loungeSlots[0].slotId === 'table_center');
  assert.equal(loungeSlots[0].elevationZ, 0.58);

  const nestEntry = dioramaPlacement.DECOR_PROP_CATALOG.bistro_chair_cushion;
  assert.equal(nestEntry.name, 'Cozy Bean Nest Pod');
  assert.equal(nestEntry.shortLabel, 'Bean Nest');
  assert.deepEqual(nestEntry.footprint, { width: 2, height: 1 });
  assert.ok(nestEntry.surfaceSlots && nestEntry.surfaceSlots[0].slotId === 'chair_cushion');
  assert.equal(nestEntry.surfaceSlots[0].elevationZ, 0.33);

  // 4. Unified catalog & Props Workbench specimen inputs center rotated multi-tile footprints accurately
  const catalog = buildUnifiedPropCatalog();
  const loungeItem = catalog.find((i) => i.id === 'lounge_seat')!;
  const nestItem = catalog.find((i) => i.id === 'bistro_chair_cushion')!;
  assert.deepEqual(loungeItem.footprint, { width: 2, height: 2 });
  assert.deepEqual(nestItem.footprint, { width: 2, height: 1 });

  const loungeStage = buildPropSpecimenInputs(loungeItem, 'indoor', 0);
  assert.deepEqual(loungeStage.effectiveFootprint, { width: 2, height: 2 });
  assert.equal(loungeStage.cameraFocusWorld.wx, 1);
  assert.equal(loungeStage.cameraFocusWorld.wy, 1);

  const nestStageRot1 = buildPropSpecimenInputs(nestItem, 'indoor', 1);
  assert.deepEqual(nestStageRot1.effectiveFootprint, { width: 1, height: 2 });
  assert.equal(nestStageRot1.cameraFocusWorld.wx, 0.5);
  assert.equal(nestStageRot1.cameraFocusWorld.wy, 1);

  // 5. Tailored Blueprint Exploded-View slot metadata for all three bean seating assets
  const loungeBp = resolvePropBlueprintSlots('lounge_seat', ['oak_dark', 'terracotta_felt', 'cream_panel'], {});
  assert.ok(loungeBp.some((s) => s.label === 'Terracotta Mochi Pouf'));
  assert.ok(loungeBp.some((s) => s.label === 'Crescent Back Bolster'));

  const nestBp = resolvePropBlueprintSlots('bistro_chair_cushion', ['oak_dark', 'terracotta_felt', 'cream_panel'], {});
  assert.ok(nestBp.some((s) => s.label === 'Cupped Mochi Cushion'));
  assert.ok(nestBp.some((s) => s.label === 'Wrap-Around Bolster'));

  const breakBp = resolvePropBlueprintSlots('break_nook', ['oak_dark', 'sage_fabric', 'terracotta_felt'], {});
  assert.ok(breakBp.some((s) => s.label === 'Twin Sage Mochi Poufs'));
});

test('Outer-only thick outlines & soft inner seams contract across style presets, buildings, and 3D props', () => {
  // 1. Every studio art style preset enforces outer-only heavy contours and soft inner seams
  for (const preset of STUDIO_STYLE_PRESET_LIST) {
    assert.equal(preset.outerContourOnlyHeavy, true, `${preset.id} must enforce outerContourOnlyHeavy`);
    assert.ok(
      preset.innerSeamOpacity >= 0.15 && preset.innerSeamOpacity <= 0.35,
      `${preset.id} innerSeamOpacity must stay subtle (got ${preset.innerSeamOpacity})`
    );
    assert.ok(
      preset.innerSeamThicknessRatio > 0.2 && preset.innerSeamThicknessRatio <= 0.45,
      `${preset.id} innerSeamThicknessRatio must be slim (got ${preset.innerSeamThicknessRatio})`
    );
    assert.ok(
      preset.textureSeamScale <= 0.55,
      `${preset.id} textureSeamScale must soften painted surface seams (got ${preset.textureSeamScale})`
    );
  }

  // 2. Building Tier 2 interior seams are distinctly thinner than Tier 1 exterior silhouettes
  assert.ok(
    dioramaArchitecture.INK_MEDIUM_HALF_RADIUS < dioramaArchitecture.INK_HEAVY_HALF_RADIUS * 0.4,
    'Interior structural seams (Tier 2) must be significantly slimmer than outer building silhouettes (Tier 1)'
  );

  // 3. Prop collector separates thick outer silhouette ribbons from soft interior seams
  assert.ok(PROP_OUTER_INK_HALF_RADIUS > 0.005 && PROP_OUTER_INK_HALF_RADIUS < 0.015);
  const col = new PropMeshCollector();
  col.addBox('oak_dark', 0, 0, 0, 1, 1, 1, { inkTop: true, inkVerts: true, inkTier: 'outer' });
  col.addBox('cream_panel', 0.2, 0.2, 1.0, 0.8, 0.8, 1.2, { inkTop: true, inkTier: 'seam' });
  const compiled = col.finalize();
  assert.ok(compiled.inkOuterBatch && compiled.inkOuterBatch.triangleCount === 8 * 8);
  assert.equal(compiled.inkLines.segmentCount, 8);
  assert.equal(compiled.softSeamLines.segmentCount, 4);

  // 4. SmartProp compilation produces both thick outer silhouette ribbons and soft interior seams
  const coffee = dioramaPlacement.createSmartProp('test-coffee', 'coffee_block', 'lot-1', { x: 0, y: 0 });
  const coffeeCompiled = buildSmartProps3DMeshBatches([coffee], new Map());
  assert.ok(
    coffeeCompiled.inkOuterBatch && coffeeCompiled.inkOuterBatch.triangleCount > 0,
    'SmartProps must emit thick 3D outer silhouette ribbons'
  );
  assert.ok(
    coffeeCompiled.softSeamLines.segmentCount > 0,
    'SmartProps must route interior details (drip trays, gauges, hoppers, cup rims) to softSeamLines'
  );
});








