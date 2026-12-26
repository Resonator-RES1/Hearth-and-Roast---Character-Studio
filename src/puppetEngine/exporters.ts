import {
  DEFAULT_PHYSICS,
  DEFAULT_POSE,
  DEFAULT_PROPORTIONS,
  DIRECTION_META,
  DIRECTIONS,
  LAYER_MANIFEST,
  RIG_VERSION,
  sanitizeWardrobeConfig,
} from './constants';
import { isTwoHandedPropStyle, solveCapsuleDepthOrder } from './capsuleEngine';
import { clampExpressionConfig } from './expressionEngine';
import { collectWardrobePaintedSnapshots, sanitizePaintedPiece } from './paintedAssets';
import type {
  AnimPresetId,
  CapsuleLayerId,
  CapsulePhysicsConfig,
  CapsulePoseConfig,
  CapsuleProportionsConfig,
  CapsuleRigPreset,
  CapsuleWardrobeConfig,
  CapturedPoseKeyframe,
  ExpressionConfig,
  MannequinFinishId,
} from './types';

export interface ExportCapsuleInputs {
  presetMeta?: {
    id?: string;
    label?: string;
    subtitle?: string;
    role?: CapsuleRigPreset['role'];
  };
  finish: MannequinFinishId;
  proportions: CapsuleProportionsConfig;
  wardrobe: CapsuleWardrobeConfig;
  physics: CapsulePhysicsConfig;
  pose: CapsulePoseConfig;
  expression?: ExpressionConfig;
  animPreset: AnimPresetId;
  capturedKeyframes: CapturedPoseKeyframe[];
  userLayerOrder: CapsuleLayerId[];
  useManualOrderOverride: boolean;
  hiddenLayers: Set<CapsuleLayerId>;
  soloLayers: Set<CapsuleLayerId>;
  layerOpacity: Record<CapsuleLayerId, number>;
}

/** Builds the canonical Hearth & Roast Style 4 Capsule Rig JSON preset (rigVersion: "style4-capsule-v1") */
export function buildCapsuleRigPresetPayload(inputs: ExportCapsuleInputs) {
  const hatEquipped = inputs.wardrobe.hatStyle !== 'none';
  const tucked = Boolean(inputs.wardrobe.tucked);
  const twoHandedProp = isTwoHandedPropStyle(inputs.wardrobe.mainPropStyle);
  const depthTables = Object.fromEntries(
    DIRECTIONS.map((dir) => {
      const res = solveCapsuleDepthOrder(
        dir,
        inputs.userLayerOrder,
        inputs.useManualOrderOverride,
        { hatEquipped, tucked, twoHandedProp }
      );
      return [
        dir,
        {
          orientation: DIRECTION_META[dir].orientation,
          mirrorScaleX: DIRECTION_META[dir].mirror ? -1 : 1,
          headingVec: DIRECTION_META[dir].headingVec,
          drawOrderBackToFront: res.ordered,
          culled: Array.from(res.culled),
        },
      ];
    })
  );

  const layerRows = LAYER_MANIFEST.map((m) => ({
    ...m,
    visible:
      inputs.soloLayers.size > 0
        ? inputs.soloLayers.has(m.id)
        : !inputs.hiddenLayers.has(m.id),
    solo: inputs.soloLayers.has(m.id),
    opacity: inputs.layerOpacity[m.id] ?? 1,
  }));

  const paintedAssetSnapshots = collectWardrobePaintedSnapshots(inputs.wardrobe);
  const exportedWardrobe: CapsuleWardrobeConfig = {
    ...inputs.wardrobe,
    ...(paintedAssetSnapshots ? { paintedAssetSnapshots } : {}),
  };

  return {
    rigVersion: RIG_VERSION,
    studio: 'Hearth & Roast Style 4 Capsule Rig Studio',
    id: inputs.presetMeta?.id ?? 'custom_capsule',
    label: inputs.presetMeta?.label ?? 'Custom Style 4 Capsule',
    subtitle: inputs.presetMeta?.subtitle ?? 'Exported Style 4 Ligne Claire Preset',
    role: inputs.presetMeta?.role ?? 'custom',
    finish: inputs.finish,
    proportions: { ...inputs.proportions },
    wardrobe: exportedWardrobe,
    physics: { ...inputs.physics },
    pose: { ...inputs.pose },
    ...(inputs.expression ? { expression: { ...inputs.expression } } : {}),
    activeAnimPreset: inputs.animPreset,
    capturedKeyframes: inputs.capturedKeyframes,
    layers16: layerRows,
    layers12: layerRows,
    dynamicDepthTables: depthTables,
  };
}

/** Validates and hydrates an imported style4-capsule-v1 JSON string with bit-for-bit fidelity */
export function parseCapsuleRigPresetJson(jsonText: string): {
  finish: MannequinFinishId;
  proportions: CapsuleProportionsConfig;
  wardrobe: CapsuleWardrobeConfig;
  physics: CapsulePhysicsConfig;
  pose: CapsulePoseConfig;
  expression?: ExpressionConfig;
  label?: string;
  activeAnimPreset?: AnimPresetId;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Please provide a valid Style 4 preset JSON file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON root must be an object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.rigVersion !== RIG_VERSION) {
    throw new Error(
      `Unsupported rigVersion "${String(obj.rigVersion ?? 'missing')}". Expected "${RIG_VERSION}".`
    );
  }

  if (!obj.proportions || typeof obj.proportions !== 'object') {
    throw new Error('Missing proportions block in Style 4 preset JSON.');
  }
  if (!obj.wardrobe || typeof obj.wardrobe !== 'object') {
    throw new Error('Missing wardrobe block in Style 4 preset JSON.');
  }

  const finish: MannequinFinishId =
    obj.finish === 'GREYSCALE_STUDY' ? 'GREYSCALE_STUDY' : 'FELTED_WOOL';

  const proportions: CapsuleProportionsConfig = {
    ...DEFAULT_PROPORTIONS,
    ...(obj.proportions as Partial<CapsuleProportionsConfig>),
  };

  const wardrobe: CapsuleWardrobeConfig = sanitizeWardrobeConfig(
    obj.wardrobe as Partial<CapsuleWardrobeConfig>
  );
  if (wardrobe.paintedAssetSnapshots) {
    const cleanSnapshots: NonNullable<CapsuleWardrobeConfig['paintedAssetSnapshots']> = {};
    for (const [k, rawPiece] of Object.entries(wardrobe.paintedAssetSnapshots)) {
      const clean = sanitizePaintedPiece(rawPiece);
      if (clean) cleanSnapshots[k] = clean;
    }
    wardrobe.paintedAssetSnapshots =
      Object.keys(cleanSnapshots).length > 0 ? cleanSnapshots : undefined;
  }

  const physics: CapsulePhysicsConfig = {
    ...DEFAULT_PHYSICS,
    ...((obj.physics && typeof obj.physics === 'object'
      ? obj.physics
      : {}) as Partial<CapsulePhysicsConfig>),
  };

  const pose: CapsulePoseConfig = {
    ...DEFAULT_POSE,
    ...((obj.pose && typeof obj.pose === 'object' ? obj.pose : {}) as Partial<CapsulePoseConfig>),
  };

  const expression: ExpressionConfig | undefined =
    obj.expression && typeof obj.expression === 'object'
      ? clampExpressionConfig(obj.expression as Partial<ExpressionConfig>)
      : undefined;

  return {
    finish,
    proportions,
    wardrobe,
    physics,
    pose,
    expression,
    label: typeof obj.label === 'string' ? obj.label : undefined,
    activeAnimPreset:
      typeof obj.activeAnimPreset === 'string'
        ? (obj.activeAnimPreset as AnimPresetId)
        : undefined,
  };
}

export function buildTypeScriptBundle(inputs: ExportCapsuleInputs): string {
  const payload = buildCapsuleRigPresetPayload(inputs);
  return `// Generated by Hearth & Roast Studio — Style 4 Felted Wool Capsule Rig
// Drop-in contract for PixiJS puppetLayer + evaluateCapsuleRig(preset, animState, phase)

export const STYLE4_CAPSULE_PRESET = ${JSON.stringify(
    {
      rigVersion: payload.rigVersion,
      id: payload.id,
      label: payload.label,
      subtitle: payload.subtitle,
      role: payload.role,
      finish: payload.finish,
      proportions: payload.proportions,
      wardrobe: payload.wardrobe,
      physics: payload.physics,
      pose: payload.pose,
      ...(payload.expression ? { expression: payload.expression } : {}),
    },
    null,
    2
  )} as const;

export const STYLE4_DEPTH_TABLES = ${JSON.stringify(payload.dynamicDepthTables, null, 2)} as const;
`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
