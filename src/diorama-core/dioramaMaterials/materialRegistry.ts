/**
 * Hearth & Roast — Centralized Texture Pack & @pixi/3d Material Registry
 *
 * Single source of truth for:
 * - Baking seamless procedural Canvas 2D swatch textures across Packs 01–05
 * - Instantiating and managing all `@pixi/3d` materials (architectural, prop,
 *   ink outlines, HDR emissive glass/bulbs, and depth-write-safe decals)
 * - Clean `getMaterial(materialId)` lookup and `rebuildTexturePack(config)`
 *   hot-swapping without touching geometry builders.
 */

import { BaseMaterial3D, FlatMaterial, Material3D, PhongMaterial } from '@pixi/3d';
import { ToonMaterial } from '@pixi/3d/extras';
import { Texture } from 'pixi.js';
import { ALL_MATERIAL_SLOTS, MaterialSlotId } from './slots';
import {
  ALL_PROP_MATERIAL_IDS,
  PROP_MATERIAL_SPECS,
  PropMaterialId,
  paintPropMaterialCanvas,
} from './feltedProps';
import {
  bakeBaseboardAoTexture,
  bakeContactShadowTexture,
  bakeRadialGlowTexture,
  bakeRoomBounceTexture,
  bakeSunbeamMullionTexture,
  paintIronGlassSwatch,
} from './ironGlass';
import { paintPlasterTerracottaSwatch } from './plasterTerracotta';
import {
  ResolvedTexturePackConfig,
  TexturePackConfig,
  createCanvasTexture,
  resolveTexturePackConfig,
} from './prng';
import { paintStoneTilesSwatch } from './stoneTiles';
import { bakeClosedSignTexture, paintTimberOakSwatch } from './timberOak';
import {
  LIGNE_CLAIRE_GLASS_ALPHA,
  LIGNE_CLAIRE_ROUGHNESS_MAX,
  LIGNE_CLAIRE_ROUGHNESS_MIN,
  applyLigneClaireSwatchAbstraction,
  paintSwatchDefinitionCanvas,
  type SwatchDefinition,
} from '../swatches';
import {
  DEFAULT_STYLE_PRESET_ID,
  resolveEffectiveStyle,
  type StudioArtStyleId,
  type StyleOverridePatch,
} from '../dioramaStyles';

export type SpecialMaterialId =
  | 'ink_line'
  | 'ink_soft_seam'
  | 'ink_hairline'
  | 'window_glass'
  | 'sconce_brass'
  | 'sconce_bulb'
  | 'closing_sign'
  | 'baseboard_ao'
  | 'sconce_glow'
  | 'sconce_halo'
  | 'room_bounce'
  | 'station_pool'
  | 'sunbeam'
  | 'contact_shadow';

export type RegistryMaterialId = MaterialSlotId | PropMaterialId | SpecialMaterialId;

export type DecalTextureId =
  | 'radial_glow'
  | 'room_bounce'
  | 'contact_shadow'
  | 'baseboard_ao'
  | 'sunbeam_mullion'
  | 'closed_sign';

export interface MaterialVariantOptions {
  brushGrain?: number;
  seamContrast?: number;
  roughness?: number;
  highlighted?: boolean;
}

/**
 * Enforce `depthTest = true`, `depthMask = false` (`depthWrite = false`), and blending
 * on all transparent 3D overlays (sconce glows, hearth floor pools, sunbeams,
 * contact shadows, Z5 baseboard AO, foliage cards, and glazing) so bounding quads never
 * clip or punch holes through passing 0.75× puppets or 3D props.
 */
export function enforceTranslucentDepthState(
  mat: BaseMaterial3D,
  blendMode: 'normal' | 'add' = 'normal'
): void {
  mat.state.depthTest = true;
  mat.state.depthMask = false;
  mat.state.blend = true;
  mat.state.blendMode = blendMode;
}

/** Paint a single architectural `MaterialSlotId` swatch canvas via its owning Pack 01–04 module */
export function paintMaterialSlotCanvas(
  slotId: MaterialSlotId,
  config?: TexturePackConfig
): HTMLCanvasElement | null {
  const resolved = resolveTexturePackConfig(config);
  switch (slotId) {
    case 'butter_cream_plaster':
    case 'plaster_cap':
    case 'terracotta_brick':
    case 'terracotta_pavers':
      return paintPlasterTerracottaSwatch(slotId, resolved);
    case 'oak_floorboards':
    case 'umber_timber':
      return paintTimberOakSwatch(slotId, resolved);
    case 'cream_checker_tile':
    case 'flagstone':
    case 'cut_stone':
      return paintStoneTilesSwatch(slotId, resolved);
    case 'sage_metal':
    case 'tinted_glass':
      return paintIronGlassSwatch(slotId, resolved);
  }
}

const MAX_CACHED_CANVASES = 128;
const bakedCanvasCache = new Map<string, HTMLCanvasElement>();

function buildCanvasCacheKey(
  prefix: 'slot' | 'prop',
  id: string,
  resolved: ResolvedTexturePackConfig
): string {
  return `${prefix}|${id}|${resolved.shaderMode}|${resolved.grainIntensity}|${resolved.seamOpacityScale}|${resolved.roughnessScale}|${resolved.rimScale}|${resolved.seedOffset}`;
}

function getOrBakeCanvas(
  key: string,
  paint: () => HTMLCanvasElement | null
): HTMLCanvasElement | null {
  const cached = bakedCanvasCache.get(key);
  if (cached) return cached;
  const painted = paint();
  if (!painted) return null;
  if (bakedCanvasCache.size >= MAX_CACHED_CANVASES) {
    const oldestKey = bakedCanvasCache.keys().next().value;
    if (oldestKey !== undefined) bakedCanvasCache.delete(oldestKey);
  }
  bakedCanvasCache.set(key, painted);
  return painted;
}

/** Bake all 11 seamless repeat-wrapped architectural material slot GPU textures */
export function bakeMaterialSlotTextures(
  config?: TexturePackConfig
): Map<MaterialSlotId, Texture> {
  const resolved = resolveTexturePackConfig(config);
  const map = new Map<MaterialSlotId, Texture>();
  for (const slotId of ALL_MATERIAL_SLOTS) {
    const key = buildCanvasCacheKey('slot', slotId, resolved);
    const canvas = getOrBakeCanvas(key, () => paintMaterialSlotCanvas(slotId, resolved));
    map.set(slotId, createCanvasTexture(canvas, true));
  }
  return map;
}

/** Bake all procedural Pack 05A & Pack 02-reused prop GPU textures */
export function bakePropSwatchTextures(
  config?: TexturePackConfig
): Map<PropMaterialId, Texture> {
  const resolved = resolveTexturePackConfig(config);
  const map = new Map<PropMaterialId, Texture>();
  for (const matId of ALL_PROP_MATERIAL_IDS) {
    const spec = PROP_MATERIAL_SPECS[matId];
    if (!spec.proceduralTexture) continue;
    const key = buildCanvasCacheKey('prop', matId, resolved);
    const canvas = getOrBakeCanvas(key, () => paintPropMaterialCanvas(matId, resolved));
    map.set(matId, createCanvasTexture(canvas, spec.repeatWrap ?? true));
  }
  return map;
}

export class MaterialRegistry {
  private config: ResolvedTexturePackConfig;
  private styleId: StudioArtStyleId;
  private styleOverride?: StyleOverridePatch;
  private slotTextures = new Map<MaterialSlotId, Texture>();
  private propTextures = new Map<PropMaterialId, Texture>();
  private decalTextures = new Map<DecalTextureId, Texture>();
  private archMaterials = new Map<MaterialSlotId, BaseMaterial3D>();
  private propMaterials = new Map<PropMaterialId, BaseMaterial3D>();
  private specialMaterials = new Map<SpecialMaterialId, BaseMaterial3D>();
  private variantMaterials = new Map<string, BaseMaterial3D>();
  private variantTextures: Texture[] = [];
  private initialized = false;
  private disposed = false;

  constructor(
    config?: TexturePackConfig,
    styleId: StudioArtStyleId = DEFAULT_STYLE_PRESET_ID,
    styleOverride?: StyleOverridePatch
  ) {
    this.config = resolveTexturePackConfig(config);
    this.styleId = styleId;
    this.styleOverride = styleOverride;
  }

  /** Lazily initialize all texture packs and `@pixi/3d` material instances */
  ensureBuilt(): void {
    if (this.initialized && !this.disposed) return;
    this.disposed = false;
    this.buildAll();
    this.initialized = true;
  }

  getConfig(): Readonly<ResolvedTexturePackConfig> {
    return this.config;
  }

  getStylePreset(): { styleId: StudioArtStyleId; styleOverride?: StyleOverridePatch } {
    return {
      styleId: this.styleId,
      ...(this.styleOverride ? { styleOverride: this.styleOverride } : {}),
    };
  }

  setStylePreset(styleId: StudioArtStyleId, styleOverride?: StyleOverridePatch): void {
    this.styleId = styleId;
    this.styleOverride = styleOverride;
    const effectiveStyle = resolveEffectiveStyle({
      styleId: this.styleId,
      styleOverride: this.styleOverride,
    });
    const inkColor = effectiveStyle.inkHex;
    const inkLine = this.specialMaterials.get('ink_line');
    if (inkLine && 'baseColor' in inkLine) {
      (inkLine as FlatMaterial).baseColor = inkColor;
    }
    const inkSoftSeam = this.specialMaterials.get('ink_soft_seam');
    if (inkSoftSeam && 'baseColor' in inkSoftSeam) {
      const mat = inkSoftSeam as FlatMaterial;
      mat.baseColor = inkColor;
      mat.alpha = effectiveStyle.innerSeamOpacity;
    }
    const inkHair = this.specialMaterials.get('ink_hairline');
    if (inkHair && 'baseColor' in inkHair) {
      (inkHair as FlatMaterial).baseColor = inkColor;
    }
  }

  private buildOpaqueSurfaceMaterial(params: {
    baseColor: number;
    texture?: Texture;
    metallic: number;
    roughness: number;
    specularSize: number;
    rimIntensity: number;
    highlighted?: boolean;
  }): BaseMaterial3D {
    const mode = this.config.shaderMode;
    const clampedRough = Math.max(0.08, Math.min(0.98, params.roughness * this.config.roughnessScale));
    const scaledRim = Math.max(0, Math.min(0.45, params.rimIntensity * this.config.rimScale));
    const hi = Boolean(params.highlighted);

    if (mode === 'clay_matte') {
      return new Material3D({
        baseColor: hi ? 0xf2d8c0 : 0xd6cdc0,
        roughness: Math.max(0.65, clampedRough),
        metallic: 0,
        alphaMode: 'opaque',
        ...(hi ? { emissive: { color: 0xe07955, strength: 0.32 } } : {}),
      });
    }

    if (mode === 'ligne_claire') {
      const lcRough = Math.max(
        LIGNE_CLAIRE_ROUGHNESS_MIN,
        Math.min(
          LIGNE_CLAIRE_ROUGHNESS_MAX,
          LIGNE_CLAIRE_ROUGHNESS_MIN +
            params.roughness * (LIGNE_CLAIRE_ROUGHNESS_MAX - LIGNE_CLAIRE_ROUGHNESS_MIN)
        )
      );
      return new Material3D({
        baseColor: hi
          ? params.texture
            ? 0xffe4cc
            : this.mixHexColor(params.baseColor, 0xf29f6d, 0.28)
          : params.texture
            ? 0xffffff
            : params.baseColor,
        ...(params.texture ? { baseColorTexture: params.texture } : {}),
        metallic: 0,
        roughness: lcRough,
        alphaMode: 'opaque',
        ...(hi ? { emissive: { color: 0xe8925c, strength: 0.16 } } : {}),
      });
    }

    if (mode === 'studio_pbr') {
      return new Material3D({
        baseColor: params.texture ? 0xffffff : params.baseColor,
        ...(params.texture ? { baseColorTexture: params.texture } : {}),
        metallic: params.metallic,
        roughness: clampedRough,
        alphaMode: 'opaque',
        ...(hi ? { emissive: { color: 0xe8925c, strength: 0.14 } } : {}),
      });
    }

    if (mode === 'gouache_phong') {
      const shininess = Math.max(6, Math.round((1 - clampedRough) * 64 + 8));
      const specStrength = params.metallic > 0.3 ? 0.55 : (1 - clampedRough) * 0.28;
      return new PhongMaterial({
        baseColor: params.texture ? 0xffffff : params.baseColor,
        ...(params.texture ? { baseColorTexture: params.texture } : {}),
        shininess,
        specularColor: params.metallic > 0.3 ? 0xffe4b8 : 0xf4e8d8,
        specularStrength: specStrength,
        alphaMode: 'opaque',
        ...(hi ? { emissive: { color: 0xe8925c, strength: 0.14 } } : {}),
      });
    }

    // Default: calibrated Storybook Toon cel shading
    return new ToonMaterial({
      baseColor: hi
        ? params.texture
          ? 0xffdcc4
          : this.mixHexColor(params.baseColor, 0xf29f6d, 0.35)
        : params.texture
          ? 0xffffff
          : params.baseColor,
      ...(params.texture ? { baseColorTexture: params.texture } : {}),
      bands: this.config.toonBands,
      specularSize: hi ? Math.max(0.08, params.specularSize) : params.specularSize,
      rimIntensity: hi ? 0.44 : scaledRim,
      rimPower: hi ? 1.8 : 3.4,
      alphaMode: 'opaque',
    });
  }

  private mixHexColor(a: number, b: number, t: number): number {
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | bl;
  }

  private clearVariants(): void {
    for (const mat of this.variantMaterials.values()) {
      try {
        mat.destroy?.();
      } catch {
        // Non-fatal
      }
    }
    this.variantMaterials.clear();
    for (const tex of this.variantTextures) {
      if (tex !== Texture.WHITE) {
        try {
          tex.destroy(true);
        } catch {
          // Non-fatal
        }
      }
    }
    this.variantTextures.length = 0;
  }

  private buildAll(): void {
    const effectiveStyle = resolveEffectiveStyle({
      styleId: this.styleId,
      styleOverride: this.styleOverride,
    });
    const effectiveTexConfig: ResolvedTexturePackConfig = {
      ...this.config,
      seamOpacityScale: Math.max(
        0,
        Math.min(1.6, this.config.seamOpacityScale * effectiveStyle.textureSeamScale)
      ),
    };
    this.slotTextures = bakeMaterialSlotTextures(effectiveTexConfig);
    this.propTextures = bakePropSwatchTextures(effectiveTexConfig);

    const isLigneClaire = this.config.shaderMode === 'ligne_claire';

    // Pack 01–04 Architectural @pixi/3d materials
    for (const slotId of ALL_MATERIAL_SLOTS) {
      const tex = this.slotTextures.get(slotId);
      if (slotId === 'tinted_glass') {
        const glassMat = new Material3D({
          baseColor: this.config.shaderMode === 'clay_matte' ? 0xd0d8d4 : 0xffffff,
          ...(this.config.shaderMode === 'clay_matte' ? {} : { baseColorTexture: tex }),
          roughness: isLigneClaire ? 0.12 : 0.14,
          metallic: 0,
          alphaMode: 'blend',
          alpha: isLigneClaire ? LIGNE_CLAIRE_GLASS_ALPHA : 0.28,
          doubleSided: true,
        });
        enforceTranslucentDepthState(glassMat, 'normal');
        this.archMaterials.set(slotId, glassMat);
      } else {
        const isIron = slotId === 'sage_metal';
        const isTimber = slotId === 'umber_timber' || slotId === 'oak_floorboards';
        const isTile = slotId === 'cream_checker_tile';
        this.archMaterials.set(
          slotId,
          this.buildOpaqueSurfaceMaterial({
            baseColor: 0xffffff,
            texture: tex,
            metallic: isIron ? 0.30 : 0,
            roughness: isIron ? 0.44 : isTile ? 0.42 : isTimber ? 0.62 : 0.88,
            specularSize: isIron ? 0.06 : isTimber || isTile ? 0.03 : 0,
            rimIntensity: isIron ? 0.09 : 0.04,
          })
        );
      }
    }

    // Pack 05A Modular 3D Prop, Furnishing & Botanical Foliage Card materials
    for (const matId of ALL_PROP_MATERIAL_IDS) {
      const spec = PROP_MATERIAL_SPECS[matId];
      const tex = this.propTextures.get(matId);
      if (spec.alphaCard) {
        const foliageMat = new Material3D({
          baseColor: this.config.shaderMode === 'clay_matte' ? 0xc8c0b4 : 0xffffff,
          baseColorTexture: tex,
          roughness: 0.9,
          metallic: 0,
          alphaMode: 'blend',
          alpha: spec.alpha ?? 1,
          doubleSided: true,
        });
        enforceTranslucentDepthState(foliageMat, 'normal');
        this.propMaterials.set(matId, foliageMat);
      } else if (spec.translucent) {
        const propGlass = new Material3D({
          baseColor: isLigneClaire && matId === 'prop_glass' ? 0x8fd9ee : spec.color,
          roughness: 0.12,
          metallic: 0,
          alphaMode: 'blend',
          alpha: isLigneClaire && matId === 'prop_glass' ? LIGNE_CLAIRE_GLASS_ALPHA : (spec.alpha ?? 0.3),
          doubleSided: spec.doubleSided ?? true,
        });
        enforceTranslucentDepthState(propGlass, 'normal');
        this.propMaterials.set(matId, propGlass);
      } else {
        const isMetal = Boolean(spec.metallicAccent);
        const isGlazed =
          matId === 'prop_ceramic' ||
          matId === 'ceramic_white' ||
          matId === 'water_basin' ||
          matId === 'coffee_liquid';
        const isWood = matId === 'oak_top' || matId === 'oak_dark';
        this.propMaterials.set(
          matId,
          this.buildOpaqueSurfaceMaterial({
            baseColor: spec.color,
            texture: tex,
            metallic: isMetal ? 0.44 : 0,
            roughness: isMetal ? 0.34 : isGlazed ? 0.26 : isWood ? 0.58 : 0.86,
            specularSize: spec.specularSize ?? (isMetal ? 0.06 : 0),
            rimIntensity: spec.rimIntensity ?? (isMetal ? 0.09 : 0.04),
          })
        );
      }
    }

    // Atmosphere & Architectural Polish Decal Textures
    const radialGlowTex = bakeRadialGlowTexture(128);
    const roomBounceTex = bakeRoomBounceTexture(128);
    const contactShadowTex = bakeContactShadowTexture(64);
    const baseboardAoTex = bakeBaseboardAoTexture();
    const sunbeamMullionTex = bakeSunbeamMullionTexture(128);
    const closedSignTex = bakeClosedSignTexture();

    this.decalTextures.set('radial_glow', radialGlowTex);
    this.decalTextures.set('room_bounce', roomBounceTex);
    this.decalTextures.set('contact_shadow', contactShadowTex);
    this.decalTextures.set('baseboard_ao', baseboardAoTex);
    this.decalTextures.set('sunbeam_mullion', sunbeamMullionTex);
    this.decalTextures.set('closed_sign', closedSignTex);

    // Special / Lighting / Decal Materials (ink color & soft-seam rule driven by active style preset)
    const resolvedInkColor = effectiveStyle.inkHex;
    this.specialMaterials.set(
      'ink_line',
      new FlatMaterial({
        baseColor: resolvedInkColor,
        alphaMode: 'opaque',
      })
    );

    const inkSoftSeamMat = new FlatMaterial({
      baseColor: resolvedInkColor,
      alphaMode: 'blend',
      alpha: effectiveStyle.innerSeamOpacity,
    });
    enforceTranslucentDepthState(inkSoftSeamMat, 'normal');
    this.specialMaterials.set('ink_soft_seam', inkSoftSeamMat);

    const inkHairlineMat = new FlatMaterial({
      baseColor: resolvedInkColor,
      alphaMode: 'blend',
      alpha: Math.min(0.16, effectiveStyle.innerSeamOpacity * 0.5),
    });
    enforceTranslucentDepthState(inkHairlineMat, 'normal');
    this.specialMaterials.set('ink_hairline', inkHairlineMat);

    const windowGlassTex = this.slotTextures.get('tinted_glass');
    const windowGlassMat = new Material3D({
      baseColor: isLigneClaire ? 0xffffff : 0xbfe2df,
      ...(isLigneClaire && windowGlassTex ? { baseColorTexture: windowGlassTex } : {}),
      roughness: isLigneClaire ? 0.12 : 0.2,
      metallic: 0,
      alphaMode: 'blend',
      alpha: isLigneClaire ? LIGNE_CLAIRE_GLASS_ALPHA : 0.28,
      doubleSided: true,
      emissive: { color: 0xffcf70, strength: 0 },
    });
    enforceTranslucentDepthState(windowGlassMat, 'normal');
    this.specialMaterials.set('window_glass', windowGlassMat);

    this.specialMaterials.set(
      'sconce_brass',
      this.buildOpaqueSurfaceMaterial({
        baseColor: 0xc2924c,
        metallic: 0.48,
        roughness: 0.32,
        specularSize: 0.08,
        rimIntensity: 0.06,
      })
    );

    this.specialMaterials.set(
      'sconce_bulb',
      new Material3D({
        baseColor: 0xd0c4b0,
        roughness: 0.35,
        metallic: 0,
        alphaMode: 'opaque',
        emissive: { color: 0xffd97d, strength: 0 },
      })
    );

    this.specialMaterials.set(
      'closing_sign',
      new FlatMaterial({
        baseColor: 0xffffff,
        baseColorTexture: closedSignTex,
        alphaMode: 'opaque',
        doubleSided: true,
      })
    );

    const baseboardAoMat = new FlatMaterial({
      baseColor: 0xffffff,
      baseColorTexture: baseboardAoTex,
      alphaMode: 'blend',
      alpha: 0.92,
      doubleSided: true,
    });
    enforceTranslucentDepthState(baseboardAoMat, 'normal');
    this.specialMaterials.set('baseboard_ao', baseboardAoMat);

    const sconceGlowMat = new FlatMaterial({
      baseColor: 0xffd97d,
      baseColorTexture: radialGlowTex,
      alphaMode: 'blend',
      alpha: 0,
      doubleSided: true,
    });
    enforceTranslucentDepthState(sconceGlowMat, 'add');
    this.specialMaterials.set('sconce_glow', sconceGlowMat);

    const sconceHaloMat = new FlatMaterial({
      baseColor: 0xffe49c,
      baseColorTexture: radialGlowTex,
      alphaMode: 'blend',
      alpha: 0,
      doubleSided: true,
    });
    enforceTranslucentDepthState(sconceHaloMat, 'add');
    this.specialMaterials.set('sconce_halo', sconceHaloMat);

    const roomBounceMat = new FlatMaterial({
      baseColor: 0xffb85c,
      baseColorTexture: roomBounceTex,
      alphaMode: 'blend',
      alpha: 0,
      doubleSided: true,
    });
    enforceTranslucentDepthState(roomBounceMat, 'add');
    this.specialMaterials.set('room_bounce', roomBounceMat);

    const stationPoolMat = new FlatMaterial({
      baseColor: 0xffb85c,
      baseColorTexture: radialGlowTex,
      alphaMode: 'blend',
      alpha: 0,
      doubleSided: true,
    });
    enforceTranslucentDepthState(stationPoolMat, 'add');
    this.specialMaterials.set('station_pool', stationPoolMat);

    const sunbeamMat = new FlatMaterial({
      baseColor: 0xfff7e4,
      baseColorTexture: sunbeamMullionTex,
      alphaMode: 'blend',
      alpha: 0.18,
      doubleSided: true,
    });
    enforceTranslucentDepthState(sunbeamMat, 'add');
    this.specialMaterials.set('sunbeam', sunbeamMat);

    const contactShadowMat = new FlatMaterial({
      baseColor: 0xffffff,
      baseColorTexture: contactShadowTex,
      alphaMode: 'blend',
      alpha: 0.92,
      doubleSided: true,
    });
    enforceTranslucentDepthState(contactShadowMat, 'normal');
    this.specialMaterials.set('contact_shadow', contactShadowMat);
  }

  /**
   * Look up any architectural, prop, or atmosphere material by ID.
   * Lazily initializes the registry on first access.
   */
  getMaterial<T extends BaseMaterial3D = BaseMaterial3D>(materialId: RegistryMaterialId): T {
    this.ensureBuilt();
    const mat =
      this.archMaterials.get(materialId as MaterialSlotId) ??
      this.propMaterials.get(materialId as PropMaterialId) ??
      this.specialMaterials.get(materialId as SpecialMaterialId);
    if (!mat) {
      throw new Error(`MaterialRegistry: unknown materialId "${String(materialId)}"`);
    }
    return mat as T;
  }

  /**
   * Look up a material with optional per-slot procedural overrides (`brushGrain`,
   * `seamContrast`, `roughness`) and/or blueprint hover/selection highlighting.
   * Returns the shared base material when no variant options are active; otherwise
   * builds and caches an isolated material instance disposed alongside the registry.
   */
  getVariantMaterial(
    materialId: RegistryMaterialId,
    options?: MaterialVariantOptions
  ): BaseMaterial3D {
    this.ensureBuilt();
    const hasGrain = options?.brushGrain !== undefined;
    const hasSeam = options?.seamContrast !== undefined;
    const hasRough = options?.roughness !== undefined;
    const hi = Boolean(options?.highlighted);
    if (!hasGrain && !hasSeam && !hasRough && !hi) {
      return this.getMaterial(materialId);
    }

    const qGrain = hasGrain ? Math.round(options!.brushGrain! * 100) : 'd';
    const qSeam = hasSeam ? Math.round(options!.seamContrast! * 100) : 'd';
    const qRough = hasRough ? Math.round(options!.roughness! * 100) : 'd';
    const cacheKey = `${materialId}|${this.config.shaderMode}|g:${qGrain}|s:${qSeam}|r:${qRough}|h:${hi ? 1 : 0}`;
    const cached = this.variantMaterials.get(cacheKey);
    if (cached) return cached;

    const customConfig: TexturePackConfig = {
      ...this.config,
      ...(hasGrain ? { grainIntensity: options!.brushGrain! } : {}),
      ...(hasSeam ? { seamOpacityScale: options!.seamContrast! } : {}),
    };

    let mat: BaseMaterial3D;

    if (this.archMaterials.has(materialId as MaterialSlotId)) {
      const slotId = materialId as MaterialSlotId;
      let tex = this.slotTextures.get(slotId);
      if (hasGrain || hasSeam) {
        const canvas = paintMaterialSlotCanvas(slotId, customConfig);
        tex = createCanvasTexture(canvas, true);
        this.variantTextures.push(tex);
      }
      if (slotId === 'tinted_glass') {
        const isLc = this.config.shaderMode === 'ligne_claire';
        const glassMat = new Material3D({
          baseColor: hi ? 0xf5d6bc : this.config.shaderMode === 'clay_matte' ? 0xd0d8d4 : 0xffffff,
          ...(this.config.shaderMode === 'clay_matte' ? {} : { baseColorTexture: tex }),
          roughness: hasRough ? options!.roughness! : isLc ? 0.12 : 0.14,
          metallic: 0,
          alphaMode: 'blend',
          alpha: hi ? 0.54 : isLc ? LIGNE_CLAIRE_GLASS_ALPHA : 0.28,
          doubleSided: true,
          ...(hi ? { emissive: { color: 0xe8925c, strength: 0.42 } } : {}),
        });
        enforceTranslucentDepthState(glassMat, 'normal');
        mat = glassMat;
      } else {
        const isIron = slotId === 'sage_metal';
        const isTimber = slotId === 'umber_timber' || slotId === 'oak_floorboards';
        const isTile = slotId === 'cream_checker_tile';
        const defaultRough = isIron ? 0.44 : isTile ? 0.42 : isTimber ? 0.62 : 0.88;
        mat = this.buildOpaqueSurfaceMaterial({
          baseColor: 0xffffff,
          texture: tex,
          metallic: isIron ? 0.30 : 0,
          roughness: hasRough ? options!.roughness! : defaultRough,
          specularSize: isIron ? 0.06 : isTimber || isTile ? 0.03 : 0,
          rimIntensity: isIron ? 0.09 : 0.04,
          highlighted: hi,
        });
      }
    } else if (this.propMaterials.has(materialId as PropMaterialId)) {
      const propId = materialId as PropMaterialId;
      const spec = PROP_MATERIAL_SPECS[propId];
      let tex = this.propTextures.get(propId);
      if ((hasGrain || hasSeam) && spec.proceduralTexture) {
        const canvas = paintPropMaterialCanvas(propId, customConfig);
        tex = createCanvasTexture(canvas, spec.repeatWrap ?? true);
        this.variantTextures.push(tex);
      }
      if (spec.alphaCard) {
        const foliageMat = new Material3D({
          baseColor: hi ? 0xffdcc4 : this.config.shaderMode === 'clay_matte' ? 0xc8c0b4 : 0xffffff,
          baseColorTexture: tex,
          roughness: hasRough ? options!.roughness! : 0.9,
          metallic: 0,
          alphaMode: 'blend',
          alpha: spec.alpha ?? 1,
          doubleSided: true,
          ...(hi ? { emissive: { color: 0xe8925c, strength: 0.28 } } : {}),
        });
        enforceTranslucentDepthState(foliageMat, 'normal');
        mat = foliageMat;
      } else if (spec.translucent) {
        const isLc = this.config.shaderMode === 'ligne_claire';
        const propGlass = new Material3D({
          baseColor: hi ? 0xf5d6bc : isLc && propId === 'prop_glass' ? 0x8fd9ee : spec.color,
          roughness: hasRough ? options!.roughness! : 0.12,
          metallic: 0,
          alphaMode: 'blend',
          alpha: hi
            ? Math.min(0.62, (spec.alpha ?? 0.3) + 0.22)
            : isLc && propId === 'prop_glass'
              ? LIGNE_CLAIRE_GLASS_ALPHA
              : (spec.alpha ?? 0.3),
          doubleSided: spec.doubleSided ?? true,
          ...(hi ? { emissive: { color: 0xe8925c, strength: 0.42 } } : {}),
        });
        enforceTranslucentDepthState(propGlass, 'normal');
        mat = propGlass;
      } else {
        const isMetal = Boolean(spec.metallicAccent);
        const isGlazed =
          propId === 'prop_ceramic' ||
          propId === 'ceramic_white' ||
          propId === 'water_basin' ||
          propId === 'coffee_liquid';
        const isWood = propId === 'oak_top' || propId === 'oak_dark';
        const defaultRough = isMetal ? 0.34 : isGlazed ? 0.26 : isWood ? 0.58 : 0.86;
        mat = this.buildOpaqueSurfaceMaterial({
          baseColor: spec.color,
          texture: tex,
          metallic: isMetal ? 0.44 : 0,
          roughness: hasRough ? options!.roughness! : defaultRough,
          specularSize: spec.specularSize ?? (isMetal ? 0.06 : 0),
          rimIntensity: spec.rimIntensity ?? (isMetal ? 0.09 : 0.04),
          highlighted: hi,
        });
      }
    } else if (materialId === 'window_glass') {
      const isLc = this.config.shaderMode === 'ligne_claire';
      const windowGlassTex = this.slotTextures.get('tinted_glass');
      const windowGlassMat = new Material3D({
        baseColor: hi ? 0xf5d6bc : isLc ? 0xffffff : 0xbfe2df,
        ...(isLc && windowGlassTex ? { baseColorTexture: windowGlassTex } : {}),
        roughness: hasRough ? options!.roughness! : isLc ? 0.12 : 0.2,
        metallic: 0,
        alphaMode: 'blend',
        alpha: hi ? 0.54 : isLc ? LIGNE_CLAIRE_GLASS_ALPHA : 0.28,
        doubleSided: true,
        emissive: hi ? { color: 0xe8925c, strength: 0.44 } : { color: 0xffcf70, strength: 0 },
      });
      enforceTranslucentDepthState(windowGlassMat, 'normal');
      mat = windowGlassMat;
    } else if (materialId === 'sconce_brass') {
      mat = this.buildOpaqueSurfaceMaterial({
        baseColor: 0xc2924c,
        metallic: 0.48,
        roughness: hasRough ? options!.roughness! : 0.32,
        specularSize: 0.08,
        rimIntensity: 0.06,
        highlighted: hi,
      });
    } else {
      return this.getMaterial(materialId);
    }

    this.variantMaterials.set(cacheKey, mat);
    return mat;
  }

  /**
   * Builds and caches a `@pixi/3d` material directly from a unified Registry
   * `SwatchDefinition` (Packs 01–15), baking its live procedural Canvas2D texture
   * with optional per-slot overrides, Blueprint highlight accent, and automatic
   * Zero Micro-Noise flattening strictly when `ligne_claire` mode is active.
   */
  getSwatchMaterial(
    swatch: SwatchDefinition,
    options?: MaterialVariantOptions
  ): BaseMaterial3D {
    this.ensureBuilt();
    const hi = Boolean(options?.highlighted);
    const isLc = this.config.shaderMode === 'ligne_claire';
    const rawMerged: SwatchDefinition = {
      ...swatch,
      roughness: options?.roughness ?? swatch.roughness,
      proceduralParams: {
        ...swatch.proceduralParams,
        ...(options?.brushGrain !== undefined ? { brushGrain: options.brushGrain } : {}),
        ...(options?.seamContrast !== undefined ? { seamContrast: options.seamContrast } : {}),
      },
    };
    const merged = applyLigneClaireSwatchAbstraction(rawMerged, isLc);
    const p = merged.proceduralParams;
    const flatness = p.flatness ?? (merged.shadingModel === 'flat_2d' ? 1.0 : 0);
    const paperTex = p.paperTexture ?? 0;
    const cacheKey = [
      'sw',
      merged.id,
      merged.baseColor,
      merged.shadingModel,
      this.config.shaderMode,
      Math.round(merged.roughness * 100),
      Math.round(merged.metalness * 100),
      Math.round(p.brushGrain * 100),
      Math.round(p.seamContrast * 100),
      Math.round(p.stippleDensity * 100),
      Math.round(p.inkWeight * 100),
      Math.round((p.patina ?? 0) * 100),
      Math.round(flatness * 100),
      Math.round(paperTex * 100),
      hi ? 1 : 0,
    ].join('|');

    const cached = this.variantMaterials.get(cacheKey);
    if (cached) return cached;

    const painted = paintSwatchDefinitionCanvas(merged, 256, { ligneClaire: isLc });
    const tex = painted ? createCanvasTexture(painted, true) : Texture.WHITE;
    if (tex !== Texture.WHITE) {
      this.variantTextures.push(tex);
    }

    const isGlass =
      merged.category === 'ceramic_glass' &&
      (merged.id.startsWith('glass.') || merged.tags.includes('glass'));

    let mat: BaseMaterial3D;
    if (isLc && isGlass) {
      const glassMat = new Material3D({
        baseColor: hi ? 0xf5d6bc : 0xffffff,
        baseColorTexture: tex,
        roughness: 0.12,
        metallic: 0,
        alphaMode: 'blend',
        alpha: hi ? 0.56 : LIGNE_CLAIRE_GLASS_ALPHA,
        doubleSided: true,
        ...(hi ? { emissive: { color: 0xe8925c, strength: 0.24 } } : {}),
      });
      enforceTranslucentDepthState(glassMat, 'normal');
      mat = glassMat;
    } else if (isLc) {
      mat = this.buildOpaqueSurfaceMaterial({
        baseColor: 0xffffff,
        texture: tex,
        metallic: 0,
        roughness: merged.roughness,
        specularSize: 0,
        rimIntensity: 0,
        highlighted: hi,
      });
    } else if (merged.shadingModel === 'flat_2d' && this.config.shaderMode !== 'clay_matte') {
      if (flatness >= 0.72) {
        // Pure flat 2D illustrated storybook surface (unlit, zero PBR glare)
        const flatMat = new FlatMaterial({
          baseColor: hi ? 0xffdfc4 : 0xffffff,
          baseColorTexture: tex,
          ...(isGlass ? { alphaMode: 'blend', alpha: hi ? 0.85 : 0.72, doubleSided: true } : { alphaMode: 'opaque' }),
        });
        if (isGlass) {
          enforceTranslucentDepthState(flatMat, 'normal');
        }
        mat = flatMat;
      } else {
        // Partial flatness: soft matte illustrated volume without PBR specular highlights
        const matteMat = new Material3D({
          baseColor: hi ? 0xffe2ca : 0xffffff,
          baseColorTexture: tex,
          metallic: 0,
          roughness: 0.96,
          ...(isGlass
            ? { alphaMode: 'blend', alpha: hi ? 0.78 : 0.64, doubleSided: true }
            : { alphaMode: 'opaque' }),
          ...(hi ? { emissive: { color: 0xe8925c, strength: 0.14 } } : {}),
        });
        if (isGlass) {
          enforceTranslucentDepthState(matteMat, 'normal');
        }
        mat = matteMat;
      }
    } else if (isGlass) {
      const glassMat = new Material3D({
        baseColor: hi ? 0xf5d6bc : this.config.shaderMode === 'clay_matte' ? 0xd0d8d4 : 0xffffff,
        ...(this.config.shaderMode === 'clay_matte' ? {} : { baseColorTexture: tex }),
        roughness: Math.max(0.08, Math.min(0.95, merged.roughness)),
        metallic: merged.metalness,
        alphaMode: 'blend',
        alpha: hi ? 0.62 : 0.42,
        doubleSided: true,
        ...(hi ? { emissive: { color: 0xe8925c, strength: 0.18 } } : {}),
      });
      enforceTranslucentDepthState(glassMat, 'normal');
      mat = glassMat;
    } else {
      const isMetal = merged.category === 'metals' || merged.metalness > 0.25;
      mat = this.buildOpaqueSurfaceMaterial({
        baseColor: 0xffffff,
        texture: tex,
        metallic: Math.max(0, Math.min(0.92, merged.metalness)),
        roughness: Math.max(0.08, Math.min(0.98, merged.roughness)),
        specularSize: isMetal ? 0.08 : merged.roughness < 0.35 ? 0.05 : 0.015,
        rimIntensity: isMetal ? 0.09 : 0.04,
        highlighted: hi,
      });
    }

    this.variantMaterials.set(cacheKey, mat);
    return mat;
  }

  getSlotTexture(slotId: MaterialSlotId): Texture {
    this.ensureBuilt();
    return this.slotTextures.get(slotId) ?? Texture.WHITE;
  }

  getPropTexture(matId: PropMaterialId): Texture {
    this.ensureBuilt();
    return this.propTextures.get(matId) ?? Texture.WHITE;
  }

  getDecalTexture(decalId: DecalTextureId): Texture {
    this.ensureBuilt();
    return this.decalTextures.get(decalId) ?? Texture.WHITE;
  }

  getArchMaterials(): ReadonlyMap<MaterialSlotId, BaseMaterial3D> {
    this.ensureBuilt();
    return this.archMaterials;
  }

  getPropMaterials(): ReadonlyMap<PropMaterialId, BaseMaterial3D> {
    this.ensureBuilt();
    return this.propMaterials;
  }

  private rebuildCount = 0;

  getRebuildCount(): number {
    return this.rebuildCount;
  }

  /**
   * Re-bake all architectural and Pack 05A prop texture swatches in-place with updated pack config
   * without invalidating mesh geometry or replacing material references.
   * Properly disposes previous GPU textures and updates toon cel-band settings.
   */
  rebuildTexturePack(config?: TexturePackConfig): void {
    const nextConfig = resolveTexturePackConfig(config);
    const shaderChanged =
      this.initialized && !this.disposed && nextConfig.shaderMode !== this.config.shaderMode;
    if (shaderChanged) {
      this.dispose();
    }
    this.config = nextConfig;
    this.ensureBuilt();
    if (shaderChanged) {
      this.rebuildCount += 1;
      return;
    }
    this.clearVariants();

    const freshTextures = bakeMaterialSlotTextures(this.config);
    for (const slotId of ALL_MATERIAL_SLOTS) {
      const oldTex = this.slotTextures.get(slotId);
      const nextTex = freshTextures.get(slotId) ?? Texture.WHITE;
      const mat = this.archMaterials.get(slotId);
      if (mat && 'baseColorTexture' in mat) {
        (mat as unknown as { baseColorTexture?: Texture }).baseColorTexture = nextTex;
      }
      if (slotId === 'tinted_glass') {
        const windowGlass = this.specialMaterials.get('window_glass');
        if (windowGlass && 'baseColorTexture' in windowGlass) {
          const wg = windowGlass as unknown as { baseColorTexture?: Texture };
          if (wg.baseColorTexture === oldTex || this.config.shaderMode === 'ligne_claire') {
            wg.baseColorTexture = nextTex;
          }
        }
      }
      if (mat instanceof ToonMaterial) {
        mat.data.bands = this.config.toonBands;
      }
      if (oldTex && oldTex !== Texture.WHITE && oldTex !== nextTex) {
        try {
          oldTex.destroy(true);
        } catch {
          // Non-fatal GPU texture teardown
        }
      }
      this.slotTextures.set(slotId, nextTex);
    }

    const freshPropTextures = bakePropSwatchTextures(this.config);
    for (const matId of ALL_PROP_MATERIAL_IDS) {
      const mat = this.propMaterials.get(matId);
      if (mat instanceof ToonMaterial) {
        mat.data.bands = this.config.toonBands;
      }
      if (!PROP_MATERIAL_SPECS[matId].proceduralTexture) continue;
      const oldTex = this.propTextures.get(matId);
      const nextTex = freshPropTextures.get(matId) ?? Texture.WHITE;
      if (mat && 'baseColorTexture' in mat) {
        (mat as unknown as { baseColorTexture?: Texture }).baseColorTexture = nextTex;
      }
      if (oldTex && oldTex !== Texture.WHITE && oldTex !== nextTex) {
        try {
          oldTex.destroy(true);
        } catch {
          // Non-fatal GPU texture teardown
        }
      }
      this.propTextures.set(matId, nextTex);
    }
    this.rebuildCount += 1;
  }

  /** Dispose all GPU materials and procedural textures owned by this registry */
  dispose(): void {
    this.clearVariants();

    for (const mat of this.archMaterials.values()) {
      try {
        mat.destroy?.();
      } catch {
        // Non-fatal
      }
    }
    this.archMaterials.clear();

    for (const mat of this.propMaterials.values()) {
      try {
        mat.destroy?.();
      } catch {
        // Non-fatal
      }
    }
    this.propMaterials.clear();

    for (const mat of this.specialMaterials.values()) {
      try {
        mat.destroy?.();
      } catch {
        // Non-fatal
      }
    }
    this.specialMaterials.clear();

    for (const tex of this.slotTextures.values()) {
      if (tex !== Texture.WHITE) {
        try {
          tex.destroy(true);
        } catch {
          // Non-fatal
        }
      }
    }
    this.slotTextures.clear();

    for (const tex of this.propTextures.values()) {
      if (tex !== Texture.WHITE) {
        try {
          tex.destroy(true);
        } catch {
          // Non-fatal
        }
      }
    }
    this.propTextures.clear();

    for (const tex of this.decalTextures.values()) {
      if (tex !== Texture.WHITE) {
        try {
          tex.destroy(true);
        } catch {
          // Non-fatal
        }
      }
    }
    this.decalTextures.clear();

    this.initialized = false;
    this.disposed = true;
  }
}

// Module-level shared default registry instance for convenient `getMaterial` / `rebuildTexturePack` calls
let defaultRegistry: MaterialRegistry | null = null;

export function getDefaultMaterialRegistry(): MaterialRegistry {
  if (!defaultRegistry) {
    defaultRegistry = new MaterialRegistry();
  }
  return defaultRegistry;
}

export function getMaterial<T extends BaseMaterial3D = BaseMaterial3D>(
  materialId: RegistryMaterialId
): T {
  return getDefaultMaterialRegistry().getMaterial<T>(materialId);
}

export function rebuildTexturePack(config?: TexturePackConfig): void {
  getDefaultMaterialRegistry().rebuildTexturePack(config);
}
