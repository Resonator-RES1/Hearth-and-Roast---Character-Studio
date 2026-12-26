import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ARTIST_COLOR_PALETTES,
  BODY_ARCHETYPES,
  BOTTOM_STYLES,
  CAST_PRESET_GROUPS,
  CAST_PRESETS,
  COLOR_MEDIUMS,
  DIRECTIONS,
  FRONT_AUTO_DEPTH_ORDER,
  BACK_AUTO_DEPTH_ORDER,
  GARMENT_SLEEVE_RULES,
  INNER_SEAM_ALPHA,
  INNER_SEAM_WIDTH_RATIO,
  LAYER_MANIFEST,
  LIGNE_CLAIRE_INK,
  PAPER_CUTOUT_COLOR,
  PAPER_CUTOUT_COLOR_HEX,
  PAPER_CUTOUT_DEFAULT_ENABLED,
  PAPER_CUTOUT_RADIUS_PX,
  RIG_VERSION,
  ROAST_AND_GLOW_SWATCHES,
  resolveSleeveRule,
  sanitizeWardrobeConfig,
  SIMULATION_ANIM_PRESETS,
  WARDROBE_CATEGORIES,
} from '../../puppetEngine/constants';
import { buildTurnaroundSvgMarkup } from '../../puppetEngine/capsuleSvgExport';
import { generateRandomCharacterLook } from '../../puppetEngine/wardrobeRandomizer';
import {
  ANIMATION_SCHEMA_VERSION,
  applyVolumeSquash,
  bakeProceduralPresetToClip,
  buildAnimationSheetPayload,
  buildPingPongClip,
  buildSingleClipPayload,
  createNeutralStopMotionPose,
  evaluateAnimationClipPose,
  findNearestKeyframe,
  getAdjacentKeyframes,
  getNeighborKeyframeTarget,
  mirrorStopMotionPose,
  nudgeFreeKeyframeTime,
  parseAnimationSheetJson,
  reverseClipKeyframes,
  spaceKeyframesEvenly,
  STARTER_ANIMATION_CLIPS,
} from '../../puppetEngine/animationSystem';
import {
  applyCapsuleSpringImpulse,
  areCapsuleSpringsSettled,
  computeBezierArmGeometry,
  computeCapsuleAnchors,
  computeCapsuleMetrics,
  computeQuadrantTurnSign,
  computeWardrobeLayerFit,
  createCapsuleSprings,
  evaluateCapsuleRig,
  getBottomLayerSpec,
  isTwoHandedPropStyle,
  sampleProceduralMotion,
  solveCapsuleDepthOrder,
  stepCapsuleSprings,
  TURN_ANTICIPATION_DURATION_SEC,
  TWO_HANDED_PROP_MAX_ROLL_RAD,
} from '../../puppetEngine/capsuleEngine';
import {
  blendExpressionConfigs,
  DEFAULT_EXPRESSION,
  evaluateExpressionFrame,
  EXPRESSION_PRESET_BY_ID,
  EXPRESSION_PRESETS,
  sampleOrganicBlink,
  sampleSaccadeGaze,
} from '../../puppetEngine/expressionEngine';
import { LOWER_WAIST_BLEED_PX } from '../../puppetEngine/outfitSeams';
import {
  buildEquipPaintedPiecePatch,
  buildEquipPaintedSetPatch,
  buildPaintedAssetPackJson,
  buildStandalonePieceSvg,
  compactPiecePalette,
  compilePieceVectors,
  createBlankPixels,
  createDefaultPaintedAssetLibrary,
  flipPixelsHorizontal,
  floodFillPixels,
  isPaintableWardrobeSlot,
  PAINTABLE_SLOT_DEFS,
  paintBrushStroke,
  parsePaintedAssetPackJson,
  resamplePixels,
  tracePixelGridToVectors,
} from '../../puppetEngine/paintedAssets';
import { buildCapsuleRigPresetPayload, parseCapsuleRigPresetJson } from '../../puppetEngine/exporters';
import {
  assemblePuppetSystemUpdateEntries,
  assembleRuntimeBundleEntries,
  buildPuppetSystemUpdateManifest,
  buildStoreZip,
  buildStyle4AdapterSource,
  computeCrc32,
  ENGINE_VERSION,
} from '../puppetExport/runtimeZipCore';
import {
  buildPreviewWardrobe,
  findPresetsUsingPiece,
  isPieceEquippedOnWardrobe,
  WARDROBE_CATALOG,
} from '../../puppetEngine/wardrobeCatalog';
import {
  computeDioramaSpriteHeight,
  resolveDirectionFromAzimuth,
} from '../../puppetEngine/dioramaMath';
import {
  CANONICAL_COUNTER_HEIGHT_H,
  CANONICAL_PUPPET_HEIGHT_H,
  computeIsoViewportRects,
  createIsoProjectionContext,
  DEFAULT_PUPPET_REST_HEIGHT_PX,
  getGhostWorkstationBounds,
  getHeightRulerProjection,
  getTileDiamondCorners,
  ISO_HEIGHT_UNIT_PX,
  screenToWorld,
  worldToScreen,
} from '../../puppetEngine/isoWorldGrid';
import type { CapsuleLayerId, CapsuleRigPreset } from '../../puppetEngine/types';

function getPresetById(id: string): CapsuleRigPreset {
  const found = CAST_PRESETS.find((p) => p.id === id);
  assert.ok(found, `Expected preset "${id}" to exist in CAST_PRESETS`);
  return found;
}

test('evaluateCapsuleRig is pure, deterministic, and produces finite values across all 7 simulation poses and 4 directions', () => {
  const barista = getPresetById('staff_clara');

  for (const animDef of SIMULATION_ANIM_PRESETS) {
    for (const dir of DIRECTIONS) {
      const a = evaluateCapsuleRig(barista, animDef.id, 1.37, { direction: dir });
      const b = evaluateCapsuleRig(barista, animDef.id, 1.37, { direction: dir });

      assert.deepStrictEqual(a, b, `Mismatch for ${animDef.id} @ ${dir}`);
      assert.equal(Number.isFinite(a.hopY), true);
      assert.equal(Number.isFinite(a.waddleRollRad), true);
      assert.equal(Number.isFinite(a.orientationArrow.tipX), true);
      assert.equal(Number.isFinite(a.orientationArrow.tipY), true);

      for (const layer of Object.values(a.layers)) {
        assert.equal(Number.isFinite(layer.x), true, `NaN x in ${layer.layerId}`);
        assert.equal(Number.isFinite(layer.y), true, `NaN y in ${layer.layerId}`);
        assert.equal(Number.isFinite(layer.rotation), true, `NaN rotation in ${layer.layerId}`);
      }
    }
  }
});

test('L01–L16 (L07a/L07b split) Auto-Depth enforces Front/Back order, L11/L12 rear cull, L09>L08>L07b>L07a, and L13 hat auto-hide', () => {
  const defaultOrder = LAYER_MANIFEST.map((m) => m.id) as CapsuleLayerId[];
  assert.equal(defaultOrder.length, 17);

  // Untucked default: Scarf (L09) > Apron (L08) > Upper (L07b) > Lower (L07a)
  assert.ok(FRONT_AUTO_DEPTH_ORDER.indexOf('L09') > FRONT_AUTO_DEPTH_ORDER.indexOf('L08'));
  assert.ok(FRONT_AUTO_DEPTH_ORDER.indexOf('L08') > FRONT_AUTO_DEPTH_ORDER.indexOf('L07b'));
  assert.ok(FRONT_AUTO_DEPTH_ORDER.indexOf('L07b') > FRONT_AUTO_DEPTH_ORDER.indexOf('L07a'));
  assert.ok(BACK_AUTO_DEPTH_ORDER.indexOf('L09') > BACK_AUTO_DEPTH_ORDER.indexOf('L08'));
  assert.ok(BACK_AUTO_DEPTH_ORDER.indexOf('L08') > BACK_AUTO_DEPTH_ORDER.indexOf('L07b'));
  assert.ok(BACK_AUTO_DEPTH_ORDER.indexOf('L07b') > BACK_AUTO_DEPTH_ORDER.indexOf('L07a'));

  // Hatless front views keep all 17 stack entries (L01–L16 with L07a/L07b split)
  const seNoHat = solveCapsuleDepthOrder('SE', defaultOrder, false, { hatEquipped: false });
  const swNoHat = solveCapsuleDepthOrder('SW', defaultOrder, false, { hatEquipped: false });
  assert.deepStrictEqual(seNoHat.ordered, FRONT_AUTO_DEPTH_ORDER);
  assert.deepStrictEqual(swNoHat.ordered, FRONT_AUTO_DEPTH_ORDER);
  assert.equal(seNoHat.culled.size, 0);

  // Hatless rear views cull L11 (Face & Eyewear) and L12 (Front Fringe)
  const neNoHat = solveCapsuleDepthOrder('NE', defaultOrder, false, { hatEquipped: false });
  const nwNoHat = solveCapsuleDepthOrder('NW', defaultOrder, false, { hatEquipped: false });
  assert.deepStrictEqual(neNoHat.ordered, BACK_AUTO_DEPTH_ORDER);
  assert.deepStrictEqual(nwNoHat.ordered, BACK_AUTO_DEPTH_ORDER);
  assert.equal(neNoHat.culled.has('L11'), true);
  assert.equal(neNoHat.culled.has('L12'), true);
  assert.equal(neNoHat.culled.has('L13'), false);
  assert.equal(neNoHat.culled.size, 2);

  // Equipping L14 Headwear auto-hides L13 Hair Extension on ALL 4 angles while keeping L10 & L12
  const seHat = solveCapsuleDepthOrder('SE', defaultOrder, false, { hatEquipped: true });
  assert.equal(seHat.culled.has('L13'), true);
  assert.equal(seHat.ordered.includes('L13'), false);
  assert.equal(seHat.ordered.includes('L10'), true);
  assert.equal(seHat.ordered.includes('L12'), true);
  assert.equal(seHat.ordered.includes('L14'), true);

  const neHat = solveCapsuleDepthOrder('NE', defaultOrder, false, { hatEquipped: true });
  assert.equal(neHat.culled.has('L11'), true);
  assert.equal(neHat.culled.has('L12'), true);
  assert.equal(neHat.culled.has('L13'), true);
  assert.equal(neHat.ordered.includes('L13'), false);
  assert.equal(neHat.ordered.includes('L10'), true);
});

test('Soft-bend Bézier arm solver exposes t=0.5 midpoint, enforces pose bend ranges, and propagates garment sleeveRule', () => {
  const sample = computeBezierArmGeometry(20, -60, 0.2, 34, 45, 1);
  // Exact quadratic Bézier midpoint at t = 0.5: 0.25*S + 0.5*C + 0.25*H
  const expectedMx = 0.25 * sample.shoulder.x + 0.5 * sample.elbow.x + 0.25 * sample.hand.x;
  const expectedMy = 0.25 * sample.shoulder.y + 0.5 * sample.elbow.y + 0.25 * sample.hand.y;
  assert.ok(Math.abs(sample.midpoint.x - expectedMx) < 1e-6);
  assert.ok(Math.abs(sample.midpoint.y - expectedMy) < 1e-6);
  assert.equal(Number.isFinite(sample.tangentAngle), true);

  // Sleeve inheritance matrix from L07 Torso Garment -> L05/L15 arms
  assert.equal(GARMENT_SLEEVE_RULES.none, 'bare');
  assert.equal(resolveSleeveRule('none'), 'bare');
  assert.equal(resolveSleeveRule('knit_sweater'), 'cuffed');
  assert.equal(resolveSleeveRule('cafe_shirt'), 'short');
  assert.equal(resolveSleeveRule('open_cardigan'), 'long');
  assert.equal(resolveSleeveRule('chore_jacket'), 'cuffed');

  // Pure base pose bend discipline across Idle, Walk, Carry Serve, and Wash Sink
  const baristaNeutral: CapsuleRigPreset = {
    ...getPresetById('staff_clara'),
    expression: undefined,
  };
  const idleFrame = evaluateCapsuleRig(baristaNeutral, 'Idle', 0.4, { direction: 'SE' });
  const walkFrame = evaluateCapsuleRig(baristaNeutral, 'Walk Waddle', 0.3, { direction: 'SE' });
  const carryFrame = evaluateCapsuleRig(baristaNeutral, 'Carry Serve', 0.5, { direction: 'SE' });
  const washFrame = evaluateCapsuleRig(baristaNeutral, 'Wash Sink', 0.5, { direction: 'SE' });

  assert.ok(idleFrame.nearArmCurve.bendDeg >= 5 && idleFrame.nearArmCurve.bendDeg <= 14, `Idle bend: ${idleFrame.nearArmCurve.bendDeg}`);
  assert.ok(walkFrame.nearArmCurve.bendDeg >= 5 && walkFrame.nearArmCurve.bendDeg <= 15, `Walk bend: ${walkFrame.nearArmCurve.bendDeg}`);
  assert.ok(carryFrame.nearArmCurve.bendDeg >= 40 && carryFrame.nearArmCurve.bendDeg <= 55, `Carry bend: ${carryFrame.nearArmCurve.bendDeg}`);
  assert.ok(washFrame.nearArmCurve.bendDeg >= 54 && washFrame.nearArmCurve.bendDeg <= 78, `Wash bend: ${washFrame.nearArmCurve.bendDeg}`);
  assert.equal(carryFrame.sleeveRule, resolveSleeveRule(baristaNeutral.wardrobe.garmentStyle));
});

test('Auto-Level Held Prop locks L16 rotation to 0 during peak Walk Waddle roll and unlocks when disabled', () => {
  const barista = getPresetById('staff_clara');
  const peakPhase = 0.5 / 2.4;

  const leveled = evaluateCapsuleRig(barista, 'Walk Waddle', peakPhase, { direction: 'SE' });
  assert.ok(
    Math.abs(leveled.waddleRollRad) > 0.04 && Math.abs(leveled.waddleRollRad) <= 0.11,
    `Expected steady waddle roll (0.04..0.11 rad), got ${leveled.waddleRollRad}`
  );
  assert.equal(leveled.layers.L16.rotation, 0, 'L16 must stay horizon-leveled when propAutoLevel=true');

  const unleashedPreset: CapsuleRigPreset = {
    ...barista,
    physics: { ...barista.physics, propAutoLevel: false },
  };
  const tilted = evaluateCapsuleRig(unleashedPreset, 'Walk Waddle', peakPhase, { direction: 'SE' });
  assert.notEqual(
    tilted.layers.L16.rotation,
    0,
    'L16 should follow near arm rotation when propAutoLevel=false'
  );
});

test('Walk Waddle keeps body steady while Bézier arms swing contrapposto and feet lift and stride forward', () => {
  const commuter = getPresetById('rush_dev');
  const swingPhase = 0;
  const stridePhase = 0.5 / 2.4;
  const oppStridePhase = 1.5 / 2.4;

  const atLift = evaluateCapsuleRig(commuter, 'Walk Waddle', swingPhase, { direction: 'SE' });
  const atStrideA = evaluateCapsuleRig(commuter, 'Walk Waddle', stridePhase, { direction: 'SE' });
  const atStrideB = evaluateCapsuleRig(commuter, 'Walk Waddle', oppStridePhase, { direction: 'SE' });

  assert.ok(Math.abs(atStrideA.waddleRollRad) <= 0.11, `Expected steady torso roll, got ${atStrideA.waddleRollRad}`);
  assert.ok(atStrideA.hopY <= 5, `Expected subtle body hopY (<=5), got ${atStrideA.hopY}`);

  assert.ok(atLift.farFootBobY > 5.5 && atLift.farFootBobY <= 8, `Expected visible far foot lift (5.5..8px), got ${atLift.farFootBobY}`);
  assert.equal(atLift.nearFootBobY, 0, 'Near foot should stay planted during far foot swing');

  const footSpanA = atStrideA.nodes.farFoot.x - atStrideA.nodes.nearFoot.x;
  const footSpanB = atStrideB.nodes.farFoot.x - atStrideB.nodes.nearFoot.x;
  assert.ok(
    Math.abs(footSpanA - footSpanB) > 45,
    `Expected strong forward/back foot stride shift (>45px), got ${Math.abs(footSpanA - footSpanB)}`
  );

  const armDelta = Math.abs(atStrideA.layers.L15.rotation - atStrideB.layers.L15.rotation);
  assert.ok(armDelta > 0.7, `Expected expressive arm swing (>0.7 rad), got ${armDelta}`);
});

test('3/4 orientation arrows and head/chest biases follow SE (+X,+Y) and NE (+X,-Y) headings', () => {
  const commuter = getPresetById('rush_dev');
  const se = evaluateCapsuleRig(commuter, 'Idle', 0, { direction: 'SE' });
  const ne = evaluateCapsuleRig(commuter, 'Idle', 0, { direction: 'NE' });

  assert.ok(se.orientationArrow.tipX > se.orientationArrow.originX);
  assert.ok(se.orientationArrow.tipY > se.orientationArrow.originY);
  assert.ok(ne.orientationArrow.tipX > ne.orientationArrow.originX);
  assert.ok(ne.orientationArrow.tipY < ne.orientationArrow.originY);

  assert.ok(se.nodes.headFace.x > 0 && se.nodes.chestCrossbar.x > 0);
  assert.ok(ne.nodes.headFace.x < 0 && ne.nodes.chestCrossbar.x < 0);
});

test('Sit & Sip enables seated mode and tucks stub feet forward (+X)', () => {
  const reader = getPresetById('evening_elena');
  const sitting = evaluateCapsuleRig(reader, 'Sit & Sip', 0.8, { direction: 'SE' });
  const standing = evaluateCapsuleRig(reader, 'Idle', 0.8, { direction: 'SE' });

  assert.equal(sitting.isSitting, true);
  assert.equal(standing.isSitting, false);
  assert.ok(sitting.footForwardTuckX > 8, `Expected positive forward foot tuck, got ${sitting.footForwardTuckX}`);
  assert.ok(
    sitting.nodes.bodyCom.y > standing.nodes.bodyCom.y,
    'Expected capsule COM to drop onto cushion when sitting'
  );
});

test('style4-capsule-v1 JSON export and import round-trips Clara and Dev bit-for-bit', () => {
  const defaultOrder = LAYER_MANIFEST.map((m) => m.id) as CapsuleLayerId[];
  const defaultOpacity = Object.fromEntries(
    LAYER_MANIFEST.map((m) => [m.id, 1])
  ) as Record<CapsuleLayerId, number>;

  for (const id of ['staff_clara', 'rush_dev']) {
    const preset = getPresetById(id);
    const payload = buildCapsuleRigPresetPayload({
      presetMeta: {
        id: preset.id,
        label: preset.label,
        subtitle: preset.subtitle,
        role: preset.role,
      },
      finish: preset.finish,
      proportions: preset.proportions,
      wardrobe: preset.wardrobe,
      physics: preset.physics,
      pose: preset.pose,
      animPreset: 'Carry Serve',
      capturedKeyframes: [],
      userLayerOrder: defaultOrder,
      useManualOrderOverride: false,
      hiddenLayers: new Set(),
      soloLayers: new Set(),
      layerOpacity: defaultOpacity,
    });

    assert.equal(payload.rigVersion, RIG_VERSION);
    const json = JSON.stringify(payload, null, 2);
    const hydrated = parseCapsuleRigPresetJson(json);

    assert.equal(hydrated.finish, preset.finish);
    assert.deepStrictEqual(hydrated.proportions, preset.proportions);
    assert.deepStrictEqual(hydrated.wardrobe, preset.wardrobe);
    assert.deepStrictEqual(hydrated.physics, preset.physics);
    assert.deepStrictEqual(hydrated.pose, preset.pose);
    assert.equal(hydrated.activeAnimPreset, 'Carry Serve');
  }

  // Rejects legacy or invalid rigVersion
  assert.throws(() => parseCapsuleRigPresetJson(JSON.stringify({ rigVersion: 'legacy-2.1h' })));
});

test('Main-game runtime ZIP builder produces valid deterministic STORE archive with complete folder entries', () => {
  // Known IEEE 802.3 CRC-32 check value for ASCII "123456789" === 0xCBF43926
  const checkBytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(checkBytes), 0xcbf43926);

  const barista = getPresetById('staff_clara');
  const entries = assembleRuntimeBundleEntries(
    { activePreset: barista },
    {
      typesTs: 'export type Direction4 = "NE" | "NW" | "SE" | "SW";',
      constantsTs: 'export const RIG_VERSION = "style4-capsule-v1";',
      expressionEngineTs: 'export function evaluateExpressionFrame() {}',
      expressionRendererTs: 'export function drawExpressiveFace() {}',
      capsuleEngineTs: 'export function evaluateCapsuleRig() {}',
      capsuleRendererTs: 'export function renderCapsulePuppetToContext() {}',
      curatedWardrobeRendererTs: 'export function drawCuratedGarment() {}',
    }
  );

  assert.equal(entries.length, 12);
  assert.ok(entries.every((e) => e.path.startsWith('style4-capsule-runtime/')));
  assert.ok(entries.some((e) => e.path === 'style4-capsule-runtime/SYSTEM_UPDATE.json'));

  const adapterSrc = buildStyle4AdapterSource();
  assert.ok(adapterSrc.includes("from './constants'"), 'Generated adapter must import ./constants');
  assert.ok(adapterSrc.includes("from './types'"), 'Generated adapter must import ./types');
  assert.equal(
    adapterSrc.includes('../../puppetEngine/'),
    false,
    'Generated adapter must never leak studio-relative ../../puppetEngine/ imports'
  );
  assert.ok(adapterSrc.includes('evaluateCapsuleRig(effectivePreset, state.animState, state.phaseSec'));
  assert.ok(adapterSrc.includes('renderCapsulePuppetToContext('));
  assert.ok(adapterSrc.includes('state.texture.source.update()'));

  const zipA = buildStoreZip(entries);
  const zipB = buildStoreZip(entries);
  assert.deepStrictEqual(zipA, zipB, 'ZIP output must be bit-for-bit deterministic');

  const view = new DataView(zipA.buffer, zipA.byteOffset, zipA.byteLength);
  // Local file header signature at start ("PK\x03\x04")
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of Central Directory signature at tail ("PK\x05\x06")
  const eocdOffset = zipA.byteLength - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), entries.length);
  assert.equal(view.getUint16(eocdOffset + 10, true), entries.length);
});

test('Curated Ligne Claire starter catalog enforces uniform #2B1B17 ink, Roast & Glow palette, 3+1 hair, Footwear L02, and sanitizes legacy IDs', () => {
  assert.equal(LIGNE_CLAIRE_INK, '#2B1B17');
  assert.equal(ROAST_AND_GLOW_SWATCHES.length, 8);
  assert.ok(ARTIST_COLOR_PALETTES.some((p) => p.id === 'roast_and_glow'));
  assert.equal(COLOR_MEDIUMS.length, 5);

  // Tight hand-crafted starter set (no legacy 250+ procedural bloat)
  assert.ok(
    WARDROBE_CATALOG.length >= 40 && WARDROBE_CATALOG.length <= 90,
    `Expected tight curated starter catalog, got ${WARDROBE_CATALOG.length}`
  );

  const keys = new Set<string>();
  const validLayers = new Set(LAYER_MANIFEST.map((m) => m.id));
  for (const entry of WARDROBE_CATALOG) {
    assert.equal(keys.has(entry.key), false, `Duplicate catalog key: ${entry.key}`);
    keys.add(entry.key);
    assert.equal(validLayers.has(entry.layerId), true, `Invalid layerId for ${entry.key}`);
    assert.ok(entry.label.length > 0);
  }

  // 3+1 Modular Hair slots present
  assert.ok(WARDROBE_CATALOG.filter((e) => e.slotId === 'hairCrown').length >= 4);
  assert.ok(WARDROBE_CATALOG.filter((e) => e.slotId === 'hairFront').length >= 4);
  const backHairItems = WARDROBE_CATALOG.filter((e) => e.slotId === 'hairBack');
  assert.ok(backHairItems.length >= 4);
  for (const item of backHairItems) {
    assert.equal(item.recommendedDirection, 'NE');
    assert.equal(item.isRearShowcase, true);
  }
  const extItems = WARDROBE_CATALOG.filter((e) => e.slotId === 'hairExtension');
  assert.ok(extItems.length >= 4);
  assert.ok(extItems.every((e) => e.layerId === 'L13'));

  // Previewing L13 hairExtension temporarily strips hatStyle so the extension stays visible
  const barista = getPresetById('staff_clara');
  const topBun = WARDROBE_CATALOG.find((e) => e.key === 'hairExtension:top_messy_bun');
  assert.ok(topBun);
  const extPreview = buildPreviewWardrobe(
    topBun,
    'character',
    { ...barista.wardrobe, hatStyle: 'pom_beanie' },
    '#593A2B'
  );
  assert.equal(extPreview.hatStyle, 'none');
  assert.equal(extPreview.hairExtensionStyle, 'top_messy_bun');

  // Apron & Face layer flags
  const bibApron = WARDROBE_CATALOG.find((e) => e.key === 'apron:full_bib_apron');
  assert.ok(bibApron, 'Expected apron:full_bib_apron in catalog');
  assert.equal(bibApron.layerId, 'L08');
  assert.equal(bibApron.culledInRear, false);
  const usingBib = findPresetsUsingPiece(bibApron);
  assert.ok(usingBib.some((p) => p.id === 'staff_clara'));
  const pinaforeApron = WARDROBE_CATALOG.find((e) => e.key === 'apron:pinafore_cross_back');
  assert.ok(pinaforeApron, 'Expected apron:pinafore_cross_back in catalog');
  assert.ok(findPresetsUsingPiece(pinaforeApron).some((p) => p.id === 'staff_mateo'));

  const faceSmile = WARDROBE_CATALOG.find((e) => e.key === 'face:cozy_smile');
  assert.ok(faceSmile, 'Expected face:cozy_smile in catalog');
  assert.equal(faceSmile.layerId, 'L11');
  assert.equal(faceSmile.culledInRear, true, 'Face layer L11 must be flagged culled in rear views');

  const preview = buildPreviewWardrobe(
    bibApron,
    'mannequin',
    barista.wardrobe,
    '#6F8F72',
    null,
    'felted_wool'
  );
  assert.equal(isPieceEquippedOnWardrobe(bibApron, preview), true);
  assert.equal(preview.apronHex, '#6F8F72');
  assert.equal(preview.garmentStyle, 'none', 'Bare mannequin preview must strip unrelated slots');

  // Unknown legacy style IDs safely sanitize to 'none'
  const sanitized = sanitizeWardrobeConfig({
    ...barista.wardrobe,
    garmentStyle: 'legacy_nonexistent_trench' as never,
    hatStyle: 'legacy_wizard_hat' as never,
    footwearStyle: 'legacy_wooden_clogs' as never,
    hairExtensionStyle: 'legacy_giant_horns' as never,
  });
  assert.equal(sanitized.garmentStyle, 'none');
  assert.equal(sanitized.hatStyle, 'none');
  assert.equal(sanitized.footwearStyle, 'none');
  assert.equal(sanitized.hairExtensionStyle, 'none');
});

test('Body Archetype category indexes 10 silhouettes on L06 with proportions overrides and backward-compatible JSON fallback', () => {
  const archetypes = WARDROBE_CATALOG.filter((e) => e.slotId === 'bodyArchetype');
  assert.equal(archetypes.length, BODY_ARCHETYPES.length);
  assert.equal(archetypes.length, 10);

  for (const entry of archetypes) {
    assert.equal(entry.categoryId, 'ARCHETYPE');
    assert.equal(entry.layerId, 'L06');
    assert.ok(entry.proportionsOverride, `Expected proportionsOverride on ${entry.key}`);
    assert.ok(
      entry.proportionsOverride!.capsuleHeight >= 1.15 &&
        entry.proportionsOverride!.capsuleHeight <= 1.45
    );
  }

  const legacyPreset = getPresetById('staff_clara');
  const legacyWardrobe = { ...legacyPreset.wardrobe };
  delete legacyWardrobe.bodyArchetype;
  const hydrated = parseCapsuleRigPresetJson(
    JSON.stringify({
      rigVersion: RIG_VERSION,
      finish: legacyPreset.finish,
      proportions: legacyPreset.proportions,
      wardrobe: legacyWardrobe,
      physics: legacyPreset.physics,
      pose: legacyPreset.pose,
    })
  );
  assert.equal(hydrated.wardrobe.bodyArchetype, 'classic_bean');
});

test('Puppet System Update ZIP exporter produces valid deterministic engine-only archive with SYSTEM_UPDATE.json manifest', () => {
  const mockSources = {
    typesTs: 'export type Direction4 = "NE" | "NW" | "SE" | "SW";',
    constantsTs: 'export const RIG_VERSION = "style4-capsule-v1";',
    expressionEngineTs: 'export function evaluateExpressionFrame() {}',
    expressionRendererTs: 'export function drawExpressiveFace() {}',
    capsuleEngineTs: 'export function evaluateCapsuleRig() {}',
    capsuleRendererTs: 'export function renderCapsulePuppetToContext() {}',
    curatedWardrobeRendererTs: 'export function drawCuratedGarment() {}',
    wardrobeCatalogTs: 'export const WARDROBE_CATALOG = [];',
    animationSystemTs: 'export function evaluateAnimationClipPose() {}',
  };

  const manifest = buildPuppetSystemUpdateManifest(mockSources);
  assert.equal(manifest.engineVersion, ENGINE_VERSION);
  assert.equal(manifest.rigVersion, RIG_VERSION);
  assert.equal(manifest.preservesHostPresets, true);
  assert.equal(manifest.modules.length, 11);
  assert.ok(manifest.modules.some((m) => m.file === 'animationSystem.ts'));
  assert.ok(manifest.modules.some((m) => m.file === 'curatedWardrobeRenderer.ts'));
  assert.ok(manifest.modules.some((m) => m.file === 'expressionEngine.ts'));
  assert.ok(manifest.modules.some((m) => m.file === 'expressionRenderer.ts'));
  for (const mod of manifest.modules) {
    assert.match(mod.crc32, /^[0-9A-F]{8}$/);
    assert.ok(mod.bytes > 0);
  }

  const entries = assemblePuppetSystemUpdateEntries(mockSources);
  assert.equal(entries.length, 13);
  assert.ok(entries.every((e) => e.path.startsWith('puppet-system-update/')));
  assert.ok(entries.some((e) => e.path === 'puppet-system-update/SYSTEM_UPDATE.json'));
  assert.ok(entries.some((e) => e.path === 'puppet-system-update/UPDATE_GUIDE.md'));
  assert.ok(entries.some((e) => e.path === 'puppet-system-update/curatedWardrobeRenderer.ts'));
  assert.ok(entries.some((e) => e.path === 'puppet-system-update/animationSystem.ts'));
  assert.equal(
    entries.some((e) => e.path.endsWith('presets.json')),
    false,
    'Engine-only system update must never overwrite host presets.json'
  );

  const zipA = buildStoreZip(entries);
  const zipB = buildStoreZip(entries);
  assert.deepStrictEqual(zipA, zipB);
});

test('Character Export Audit — all live puppetEngine runtime files + generated index/adapter have 100% closed imports', () => {
  const engineDir = path.resolve(process.cwd(), 'src/puppetEngine');
  const walkTs = (dir: string, relBase = ''): string[] => {
    const found: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        found.push(...walkTs(full, rel));
      } else if (
        entry.name.endsWith('.ts') &&
        !entry.name.endsWith('.test.ts') &&
        !entry.name.endsWith('.d.ts')
      ) {
        found.push(rel);
      }
    }
    return found.sort();
  };

  const discovered = walkTs(engineDir);
  const readEngine = (rel: string) => fs.readFileSync(path.join(engineDir, rel), 'utf8');
  const canonicalSet = new Set([
    'types.ts',
    'constants.ts',
    'outfitSeams.ts',
    'paintedAssets.ts',
    'expressionEngine.ts',
    'expressionRenderer.ts',
    'capsuleEngine.ts',
    'curatedBottomRenderer.ts',
    'curatedWardrobeRenderer.ts',
    'capsuleRenderer.ts',
    'capsuleSvgExport.ts',
    'wardrobeCatalog.ts',
    'wardrobeRandomizer.ts',
    'animationSystem.ts',
    'dioramaMath.ts',
  ]);
  const extraModules = discovered
    .filter((rel) => !canonicalSet.has(rel))
    .map((file) => ({
      file,
      role: 'Puppet engine sub-module',
      content: readEngine(file),
    }));

  const fullSources = {
    typesTs: readEngine('types.ts'),
    constantsTs: readEngine('constants.ts'),
    outfitSeamsTs: readEngine('outfitSeams.ts'),
    paintedAssetsTs: readEngine('paintedAssets.ts'),
    expressionEngineTs: readEngine('expressionEngine.ts'),
    expressionRendererTs: readEngine('expressionRenderer.ts'),
    capsuleEngineTs: readEngine('capsuleEngine.ts'),
    curatedBottomRendererTs: readEngine('curatedBottomRenderer.ts'),
    curatedWardrobeRendererTs: readEngine('curatedWardrobeRenderer.ts'),
    capsuleRendererTs: readEngine('capsuleRenderer.ts'),
    capsuleSvgExportTs: readEngine('capsuleSvgExport.ts'),
    wardrobeCatalogTs: readEngine('wardrobeCatalog.ts'),
    wardrobeRandomizerTs: readEngine('wardrobeRandomizer.ts'),
    animationSystemTs: readEngine('animationSystem.ts'),
    dioramaMathTs: readEngine('dioramaMath.ts'),
    extraModules,
  };

  const barista = getPresetById('staff_clara');
  const runtimeEntries = assembleRuntimeBundleEntries({ activePreset: barista }, fullSources);
  const updateEntries = assemblePuppetSystemUpdateEntries(fullSources);
  const expectedCount = discovered.length + 2; // + index.ts + style4CapsuleAdapter.ts

  for (const [label, entries, prefix] of [
    ['Runtime Bundle', runtimeEntries, 'style4-capsule-runtime/'],
    ['System Update', updateEntries, 'puppet-system-update/'],
  ] as const) {
    const tsFiles = new Map<string, string>();
    for (const e of entries) {
      if (e.path.endsWith('.ts') && typeof e.content === 'string') {
        tsFiles.set(e.path.slice(prefix.length), e.content);
      }
    }
    assert.equal(tsFiles.size, expectedCount, `${label} must package all ${expectedCount} runtime TS modules`);
    for (const [file, code] of tsFiles.entries()) {
      const specs = [...code.matchAll(/(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g)].map(
        (m) => m[1]
      );
      for (const spec of specs) {
        if (!spec.startsWith('.')) continue;
        assert.equal(
          spec.includes('puppetEngine'),
          false,
          `${label} ${file} leaked studio path ${spec}`
        );
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        const candidateTs = resolved.endsWith('.ts') ? resolved : `${resolved}.ts`;
        const candidateIndex = `${resolved}/index.ts`;
        assert.ok(
          tsFiles.has(candidateTs) || tsFiles.has(candidateIndex),
          `${label}: ${file} imports "${spec}" -> missing "${candidateTs}" in archive`
        );
      }
    }
  }
});

test('Stop-motion animationSystem handles step holds, interpolation, looping, baking, mirroring, and onion skin lookup', () => {
  const stepClip = {
    schemaVersion: ANIMATION_SCHEMA_VERSION,
    id: 'test_step',
    name: 'Step Test',
    durationSec: 2.0,
    fps: 10,
    loop: true,
    keyframes: [
      {
        id: 'k0',
        timeSec: 0,
        easing: 'step' as const,
        pose: createNeutralStopMotionPose({ hopY: 0, nearArmDeg: 10, farArmDeg: -5 }),
      },
      {
        id: 'k1',
        timeSec: 1.0,
        easing: 'linear' as const,
        pose: createNeutralStopMotionPose({ hopY: 20, nearArmDeg: 90, farArmDeg: -25 }),
      },
    ],
  };

  // Step hold stays locked at k0 until k1 arrives
  assert.equal(evaluateAnimationClipPose(stepClip, 0.5).hopY, 0);
  assert.equal(evaluateAnimationClipPose(stepClip, 0.99).nearArmDeg, 10);
  // Linear segment from k1 wrapping back to k0 interpolates halfway at 1.5s
  const midWrap = evaluateAnimationClipPose(stepClip, 1.5);
  assert.ok(Math.abs(midWrap.hopY - 10) < 0.01);
  assert.ok(Math.abs(midWrap.nearArmDeg - 50) < 0.01);

  // Onion-skin adjacency deduplicates identical wrap targets on 2-key clips
  const adj = getAdjacentKeyframes(stepClip, 0.0);
  assert.equal(adj.prev?.id, 'k1');
  assert.equal(adj.next, null);

  // On 3+ keyframe looping clips, prev wraps to last key and next picks second key
  const triClip = {
    ...stepClip,
    keyframes: [
      ...stepClip.keyframes,
      { id: 'k2', timeSec: 1.6, easing: 'smooth' as const, pose: createNeutralStopMotionPose({ hopY: 8 }) },
    ],
  };
  const adjTri = getAdjacentKeyframes(triClip, 0.0);
  assert.equal(adjTri.prev?.id, 'k2');
  assert.equal(adjTri.next?.id, 'k1');

  // Baking procedural presets creates editable finite keyframes
  const barista = getPresetById('staff_clara');
  const baked = bakeProceduralPresetToClip('Walk Waddle', barista.physics, 6);
  assert.equal(baked.schemaVersion, ANIMATION_SCHEMA_VERSION);
  assert.equal(baked.keyframes.length, 6);
  assert.ok(baked.keyframes.every((k) => Number.isFinite(k.pose.nearArmDeg) && Number.isFinite(k.pose.hopY)));

  // Mirror flips left/right limbs and negates horizontal roll/tilt/lookX/propTilt
  const orig = createNeutralStopMotionPose({
    bodyRollDeg: 8,
    headTiltDeg: -6,
    headLookX: 0.4,
    nearArmDeg: 110,
    farArmDeg: -15,
    nearFootBobY: 9,
    farFootBobY: 2,
    nearFootStrideX: 12,
    farFootStrideX: -8,
    propTiltDeg: 18,
  });
  const mirrored = mirrorStopMotionPose(orig);
  assert.equal(mirrored.bodyRollDeg, -8);
  assert.equal(mirrored.headTiltDeg, 6);
  assert.equal(mirrored.headLookX, -0.4);
  assert.equal(mirrored.nearArmDeg, -15);
  assert.equal(mirrored.farArmDeg, 110);
  assert.equal(mirrored.nearFootBobY, 2);
  assert.equal(mirrored.farFootBobY, 9);
  assert.equal(mirrored.nearFootStrideX, -8);
  assert.equal(mirrored.farFootStrideX, 12);
  assert.equal(mirrored.propTiltDeg, -18);

  // customMotion overrides independent limbs & prop tilt inside evaluateCapsuleRig
  const customPose = createNeutralStopMotionPose({
    hopY: 14,
    nearArmDeg: 120,
    farArmDeg: -20,
    nearFootBobY: 11,
    farFootBobY: 0,
    propTiltDeg: 25,
  });
  const frame = evaluateCapsuleRig(barista, 'Idle', 0, {
    direction: 'SE',
    customMotion: customPose,
  });
  assert.equal(frame.hopY, 14);
  assert.equal(frame.nearFootBobY, 11);
  assert.equal(frame.farFootBobY, 0);
  assert.ok(Math.abs(frame.layers.L16.rotation - (25 * Math.PI) / 180) < 0.001);
});

test('style4-anim-v1 single clip and full action sheet JSON round-trip cleanly', () => {
  assert.ok(STARTER_ANIMATION_CLIPS.length >= 4);

  const single = buildSingleClipPayload(STARTER_ANIMATION_CLIPS[0]);
  const parsedSingle = parseAnimationSheetJson(JSON.stringify(single));
  assert.equal(parsedSingle.length, 1);
  assert.equal(parsedSingle[0].name, STARTER_ANIMATION_CLIPS[0].name);
  assert.equal(parsedSingle[0].keyframes.length, STARTER_ANIMATION_CLIPS[0].keyframes.length);

  const sheet = buildAnimationSheetPayload(STARTER_ANIMATION_CLIPS);
  const parsedSheet = parseAnimationSheetJson(JSON.stringify(sheet));
  assert.equal(parsedSheet.length, STARTER_ANIMATION_CLIPS.length);

  assert.throws(() => parseAnimationSheetJson(JSON.stringify({ schemaVersion: 'wrong-v0', clips: [] })));
});

test('Animation polish helpers support lookup, neighbor jumping, collision avoidance, volume squash, reverse, spacing, and ping-pong', () => {
  const baseClip = {
    schemaVersion: ANIMATION_SCHEMA_VERSION,
    id: 'polish_test',
    name: 'Polish Test',
    durationSec: 2.0,
    fps: 10,
    loop: false,
    keyframes: [
      { id: 'a', timeSec: 0.0, easing: 'linear' as const, pose: createNeutralStopMotionPose({ hopY: 0 }) },
      { id: 'b', timeSec: 0.4, easing: 'smooth' as const, pose: createNeutralStopMotionPose({ hopY: 12 }) },
      { id: 'c', timeSec: 1.8, easing: 'step' as const, pose: createNeutralStopMotionPose({ hopY: 4 }) },
    ],
  };

  // findNearestKeyframe matches within frame threshold and returns null otherwise
  assert.equal(findNearestKeyframe(baseClip, 0.42)?.id, 'b');
  assert.equal(findNearestKeyframe(baseClip, 1.0), null);

  // Neighbor jump non-looping clamps at ends; looping wraps around
  assert.equal(getNeighborKeyframeTarget(baseClip, 0.0, -1)?.id, 'a');
  assert.equal(getNeighborKeyframeTarget(baseClip, 0.0, 1)?.id, 'b');
  assert.equal(getNeighborKeyframeTarget(baseClip, 1.8, 1)?.id, 'c');
  const loopClip = { ...baseClip, loop: true };
  assert.equal(getNeighborKeyframeTarget(loopClip, 0.0, -1)?.id, 'c');
  assert.equal(getNeighborKeyframeTarget(loopClip, 1.8, 1)?.id, 'a');

  // Collision-free dragging nudges away from occupied timestamp
  const nudged = nudgeFreeKeyframeTime(baseClip, 'b', 0.0);
  assert.notEqual(nudged, 0.0);
  assert.ok(nudged > 0 && nudged <= baseClip.durationSec);

  // Volume-preserving squash & stretch keeps squashX^2 * squashY ≈ 1
  const stretched = applyVolumeSquash(0.25);
  assert.ok(Math.abs(stretched.squashX * stretched.squashX * stretched.squashY - 1) < 0.03);
  const squashed = applyVolumeSquash(-0.2);
  assert.ok(squashed.squashX > 1 && squashed.squashY < 1);
  assert.ok(Math.abs(squashed.squashX * squashed.squashX * squashed.squashY - 1) < 0.03);

  // Reverse flips keyframe timestamps within durationSec and preserves descending->ascending order
  const reversed = reverseClipKeyframes(baseClip);
  assert.equal(reversed.keyframes[0].id, 'c');
  assert.ok(Math.abs(reversed.keyframes[0].timeSec - 0.2) < 0.001);
  assert.ok(Math.abs(reversed.keyframes[1].timeSec - 1.6) < 0.001);
  assert.ok(Math.abs(reversed.keyframes[2].timeSec - 2.0) < 0.001);

  // Even spacing spreads non-looping across [0, dur] and looping across [0, dur)
  const spacedOpen = spaceKeyframesEvenly(baseClip);
  assert.equal(spacedOpen.keyframes[0].timeSec, 0);
  assert.ok(Math.abs(spacedOpen.keyframes[1].timeSec - 1.0) < 0.001);
  assert.ok(Math.abs(spacedOpen.keyframes[2].timeSec - 2.0) < 0.001);
  const spacedLoop = spaceKeyframesEvenly(loopClip);
  assert.equal(spacedLoop.keyframes[0].timeSec, 0);
  assert.ok(spacedLoop.keyframes[2].timeSec < spacedLoop.durationSec);

  // Ping-pong doubles duration, forces loop:true, and mirrors interior keyframes
  const pp = buildPingPongClip(baseClip);
  assert.equal(pp.loop, true);
  assert.equal(pp.durationSec, 4.0);
  assert.equal(pp.keyframes.length, 4); // a, b, c, mirrored b
  assert.equal(pp.keyframes[3].pose.hopY, 12);
});

test('Pixi 3D diorama math maps camera azimuth across all 4 quadrants and clamps sprite height deterministically', () => {
  // SE front-right (~+45 deg), SW front-left (~-45 deg), NE back-right (~+135 deg), NW back-left (~-135 deg)
  assert.equal(resolveDirectionFromAzimuth(Math.PI * 0.25), 'SE');
  assert.equal(resolveDirectionFromAzimuth(-Math.PI * 0.25), 'SW');
  assert.equal(resolveDirectionFromAzimuth(Math.PI * 0.75), 'NE');
  assert.equal(resolveDirectionFromAzimuth(-Math.PI * 0.75), 'NW');

  // Full-turn wrap-around invariance (+/- 2*PI, +/- 4*PI)
  assert.equal(resolveDirectionFromAzimuth(Math.PI * 0.25 + Math.PI * 2), 'SE');
  assert.equal(resolveDirectionFromAzimuth(-Math.PI * 0.75 - Math.PI * 4), 'NW');
  assert.equal(resolveDirectionFromAzimuth(Math.PI * 0.75 + Math.PI * 6), 'NE');

  // Diorama sprite height scales monotonically and stays within safe world-unit bounds
  const shortH = computeDioramaSpriteHeight(1.0);
  const stdH = computeDioramaSpriteHeight(1.28);
  const tallH = computeDioramaSpriteHeight(1.45);
  assert.ok(shortH >= 1.5 && tallH <= 2.4);
  assert.ok(shortH < stdH && stdH < tallH);
  assert.equal(computeDioramaSpriteHeight(0.2), 1.5);
  assert.equal(computeDioramaSpriteHeight(9.9), 2.4);
});

test('Expression engine is deterministic across all 16 presets, blinking, eye-dart saccades, blending, and intensity scaling', () => {
  assert.equal(EXPRESSION_PRESETS.length, 16);

  // Blink waveform stays strictly in [0, 1] and actually blinks during its 3.9s cycle
  let maxBlink = 0;
  let minBlink = 1;
  for (let i = 0; i < 120; i++) {
    const t = i * 0.035;
    const b = sampleOrganicBlink(t);
    assert.equal(b, sampleOrganicBlink(t));
    assert.ok(b >= 0 && b <= 1);
    maxBlink = Math.max(maxBlink, b);
    minBlink = Math.min(minBlink, b);
  }
  assert.ok(maxBlink > 0.85 && minBlink === 0, `Expected full blink cycle, got [${minBlink}, ${maxBlink}]`);

  // Eye-dart micro-saccades stay strictly bounded and deterministic
  for (let i = 0; i < 40; i++) {
    const s1 = sampleSaccadeGaze(i * 0.37);
    const s2 = sampleSaccadeGaze(i * 0.37);
    assert.deepStrictEqual(s1, s2);
    assert.ok(Math.abs(s1.dx) <= 0.3 && Math.abs(s1.dy) <= 0.2);
  }

  // Every mood preset evaluates cleanly to finite channels
  for (const preset of EXPRESSION_PRESETS) {
    const a = evaluateExpressionFrame(preset.config, 1.23, 'Idle', false);
    const b = evaluateExpressionFrame(preset.config, 1.23, 'Idle', false);
    assert.deepStrictEqual(a, b);
    assert.equal(Number.isFinite(a.eyeOpenLeft), true);
    assert.equal(Number.isFinite(a.mouthCurve), true);
    assert.equal(Number.isFinite(a.spineBend), true);
  }

  // Blending interpolates smoothly between startled_gasp and blissful_sip
  const startExpr = EXPRESSION_PRESET_BY_ID.startled_gasp.config;
  const endExpr = EXPRESSION_PRESET_BY_ID.blissful_sip.config;
  const mid = blendExpressionConfigs(startExpr, endExpr, 0.5);
  assert.ok(Math.abs(mid.spineBend - (startExpr.spineBend + endExpr.spineBend) * 0.5) < 0.001);
  assert.ok(Math.abs(mid.mouthOpen - (startExpr.mouthOpen + endExpr.mouthOpen) * 0.5) < 0.001);

  // Intensity = 0 damps expressive displacement back toward calm DEFAULT_EXPRESSION baseline
  const zeroIntensity = evaluateExpressionFrame(
    { ...startExpr, intensity: 0 },
    0,
    'Idle',
    true
  );
  assert.equal(zeroIntensity.spineBend, DEFAULT_EXPRESSION.spineBend);
  assert.equal(zeroIntensity.shoulderShrug, DEFAULT_EXPRESSION.shoulderShrug);
});

test('Revamped flexible capsule rig curves spine/head, bends plush arms with locked hand sockets, and mirrors asymmetric expressions', () => {
  const barista = getPresetById('staff_clara');

  // Bare preset without explicit expression preserves classic static wardrobe face rendering (for Catalog thumbnails)
  const bareFrame = evaluateCapsuleRig(barista, 'Idle', 0, { direction: 'SE', staticPoseOnly: true });
  assert.equal(bareFrame.expression.liveFaceEnabled, false);

  // Spine C-curve shifts upper headFace X smoothly while root stays grounded at (0, 0)
  const neutralPreset: CapsuleRigPreset = {
    ...barista,
    expression: { ...DEFAULT_EXPRESSION, spineBend: 0, armCurveNear: 0, armCurveFar: 0 },
  };
  const bentPreset: CapsuleRigPreset = {
    ...barista,
    expression: { ...DEFAULT_EXPRESSION, spineBend: 0.85, armCurveNear: 0.8, shoulderShrug: 0.65 },
  };

  const fNeutral = evaluateCapsuleRig(neutralPreset, 'Idle', 0, { direction: 'SE', staticPoseOnly: true });
  const fBent = evaluateCapsuleRig(bentPreset, 'Idle', 0, { direction: 'SE', staticPoseOnly: true });

  assert.equal(fBent.expression.liveFaceEnabled, true);
  assert.equal(fBent.nodes.root.x, 0);
  assert.ok(
    fBent.nodes.headFace.x > fNeutral.nodes.headFace.x + 4,
    `Expected positive spineBend to curve headFace +X, got ${fBent.nodes.headFace.x} vs ${fNeutral.nodes.headFace.x}`
  );
  assert.ok(
    fBent.nodes.chestCrossbar.y < fNeutral.nodes.chestCrossbar.y - 2,
    'Expected positive shoulderShrug to lift chestCrossbar upward (-Y)'
  );
  assert.ok(
    Math.hypot(
      fBent.nodes.nearHand.x - fNeutral.nodes.nearHand.x,
      fBent.nodes.nearHand.y - fNeutral.nodes.nearHand.y
    ) > 3,
    'Expected armCurveNear to move curved hand socket smoothly off straight axis'
  );

  // Mirroring a stop-motion pose swaps L/R eyes, brows, arm curves, and flips gazeX/mouthSkew/shoulderTwist
  const skeptical = createNeutralStopMotionPose({
    expression: EXPRESSION_PRESET_BY_ID.skeptical_sideeye.config,
  });
  const mirrored = mirrorStopMotionPose(skeptical);
  assert.ok(mirrored.expression);
  assert.equal(mirrored.expression.browLeftHeight, skeptical.expression!.browRightHeight);
  assert.equal(mirrored.expression.browRightHeight, skeptical.expression!.browLeftHeight);
  assert.equal(mirrored.expression.gazeX, -skeptical.expression!.gazeX);
  assert.equal(mirrored.expression.mouthSkew, -skeptical.expression!.mouthSkew);
  assert.equal(mirrored.expression.armCurveNear, skeptical.expression!.armCurveFar);
  assert.equal(mirrored.expression.armCurveFar, skeptical.expression!.armCurveNear);

  // Expressive showcase clips exist and evaluate cleanly across duration
  const doubleTake = STARTER_ANIMATION_CLIPS.find((c) => c.id === 'starter_double_take');
  assert.ok(doubleTake, 'Expected Expressive Double-Take starter clip');
  const midPose = evaluateAnimationClipPose(doubleTake, 0.72);
  assert.ok(midPose.expression && midPose.expression.liveFaceEnabled);
});

test('isoWorldGrid keeps worldToScreen/screenToWorld exact, locks 1x1x2.50H puppet scale, and places Ghost Workstation flush with zero overlap across 2x2 quads', () => {
  // 2x2 quad-viewport order: NE top-left, NW top-right, SE bottom-left, SW bottom-right
  const rects = computeIsoViewportRects(1000, 600, 'ALL');
  assert.equal(rects.length, 4);
  assert.deepStrictEqual(
    rects.map((r) => [r.dir, r.x, r.y, r.w, r.h]),
    [
      ['NE', 0, 0, 500, 300],
      ['NW', 500, 0, 500, 300],
      ['SE', 0, 300, 500, 300],
      ['SW', 500, 300, 500, 300],
    ]
  );

  // Verify worldToScreen <-> screenToWorld exact round-trip under arbitrary pan and zoom
  for (const rect of rects) {
    const cam = { panX: 73.5, panY: -41.25, zoom: 1.45 };
    const vp = createIsoProjectionContext(rect, cam, false);
    const samples = [
      { x: 0, y: 0, z: 0 },
      { x: 0.5, y: 0, z: -0.5 },
      { x: -1, y: 1.1, z: 0 },
      { x: 1.25, y: 2.5, z: -0.75 },
    ];
    for (const s of samples) {
      const sp = worldToScreen(s.x, s.y, s.z, vp);
      const back = screenToWorld(sp.x, sp.y, s.y, vp);
      assert.ok(Math.abs(back.x - s.x) < 1e-6, `x drift for ${rect.dir}`);
      assert.ok(Math.abs(back.y - s.y) < 1e-6, `y drift for ${rect.dir}`);
      assert.ok(Math.abs(back.z - s.z) < 1e-6, `z drift for ${rect.dir}`);
    }

    // Verify camera pan shifts floor origin, 1x1 tile, ruler base, and workstation identically (zero drift)
    const vpBase = createIsoProjectionContext(rect, { panX: 0, panY: 0, zoom: 1.2 }, false);
    const vpPan = createIsoProjectionContext(rect, { panX: 60, panY: -35, zoom: 1.2 }, false);
    const expectedDx = 60 * 1.2;
    const expectedDy = -35 * 1.2;

    const originDeltaX = vpPan.originX - vpBase.originX;
    const originDeltaY = vpPan.originY - vpBase.originY;
    assert.ok(Math.abs(originDeltaX - expectedDx) < 1e-6);
    assert.ok(Math.abs(originDeltaY - expectedDy) < 1e-6);

    const rBase = getHeightRulerProjection(rect.dir, vpBase);
    const rPan = getHeightRulerProjection(rect.dir, vpPan);
    assert.ok(Math.abs(rPan.basePt.x - rBase.basePt.x - expectedDx) < 1e-6);
    assert.ok(Math.abs(rPan.crownPt.y - rBase.crownPt.y - expectedDy) < 1e-6);
    // Ruler base sits level with (0,0,0) on Y=0 and crown is strictly 2.50H above floor
    assert.ok(Math.abs(rBase.basePt.y - vpBase.originY) < 1e-6);
    assert.ok(
      Math.abs((rBase.basePt.y - rBase.crownPt.y) - CANONICAL_PUPPET_HEIGHT_H * vpBase.heightUnitPx) < 1e-6
    );
    assert.ok(
      Math.abs((rBase.basePt.y - rBase.counterPt.y) - CANONICAL_COUNTER_HEIGHT_H * vpBase.heightUnitPx) < 1e-6
    );

    // Adjacent 1x1 Ghost Workstation shares an edge with (0,0) tile (Manhattan distance = 1, zero overlap)
    const actorTile = getTileDiamondCorners(0, 0, vpBase, 0);
    const ws = getGhostWorkstationBounds(rect.dir, vpBase, CANONICAL_COUNTER_HEIGHT_H);
    assert.equal(Math.abs(ws.tileX) + Math.abs(ws.tileZ), 1);
    let sharedCorners = 0;
    for (const ac of actorTile) {
      for (const wc of ws.base) {
        if (Math.hypot(ac.x - wc.x, ac.y - wc.y) < 1e-5) sharedCorners++;
      }
    }
    assert.equal(sharedCorners, 2, `Expected exactly 2 shared edge vertices for ${rect.dir}`);
    assert.equal(ws.isRearOfCharacter, rect.dir === 'NE' || rect.dir === 'NW');
  }

  // Confirm default mochi-bean puppet rest crown matches canonical 2.50H height constant
  const barista = getPresetById('staff_clara');
  const metrics = computeCapsuleMetrics(barista.proportions);
  const restCrownPx = -(metrics.restComY + metrics.crownLocalY);
  assert.ok(
    Math.abs(restCrownPx - DEFAULT_PUPPET_REST_HEIGHT_PX) < 0.01,
    `Expected default crown apex ${DEFAULT_PUPPET_REST_HEIGHT_PX}px, got ${restCrownPx}px`
  );
  assert.ok(Math.abs(ISO_HEIGHT_UNIT_PX * CANONICAL_PUPPET_HEIGHT_H - restCrownPx) < 0.01);
});

test('Canonical body anchors and layer-aware wardrobe clearances hold across all 10 archetypes', () => {
  const baseWardrobe = sanitizeWardrobeConfig({});
  const bareWardrobe = sanitizeWardrobeConfig({
    ...baseWardrobe,
    garmentStyle: 'none',
    apronStyle: 'none',
    scarfOrBagStyle: 'none',
    hairBackStyle: 'none',
    hairCrownStyle: 'none',
    hairFrontStyle: 'none',
    hatStyle: 'none',
  });
  const garmentOnlyWardrobe = sanitizeWardrobeConfig({
    ...bareWardrobe,
    garmentStyle: 'open_cardigan',
  });
  const garmentAndApronWardrobe = sanitizeWardrobeConfig({
    ...garmentOnlyWardrobe,
    apronStyle: 'full_bib_apron',
  });
  const hairAndHatWardrobe = sanitizeWardrobeConfig({
    ...garmentAndApronWardrobe,
    hairBackStyle: 'shoulder_drape',
    hairCrownStyle: 'cozy_bob',
    hairFrontStyle: 'curtain_bangs',
    hatStyle: 'pom_beanie',
  });

  for (const arch of BODY_ARCHETYPES) {
    const m = computeCapsuleMetrics(arch.proportions);
    for (const isFront of [true, false]) {
      const a = computeCapsuleAnchors(m, arch.proportions, 0, 0, isFront);

      // Strict monotonic vertical ordering from crown apex to belly bottom
      const label = `${arch.id} (${isFront ? 'front' : 'rear'})`;
      assert.ok(a.crownTop.y < a.hatRim.y, `${label}: crownTop < hatRim`);
      assert.ok(a.hatRim.y < a.browLine.y, `${label}: hatRim < browLine`);
      assert.ok(a.browLine.y < a.faceCenter.y, `${label}: browLine < faceCenter`);
      assert.ok(a.faceCenter.y < a.napeLine.y, `${label}: faceCenter < napeLine`);
      assert.ok(a.napeLine.y < a.neckCollar.y, `${label}: napeLine < neckCollar`);
      assert.ok(a.neckCollar.y < a.shoulderLine.y, `${label}: neckCollar < shoulderLine`);
      assert.ok(a.shoulderLine.y < a.chestCenter.y, `${label}: shoulderLine < chestCenter`);
      assert.ok(a.chestCenter.y < a.waistLine.y, `${label}: chestCenter < waistLine`);
      assert.ok(a.waistLine.y < a.hipLine.y, `${label}: waistLine < hipLine`);
      assert.ok(a.hipLine.y < a.garmentHem.y, `${label}: hipLine < garmentHem`);
      assert.ok(a.garmentHem.y < a.apronHem.y, `${label}: garmentHem < apronHem`);
      assert.ok(a.apronHem.y <= a.bellyBottom.y, `${label}: apronHem <= bellyBottom`);

      // Direction-aware yaw bias flips cleanly between front and rear views
      if (isFront) {
        assert.ok(a.faceYawOffsetX > 0 && a.torsoYawOffsetX > 0, `${label}: positive yaw bias`);
      } else {
        assert.ok(a.faceYawOffsetX < 0 && a.torsoYawOffsetX < 0, `${label}: negative yaw bias`);
      }

      // Layer-aware clearances strictly wrap outside underlying garments/hair
      const fitBare = computeWardrobeLayerFit(m, arch.proportions, bareWardrobe, 0, 0, isFront);
      const fitGarment = computeWardrobeLayerFit(m, arch.proportions, garmentOnlyWardrobe, 0, 0, isFront);
      const fitApron = computeWardrobeLayerFit(m, arch.proportions, garmentAndApronWardrobe, 0, 0, isFront);
      const fitHat = computeWardrobeLayerFit(m, arch.proportions, hairAndHatWardrobe, 0, 0, isFront);

      assert.ok(fitGarment.apronSkirtTopFlare > fitGarment.garmentWaistFlare, `${label}: apron top clears garment waist`);
      assert.ok(fitGarment.apronSkirtBotFlare > fitGarment.garmentFlareBot, `${label}: apron hem clears garment hem`);
      assert.ok(fitApron.neckWrapHalfW > fitBare.neckWrapHalfW, `${label}: scarf clears garment + apron over bare`);
      assert.ok(
        fitApron.neckWrapHalfW > a.neckCollar.halfW + fitApron.garmentFlareTop,
        `${label}: scarf clears collar + garment flare`
      );
      assert.ok(fitApron.hipWrapHalfW > fitGarment.hipWrapHalfW, `${label}: hip wrap clears apron over garment`);
      assert.ok(fitHat.hatRimHalfW > fitApron.hatRimHalfW, `${label}: hat rim expands over hair`);
    }
  }
});

test('Breathing motion stays subtle and volume-preserving across Idle, Break Rest, and high-breath expressions', () => {
  const barista = getPresetById('staff_clara');
  const sleepy = EXPRESSION_PRESET_BY_ID.sleepy_drowsy.config;
  const presets = [
    { anim: 'Idle' as const, maxAreaDrift: 0.015, maxScaleDelta: 0.015 },
    { anim: 'Break Rest' as const, maxAreaDrift: 0.015, maxScaleDelta: 0.025 },
    { anim: 'Sit & Sip' as const, maxAreaDrift: 0.015, maxScaleDelta: 0.036 },
  ];

  for (const spec of presets) {
    for (let i = 0; i < 60; i++) {
      const phase = (i / 60) * 6.0;
      const sample = sampleProceduralMotion(spec.anim, phase, barista.physics);
      const sampleArea = sample.squashX * sample.squashY;
      assert.ok(
        Math.abs(sampleArea - 1) <= spec.maxAreaDrift,
        `${spec.anim} phase=${phase.toFixed(2)} sample area drift ${sampleArea.toFixed(4)}`
      );
      assert.ok(
        Math.abs(sample.squashY - 1) <= spec.maxScaleDelta,
        `${spec.anim} phase=${phase.toFixed(2)} sample squashY ${sample.squashY.toFixed(4)}`
      );

      // Full evaluated rig with high-breath-depth expression must not balloon on both axes
      const frame = evaluateCapsuleRig({ ...barista, expression: sleepy }, spec.anim, phase, {
        direction: 'SE',
      });
      const rigArea = frame.nodes.bodyCom.scaleX * frame.nodes.bodyCom.scaleY;
      assert.ok(
        Math.abs(rigArea - 1) <= 0.025,
        `${spec.anim} phase=${phase.toFixed(2)} rig area drift ${rigArea.toFixed(4)}`
      );
    }
  }

  // Verify expression breathSwell itself stays gentle even on sleepy_drowsy
  let maxBreath = 0;
  for (let i = 0; i < 60; i++) {
    const ef = evaluateExpressionFrame(sleepy, (i / 60) * 6.0, 'Idle');
    maxBreath = Math.max(maxBreath, Math.abs(ef.breathSwell));
  }
  assert.ok(maxBreath <= 0.035, `Expected gentle max breathSwell <= 0.035, got ${maxBreath}`);
});

test('Hair layers L03, L10, and L12 stay synced to head bob alongside face and crown anchors', () => {
  const barista = getPresetById('staff_clara');
  const fRest = evaluateCapsuleRig(
    { ...barista, expression: { ...DEFAULT_EXPRESSION, headBob: 0 } },
    'Idle',
    0,
    { direction: 'SE', staticPoseOnly: true }
  );
  const fBob = evaluateCapsuleRig(
    { ...barista, expression: { ...DEFAULT_EXPRESSION, headBob: 0.8 } },
    'Idle',
    0,
    { direction: 'SE', staticPoseOnly: true }
  );

  const dy03 = fBob.layers.L03.y - fRest.layers.L03.y;
  const dy10 = fBob.layers.L10.y - fRest.layers.L10.y;
  const dy12 = fBob.layers.L12.y - fRest.layers.L12.y;

  assert.ok(dy03 < -1, `Expected L03 back hair to lift with headBob, got dy=${dy03}`);
  assert.ok(dy10 < dy03, `Expected L10 crown hair to track slightly ahead of L03 (${dy10} vs ${dy03})`);
  assert.ok(dy12 < dy10, `Expected L12 front bangs to track slightly ahead of L10 (${dy12} vs ${dy10})`);
  assert.ok(Math.abs(dy12 - dy03) < 0.75, `Expected hair layers tightly coupled (${dy03}..${dy12})`);
  assert.ok(fRest.anchors.crownTop.y < fRest.anchors.bellyBottom.y);
});

test('Lower-body wardrobe slot indexes 9 curated pieces, sanitizes legacy IDs, and layers beneath tops & aprons across all 10 archetypes', () => {
  const bottomEntries = WARDROBE_CATALOG.filter((e) => e.slotId === 'bottom');
  assert.equal(bottomEntries.length, BOTTOM_STYLES.length - 1);
  assert.equal(bottomEntries.length, 9);
  for (const entry of bottomEntries) {
    assert.equal(entry.categoryId, 'LOWER');
    assert.equal(entry.layerId, 'L07a');
    assert.equal(entry.culledInRear, false);
  }

  // Legacy unknown bottom ID safely sanitizes to 'none'
  const sanitized = sanitizeWardrobeConfig({
    bottomStyle: 'legacy_space_pants' as never,
    bottomPattern: 'legacy_plaid' as never,
  });
  assert.equal(sanitized.bottomStyle, 'none');
  assert.equal(sanitized.bottomPattern, 'flat_matte');

  const barista = getPresetById('staff_clara');
  const bareWithTop = sanitizeWardrobeConfig({
    ...barista.wardrobe,
    bottomStyle: 'none',
    garmentStyle: 'knit_sweater',
    apronStyle: 'none',
  });
  const withSkirt = sanitizeWardrobeConfig({
    ...bareWithTop,
    bottomStyle: 'pleated_skirt',
  });
  const withSkirtAndApron = sanitizeWardrobeConfig({
    ...withSkirt,
    apronStyle: 'waist_bistro_apron',
  });

  for (const arch of BODY_ARCHETYPES) {
    const m = computeCapsuleMetrics(arch.proportions);
    const fitNoBottom = computeWardrobeLayerFit(m, arch.proportions, bareWithTop, 0, 0, true);
    const fitSkirt = computeWardrobeLayerFit(m, arch.proportions, withSkirt, 0, 0, true);
    const fitApron = computeWardrobeLayerFit(m, arch.proportions, withSkirtAndApron, 0, 0, true);

    assert.ok(fitSkirt.hasBottom);
    assert.ok(fitSkirt.bottomTopY < fitSkirt.bottomHemY, `${arch.id}: bottomTopY < bottomHemY`);
    assert.ok(fitSkirt.topHemY < fitNoBottom.topHemY, `${arch.id}: top hem rides up over bottom waistband`);
    assert.ok(fitSkirt.topHemY < fitSkirt.bottomHemY, `${arch.id}: bottom stays clearly visible beneath top`);
    assert.ok(
      fitApron.apronSkirtBotFlare > fitSkirt.bottomFlareBot * 0.85,
      `${arch.id}: apron skirt clears lower-body skirt flare`
    );
    assert.ok(fitApron.hipWrapHalfW > fitNoBottom.hipWrapHalfW, `${arch.id}: hip wrap clears bottom + apron`);
  }

  // Confirm every bottom piece has finite positive flares
  for (const opt of BOTTOM_STYLES) {
    const spec = getBottomLayerSpec(opt.id);
    assert.ok(Number.isFinite(spec.topFlare) && spec.topFlare >= 0);
    assert.ok(Number.isFinite(spec.botFlare) && spec.botFlare >= 0);
    if (opt.id !== 'none') {
      assert.ok(spec.topFlare > 0 && spec.botFlare > 0, `Expected worn volume flare on ${opt.id}`);
    }
  }
});

test('Cast roster has 21 grouped named presets, 10 split wardrobe categories, and deterministic randomizer', () => {
  assert.equal(CAST_PRESETS.length, 21);

  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  for (const p of CAST_PRESETS) {
    assert.equal(ids.has(p.id), false, `Duplicate preset ID: ${p.id}`);
    ids.add(p.id);
    assert.ok(p.label.trim().length > 0, `Expected non-empty label for ${p.id}`);
    const g = p.group ?? 'unset';
    counts[g] = (counts[g] ?? 0) + 1;
  }

  assert.equal(counts.staff, 5);
  assert.equal(counts.morning, 3);
  assert.equal(counts.midday, 3);
  assert.equal(counts.evening, 3);
  assert.equal(counts.rush_hour, 3);
  assert.equal(counts.late_night, 3);
  assert.equal(counts.blank, 1);
  assert.ok(ids.has('felted_mannequin'));
  assert.ok(CAST_PRESET_GROUPS.every((g) => g.label.length > 0));

  // Verify split wardrobe categories
  const catIds = WARDROBE_CATEGORIES.map((c) => c.id);
  assert.deepStrictEqual(catIds, [
    'ARCHETYPE',
    'HAIR',
    'HEAD_ACC',
    'FACE',
    'UPPER',
    'LOWER',
    'BODY_ACC',
    'FOOTWEAR',
    'BASE_NUBS',
    'PROPS',
  ]);
  const byId = Object.fromEntries(WARDROBE_CATEGORIES.map((c) => [c.id, c.slots.map((s) => s.id)]));
  assert.deepStrictEqual(byId.HAIR, ['hairCrown', 'hairFront', 'hairBack', 'hairExtension']);
  assert.deepStrictEqual(byId.HEAD_ACC, ['headwear', 'eyewear']);
  assert.deepStrictEqual(byId.UPPER, ['garment']);
  assert.deepStrictEqual(byId.LOWER, ['bottom']);
  assert.deepStrictEqual(byId.BODY_ACC, ['apron', 'scarfOrBag']);

  // Verify randomizer determinism, sanitization, and outfit invariants
  const rA = generateRandomCharacterLook({ seed: 42 });
  const rB = generateRandomCharacterLook({ seed: 42 });
  assert.deepStrictEqual(rA, rB);

  const signatures = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const look = generateRandomCharacterLook({ seed });
    const sanitized = sanitizeWardrobeConfig(look.wardrobe);
    assert.deepStrictEqual(look.wardrobe, sanitized, `Randomizer produced invalid slot ID for seed ${seed}`);
    if (look.wardrobe.hatStyle !== 'none') {
      assert.equal(
        look.wardrobe.hairExtensionStyle,
        'none',
        `Expected hairExtensionStyle cleared when hatStyle=${look.wardrobe.hatStyle}`
      );
    }
    if (look.wardrobe.mainPropStyle === 'wooden_serving_tray') {
      assert.equal(look.wardrobe.offHandPropStyle, 'none');
    }
    signatures.add(
      `${look.wardrobe.bodyArchetype}|${look.wardrobe.garmentStyle}|${look.wardrobe.bottomStyle}|${look.wardrobe.hairCrownStyle}`
    );
  }
  assert.ok(signatures.size >= 10, `Expected diverse random outfits, got ${signatures.size}`);
});

test('Modular L07a/L07b outfit seam rig enforces tuck swap, 6–10px waist bleed, Front(+)/Back(-) Bézier polarity, legacy L07 migration, and sleeve anchors', () => {
  const barista = getPresetById('staff_clara');
  const untuckedPreset: CapsuleRigPreset = {
    ...barista,
    wardrobe: sanitizeWardrobeConfig({
      ...barista.wardrobe,
      garmentStyle: 'cafe_shirt',
      bottomStyle: 'rolled_denim',
      tucked: false,
    }),
  };
  const tuckedPreset: CapsuleRigPreset = {
    ...untuckedPreset,
    wardrobe: { ...untuckedPreset.wardrobe, tucked: true },
  };

  assert.ok(
    LOWER_WAIST_BLEED_PX >= 6 && LOWER_WAIST_BLEED_PX <= 10,
    `Expected LOWER_WAIST_BLEED_PX in [6, 10], got ${LOWER_WAIST_BLEED_PX}`
  );

  for (const dir of DIRECTIONS) {
    const fUntucked = evaluateCapsuleRig(untuckedPreset, 'Idle', 0.2, { direction: dir });
    const fTucked = evaluateCapsuleRig(tuckedPreset, 'Idle', 0.2, { direction: dir });
    const isFront = dir === 'SE' || dir === 'SW';

    // Untucked: L07a renders below L07b; Tucked: L07a swaps above L07b
    assert.ok(
      fUntucked.drawOrder.indexOf('L07a') < fUntucked.drawOrder.indexOf('L07b'),
      `${dir}: expected untucked L07a below L07b`
    );
    assert.ok(
      fTucked.drawOrder.indexOf('L07a') > fTucked.drawOrder.indexOf('L07b'),
      `${dir}: expected tucked L07a above L07b`
    );

    // Perspective curve polarity: Back (NW/NE) arches UP (negative P1.y offset), Front (SW/SE) arches DOWN (positive P1.y offset)
    assert.equal(fUntucked.seamAnchors.curvePolarity, isFront ? 1 : -1);
    const { collarAnchor, masterWaistSeam, lowerBeanHem } = fUntucked.seamAnchors;
    for (const [name, spline] of [
      ['collarAnchor', collarAnchor],
      ['masterWaistSeam', masterWaistSeam],
      ['lowerBeanHem', lowerBeanHem],
    ] as const) {
      const dy = spline.p1.y - spline.p0.y;
      if (isFront) {
        assert.ok(dy > 0, `${dir} ${name}: expected P1.y downward (+), got ${dy}`);
      } else {
        assert.ok(dy < 0, `${dir} ${name}: expected P1.y upward (-), got ${dy}`);
      }
    }

    // Armhole socket & cuff spline inherited from L07b sleeveRule ('cafe_shirt' -> 'short' at t=0.5)
    assert.equal(fUntucked.sleeveRule, 'short');
    assert.equal(fUntucked.seamAnchors.farArmSleeve.splitT, 0.5);
    assert.equal(fUntucked.seamAnchors.nearArmSleeve.splitT, 0.5);
    assert.ok(fUntucked.seamAnchors.nearArmSleeve.socket.rx > 0);
    assert.ok(fUntucked.seamAnchors.nearArmSleeve.socket.ry > 0);
  }

  // Seam bleed check in computeWardrobeLayerFit
  const m = computeCapsuleMetrics(untuckedPreset.proportions);
  const fitUntucked = computeWardrobeLayerFit(m, untuckedPreset.proportions, untuckedPreset.wardrobe, 0, 0, true);
  const fitTucked = computeWardrobeLayerFit(m, tuckedPreset.proportions, tuckedPreset.wardrobe, 0, 0, true);
  assert.equal(fitUntucked.bottomTopY, fitTucked.bottomTopY - LOWER_WAIST_BLEED_PX);
  assert.equal(fitUntucked.topHemY, fitTucked.bottomTopY);

  // Legacy manual order containing single 'L07' migrates cleanly to ['L07a', 'L07b'] / ['L07b', 'L07a']
  const legacyOrder = [
    'L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09', 'L10', 'L11', 'L12', 'L13', 'L14', 'L15', 'L16',
  ] as unknown as CapsuleLayerId[];
  const migratedUntucked = solveCapsuleDepthOrder('SE', legacyOrder, true, { tucked: false });
  const migratedTucked = solveCapsuleDepthOrder('SE', legacyOrder, true, { tucked: true });
  assert.equal(migratedUntucked.ordered.length, 17);
  assert.ok(migratedUntucked.ordered.indexOf('L07a') < migratedUntucked.ordered.indexOf('L07b'));
  assert.ok(migratedTucked.ordered.indexOf('L07a') > migratedTucked.ordered.indexOf('L07b'));
});

test('Two-handed props (wooden_serving_tray & espresso_pitcher) anchor at farHand/nearHand midpoint, apply ±6° stride roll, and flip behind L07b on NW/NE', () => {
  assert.equal(isTwoHandedPropStyle('wooden_serving_tray'), true);
  assert.equal(isTwoHandedPropStyle('espresso_pitcher'), true);
  assert.equal(isTwoHandedPropStyle('ceramic_latte_mug'), false);

  const base = getPresetById('staff_mateo');
  const peakPhase = 0.5 / 2.4;

  for (const propStyle of ['wooden_serving_tray', 'espresso_pitcher'] as const) {
    const preset: CapsuleRigPreset = {
      ...base,
      wardrobe: { ...base.wardrobe, mainPropStyle: propStyle, offHandPropStyle: 'none' },
      physics: { ...base.physics, propAutoLevel: true, propSocketX: 0, propSocketY: 0 },
    };

    for (const dir of DIRECTIONS) {
      const frame = evaluateCapsuleRig(preset, 'Walk Waddle', peakPhase, { direction: dir });
      assert.equal(frame.isTwoHandedProp, true);

      // Midpoint between farHand & nearHand
      const expectedX = (frame.nodes.farHand.x + frame.nodes.nearHand.x) * 0.5;
      const expectedY = (frame.nodes.farHand.y + frame.nodes.nearHand.y) * 0.5;
      assert.ok(
        Math.abs(frame.layers.L16.x - expectedX) < 1e-6,
        `${dir} ${propStyle}: L16.x should equal midpoint (${expectedX}), got ${frame.layers.L16.x}`
      );
      assert.ok(
        Math.abs(frame.layers.L16.y - expectedY) < 1e-6,
        `${dir} ${propStyle}: L16.y should equal midpoint (${expectedY}), got ${frame.layers.L16.y}`
      );

      // Stride-coupled damped roll = waddleRoll * 0.35 clamped to ±6°
      const expectedRoll = Math.max(
        -TWO_HANDED_PROP_MAX_ROLL_RAD,
        Math.min(TWO_HANDED_PROP_MAX_ROLL_RAD, frame.waddleRollRad * 0.35)
      );
      assert.ok(Math.abs(frame.layers.L16.rotation) > 0.01, 'Two-handed prop should tilt organically with stride');
      assert.ok(
        Math.abs(frame.layers.L16.rotation) <= TWO_HANDED_PROP_MAX_ROLL_RAD + 1e-6,
        'Two-handed prop roll must clamp to ±6°'
      );
      assert.ok(Math.abs(frame.layers.L16.rotation - expectedRoll) < 1e-6);

      // Depth order: front keeps L16 above L07b; rear (NW/NE) flips L16 behind L07b & L06
      const idxProp = frame.drawOrder.indexOf('L16');
      const idxUpper = frame.drawOrder.indexOf('L07b');
      const idxTorso = frame.drawOrder.indexOf('L06');
      if (dir === 'SE' || dir === 'SW') {
        assert.ok(idxProp > idxUpper, `${dir}: front two-handed prop should render above L07b`);
      } else {
        assert.ok(idxProp < idxUpper && idxProp < idxTorso, `${dir}: rear two-handed prop must flip behind L06/L07b`);
      }
    }

    // Extreme manual bodyRoll still clamps two-handed prop roll strictly to ±6°
    const extremeRollPreset: CapsuleRigPreset = {
      ...preset,
      pose: { ...preset.pose, bodyRoll: 30 },
    };
    const extremeFrame = evaluateCapsuleRig(extremeRollPreset, 'Idle', 0, { direction: 'SE' });
    assert.ok(
      Math.abs(extremeFrame.layers.L16.rotation) <= TWO_HANDED_PROP_MAX_ROLL_RAD + 1e-6,
      `Expected roll clamped to ±6° (${TWO_HANDED_PROP_MAX_ROLL_RAD}), got ${extremeFrame.layers.L16.rotation}`
    );
  }
});

test('Target look-at parallax blends lookTargetOffset with saccade gaze and clamps strictly inside head silhouette bounds', () => {
  const barista = getPresetById('staff_clara');
  const metrics = computeCapsuleMetrics(barista.proportions);

  const neutral = evaluateCapsuleRig(barista, 'Idle', 0.4, { direction: 'SE' });
  const lookRightUp = evaluateCapsuleRig(barista, 'Idle', 0.4, {
    direction: 'SE',
    lookTargetOffset: { x: 0.9, y: -0.7 },
  });
  const lookLeftDown = evaluateCapsuleRig(barista, 'Idle', 0.4, {
    direction: 'SE',
    lookTargetOffset: { x: -0.9, y: 0.7 },
  });
  const lookRightUpRepeat = evaluateCapsuleRig(barista, 'Idle', 0.4, {
    direction: 'SE',
    lookTargetOffset: { x: 0.9, y: -0.7 },
  });

  // Deterministic repeatability
  assert.equal(lookRightUp.faceParallaxX, lookRightUpRepeat.faceParallaxX);
  assert.equal(lookRightUp.faceParallaxY, lookRightUpRepeat.faceParallaxY);

  // Directional tracking
  assert.ok(lookRightUp.faceParallaxX > neutral.faceParallaxX + 2);
  assert.ok(lookRightUp.faceParallaxY < neutral.faceParallaxY - 2);
  assert.ok(lookLeftDown.faceParallaxX < neutral.faceParallaxX - 2);
  assert.ok(lookLeftDown.faceParallaxY > neutral.faceParallaxY + 2);

  // Silhouette safety under extreme offset + high parallax multiplier
  const crankedPreset: CapsuleRigPreset = {
    ...barista,
    proportions: { ...barista.proportions, faceParallax: 2.0 },
    pose: { ...barista.pose, headLookX: 1.0, headLookY: 1.0 },
  };
  const extremePos = evaluateCapsuleRig(crankedPreset, 'Idle', 1.7, {
    direction: 'SE',
    lookTargetOffset: { x: 1.0, y: 1.0 },
  });
  const extremeNeg = evaluateCapsuleRig(crankedPreset, 'Idle', 1.7, {
    direction: 'SE',
    lookTargetOffset: { x: -1.0, y: -1.0 },
  });
  const maxSafeEdge = metrics.cheekHalfW * 0.62 + 1e-4;
  assert.ok(
    Math.abs(extremePos.anchors.faceYawOffsetX + extremePos.faceParallaxX) <= maxSafeEdge,
    'Extreme positive look-at must stay within cheek silhouette safe margin'
  );
  assert.ok(
    Math.abs(extremeNeg.anchors.faceYawOffsetX + extremeNeg.faceParallaxX) <= maxSafeEdge,
    'Extreme negative look-at must stay within cheek silhouette safe margin'
  );
});

test('Directional turn anticipation queues ~120ms pre-turn squash dip before hop launch and subtle shoulderTwist overshoot', () => {
  const barista: CapsuleRigPreset = {
    ...getPresetById('staff_clara'),
    expression: { ...DEFAULT_EXPRESSION, presetId: 'neutral_cozy', shoulderTwist: 0 },
  };
  const springs = createCapsuleSprings();
  const restFrame = evaluateCapsuleRig(barista, 'Idle', 0, {
    direction: 'SE',
    springs,
    staticPoseOnly: true,
  });

  // Verify quadrant turn sign helper
  assert.equal(computeQuadrantTurnSign('SE', 'SW'), 1);
  assert.equal(computeQuadrantTurnSign('SW', 'SE'), -1);

  // Trigger a 90° clockwise turn impulse
  applyCapsuleSpringImpulse(springs, 1.0, true, 1);
  assert.equal(springs.turnAnticipationSec, TURN_ANTICIPATION_DURATION_SEC);
  assert.equal(areCapsuleSpringsSettled(springs), false);

  // Mid-anticipation (~60ms): squash dips via breathSqY, hop has NOT launched yet, shoulder coils negative
  for (let i = 0; i < 4; i++) {
    stepCapsuleSprings(springs, { hairTarget: 0, apronTarget: 0, crownTarget: 0 }, barista.physics, 0.015);
  }
  const midAnticFrame = evaluateCapsuleRig(barista, 'Idle', 0, {
    direction: 'SW',
    springs,
    staticPoseOnly: true,
  });
  assert.equal(midAnticFrame.turnAnticipationActive, true);
  assert.ok(
    midAnticFrame.squashY < restFrame.squashY - 0.04,
    `Expected pre-turn squash dip, rest=${restFrame.squashY}, midAntic=${midAnticFrame.squashY}`
  );
  assert.ok(midAnticFrame.hopY < 0.5, `Hop should wait until ~120ms anticipation finishes, got ${midAnticFrame.hopY}`);
  assert.ok(midAnticFrame.shoulderTwist < -0.04, `Expected counter-twist wind-up, got ${midAnticFrame.shoulderTwist}`);

  // Step past 120ms into launch & overshoot (~180ms total)
  let peakHopY = 0;
  let peakPositiveTwist = 0;
  for (let i = 0; i < 12; i++) {
    stepCapsuleSprings(springs, { hairTarget: 0, apronTarget: 0, crownTarget: 0 }, barista.physics, 0.016);
    const f = evaluateCapsuleRig(barista, 'Idle', 0, {
      direction: 'SW',
      springs,
      staticPoseOnly: true,
    });
    peakHopY = Math.max(peakHopY, f.hopY);
    peakPositiveTwist = Math.max(peakPositiveTwist, f.shoulderTwist);
  }
  assert.ok(peakHopY > 4, `Expected hop launch after ~120ms anticipation, peakHopY=${peakHopY}`);
  assert.ok(
    peakPositiveTwist > 0.08,
    `Expected positive shoulderTwist overshoot after turn release, got ${peakPositiveTwist}`
  );

  // Settle cleanly over 2 seconds
  for (let i = 0; i < 140; i++) {
    stepCapsuleSprings(springs, { hairTarget: 0, apronTarget: 0, crownTarget: 0 }, barista.physics, 0.016);
  }
  assert.equal(areCapsuleSpringsSettled(springs), true, 'Turn springs must damp cleanly to rest');
});

test('Outer-only thick outlines & default subtle white paper cutout on characters (SVG + runtime adapter)', () => {
  // Canonical constants enforce soft inner seams and default subtle warm-white paper cutout
  assert.equal(PAPER_CUTOUT_DEFAULT_ENABLED, true);
  assert.equal(PAPER_CUTOUT_COLOR, '#FCFAF5');
  assert.equal(PAPER_CUTOUT_COLOR_HEX, 0xfcfaf5);
  assert.ok(PAPER_CUTOUT_RADIUS_PX >= 1.8 && PAPER_CUTOUT_RADIUS_PX <= 3.2);
  assert.ok(INNER_SEAM_WIDTH_RATIO > 0.25 && INNER_SEAM_WIDTH_RATIO <= 0.55);
  assert.ok(INNER_SEAM_ALPHA > 0.15 && INNER_SEAM_ALPHA <= 0.45);

  const barista = getPresetById('staff_clara');
  const framesByDir = {
    NE: evaluateCapsuleRig(barista, 'Idle', 0, { direction: 'NE', staticPoseOnly: true }),
    NW: evaluateCapsuleRig(barista, 'Idle', 0, { direction: 'NW', staticPoseOnly: true }),
    SE: evaluateCapsuleRig(barista, 'Idle', 0, { direction: 'SE', staticPoseOnly: true }),
    SW: evaluateCapsuleRig(barista, 'Idle', 0, { direction: 'SW', staticPoseOnly: true }),
  };
  const fullOpacity = Object.fromEntries(LAYER_MANIFEST.map((l) => [l.id, 1])) as Record<
    (typeof LAYER_MANIFEST)[number]['id'],
    number
  >;
  const svg = buildTurnaroundSvgMarkup({
    preset: barista,
    framesByDir,
    hiddenLayers: new Set(),
    soloLayers: new Set(),
    layerOpacity: fullOpacity,
  });

  // Paper cutout filter is active by default in vector SVG export
  assert.ok(svg.includes('data-paper-cutout="true"'), 'SVG export must enable subtle white paper cutout by default');
  assert.ok(svg.includes('flood-color="#FCFAF5"'), 'SVG paper cutout filter must use subtle warm matte paper white');
  assert.ok(svg.includes('feMorphology'), 'SVG paper cutout filter must dilate outer character silhouette');

  // Interior garment seams (L07b/L07a) use soft stroke-opacity while outer silhouette stays opaque thick ink
  assert.ok(
    svg.includes(`stroke-opacity="${INNER_SEAM_ALPHA.toFixed(2)}"`),
    'Inner garment seams must render with soft translucent seam opacity'
  );

  // Can still opt out explicitly when requested
  const svgNoCutout = buildTurnaroundSvgMarkup({
    preset: barista,
    framesByDir,
    hiddenLayers: new Set(),
    soloLayers: new Set(),
    layerOpacity: fullOpacity,
    paperCutout: false,
  });
  assert.equal(svgNoCutout.includes('data-paper-cutout="true"'), false);

  // Runtime adapter code defaults paper cutout ON with subtle #FCFAF5 edge
  const adapterSource = buildStyle4AdapterSource();
  assert.ok(adapterSource.includes('cardstock?.useStickerOutline ?? options.useStickerFilter ?? true'));
  assert.ok(adapterSource.includes('#FCFAF5'));
});

test('Pixel-to-Vector converter traces deterministic Smooth Ligne Claire curves and Crisp polygons with inner cutout holes', () => {
  // Build a 16x16 hollow ring (outer 10x10 block with 4x4 interior cutout hole)
  const grid = createBlankPixels(16);
  for (let y = 3; y <= 12; y++) {
    for (let x = 3; x <= 12; x++) {
      const isHole = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      if (!isHole) grid[y * 16 + x] = 1;
    }
  }
  // Palette index 0 is transparent (''), index 1 is active fill
  const palette = ['', '#D4603A'];

  const crispA = tracePixelGridToVectors(grid, 16, palette, { mode: 'crisp', smoothness: 0 });
  const crispB = tracePixelGridToVectors(grid, 16, palette, { mode: 'crisp', smoothness: 0 });
  assert.deepStrictEqual(crispA, crispB, 'Crisp vector compilation must be 100% deterministic');
  assert.equal(crispA.length, 1);
  assert.equal(crispA[0].color, '#D4603A');
  assert.equal(crispA[0].d.includes('Q'), false, 'Crisp mode must emit orthogonal polygons only');
  assert.equal(
    (crispA[0].d.match(/Z/g) ?? []).length,
    2,
    'Hollow ring must emit outer + inner cutout subpaths for evenodd winding'
  );

  const smooth = tracePixelGridToVectors(grid, 16, palette, { mode: 'smooth', smoothness: 0.72 });
  assert.equal(smooth.length, 1);
  assert.ok(smooth[0].d.includes('Q'), 'Smooth Ligne Claire mode must emit quadratic Bézier fillets');
  assert.equal((smooth[0].d.match(/Z/g) ?? []).length, 2, 'Smooth mode must preserve inner cutout holes');
});

test('Asset Painter pixel ops, curated library, sets, JSON pack codec, and SVG/preset vector embedding work end-to-end', () => {
  // 11 paintable wardrobe slots explicitly exclude face & props
  assert.equal(PAINTABLE_SLOT_DEFS.length, 11);
  assert.equal(isPaintableWardrobeSlot('garment'), true);
  assert.equal(isPaintableWardrobeSlot('apron'), true);
  assert.equal(isPaintableWardrobeSlot('headwear'), true);
  assert.equal(isPaintableWardrobeSlot('face'), false);
  assert.equal(isPaintableWardrobeSlot('mainProp'), false);
  assert.equal(isPaintableWardrobeSlot('offHandProp'), false);

  // Brush stroke with mirrorX + mask + flood fill + horizontal flip + resample + compact palette
  const base = createBlankPixels(16);
  const mask: boolean[] = new Array(16 * 16).fill(true);
  mask[0] = false; // blocked corner
  const stroked = paintBrushStroke(base, 16, 0, 0, 4, 4, 1, 1, true, mask);
  assert.equal(stroked[0], 0, 'Mask lock must block painting outside silhouette');
  assert.equal(stroked[4 * 16 + 4], 1);
  assert.equal(stroked[4 * 16 + 11], 1, 'Mirror X must mirror stroke across horizontal midpoint');

  const box = createBlankPixels(16);
  for (let i = 4; i <= 11; i++) {
    box[4 * 16 + i] = 1;
    box[11 * 16 + i] = 1;
    box[i * 16 + 4] = 1;
    box[i * 16 + 11] = 1;
  }
  const filled = floodFillPixels(box, 16, 7, 7, 2);
  assert.equal(filled[7 * 16 + 7], 2);
  assert.equal(filled[1 * 16 + 1], 0, 'Flood fill must stop at enclosed border');

  const flipped = flipPixelsHorizontal(stroked, 16);
  assert.equal(flipped[4 * 16 + 11], stroked[4 * 16 + 4]);

  const upscaled = resamplePixels(filled, 16, 24);
  assert.equal(upscaled.length, 24 * 24);
  assert.equal(upscaled[11 * 24 + 11], 2);

  // Curated starter library & JSON pack round-trip
  const lib = createDefaultPaintedAssetLibrary();
  assert.ok(lib.pieces.length >= 4);
  assert.ok(lib.sets.length >= 2);
  for (const p of lib.pieces) {
    assert.ok(p.frontVectors.length > 0, `Starter piece ${p.id} must have compiled vector front paths`);
    assert.ok(p.backVectors.length > 0, `Starter piece ${p.id} must have compiled vector back paths`);
  }

  const compacted = compactPiecePalette({
    ...lib.pieces[0],
    palette: [...lib.pieces[0].palette, '#123456'],
  });
  assert.equal(compacted.palette.includes('#123456'), false, 'Unused colors should compact cleanly');

  const packJson = buildPaintedAssetPackJson(lib);
  const parsedPack = parsePaintedAssetPackJson(packJson);
  assert.equal(parsedPack.pieces.length, lib.pieces.length);
  assert.equal(parsedPack.sets.length, lib.sets.length);

  // Standalone SVG export
  const svgPiece = buildStandalonePieceSvg(lib.pieces[0], 'front');
  assert.ok(svgPiece.includes('<svg') && svgPiece.includes('fill-rule="evenodd"'));

  // Equip piece & set into wardrobe, round-trip via preset JSON, and verify SVG vector overlay emission
  const barista = getPresetById('staff_clara');
  const setPatch = buildEquipPaintedSetPatch(barista.wardrobe, lib.sets[0], lib);
  const equippedWardrobe = sanitizeWardrobeConfig({ ...barista.wardrobe, ...setPatch });
  assert.ok(equippedWardrobe.paintedPieces && Object.keys(equippedWardrobe.paintedPieces).length >= 2);

  const singlePatch = buildEquipPaintedPiecePatch(equippedWardrobe, compilePieceVectors(lib.pieces[0]));
  const withPiecePreset: CapsuleRigPreset = {
    ...barista,
    wardrobe: sanitizeWardrobeConfig({ ...equippedWardrobe, ...singlePatch }),
  };

  const fullOpacity = Object.fromEntries(LAYER_MANIFEST.map((l) => [l.id, 1])) as Record<
    (typeof LAYER_MANIFEST)[number]['id'],
    number
  >;
  const payload = buildCapsuleRigPresetPayload({
    finish: withPiecePreset.finish,
    proportions: withPiecePreset.proportions,
    wardrobe: withPiecePreset.wardrobe,
    physics: withPiecePreset.physics,
    pose: withPiecePreset.pose,
    expression: withPiecePreset.expression,
    animPreset: 'Idle',
    capturedKeyframes: [],
    userLayerOrder: FRONT_AUTO_DEPTH_ORDER,
    useManualOrderOverride: false,
    hiddenLayers: new Set(),
    soloLayers: new Set(),
    layerOpacity: fullOpacity,
  });
  assert.ok(
    payload.wardrobe.paintedAssetSnapshots && Object.keys(payload.wardrobe.paintedAssetSnapshots).length >= 1,
    'Exported character JSON must embed paintedAssetSnapshots for standalone playback'
  );
  const parsedPresetData = parseCapsuleRigPresetJson(JSON.stringify(payload));
  assert.ok(parsedPresetData.wardrobe.paintedPieces);
  assert.ok(parsedPresetData.wardrobe.paintedAssetSnapshots);

  const rehydratedPreset: CapsuleRigPreset = {
    ...withPiecePreset,
    wardrobe: parsedPresetData.wardrobe,
  };
  const framesByDir = {
    NE: evaluateCapsuleRig(rehydratedPreset, 'Idle', 0, { direction: 'NE', staticPoseOnly: true }),
    NW: evaluateCapsuleRig(rehydratedPreset, 'Idle', 0, { direction: 'NW', staticPoseOnly: true }),
    SE: evaluateCapsuleRig(rehydratedPreset, 'Idle', 0, { direction: 'SE', staticPoseOnly: true }),
    SW: evaluateCapsuleRig(rehydratedPreset, 'Idle', 0, { direction: 'SW', staticPoseOnly: true }),
  };
  const turnaroundSvg = buildTurnaroundSvgMarkup({
    preset: rehydratedPreset,
    framesByDir,
    hiddenLayers: new Set(),
    soloLayers: new Set(),
    layerOpacity: fullOpacity,
  });
  assert.ok(
    turnaroundSvg.includes('data-painted-slot='),
    'Turnaround SVG export must emit true compiled vector overlay paths for painted wardrobe pieces'
  );
});





