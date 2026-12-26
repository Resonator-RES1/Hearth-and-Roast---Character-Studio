/**
 * Hearth & Roast — Centralized Swappable Studio Art Style Presets
 *
 * Pure headless TypeScript (zero React, DOM, or PixiJS imports).
 * Scope: Isometric lots, wall caps, cutaway entrances, structural fixtures, and billboard props.
 * Exempt: 2D paper-cutout chibis/characters and wardrobe/outfit pieces.
 */

export type StudioArtStyleId =
  | 'hearth_roast_default'
  | 'blocky_toy_diorama'
  | 'layered_cut_paper'
  | 'storybook_gouache';

export type StudioShaderPresetMode =
  | 'ligne_claire'
  | 'storybook_toon'
  | 'studio_pbr'
  | 'gouache_phong'
  | 'clay_matte';

export type ValueSeparationMode =
  | 'two_tone_crisp'
  | 'faceted_planes'
  | 'paper_layered'
  | 'soft_gouache';

export type EdgeDefinitionMode =
  | 'uniform_espresso'
  | 'crisp_beveled'
  | 'cardstock_step'
  | 'soft_ink';

export type FoliageStyleMode =
  | 'blocky_toy_diorama'
  | 'layered_cut_paper'
  | 'crisp_silhouette';

export interface StudioArtStylePalette {
  /** Primary ink / anchor contour color */
  readonly ink: string;
  /** Primary cream / highlights */
  readonly cream: string;
  /** Artbook trim cream highlight */
  readonly artbookTrimCream: string;
  /** Primary terracotta accent */
  readonly terracotta: string;
  /** Legacy lot accent compatibility terracotta */
  readonly legacyTerracotta: string;
  /** Muted sage accent */
  readonly sage: string;
  /** Cocoa brown accent */
  readonly cocoa: string;
  /** Mustard accent */
  readonly mustard: string;
}

export interface StudioCutoutContractConfig {
  readonly holeRemovalHex: string;
  readonly protectedCreamHex: string;
  readonly protectedTrimHex: string;
  readonly defringeEnabled: boolean;
  readonly manualEraseHoleSupported: boolean;
  readonly groundAnchor: 'bottom-center';
  readonly groundY: 0;
  readonly contactShadowEnabled: boolean;
  readonly contactShadowAlpha: number;
}

export interface StudioArtStylePreset {
  readonly id: StudioArtStyleId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly scope:
    | 'architecture_and_props'
    | 'foliage_override'
    | 'accent_contrast'
    | 'optional';
  readonly isDefault: boolean;
  readonly recommendedFor: readonly string[];
  readonly palette: StudioArtStylePalette;
  readonly inkHex: number;
  readonly inkEnabledByDefault: boolean;
  readonly contourThicknessScale: number;
  /** Design rule: thick #2B1B17 outlines are reserved strictly for outer silhouettes; inner seams use soft lines or none */
  readonly outerContourOnlyHeavy: boolean;
  /** Soft opacity for interior architectural/prop seams (0 = none, 0.25–0.40 = soft subtle line) */
  readonly innerSeamOpacity: number;
  /** Relative stroke thickness for interior seams vs outer silhouette contours */
  readonly innerSeamThicknessRatio: number;
  /** Softness multiplier for interior mortar/plank/tile seams baked into procedural textures */
  readonly textureSeamScale: number;
  readonly valueSeparation: ValueSeparationMode;
  readonly defaultShaderMode: StudioShaderPresetMode;
  readonly edgeDefinition: EdgeDefinitionMode;
  readonly avoidWispyAlphaShimmer: boolean;
  readonly foliageMode: FoliageStyleMode;
  readonly cutoutContract: StudioCutoutContractConfig;
}

export interface StyleOverridePatch {
  contourThicknessScale?: number;
  outerContourOnlyHeavy?: boolean;
  innerSeamOpacity?: number;
  innerSeamThicknessRatio?: number;
  textureSeamScale?: number;
  defaultShaderMode?: StudioShaderPresetMode;
  valueSeparation?: ValueSeparationMode;
  edgeDefinition?: EdgeDefinitionMode;
  foliageMode?: FoliageStyleMode;
  palette?: Partial<StudioArtStylePalette>;
}

export interface StyleOverrideRecord {
  styleId: StudioArtStyleId;
  styleOverride?: StyleOverridePatch;
  updatedAt?: number;
}

export interface StyleRulesScopeMeta {
  readonly appliesTo: readonly string[];
  readonly exempt: readonly string[];
}

export const STUDIO_ART_STYLE_SCOPE: StyleRulesScopeMeta = {
  appliesTo: [
    'isometric_lots',
    'wall_caps',
    'cutaway_entrances',
    'structural_fixtures',
    'billboard_props',
    'interactive_cafe_gear',
  ],
  exempt: [
    '2d_paper_cutout_chibis',
    'characters',
    'wardrobe_outfits',
  ],
};

export const DEFAULT_STYLE_PRESET_ID: StudioArtStyleId = 'hearth_roast_default';
export const DEFAULT_FOLIAGE_STYLE_ID: StudioArtStyleId = 'blocky_toy_diorama';
export const SECONDARY_CONTRAST_STYLE_ID: StudioArtStyleId = 'layered_cut_paper';

export const DEFAULT_CUTOUT_CONTRACT: StudioCutoutContractConfig = {
  holeRemovalHex: '#FFFFFF',
  protectedCreamHex: '#F7F1E5',
  protectedTrimHex: '#FBF1DE',
  defringeEnabled: true,
  manualEraseHoleSupported: true,
  groundAnchor: 'bottom-center',
  groundY: 0,
  contactShadowEnabled: true,
  contactShadowAlpha: 0.2,
};

export const HEARTH_ROAST_DEFAULT_PALETTE: StudioArtStylePalette = {
  ink: '#2B1B17',
  cream: '#F7F1E5',
  artbookTrimCream: '#FBF1DE',
  terracotta: '#C85A3A',
  legacyTerracotta: '#C4512D',
  sage: '#6F8F72',
  cocoa: '#7A5442',
  mustard: '#D9A13B',
};

export const STUDIO_STYLE_PRESETS: Record<StudioArtStyleId, StudioArtStylePreset> = {
  hearth_roast_default: {
    id: 'hearth_roast_default',
    label: 'Hearth & Roast Default',
    shortLabel: 'Default',
    description:
      'Thick #2B1B17 espresso contours strictly on outer silhouettes, soft minimal inner seams, and clean 2-tone value separation across 90° camera snaps.',
    scope: 'architecture_and_props',
    isDefault: true,
    recommendedFor: [
      'isometric_lots',
      'wall_caps',
      'cutaway_entrances',
      'structural_fixtures',
      'counters',
      'clickable_cafe_gear',
    ],
    palette: HEARTH_ROAST_DEFAULT_PALETTE,
    inkHex: 0x2b1b17,
    inkEnabledByDefault: true,
    contourThicknessScale: 1.0,
    outerContourOnlyHeavy: true,
    innerSeamOpacity: 0.30,
    innerSeamThicknessRatio: 0.38,
    textureSeamScale: 0.45,
    valueSeparation: 'two_tone_crisp',
    defaultShaderMode: 'ligne_claire',
    edgeDefinition: 'uniform_espresso',
    avoidWispyAlphaShimmer: true,
    foliageMode: 'blocky_toy_diorama',
    cutoutContract: DEFAULT_CUTOUT_CONTRACT,
  },
  blocky_toy_diorama: {
    id: 'blocky_toy_diorama',
    label: 'Blocky Toy-Diorama',
    shortLabel: 'Toy-Diorama',
    description:
      'Faceted modular planes with crisp outer silhouette contours and whisper-soft inner leaf/plane seams without alphaTest shimmer.',
    scope: 'foliage_override',
    isDefault: false,
    recommendedFor: ['foliage', 'diorama_props', 'planters', 'trees', 'shrubs'],
    palette: HEARTH_ROAST_DEFAULT_PALETTE,
    inkHex: 0x2b1b17,
    inkEnabledByDefault: true,
    contourThicknessScale: 1.08,
    outerContourOnlyHeavy: true,
    innerSeamOpacity: 0.24,
    innerSeamThicknessRatio: 0.34,
    textureSeamScale: 0.42,
    valueSeparation: 'faceted_planes',
    defaultShaderMode: 'ligne_claire',
    edgeDefinition: 'crisp_beveled',
    avoidWispyAlphaShimmer: true,
    foliageMode: 'blocky_toy_diorama',
    cutoutContract: DEFAULT_CUTOUT_CONTRACT,
  },
  layered_cut_paper: {
    id: 'layered_cut_paper',
    label: 'Layered Cut-Paper Collage',
    shortLabel: 'Cut-Paper',
    description:
      'Secondary organic contrast with thick outer paper-cut contours and stacked cardstock depth accents for botanical cards.',
    scope: 'accent_contrast',
    isDefault: false,
    recommendedFor: ['organic_accents', 'wall_botanicals', 'foreground_framing'],
    palette: HEARTH_ROAST_DEFAULT_PALETTE,
    inkHex: 0x2b1b17,
    inkEnabledByDefault: true,
    contourThicknessScale: 0.92,
    outerContourOnlyHeavy: true,
    innerSeamOpacity: 0.22,
    innerSeamThicknessRatio: 0.32,
    textureSeamScale: 0.38,
    valueSeparation: 'paper_layered',
    defaultShaderMode: 'clay_matte',
    edgeDefinition: 'cardstock_step',
    avoidWispyAlphaShimmer: true,
    foliageMode: 'layered_cut_paper',
    cutoutContract: DEFAULT_CUTOUT_CONTRACT,
  },
  storybook_gouache: {
    id: 'storybook_gouache',
    label: 'Storybook Gouache',
    shortLabel: 'Gouache',
    description:
      'Optional soft-shaded preset preserving the Hearth & Roast palette with thick outer contours and gentle inner tonal rolloff.',
    scope: 'optional',
    isDefault: false,
    recommendedFor: ['look_dev_comparison', 'marketing_renders'],
    palette: HEARTH_ROAST_DEFAULT_PALETTE,
    inkHex: 0x2b1b17,
    inkEnabledByDefault: true,
    contourThicknessScale: 0.85,
    outerContourOnlyHeavy: true,
    innerSeamOpacity: 0.26,
    innerSeamThicknessRatio: 0.36,
    textureSeamScale: 0.48,
    valueSeparation: 'soft_gouache',
    defaultShaderMode: 'gouache_phong',
    edgeDefinition: 'soft_ink',
    avoidWispyAlphaShimmer: true,
    foliageMode: 'crisp_silhouette',
    cutoutContract: DEFAULT_CUTOUT_CONTRACT,
  },
};

export const STUDIO_STYLE_PRESET_LIST: readonly StudioArtStylePreset[] = [
  STUDIO_STYLE_PRESETS.hearth_roast_default,
  STUDIO_STYLE_PRESETS.blocky_toy_diorama,
  STUDIO_STYLE_PRESETS.layered_cut_paper,
  STUDIO_STYLE_PRESETS.storybook_gouache,
] as const;

const VALID_STYLE_IDS = new Set<StudioArtStyleId>(
  STUDIO_STYLE_PRESET_LIST.map((p) => p.id)
);

const VALID_SHADER_MODES = new Set<StudioShaderPresetMode>([
  'ligne_claire',
  'storybook_toon',
  'studio_pbr',
  'gouache_phong',
  'clay_matte',
]);

const VALID_VALUE_SEPARATIONS = new Set<ValueSeparationMode>([
  'two_tone_crisp',
  'faceted_planes',
  'paper_layered',
  'soft_gouache',
]);

const VALID_EDGE_DEFINITIONS = new Set<EdgeDefinitionMode>([
  'uniform_espresso',
  'crisp_beveled',
  'cardstock_step',
  'soft_ink',
]);

const VALID_FOLIAGE_MODES = new Set<FoliageStyleMode>([
  'blocky_toy_diorama',
  'layered_cut_paper',
  'crisp_silhouette',
]);

export function parseHexColorInt(hex: string, fallback = 0x2b1b17): number {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return parseInt(cleaned, 16);
}

export function normalizeStyleId(raw?: string | null): StudioArtStyleId | undefined {
  if (!raw) return undefined;
  return VALID_STYLE_IDS.has(raw as StudioArtStyleId)
    ? (raw as StudioArtStyleId)
    : undefined;
}

export function getStylePreset(id?: string | null): StudioArtStylePreset {
  const normalized = normalizeStyleId(id);
  return normalized
    ? STUDIO_STYLE_PRESETS[normalized]
    : STUDIO_STYLE_PRESETS[DEFAULT_STYLE_PRESET_ID];
}

export function getDefaultStyleIdForAsset(isFoliage?: boolean): StudioArtStyleId {
  return isFoliage ? DEFAULT_FOLIAGE_STYLE_ID : DEFAULT_STYLE_PRESET_ID;
}

export function listStylePresets(): readonly StudioArtStylePreset[] {
  return STUDIO_STYLE_PRESET_LIST;
}

export function sanitizeStyleOverridePatch(raw: unknown): StyleOverridePatch | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const patch: StyleOverridePatch = {};

  if (
    typeof obj.contourThicknessScale === 'number' &&
    Number.isFinite(obj.contourThicknessScale)
  ) {
    patch.contourThicknessScale = Math.max(0.4, Math.min(2.0, obj.contourThicknessScale));
  }
  if (typeof obj.outerContourOnlyHeavy === 'boolean') {
    patch.outerContourOnlyHeavy = obj.outerContourOnlyHeavy;
  }
  if (
    typeof obj.innerSeamOpacity === 'number' &&
    Number.isFinite(obj.innerSeamOpacity)
  ) {
    patch.innerSeamOpacity = Math.max(0, Math.min(1, obj.innerSeamOpacity));
  }
  if (
    typeof obj.innerSeamThicknessRatio === 'number' &&
    Number.isFinite(obj.innerSeamThicknessRatio)
  ) {
    patch.innerSeamThicknessRatio = Math.max(0.15, Math.min(1, obj.innerSeamThicknessRatio));
  }
  if (
    typeof obj.textureSeamScale === 'number' &&
    Number.isFinite(obj.textureSeamScale)
  ) {
    patch.textureSeamScale = Math.max(0, Math.min(1.5, obj.textureSeamScale));
  }
  if (
    typeof obj.defaultShaderMode === 'string' &&
    VALID_SHADER_MODES.has(obj.defaultShaderMode as StudioShaderPresetMode)
  ) {
    patch.defaultShaderMode = obj.defaultShaderMode as StudioShaderPresetMode;
  }
  if (
    typeof obj.valueSeparation === 'string' &&
    VALID_VALUE_SEPARATIONS.has(obj.valueSeparation as ValueSeparationMode)
  ) {
    patch.valueSeparation = obj.valueSeparation as ValueSeparationMode;
  }
  if (
    typeof obj.edgeDefinition === 'string' &&
    VALID_EDGE_DEFINITIONS.has(obj.edgeDefinition as EdgeDefinitionMode)
  ) {
    patch.edgeDefinition = obj.edgeDefinition as EdgeDefinitionMode;
  }
  if (
    typeof obj.foliageMode === 'string' &&
    VALID_FOLIAGE_MODES.has(obj.foliageMode as FoliageStyleMode)
  ) {
    patch.foliageMode = obj.foliageMode as FoliageStyleMode;
  }
  if (obj.palette && typeof obj.palette === 'object' && !Array.isArray(obj.palette)) {
    const p = obj.palette as Record<string, unknown>;
    const pal: Record<string, string> = {};
    const keys: readonly (keyof StudioArtStylePalette)[] = [
      'ink',
      'cream',
      'artbookTrimCream',
      'terracotta',
      'legacyTerracotta',
      'sage',
      'cocoa',
      'mustard',
    ];
    for (const k of keys) {
      const val = p[k];
      if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        pal[k] = val.trim().toUpperCase();
      }
    }
    if (Object.keys(pal).length > 0) {
      patch.palette = pal as Partial<StudioArtStylePalette>;
    }
  }

  return Object.keys(patch).length > 0 ? patch : undefined;
}

/**
 * Resolves the effective style preset for a lot, room, or prop by layering
 * optional per-entity `styleId` + `styleOverride` on top of the swappable base config.
 */
export function resolveEffectiveStyle(options: {
  styleId?: string | null;
  styleOverride?: StyleOverridePatch;
  isFoliage?: boolean;
}): StudioArtStylePreset {
  const baseId =
    normalizeStyleId(options.styleId) ?? getDefaultStyleIdForAsset(options.isFoliage);
  const base = STUDIO_STYLE_PRESETS[baseId];
  const ov = options.styleOverride;
  if (!ov) return base;

  const palette: StudioArtStylePalette = ov.palette
    ? { ...base.palette, ...ov.palette }
    : base.palette;

  return {
    ...base,
    palette,
    inkHex: ov.palette?.ink ? parseHexColorInt(ov.palette.ink, base.inkHex) : base.inkHex,
    contourThicknessScale: ov.contourThicknessScale ?? base.contourThicknessScale,
    outerContourOnlyHeavy: ov.outerContourOnlyHeavy ?? base.outerContourOnlyHeavy,
    innerSeamOpacity: ov.innerSeamOpacity ?? base.innerSeamOpacity,
    innerSeamThicknessRatio: ov.innerSeamThicknessRatio ?? base.innerSeamThicknessRatio,
    textureSeamScale: ov.textureSeamScale ?? base.textureSeamScale,
    defaultShaderMode: ov.defaultShaderMode ?? base.defaultShaderMode,
    valueSeparation: ov.valueSeparation ?? base.valueSeparation,
    edgeDefinition: ov.edgeDefinition ?? base.edgeDefinition,
    foliageMode: ov.foliageMode ?? base.foliageMode,
  };
}

export function isStylePresetOverridden(
  styleId?: string | null,
  styleOverride?: StyleOverridePatch,
  isFoliage?: boolean
): boolean {
  const defaultId = getDefaultStyleIdForAsset(isFoliage);
  const normalized = normalizeStyleId(styleId);
  if (normalized && normalized !== defaultId) return true;
  if (styleOverride && Object.keys(styleOverride).length > 0) return true;
  return false;
}

export function createStylePresetMetadata(options: {
  styleId?: string | null;
  styleOverride?: StyleOverridePatch;
  isFoliage?: boolean;
}) {
  const resolved = resolveEffectiveStyle(options);
  return {
    schema: 'hearth-roast-style-preset-v1',
    styleId: resolved.id,
    defaultStyleId: getDefaultStyleIdForAsset(options.isFoliage),
    overridden: isStylePresetOverridden(options.styleId, options.styleOverride, options.isFoliage),
    palette: resolved.palette,
    outerContourOnlyHeavy: resolved.outerContourOnlyHeavy,
    innerSeamOpacity: resolved.innerSeamOpacity,
    innerSeamThicknessRatio: resolved.innerSeamThicknessRatio,
    textureSeamScale: resolved.textureSeamScale,
    valueSeparation: resolved.valueSeparation,
    edgeDefinition: resolved.edgeDefinition,
    foliageMode: resolved.foliageMode,
    cutoutContract: resolved.cutoutContract,
    exemptDomains: STUDIO_ART_STYLE_SCOPE.exempt,
    ...(options.styleOverride ? { styleOverride: options.styleOverride } : {}),
  };
}

export function serializeStylePresetsJson(): string {
  return JSON.stringify(
    {
      schema: 'hearth-roast-style-presets-registry-v1',
      defaultStyleId: DEFAULT_STYLE_PRESET_ID,
      defaultFoliageStyleId: DEFAULT_FOLIAGE_STYLE_ID,
      secondaryContrastStyleId: SECONDARY_CONTRAST_STYLE_ID,
      scope: STUDIO_ART_STYLE_SCOPE,
      presets: STUDIO_STYLE_PRESET_LIST,
    },
    null,
    2
  );
}

/**
 * Safely parses an external JSON style preset config so presets remain swappable
 * via data files without recompiling renderers.
 */
export function parseStylePresetJson(jsonText: string): {
  styleId: StudioArtStyleId;
  styleOverride?: StyleOverridePatch;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse style preset JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a style preset JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  const styleId = normalizeStyleId(typeof obj.styleId === 'string' ? obj.styleId : null);
  if (!styleId) {
    throw new Error('Missing or unrecognized styleId in style preset JSON.');
  }
  const styleOverride = sanitizeStyleOverridePatch(obj.styleOverride);
  return styleOverride ? { styleId, styleOverride } : { styleId };
}
