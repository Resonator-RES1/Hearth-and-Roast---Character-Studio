/**
 * Hearth & Roast — Pure Main-Game Runtime ZIP & Adapter Code Generator
 *
 * Node- and browser-compatible (zero Vite ?raw imports) so ZIP integrity and
 * generated adapter templates are fully verifiable in automated unit tests.
 */

import { CAST_PRESETS, RIG_VERSION } from '../../puppetEngine/constants';
import { collectWardrobePaintedSnapshots } from '../../puppetEngine/paintedAssets';
import type { CapsuleRigPreset } from '../../puppetEngine/types';
import {
  buildStoreZip,
  computeCrc32,
  type ExportModuleRecord,
  type RecentRevisionHint,
  type ZipEntryInput,
} from '../../shell';

export { buildStoreZip, computeCrc32, type ZipEntryInput };

export function buildStyle4AdapterSource(): string {
  return `/**
 * Hearth & Roast — PixiJS v8 Style 4 Felted Wool Capsule Adapter
 *
 * Drop-in implementation of PixiPuppetRigAdapter for src/puppets/style4-capsule-runtime/.
 * Bridges SimActor + CameraViewport + BufferBCardstockSpec into the deterministic
 * Style 4 kinematics & Canvas2D felt renderer via per-actor CanvasSource textures.
 */

import { Container, Sprite, Texture } from 'pixi.js';
import {
  applyCapsuleSpringImpulse,
  clamp,
  createCapsuleSprings,
  evaluateCapsuleRig,
  stepCapsuleSprings,
} from './capsuleEngine';
import { CAST_PRESETS } from './constants';
import {
  ensureStickerBuffer,
  renderCapsulePuppetToContext,
  type StickerScratchBuffer,
} from './capsuleRenderer';
import type {
  AnimPresetId,
  CapsuleRigPreset,
  CapsuleSpringRigState,
  Direction4,
  PropStyleId,
} from './types';

/** Structural mirror of main game's SimActor so this folder compiles cleanly anywhere */
export interface HostSimActor {
  id: string;
  role: 'barista' | 'patron';
  staffProfile?: 'front' | 'support' | 'flex' | string;
  archetype?: 'commuter' | 'reader' | 'social_pair' | 'night_regular' | string;
  worldX: number;
  worldY: number;
  path?: Array<{ x: number; y: number }>;
  carrying?: 'none' | 'coffee' | 'pastry' | 'cold_brew' | 'tea' | 'beans' | 'dirty_mugs' | string;
  statusText?: string;
  stamina?: number;
  patronState?: string;
  task?: {
    phase?: 'moving' | 'executing' | string;
    affordanceId?: string;
    targetTile?: { x: number; y: number };
  } | null;
}

export interface HostCameraViewport {
  zoom: number;
  yaw?: number;
}

export interface HostCardstockSpec {
  outlineColor?: string;
  outlinePx?: number;
  useStickerOutline?: boolean;
}

export interface HostPixiPuppetRigAdapter {
  createActorRig(actor: HostSimActor): Container;
  syncActorRig(
    rig: Container,
    actor: HostSimActor,
    vp: HostCameraViewport,
    dtSec: number,
    cardstock?: HostCardstockSpec
  ): void;
  destroyActorRig(rig: Container): void;
}

export interface Style4AdapterOptions {
  /** Base scale multiplier at vp.zoom = 1.0 (0.42 fits 64x32 iso tiles cleanly) */
  baseScale?: number;
  /** Logical offscreen canvas width in px (covers tray + sway) */
  canvasWidth?: number;
  /** Logical offscreen canvas height in px (covers hat + hop + floor shadow) */
  canvasHeight?: number;
  /** Ground contact padding from bottom edge of offscreen canvas */
  bottomPad?: number;
  /** Max backing DPR for offscreen actor canvases (<= 2 keeps VRAM tiny) */
  maxDpr?: number;
  /** Optional world-to-camera UV projection function from your isoProjection.ts */
  worldToCameraUV?: (dx: number, dy: number, vp: HostCameraViewport) => { u: number; v: number };
  /** Optional custom preset registry overriding CAST_PRESETS by id */
  customPresets?: CapsuleRigPreset[];
  /** Optional explicit actor-id -> preset-id map */
  actorPresetOverrides?: Record<string, string>;
  /** Enable subtle white die-cut paper cutout edge (enabled by default) */
  useStickerFilter?: boolean;
}

interface ActorPuppetState {
  actorId: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: Texture;
  sprite: Sprite;
  springs: CapsuleSpringRigState;
  preset: CapsuleRigPreset;
  dir: Direction4;
  animState: AnimPresetId;
  /** Elapsed animation phase in seconds (matches capsuleEngine.ts sampleProceduralMotion) */
  phaseSec: number;
  lastWorldX: number;
  lastWorldY: number;
  lastHeadingDx: number;
  lastHeadingDy: number;
  dpr: number;
  initialized: boolean;
}

const DEFAULT_BASE_SCALE = 0.42;
const DEFAULT_CANVAS_W = 220;
const DEFAULT_CANVAS_H = 240;
const DEFAULT_BOTTOM_PAD = 28;

export function resolveActorPreset(
  actor: HostSimActor,
  presetMap: Map<string, CapsuleRigPreset>,
  actorPresetOverrides?: Record<string, string>
): CapsuleRigPreset {
  const overrideId = actorPresetOverrides?.[actor.id];
  if (overrideId && presetMap.has(overrideId)) {
    return presetMap.get(overrideId)!;
  }

  if (actor.role === 'barista') {
    if (actor.id === 'B1' || actor.staffProfile === 'front') {
      return presetMap.get('staff_clara') ?? CAST_PRESETS[0];
    }
    if (actor.id === 'B2' || actor.staffProfile === 'support') {
      return presetMap.get('staff_mateo') ?? CAST_PRESETS[1];
    }
    if (actor.id === 'B3' || actor.staffProfile === 'flex') {
      return presetMap.get('staff_jules') ?? CAST_PRESETS[2];
    }
    return presetMap.get('staff_clara') ?? CAST_PRESETS[0];
  }

  switch (actor.archetype) {
    case 'commuter':
      return presetMap.get('rush_dev') ?? CAST_PRESETS[14];
    case 'reader':
      return presetMap.get('evening_elena') ?? CAST_PRESETS[11];
    case 'social_pair':
      return presetMap.get('midday_hana') ?? CAST_PRESETS[9];
    case 'night_regular':
      return presetMap.get('night_mabel') ?? CAST_PRESETS[18];
    default:
      return presetMap.get('felted_mannequin') ?? CAST_PRESETS[CAST_PRESETS.length - 1];
  }
}

export function mapCarryToPropStyle(actor: HostSimActor): PropStyleId {
  const carry = actor.carrying ?? 'none';
  if (carry === 'none') return 'none';
  if (carry === 'coffee' || carry === 'cold_brew' || carry === 'tea') {
    return 'ceramic_latte_mug';
  }
  if (carry === 'pastry' || carry === 'beans') return 'paper_pastry_bag';
  if (carry === 'dirty_mugs') return 'wooden_serving_tray';
  return 'ceramic_latte_mug';
}

export function mapActorToAnimState(actor: HostSimActor, speed: number): AnimPresetId {
  const carrying = Boolean(actor.carrying && actor.carrying !== 'none');
  const phase = actor.task?.phase;
  const aff = (actor.task?.affordanceId ?? actor.statusText ?? '').toLowerCase();

  if (phase === 'moving' || speed > 0.12) {
    return carrying ? 'Carry Serve' : 'Walk Waddle';
  }

  if (phase === 'executing' || aff.length > 0) {
    if (aff.includes('sink') || aff.includes('wash') || aff.includes('clean') || aff.includes('dish')) {
      return 'Wash Sink';
    }
    if (aff.includes('seat') || aff.includes('sit') || aff.includes('sip') || aff.includes('table')) {
      return 'Sit & Sip';
    }
    if (aff.includes('break') || aff.includes('rest')) {
      return 'Break Rest';
    }
    if (carrying || aff.includes('serve') || aff.includes('brew') || aff.includes('pour') || aff.includes('espresso')) {
      return 'Carry Serve';
    }
  }

  if (actor.role === 'barista' && typeof actor.stamina === 'number' && actor.stamina < 25) {
    return 'Break Rest';
  }

  return carrying ? 'Carry Serve' : 'Idle';
}

function defaultWorldToCameraUV(dx: number, dy: number, vp: HostCameraViewport): { u: number; v: number } {
  const yaw = vp.yaw ?? 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    u: dx * c - dy * s,
    v: dx * s + dy * c,
  };
}

export function resolveScreenDirection(
  dx: number,
  dy: number,
  vp: HostCameraViewport,
  projectUV: (dx: number, dy: number, vp: HostCameraViewport) => { u: number; v: number }
): Direction4 {
  const { u, v } = projectUV(dx, dy, vp);
  const dsx = u - v;
  const dsy = u + v;
  if (dsx >= 0) {
    return dsy >= 0 ? 'SE' : 'NE';
  }
  return dsy >= 0 ? 'SW' : 'NW';
}

export function createStyle4CapsuleAdapter(
  options: Style4AdapterOptions = {}
): HostPixiPuppetRigAdapter {
  const baseScale = options.baseScale ?? DEFAULT_BASE_SCALE;
  const canvasW = options.canvasWidth ?? DEFAULT_CANVAS_W;
  const canvasH = options.canvasHeight ?? DEFAULT_CANVAS_H;
  const bottomPad = options.bottomPad ?? DEFAULT_BOTTOM_PAD;
  const maxDpr = options.maxDpr ?? 2;
  const projectUV = options.worldToCameraUV ?? defaultWorldToCameraUV;

  const presetMap = new Map<string, CapsuleRigPreset>();
  for (const p of CAST_PRESETS) presetMap.set(p.id, p);
  if (options.customPresets) {
    for (const p of options.customPresets) presetMap.set(p.id, p);
  }

  const rigStates = new WeakMap<Container, ActorPuppetState>();
  let sharedStickerBuffer: StickerScratchBuffer | null = null;

  return {
    createActorRig(actor: HostSimActor): Container {
      const dpr = clamp(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1, maxDpr);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(canvasW * dpr);
      canvas.height = Math.round(canvasH * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to acquire 2D context for Style 4 capsule puppet.');
      }

      const texture = Texture.from(canvas);
      const sprite = new Sprite(texture);
      // Anchor sprite directly on Root (0, 0) ground contact point between stub feet
      sprite.anchor.set(0.5, (canvasH - bottomPad) / canvasH);
      sprite.scale.set(1 / dpr);

      const container = new Container();
      container.label = \`style4-puppet-\${actor.id}\`;
      container.addChild(sprite);

      const preset = resolveActorPreset(actor, presetMap, options.actorPresetOverrides);
      rigStates.set(container, {
        actorId: actor.id,
        canvas,
        ctx,
        texture,
        sprite,
        springs: createCapsuleSprings(),
        preset,
        dir: 'SE',
        animState: 'Idle',
        phaseSec: 0,
        lastWorldX: actor.worldX,
        lastWorldY: actor.worldY,
        lastHeadingDx: 0.7,
        lastHeadingDy: 0.7,
        dpr,
        initialized: false,
      });

      return container;
    },

    syncActorRig(
      rig: Container,
      actor: HostSimActor,
      vp: HostCameraViewport,
      dtSec: number,
      cardstock?: HostCardstockSpec
    ): void {
      const state = rigStates.get(rig);
      if (!state) return;

      const dt = clamp(dtSec, 0.0005, 0.033);
      let dx = actor.worldX - state.lastWorldX;
      let dy = actor.worldY - state.lastWorldY;
      const dist = Math.hypot(dx, dy);

      // Guard against spawn / teleport jumps so springs & heading do not glitch
      if (!state.initialized || dist > 1.5) {
        dx = 0;
        dy = 0;
        state.initialized = true;
      }
      state.lastWorldX = actor.worldX;
      state.lastWorldY = actor.worldY;

      const speed = dist / dt;
      if (dist > 0.002) {
        state.lastHeadingDx = dx;
        state.lastHeadingDy = dy;
      } else if (actor.path && actor.path.length > 0) {
        const nextWp = actor.path[0];
        const wdx = nextWp.x - actor.worldX;
        const wdy = nextWp.y - actor.worldY;
        if (Math.hypot(wdx, wdy) > 0.02) {
          state.lastHeadingDx = wdx;
          state.lastHeadingDy = wdy;
        }
      } else if (actor.task?.targetTile) {
        const tdx = actor.task.targetTile.x - actor.worldX;
        const tdy = actor.task.targetTile.y - actor.worldY;
        if (Math.hypot(tdx, tdy) > 0.02) {
          state.lastHeadingDx = tdx;
          state.lastHeadingDy = tdy;
        }
      }

      const nextDir = resolveScreenDirection(state.lastHeadingDx, state.lastHeadingDy, vp, projectUV);
      if (nextDir !== state.dir) {
        state.dir = nextDir;
        applyCapsuleSpringImpulse(state.springs, 0.9, true);
      }

      const nextAnim = mapActorToAnimState(actor, speed);
      state.animState = nextAnim;

      // Advance phase in seconds matching capsuleEngine.ts frequencies;
      // scale moving walk phase by ground displacement to eliminate foot skating.
      if (nextAnim === 'Walk Waddle') {
        state.phaseSec += Math.max(dist * 0.65, dt * 0.35);
      } else if (nextAnim === 'Carry Serve' && speed > 0.12) {
        state.phaseSec += Math.max(dist * 0.6, dt * 0.35);
      } else {
        state.phaseSec += dt;
      }

      // Apply live held-prop override without mutating shared base preset
      const liveProp = mapCarryToPropStyle(actor);
      const effectivePreset: CapsuleRigPreset =
        liveProp === state.preset.wardrobe.mainPropStyle
          ? state.preset
          : {
              ...state.preset,
              wardrobe: {
                ...state.preset.wardrobe,
                mainPropStyle: liveProp,
              },
            };

      stepCapsuleSprings(
        state.springs,
        {
          hairTarget: Math.sin(state.phaseSec * Math.PI * 2.2) * effectivePreset.physics.hairBounce * 0.04,
          apronTarget: Math.sin(state.phaseSec * Math.PI * 2.2 - 0.5) * effectivePreset.physics.apronSway * 0.035,
          crownTarget: 0,
        },
        effectivePreset.physics,
        dt
      );

      const frame = evaluateCapsuleRig(effectivePreset, state.animState, state.phaseSec, {
        direction: state.dir,
        springs: state.springs,
      });

      const useSticker = cardstock?.useStickerOutline ?? options.useStickerFilter ?? true;
      if (useSticker) {
        sharedStickerBuffer = ensureStickerBuffer(sharedStickerBuffer, state.dpr);
      }

      renderCapsulePuppetToContext(state.ctx, frame, effectivePreset, {
        originX: canvasW * 0.5,
        originY: canvasH - bottomPad,
        scale: 1.0,
        dpr: state.dpr,
        clear: true,
        includeShadow: true,
        useStickerFilter: useSticker,
        stickerColor: cardstock?.outlineColor ?? '#FCFAF5',
        stickerRadius: cardstock?.outlinePx ?? 2.4,
        stickerBuffer: sharedStickerBuffer,
      });

      // Upload updated pixels to PixiJS v8 CanvasSource without recreating Texture
      state.texture.source.update();

      // Match isometric viewport zoom cleanly around Root (0, 0) anchor
      const worldScale = (baseScale * (vp.zoom || 1)) / state.dpr;
      state.sprite.scale.set(worldScale);
    },

    destroyActorRig(rig: Container): void {
      const state = rigStates.get(rig);
      if (state) {
        state.sprite.destroy({ children: true, texture: false });
        state.texture.destroy(true);
        rigStates.delete(rig);
      }
      rig.destroy({ children: true });
    },
  };
}
`;
}

export function buildMainGameIntegrationPrompt(): string {
  return `# Hearth & Roast — Style 4 Felted Wool Capsule Integration Plan

Copy the unzipped \`style4-capsule-runtime/\` folder into your main game repo at:
\`src/puppets/style4-capsule-runtime/\`

Then hand these instructions to your main-game coding assistant:

---

## Prompt for Main-Game Coding Assistant

Integrate the Style 4 Felted Wool Capsule puppet engine located in \`src/puppets/style4-capsule-runtime/\` into Hearth & Roast's existing PixiJS v8 \`pixiPuppetStage.ts\` adapter socket.

### 1. Files Provided in \`src/puppets/style4-capsule-runtime/\`
- \`types.ts\` — \`style4-capsule-v1\` contract, L07a/L07b outfit slots & evaluated frame types
- \`constants.ts\` — \`DIRECTION_META\`, L01–L16 layer manifest, Body Archetypes & 20-character cast roster
- \`outfitSeams.ts\` — Shared 3-point quadratic Bézier seam rig for L07a/L07b/L08/L09/sleeves
- \`expressionEngine.ts\` — Deterministic facial/body expression presets, blink & eye-dart solver
- \`expressionRenderer.ts\` — Parametric facial expression & animated micro-tell renderer
- \`capsuleEngine.ts\` — Deterministic kinematics, Bézier arms, spring solver & L01–L16 depth order (zero React/DOM deps)
- \`curatedBottomRenderer.ts\` — Ligne Claire lower-body L07a garment renderer wrapped to rounded bean hem
- \`curatedWardrobeRenderer.ts\` — Ligne Claire upper-body L07b garment, L08 apron, accessories & Bézier arm renderer
- \`capsuleRenderer.ts\` — Deterministic Canvas2D felt renderer + \`renderCapsulePuppetToContext\`
- \`capsuleSvgExport.ts\` — Deterministic vector SVG renderer matching the L01–L16 clip pipeline
- \`wardrobeCatalog.ts\` — Single-source-of-truth modular wardrobe catalog index
- \`wardrobeRandomizer.ts\` — Procedural character wardrobe & cast randomizer
- \`animationSystem.ts\` — Stop-motion keyframe evaluator, easing & clip sheet parser
- \`dioramaMath.ts\` — 4-angle camera azimuth & 2.50H world-height sprite scale helpers
- \`style4CapsuleAdapter.ts\` — Ready-to-use PixiJS v8 \`PixiPuppetRigAdapter\` implementation
- \`presets.json\` — Exported character presets from the studio (active preset + cast + custom saves)
- \`SYSTEM_UPDATE.json\` — CRC-32 baseline manifest for future delta diffing in Studio
- \`index.ts\` — Clean barrel exports

### 2. Wire Up the Adapter (Single Registration Point)
1. In your app bootstrap (before \`WorldCanvas.tsx\` mounts), import \`createStyle4CapsuleAdapter\` and \`presets.json\` from \`src/puppets/style4-capsule-runtime/\` and pass your exact \`worldToCameraUV\` from \`isoProjection.ts\`:
   \`\`\`ts
   import { registerPixiPuppetRigAdapter } from './render/pixiPuppetStage';
   import { worldToCameraUV } from './render/isoProjection';
   import { createStyle4CapsuleAdapter } from './puppets/style4-capsule-runtime';
   import runtimePresets from './puppets/style4-capsule-runtime/presets.json';

   registerPixiPuppetRigAdapter(
     createStyle4CapsuleAdapter({
       baseScale: 0.42, // Tuned for BASE_TILE_HALF_W = 32, BASE_TILE_HALF_H = 16
       customPresets: runtimePresets.presets,
       worldToCameraUV: (dx, dy, vp) => worldToCameraUV(dx, dy, vp),
     })
   );
   \`\`\`
2. Verify \`WorldCanvas.tsx\` keeps \`skipActors: pixiHost.isRenderingCustomPuppets()\` on \`actorCanvas\` while preserving cutaway/archway occlusion and \`overlayCanvas\` HUD badges.

### 3. Verify Exact Host Field Mappings
Audit \`style4CapsuleAdapter.ts\` against your actual \`SimActor\` / \`AffordanceId\` types and adjust if field names differ:
- **Camera UV signature:** Confirm \`worldToCameraUV\` parameter order (e.g., \`yaw\`, \`cameraYaw\`, or \`rotationSteps\`) so 90° camera orbit turns immediately re-orient stationary and moving puppets across \`NE / NW / SE / SW\`.
- **State mapping:** Update \`mapActorToAnimState\` to switch directly on your exact \`AffordanceId\` union values (\`Wash Sink\`, \`Sit & Sip\`, \`Break Rest\`, \`Carry Serve\`, \`Walk Waddle\`, \`Idle\`).
- **Carry prop mapping:** Confirm \`actor.carrying\` values map to \`latte_mug\`, \`takeaway_cup\`, \`pastry_bag\`, \`cafe_tray\`, or \`none\`.
- **Overlay HUD cleanup:** Disable duplicate fallback floor shadows on \`overlayCanvas\` (Style 4 \`L01\` already renders a dynamic hop-scaled floor shadow) and anchor overhead pills (\`B1\`, \`P2\`, patience arcs) around \`screenY - 68 * vp.zoom\` so labels float cleanly above hats.

### 4. Verification Checklist
- [ ] Run TypeScript check (\`tsc --noEmit\`) with zero errors.
- [ ] Confirm \`B1\`, \`B2\`, \`B3\`, and all patron archetypes render with their matching Style 4 presets instead of placeholder tokens.
- [ ] Confirm moving actors face their exact movement direction (\`NE/NW/SE/SW\`), trigger a micro-hop on 90° turns, and never foot-skate when slowed.
- [ ] Rotate the camera 90° and verify all puppets re-orient cleanly while staying properly Y-sorted behind counters, walls, and the foreground canopy.
- [ ] Despawn/respawn patrons and verify \`destroyActorRig\` frees PixiJS \`CanvasSource\` textures with zero WebGL warnings or memory leaks.
`;
}

export interface ExtraPuppetModuleSource {
  file: string;
  role: string;
  content: string;
}

export interface RuntimeSourceFiles {
  typesTs: string;
  constantsTs: string;
  outfitSeamsTs?: string;
  paintedAssetsTs?: string;
  expressionEngineTs: string;
  expressionRendererTs: string;
  capsuleEngineTs: string;
  curatedBottomRendererTs?: string;
  curatedWardrobeRendererTs: string;
  capsuleRendererTs: string;
  capsuleSvgExportTs?: string;
  wardrobeCatalogTs?: string;
  wardrobeRandomizerTs?: string;
  animationSystemTs?: string;
  dioramaMathTs?: string;
  /** Optional nested or newly split puppetEngine modules packaged at relative posix paths. */
  extraModules?: readonly ExtraPuppetModuleSource[];
}

export function buildRuntimeIndexSource(sources?: Partial<RuntimeSourceFiles>): string {
  const includeAll = !sources;
  const lines: string[] = [
    `export * from './types';`,
    `export * from './constants';`,
  ];
  if (includeAll || sources?.outfitSeamsTs) {
    lines.push(`export * from './outfitSeams';`);
  }
  if (includeAll || sources?.paintedAssetsTs) {
    lines.push(`export * from './paintedAssets';`);
  }
  lines.push(`export * from './expressionEngine';`);
  lines.push(`export * from './capsuleEngine';`);
  if (includeAll || sources?.wardrobeCatalogTs) {
    lines.push(`export * from './wardrobeCatalog';`);
  }
  if (includeAll || sources?.wardrobeRandomizerTs) {
    lines.push(`export * from './wardrobeRandomizer';`);
  }
  if (includeAll || sources?.animationSystemTs) {
    lines.push(`export * from './animationSystem';`);
  }
  if (includeAll || sources?.dioramaMathTs) {
    lines.push(`export * from './dioramaMath';`);
  }
  if (includeAll || sources?.capsuleSvgExportTs) {
    lines.push(`export * from './capsuleSvgExport';`);
  }
  lines.push(`export {
  ensureStickerBuffer,
  renderCapsulePuppetToContext,
  type RenderCapsulePuppetOptions,
  type StickerScratchBuffer,
} from './capsuleRenderer';`);
  lines.push(`export {
  createStyle4CapsuleAdapter,
  mapActorToAnimState,
  mapCarryToPropStyle,
  resolveActorPreset,
  resolveScreenDirection,
  type HostCameraViewport,
  type HostCardstockSpec,
  type HostPixiPuppetRigAdapter,
  type HostSimActor,
  type Style4AdapterOptions,
} from './style4CapsuleAdapter';`);
  return `${lines.join('\n')}\n`;
}

export interface RuntimeBundleBuildInputs {
  activePreset: CapsuleRigPreset;
  customPresets?: CapsuleRigPreset[];
}

export const ENGINE_VERSION = 'style4-engine-2026.12.6' as const;

export interface SystemUpdateSourceFiles extends RuntimeSourceFiles {
  wardrobeCatalogTs: string;
}

export interface PuppetSystemModuleSummary {
  file: string;
  role: string;
  bytes: number;
  crc32: string;
}

/**
 * Cold-start change hints reflecting the latest modular L07a/L07b outfit rig
 * and export packaging audit so newly opened sessions highlight updated files immediately.
 */
export const PUPPET_RECENT_REVISION_HINTS: Readonly<Record<string, RecentRevisionHint>> = {
  'paintedAssets.ts': {
    status: 'added',
    reason: 'New headless Pixel-to-Vector converter, compiled UV vector paths & handcrafted wardrobe catalog',
  },
  'outfitSeams.ts': {
    status: 'added',
    reason: 'New shared 3-point Bézier waist, collar & armhole seam rig (L07a/L07b)',
  },
  'curatedBottomRenderer.ts': {
    status: 'modified',
    reason: 'Lower-body L07a garment renderer wrapped to rounded bean hem above detached feet',
  },
  'curatedWardrobeRenderer.ts': {
    status: 'modified',
    reason: 'Upper-body L07b & L08 apron aligned to shared collar/waist Bézier seams',
  },
  'capsuleEngine.ts': {
    status: 'modified',
    reason: 'Split L07a/L07b depth tables & orientation-aware seam anchors across NE/NW/SE/SW',
  },
  'capsuleRenderer.ts': {
    status: 'modified',
    reason: 'Clipped L07a/L07b torso mask pipeline with clean arm & apron occlusion',
  },
  'capsuleSvgExport.ts': {
    status: 'added',
    reason: 'Packaged vector SVG exporter synced with L07a/L07b clip masks',
  },
  'types.ts': {
    status: 'modified',
    reason: 'Added split L07a/L07b layer IDs and modular upper/lower wardrobe types',
  },
  'constants.ts': {
    status: 'modified',
    reason: 'Updated L01–L16 manifest and 20-character cast presets',
  },
  'wardrobeCatalog.ts': {
    status: 'modified',
    reason: 'Separated Upper/Lower/Body/Head categories in single-source catalog',
  },
  'wardrobeRandomizer.ts': {
    status: 'added',
    reason: 'Packaged procedural wardrobe & patron outfit randomizer for main-game spawning',
  },
  'dioramaMath.ts': {
    status: 'added',
    reason: 'Packaged 4-angle camera azimuth & 2.50H world-height scaling helpers',
  },
  'style4CapsuleAdapter.ts': {
    status: 'modified',
    reason: 'Fixed relative ./constants and ./types imports for standalone drop-in compilation',
  },
  'index.ts': {
    status: 'modified',
    reason: 'Fixed relative barrel imports and re-exported full runtime modules',
  },
};

export function buildPuppetExportModuleRecords(
  sources: RuntimeSourceFiles
): ExportModuleRecord[] {
  const encoder = new TextEncoder();
  const makeRecord = (file: string, role: string, content: string): ExportModuleRecord => {
    const encoded = encoder.encode(content);
    return {
      file,
      role,
      bytes: encoded.byteLength,
      crc32: computeCrc32(encoded).toString(16).toUpperCase().padStart(8, '0'),
      content,
    };
  };

  const records: ExportModuleRecord[] = [
    makeRecord(
      'index.ts',
      'Barrel exports for the puppet engine and PixiJS adapter',
      buildRuntimeIndexSource(sources)
    ),
    makeRecord(
      'style4CapsuleAdapter.ts',
      'PixiJS v8 actor bridge & CanvasSource manager',
      buildStyle4AdapterSource()
    ),
    makeRecord(
      'types.ts',
      'Contracts, L07a/L07b wardrobe slots, expression & animation types',
      sources.typesTs
    ),
    makeRecord(
      'constants.ts',
      'L01–L16 layer manifest, Body Archetypes, palettes & 20-character cast roster',
      sources.constantsTs
    ),
    ...(sources.outfitSeamsTs
      ? [
          makeRecord(
            'outfitSeams.ts',
            'Shared 3-point quadratic Bézier outfit seam rig for L07a/L07b/L08/L09/sleeves',
            sources.outfitSeamsTs
          ),
        ]
      : []),
    ...(sources.paintedAssetsTs
      ? [
          makeRecord(
            'paintedAssets.ts',
            'Deterministic Pixel-to-Vector converter & handcrafted wardrobe asset engine',
            sources.paintedAssetsTs
          ),
        ]
      : []),
    makeRecord(
      'expressionEngine.ts',
      'Deterministic facial/body expression presets, blink & eye-dart solver',
      sources.expressionEngineTs
    ),
    makeRecord(
      'expressionRenderer.ts',
      'Parametric facial expression & animated micro-tell renderer',
      sources.expressionRendererTs
    ),
    makeRecord(
      'capsuleEngine.ts',
      'Deterministic kinematics, spine/Bézier arm flex & L07a/L07b depth solver',
      sources.capsuleEngineTs
    ),
    ...(sources.curatedBottomRendererTs
      ? [
          makeRecord(
            'curatedBottomRenderer.ts',
            'Hand-crafted Ligne Claire lower-body L07a wardrobe renderer',
            sources.curatedBottomRendererTs
          ),
        ]
      : []),
    makeRecord(
      'curatedWardrobeRenderer.ts',
      'Hand-crafted Ligne Claire upper-body L07b, apron & Bézier arm renderer',
      sources.curatedWardrobeRendererTs
    ),
    makeRecord(
      'capsuleRenderer.ts',
      'Canvas2D felt renderer, prop sockets & onion-skin pass',
      sources.capsuleRendererTs
    ),
    ...(sources.capsuleSvgExportTs
      ? [
          makeRecord(
            'capsuleSvgExport.ts',
            'Deterministic vector SVG exporter matching the L01–L16 clip pipeline',
            sources.capsuleSvgExportTs
          ),
        ]
      : []),
    ...(sources.wardrobeCatalogTs
      ? [
          makeRecord(
            'wardrobeCatalog.ts',
            'Single-source-of-truth modular wardrobe catalog & rear showcase map',
            sources.wardrobeCatalogTs
          ),
        ]
      : []),
    ...(sources.wardrobeRandomizerTs
      ? [
          makeRecord(
            'wardrobeRandomizer.ts',
            'Procedural character wardrobe & patron outfit randomizer',
            sources.wardrobeRandomizerTs
          ),
        ]
      : []),
    ...(sources.animationSystemTs
      ? [
          makeRecord(
            'animationSystem.ts',
            'Stop-motion keyframe evaluator, easing, baking & sheet JSON parser',
            sources.animationSystemTs
          ),
        ]
      : []),
    ...(sources.dioramaMathTs
      ? [
          makeRecord(
            'dioramaMath.ts',
            '4-angle camera azimuth & 2.50H world-height sprite scale helpers',
            sources.dioramaMathTs
          ),
        ]
      : []),
  ];

  if (sources.extraModules && sources.extraModules.length > 0) {
    const existing = new Set(records.map((rec) => rec.file));
    for (const extra of sources.extraModules) {
      if (existing.has(extra.file)) continue;
      existing.add(extra.file);
      records.push(makeRecord(extra.file, extra.role, extra.content));
    }
  }

  return records;
}

export function buildPuppetSystemUpdateManifest(sources: RuntimeSourceFiles): {
  engineVersion: string;
  rigVersion: string;
  packageFolder: string;
  preservesHostPresets: boolean;
  modules: PuppetSystemModuleSummary[];
} {
  const records = buildPuppetExportModuleRecords(sources);
  return {
    engineVersion: ENGINE_VERSION,
    rigVersion: RIG_VERSION,
    packageFolder: 'puppet-system-update',
    preservesHostPresets: true,
    modules: records.map(({ file, role, bytes, crc32 }) => ({ file, role, bytes, crc32 })),
  };
}

export function assembleRuntimeBundleEntries(
  inputs: RuntimeBundleBuildInputs,
  sources: RuntimeSourceFiles
): ZipEntryInput[] {
  const mergedPresets: CapsuleRigPreset[] = [];
  const seen = new Set<string>();

  const pushUnique = (preset: CapsuleRigPreset) => {
    if (seen.has(preset.id)) return;
    seen.add(preset.id);
    const snapshots = collectWardrobePaintedSnapshots(preset.wardrobe);
    mergedPresets.push(
      snapshots
        ? { ...preset, wardrobe: { ...preset.wardrobe, paintedAssetSnapshots: snapshots } }
        : preset
    );
  };

  pushUnique(inputs.activePreset);
  if (inputs.customPresets) {
    for (const p of inputs.customPresets) pushUnique(p);
  }
  for (const p of CAST_PRESETS) pushUnique(p);

  const presetsJson = JSON.stringify(
    {
      rigVersion: RIG_VERSION,
      exportedFrom: 'Hearth & Roast Style 4 Capsule Rig Studio',
      activePresetId: inputs.activePreset.id,
      presets: mergedPresets,
    },
    null,
    2
  );

  const records = buildPuppetExportModuleRecords(sources);
  const manifest = buildPuppetSystemUpdateManifest(sources);
  const root = 'style4-capsule-runtime';

  return [
    { path: `${root}/INTEGRATION_PLAN.md`, content: buildMainGameIntegrationPrompt() },
    { path: `${root}/SYSTEM_UPDATE.json`, content: JSON.stringify(manifest, null, 2) },
    ...records.map((rec) => ({ path: `${root}/${rec.file}`, content: rec.content })),
    { path: `${root}/presets.json`, content: presetsJson },
  ];
}

export function buildPuppetSystemUpdatePrompt(): string {
  return `# Hearth & Roast — Puppet System Engine Update (${ENGINE_VERSION})

This package updates **only the puppet engine code** inside your main game repo while keeping your existing \`presets.json\` and custom character saves untouched.

Target folder in main game:
\`src/puppets/style4-capsule-runtime/\`

## Prompt for Main-Game Coding Assistant

Apply the puppet engine update from \`puppet-system-update/\` into \`src/puppets/style4-capsule-runtime/\`:

1. **Replace engine modules** listed in \`SYSTEM_UPDATE.json\` (keep your existing \`presets.json\` untouched):
   - \`index.ts\`
   - \`style4CapsuleAdapter.ts\`
   - \`types.ts\`
   - \`constants.ts\`
   - \`outfitSeams.ts\`
   - \`expressionEngine.ts\`
   - \`expressionRenderer.ts\`
   - \`capsuleEngine.ts\`
   - \`curatedBottomRenderer.ts\`
   - \`curatedWardrobeRenderer.ts\`
   - \`capsuleRenderer.ts\`
   - \`capsuleSvgExport.ts\`
   - \`wardrobeCatalog.ts\`
   - \`wardrobeRandomizer.ts\`
   - \`animationSystem.ts\`
   - \`dioramaMath.ts\`
2. **Verify backward compatibility**:
   - \`rigVersion\` remains \`${RIG_VERSION}\`.
   - New optional fields \`bodyArchetype\`, \`lowerGarmentStyle\`, and \`expression\` default cleanly for older saved characters.
   - \`evaluateCapsuleRig(..., { customMotion })\` accepts evaluated \`style4-anim-v1\` poses cleanly.
   - Check \`SYSTEM_UPDATE.json\` CRC-32 checksums match after copying.
3. **Run verification**:
   - Run \`npx tsc --noEmit\` and confirm zero type errors in \`src/puppets/style4-capsule-runtime/\` and its adapter caller.
   - Confirm baristas and patrons render, turn across \`NE / NW / SE / SW\`, carry anchored props cleanly, and free textures on despawn.
`;
}

export function assemblePuppetSystemUpdateEntries(
  sources: SystemUpdateSourceFiles
): ZipEntryInput[] {
  const manifest = buildPuppetSystemUpdateManifest(sources);
  const records = buildPuppetExportModuleRecords(sources);
  const root = 'puppet-system-update';

  return [
    { path: `${root}/SYSTEM_UPDATE.json`, content: JSON.stringify(manifest, null, 2) },
    { path: `${root}/UPDATE_GUIDE.md`, content: buildPuppetSystemUpdatePrompt() },
    ...records.map((rec) => ({ path: `${root}/${rec.file}`, content: rec.content })),
  ];
}

