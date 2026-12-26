import { clamp } from './capsuleEngine';
import type { Direction4 } from './types';

export type StageRenderMode = '2D' | '3D';

export interface RendererCapabilityProfile {
  isSoftwareGl: boolean;
  maxResolution: number;
  enableShadows: boolean;
  shadowQuality: 'low' | 'medium';
  antialias: boolean;
}

/**
 * Maps a 3D OrbitCamera azimuth angle (in radians around +Y) to the matching
 * Style 4 isometric 4-way facing quadrant so the cylindrical Sprite3D puppet
 * naturally shows its front-right, front-left, rear-left, and rear-right sides
 * as the user orbits 360° around the café turntable.
 *
 * OrbitCamera convention: azimuth = 0 sits on +Z looking toward origin.
 * - [0, +π/2)       -> 'SE' (front-right 3/4 view)
 * - [-π/2, 0)       -> 'SW' (front-left 3/4 view)
 * - [-π, -π/2)      -> 'NW' (rear-left 3/4 view)
 * - [+π/2, +π]      -> 'NE' (rear-right 3/4 view)
 */
export function resolveDirectionFromAzimuth(azimuthRad: number): Direction4 {
  // Normalize into [-π, π)
  let a = ((azimuthRad + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (a >= Math.PI) a -= Math.PI * 2;

  if (a >= 0 && a < Math.PI * 0.5) return 'SE';
  if (a >= -Math.PI * 0.5 && a < 0) return 'SW';
  if (a < -Math.PI * 0.5) return 'NW';
  return 'NE';
}

/** Computes a balanced 3D Sprite3D world-unit height from the rig's capsuleHeight */
export function computeDioramaSpriteHeight(capsuleHeight: number): number {
  const h = clamp(capsuleHeight, 1.0, 1.6);
  return +(1.95 * (h / 1.3)).toFixed(3);
}

/**
 * Detects CPU/software WebGL (SwiftShader, llvmpipe, Microsoft Basic Render)
 * so headless browsers and low-power environments automatically use crisp
 * 1x resolution and skip expensive shadow passes.
 */
export function detectRendererCapabilities(): RendererCapabilityProfile {
  if (typeof document === 'undefined') {
    return {
      isSoftwareGl: false,
      maxResolution: 2,
      enableShadows: true,
      shadowQuality: 'medium',
      antialias: true,
    };
  }

  let isSoftwareGl = false;
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      (testCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (testCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
        : String(gl.getParameter(gl.RENDERER) ?? '');
      if (/swiftshader|llvmpipe|software|angle.*swiftshader|mesa offscreen|basic render/i.test(rendererName)) {
        isSoftwareGl = true;
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    isSoftwareGl = true;
  }

  return isSoftwareGl
    ? {
        isSoftwareGl: true,
        maxResolution: 1,
        enableShadows: false,
        shadowQuality: 'low',
        antialias: false,
      }
    : {
        isSoftwareGl: false,
        maxResolution: 3,
        enableShadows: true,
        shadowQuality: 'medium',
        antialias: true,
      };
}
