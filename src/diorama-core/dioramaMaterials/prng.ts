/**
 * Hearth & Roast — Procedural Texture Pack PRNG, Canvas Factory & Config Types
 */

import { CanvasSource, Texture } from 'pixi.js';

export type TexturePackId =
  | 'plaster_terracotta'
  | 'timber_oak'
  | 'stone_tiles'
  | 'iron_glass'
  | 'felted_props';

export type DioramaShaderMode =
  | 'ligne_claire'
  | 'storybook_toon'
  | 'studio_pbr'
  | 'gouache_phong'
  | 'clay_matte';

export interface TexturePackConfig {
  /** Base square resolution for tileable architectural swatches (default 256) */
  tileSize?: number;
  /** Optional PRNG seed salt to regenerate subtle handcrafted brush variation */
  seedOffset?: number;
  /** Multiplier for grout/mortar/plank seam opacity (default 1.0) */
  seamOpacityScale?: number;
  /** Multiplier for painterly brush mottling / wood grain detail (default 1.0) */
  grainIntensity?: number;
  /** Global ToonMaterial cel-shading band count (default 3) */
  toonBands?: number;
  /** Unified shader pipeline mode for Rooms & Props look-dev testing */
  shaderMode?: DioramaShaderMode;
  /** Surface roughness multiplier for PBR & Phong modes (default 1.0) */
  roughnessScale?: number;
  /** Rim highlight intensity multiplier (default 1.0) */
  rimScale?: number;
}

export interface ResolvedTexturePackConfig {
  tileSize: number;
  seedOffset: number;
  seamOpacityScale: number;
  grainIntensity: number;
  toonBands: number;
  shaderMode: DioramaShaderMode;
  roughnessScale: number;
  rimScale: number;
}

export const DEFAULT_TEXTURE_PACK_CONFIG: ResolvedTexturePackConfig = {
  tileSize: 256,
  seedOffset: 0,
  seamOpacityScale: 1.0,
  grainIntensity: 1.0,
  toonBands: 3,
  shaderMode: 'ligne_claire',
  roughnessScale: 1.0,
  rimScale: 1.0,
};

export function resolveTexturePackConfig(
  config?: TexturePackConfig
): ResolvedTexturePackConfig {
  const validModes: readonly DioramaShaderMode[] = [
    'ligne_claire',
    'storybook_toon',
    'studio_pbr',
    'gouache_phong',
    'clay_matte',
  ];
  const shaderMode: DioramaShaderMode =
    config?.shaderMode && validModes.includes(config.shaderMode)
      ? config.shaderMode
      : DEFAULT_TEXTURE_PACK_CONFIG.shaderMode;
  return {
    tileSize: Math.max(64, Math.min(512, Math.round(config?.tileSize ?? DEFAULT_TEXTURE_PACK_CONFIG.tileSize))),
    seedOffset: Math.round(config?.seedOffset ?? DEFAULT_TEXTURE_PACK_CONFIG.seedOffset),
    seamOpacityScale: Math.max(0.0, Math.min(1.6, config?.seamOpacityScale ?? DEFAULT_TEXTURE_PACK_CONFIG.seamOpacityScale)),
    grainIntensity: Math.max(0.2, Math.min(1.8, config?.grainIntensity ?? DEFAULT_TEXTURE_PACK_CONFIG.grainIntensity)),
    toonBands: Math.max(2, Math.min(5, Math.round(config?.toonBands ?? DEFAULT_TEXTURE_PACK_CONFIG.toonBands))),
    shaderMode,
    roughnessScale: Math.max(0.25, Math.min(1.8, config?.roughnessScale ?? DEFAULT_TEXTURE_PACK_CONFIG.roughnessScale)),
    rimScale: Math.max(0.0, Math.min(2.5, config?.rimScale ?? DEFAULT_TEXTURE_PACK_CONFIG.rimScale)),
  };
}

/** Deterministic PRNG for organic storybook grain, mottling, and foliage */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromSlotId(slotId: string, seedOffset = 0): number {
  return (
    slotId.split('').reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 17), 913) +
    seedOffset * 7919
  );
}

/** Creates an HTMLCanvasElement or returns null in headless Node test environments */
export function createSurfaceCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Wraps a painted Canvas 2D surface in a PixiJS v8 GPU Texture */
export function createCanvasTexture(canvas: HTMLCanvasElement | null, repeat: boolean): Texture {
  if (!canvas) {
    return Texture.WHITE;
  }
  const source = new CanvasSource({
    resource: canvas,
    antialias: true,
    autoGenerateMipmaps: true,
    addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    scaleMode: 'linear',
  });
  return new Texture({ source });
}
