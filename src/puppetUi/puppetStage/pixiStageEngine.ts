/**
 * Hearth & Roast Studio — Unified PixiJS v8 (2D) + @pixi/3d (3D Diorama) + pixi-filters Stage
 *
 * Follows official pixijs + pixijs-3d skill rules:
 * - Construct `new Application()`, await `app.init({ ... })`, never touch `app.canvas` before init resolves.
 * - React StrictMode safe teardown chained onto initPromise with `releaseGlobalResources: true`.
 * - Single GPU WebGL/Canvas Application hosting BOTH:
 *     1. 2D Stage Layer: cached drafting-grid `Sprite` + native HiDPI Style 4 puppet `Sprite`
 *        (die-cut cream paper cutout is rendered directly behind the vector character at full DPR).
 *     2. 3D Diorama Layer (`@pixi/3d` `View3D`): warm walnut & brass turntable plinth, isometric
 *        slate café floor, directional sunlight + hemisphere fill, `OrbitCamera` (`autoUpdate: false`),
 *        and a real-time cylindrical `Sprite3D` puppet billboard whose 4-way facing automatically
 *        tracks the 3D camera azimuth (`SE / SW / NW / NE`).
 * - Zero `requestAnimationFrame` contention on software WebGL (SwiftShader): caps resolution to 1
 *   and disables shadow maps when software GL is detected, rendering cleanly on demand.
 */

import {
  Application,
  CanvasSource,
  Container,
  Sprite,
  Texture,
  type Ticker,
} from 'pixi.js';
import {
  Container3D,
  CylinderGeometry,
  DirectionalLight,
  Material3D,
  Mesh3D,
  Sprite3D,
  TorusGeometry,
  View3D,
} from '@pixi/3d';
import { OrbitCamera } from '@pixi/3d/extras';
import {
  computeDioramaSpriteHeight,
  detectRendererCapabilities,
  resolveDirectionFromAzimuth,
  type RendererCapabilityProfile,
  type StageRenderMode,
} from '../../puppetEngine/dioramaMath';
import type { Direction4 } from '../../puppetEngine/types';

export interface PixiStageCallbacks {
  onResize: (width: number, height: number) => void;
  onDioramaDirectionChange?: (dir: Direction4) => void;
}

export interface PixiStageInstance {
  readonly app: Application;
  readonly canvas: HTMLCanvasElement;
  readonly capabilities: RendererCapabilityProfile;
  readonly grid2dCanvas: HTMLCanvasElement;
  readonly grid2dCtx: CanvasRenderingContext2D;
  readonly puppet2dCanvas: HTMLCanvasElement;
  readonly puppet2dCtx: CanvasRenderingContext2D;
  readonly overlay2dCanvas: HTMLCanvasElement;
  readonly overlay2dCtx: CanvasRenderingContext2D;
  readonly puppet3dCanvas: HTMLCanvasElement;
  readonly puppet3dCtx: CanvasRenderingContext2D;
  setMode: (mode: StageRenderMode) => void;
  setStickerOutline: (enabled: boolean, scale: number) => void;
  updateBackdropCanvas: (backdropCanvas: HTMLCanvasElement | null, cw: number, ch: number) => void;
  upload2DFrame: (layers?: { grid?: boolean; puppet?: boolean; overlay?: boolean }) => void;
  upload3DPuppet: (capsuleHeight: number) => void;
  stepOrbitCamera: (tickerLike?: Ticker) => boolean;
  getDioramaDirection: () => Direction4;
  resetOrbitCamera: () => void;
  renderNow: () => void;
  destroy: () => void;
}

const PUPPET_3D_TEX_SIZE = 512;

export async function createPixiStudioStage(
  hostElement: HTMLElement,
  callbacks: PixiStageCallbacks
): Promise<PixiStageInstance> {
  const capabilities = detectRendererCapabilities();
  const resolution = Math.min(window.devicePixelRatio || 1, capabilities.maxResolution);

  const app = new Application();
  await app.init({
    resizeTo: hostElement,
    background: '#0A1313',
    antialias: capabilities.antialias,
    autoDensity: true,
    resolution,
    autoStart: false, // Driven deterministically by our demand-aware loop (zero idle CPU burn)
    powerPreference: 'high-performance',
  });

  app.canvas.style.display = 'block';
  app.canvas.style.width = '100%';
  app.canvas.style.height = '100%';
  app.canvas.style.touchAction = 'none';
  app.canvas.dataset.testid = 'puppet-stage-canvas';
  hostElement.appendChild(app.canvas);

  // ============================================================================
  // 2D STAGE LAYER (Backdrop -> Filtered Puppet -> Crisp Skeleton/HUD Overlay)
  // ============================================================================
  const stage2dRoot = new Container({ label: 'stage-2d-root' });
  app.stage.addChild(stage2dRoot);

  const backdropSprite = new Sprite(Texture.EMPTY);
  backdropSprite.label = 'drafting-backdrop';
  stage2dRoot.addChild(backdropSprite);

  const grid2dCanvas = document.createElement('canvas');
  grid2dCanvas.width = Math.max(1, Math.round(app.screen.width * resolution));
  grid2dCanvas.height = Math.max(1, Math.round(app.screen.height * resolution));
  const grid2dCtx = grid2dCanvas.getContext('2d')!;
  let grid2dSource = new CanvasSource({
    resource: grid2dCanvas,
    resolution,
    antialias: true,
  });
  let grid2dTexture = new Texture({ source: grid2dSource });
  const grid2dSprite = new Sprite(grid2dTexture);
  grid2dSprite.label = 'iso-grid-2d-layer';
  stage2dRoot.addChild(grid2dSprite);

  const puppet2dCanvas = document.createElement('canvas');
  puppet2dCanvas.width = Math.max(1, Math.round(app.screen.width * resolution));
  puppet2dCanvas.height = Math.max(1, Math.round(app.screen.height * resolution));
  const puppet2dCtx = puppet2dCanvas.getContext('2d')!;
  let puppet2dSource = new CanvasSource({
    resource: puppet2dCanvas,
    resolution,
    antialias: true,
  });
  let puppet2dTexture = new Texture({ source: puppet2dSource });
  const puppet2dSprite = new Sprite(puppet2dTexture);
  puppet2dSprite.label = 'puppet-2d-layer';
  stage2dRoot.addChild(puppet2dSprite);

  const overlay2dCanvas = document.createElement('canvas');
  overlay2dCanvas.width = Math.max(1, Math.round(app.screen.width * resolution));
  overlay2dCanvas.height = Math.max(1, Math.round(app.screen.height * resolution));
  const overlay2dCtx = overlay2dCanvas.getContext('2d')!;
  let overlay2dSource = new CanvasSource({
    resource: overlay2dCanvas,
    resolution,
    antialias: true,
  });
  let overlay2dTexture = new Texture({ source: overlay2dSource });
  const overlay2dSprite = new Sprite(overlay2dTexture);
  overlay2dSprite.label = 'overlay-2d-layer';
  stage2dRoot.addChild(overlay2dSprite);

  // Keep puppet2dSprite filter-free so WebGL renders the HiDPI CanvasSource 1:1
  // without routing the entire sprite through a 1x filter FBO.

  // Track backdrop CanvasSource so we only swap textures when the static backdrop rebuilds
  let backdropTexture: Texture | null = null;
  let lastBackdropCanvas: HTMLCanvasElement | null = null;

  // ============================================================================
  // 3D DIORAMA LAYER (@pixi/3d View3D + Café Turntable + Cylindrical Sprite3D)
  // ============================================================================
  const puppet3dCanvas = document.createElement('canvas');
  puppet3dCanvas.width = PUPPET_3D_TEX_SIZE;
  puppet3dCanvas.height = PUPPET_3D_TEX_SIZE;
  const puppet3dCtx = puppet3dCanvas.getContext('2d')!;
  const puppet3dSource = new CanvasSource({
    resource: puppet3dCanvas,
    resolution: 1,
    antialias: true,
  });
  const puppet3dTexture = new Texture({ source: puppet3dSource });

  let view3d: View3D | null = null;
  let orbitCamera: OrbitCamera | null = null;
  let puppet3dSprite: Sprite3D | null = null;
  let currentMode: StageRenderMode = '2D';
  let lastDioramaDir: Direction4 = 'SE';

  try {
    view3d = new View3D({
      autoResize: true,
      resolution: capabilities.isSoftwareGl ? 1 : 'inherit',
      shadowQuality: capabilities.shadowQuality,
      toneMapping: 'aces',
      environment: {
        skyColor: 0xdbe9e2,
        groundColor: 0x1a2d2b,
        intensity: 0.78,
      },
      background: {
        skyColor: 0x162b2b,
        groundColor: 0x091313,
        intensity: 1.0,
      },
    });
    view3d.visible = false;
    view3d.eventMode = 'none'; // Never block 2D pointer events while hidden
    app.stage.addChild(view3d);

    const dioramaGroup = new Container3D({ label: 'hearth-roast-diorama' });
    view3d.root.addChild(dioramaGroup);

    // Warm key sunlight + cool café rim light (lights shine down local -Z)
    const keySun = new DirectionalLight({
      color: 0xfff0d9,
      intensity: 2.9,
      castShadow: capabilities.enableShadows,
      position: { x: 4.5, y: 7.5, z: 5.0 },
    });
    keySun.lookAt({ x: 0, y: 0.5, z: 0 });
    dioramaGroup.addChild(keySun);

    const rimLight = new DirectionalLight({
      color: 0x7fd8cc,
      intensity: 1.05,
      castShadow: false,
      position: { x: -5.0, y: 4.0, z: -4.5 },
    });
    rimLight.lookAt({ x: 0, y: 0.6, z: 0 });
    dioramaGroup.addChild(rimLight);

    // Seamless circular dark studio floor (eliminates hard rectangular plane corners)
    const cafeFloor = new Mesh3D({
      geometry: new CylinderGeometry({
        radiusTop: 18,
        radiusBottom: 18,
        height: 0.04,
        radialSegments: 48,
      }),
      material: new Material3D({
        baseColor: 0x0c1717,
        roughness: 0.96,
        metallic: 0.0,
      }),
      position: { x: 0, y: -0.02, z: 0 },
      castShadow: false,
      receiveShadow: capabilities.enableShadows,
    });
    dioramaGroup.addChild(cafeFloor);

    // Composite 4-part Café Walnut & Brass Turntable Pedestal (no single primitive!)
    const pedestalBase = new Mesh3D({
      geometry: new CylinderGeometry({
        radiusTop: 1.48,
        radiusBottom: 1.62,
        height: 0.16,
        radialSegments: 40,
      }),
      material: new Material3D({
        baseColor: 0x3b281e,
        roughness: 0.72,
        metallic: 0.05,
      }),
      position: { x: 0, y: 0.08, z: 0 },
      castShadow: capabilities.enableShadows,
      receiveShadow: capabilities.enableShadows,
    });

    const feltMatTop = new Mesh3D({
      geometry: new CylinderGeometry({
        radiusTop: 1.32,
        radiusBottom: 1.34,
        height: 0.04,
        radialSegments: 40,
      }),
      material: new Material3D({
        baseColor: 0x1f3a38,
        roughness: 0.94,
        metallic: 0.0,
      }),
      position: { x: 0, y: 0.175, z: 0 },
      castShadow: false,
      receiveShadow: capabilities.enableShadows,
    });

    const brassTrimRing = new Mesh3D({
      geometry: new TorusGeometry({
        radius: 1.41,
        tube: 0.032,
        radialSegments: 14,
        tubularSegments: 48,
      }),
      material: new Material3D({
        baseColor: 0xd49b5a,
        roughness: 0.28,
        metallic: 0.82,
      }),
      position: { x: 0, y: 0.17, z: 0 },
      castShadow: false,
      receiveShadow: false,
    });

    // Front SE indicator peg on the turntable rim so orientation reads clearly while orbiting
    const northPeg = new Mesh3D({
      geometry: new CylinderGeometry({
        radiusTop: 0.055,
        radiusBottom: 0.065,
        height: 0.05,
        radialSegments: 16,
      }),
      material: new Material3D({
        baseColor: 0xd4603a,
        roughness: 0.4,
        metallic: 0.2,
      }),
      position: { x: 0.96, y: 0.205, z: 0.96 },
      castShadow: false,
      receiveShadow: false,
    });

    dioramaGroup.addChild(pedestalBase, feltMatTop, brassTrimRing, northPeg);

    // Live Style 4 Felted Wool Puppet as a cylindrical Sprite3D anchored on the pedestal surface
    puppet3dSprite = new Sprite3D({
      texture: puppet3dTexture,
      height: computeDioramaSpriteHeight(1.3),
      anchor: { x: 0.5, y: 0.88 },
      billboardMode: 'cylindrical',
      position: { x: 0, y: 0.2, z: 0 },
      parent: dioramaGroup,
    });

    // Camera positioned at classic SE 3/4 isometric studio elevation with full turntable clearance
    view3d.camera.fov = 36;
    view3d.camera.near = 0.1;
    view3d.camera.far = 80;
    view3d.camera.position.set(3.45, 2.55, 3.45);
    view3d.camera.lookAt({ x: 0, y: 0.88, z: 0 });

    orbitCamera = new OrbitCamera({
      view: view3d,
      target: { x: 0, y: 0.88, z: 0 },
      enableDamping: true,
      dampingFactor: 0.08,
      minDistance: 2.5,
      maxDistance: 9.0,
      minPolarAngle: 0.35,
      maxPolarAngle: Math.PI / 2 - 0.08,
      enablePan: false,
      autoUpdate: false, // Driven explicitly so direction sync & rendering stay lock-step
    });
    orbitCamera.saveState();
    orbitCamera.enabled = false;
  } catch (err) {
    // Graceful fallback if WebGL 3D fails in a restricted environment: keep 2D Pixi stage healthy
    console.warn('[PixiStage] @pixi/3d diorama unavailable, continuing in 2D mode:', err);
    view3d = null;
    orbitCamera = null;
    puppet3dSprite = null;
  }

  // Resize plumbing per pixijs skill: ResizeObserver + renderer 'resize' event
  // Rebuild CanvasSource + Texture cleanly on dimension change so Pixi v8 Texture.frame never goes stale
  const syncBackingCanvases = (w: number, h: number) => {
    const bw = Math.max(1, Math.round(w * resolution));
    const bh = Math.max(1, Math.round(h * resolution));
    if (grid2dCanvas.width !== bw || grid2dCanvas.height !== bh) {
      grid2dCanvas.width = bw;
      grid2dCanvas.height = bh;
      const oldTex = grid2dTexture;
      grid2dSource = new CanvasSource({
        resource: grid2dCanvas,
        resolution,
        antialias: true,
      });
      grid2dTexture = new Texture({ source: grid2dSource });
      grid2dSprite.texture = grid2dTexture;
      grid2dSprite.setSize(w, h);
      oldTex.destroy(true);
    }
    if (puppet2dCanvas.width !== bw || puppet2dCanvas.height !== bh) {
      puppet2dCanvas.width = bw;
      puppet2dCanvas.height = bh;
      const oldTex = puppet2dTexture;
      puppet2dSource = new CanvasSource({
        resource: puppet2dCanvas,
        resolution,
        antialias: true,
      });
      puppet2dTexture = new Texture({ source: puppet2dSource });
      puppet2dSprite.texture = puppet2dTexture;
      puppet2dSprite.setSize(w, h);
      oldTex.destroy(true);
    }
    if (overlay2dCanvas.width !== bw || overlay2dCanvas.height !== bh) {
      overlay2dCanvas.width = bw;
      overlay2dCanvas.height = bh;
      const oldTex = overlay2dTexture;
      overlay2dSource = new CanvasSource({
        resource: overlay2dCanvas,
        resolution,
        antialias: true,
      });
      overlay2dTexture = new Texture({ source: overlay2dSource });
      overlay2dSprite.texture = overlay2dTexture;
      overlay2dSprite.setSize(w, h);
      oldTex.destroy(true);
    }
    callbacks.onResize(w, h);
  };

  const handleRendererResize = (w: number, h: number) => {
    syncBackingCanvases(w, h);
  };
  app.renderer.on('resize', handleRendererResize);

  const resizeObserver = new ResizeObserver(() => {
    app.queueResize();
  });
  resizeObserver.observe(hostElement);
  syncBackingCanvases(app.screen.width, app.screen.height);

  let destroyed = false;

  const instance: PixiStageInstance = {
    app,
    canvas: app.canvas,
    capabilities,
    grid2dCanvas,
    grid2dCtx,
    puppet2dCanvas,
    puppet2dCtx,
    overlay2dCanvas,
    overlay2dCtx,
    puppet3dCanvas,
    puppet3dCtx,

    setMode(mode: StageRenderMode) {
      if (destroyed) return;
      const effectiveMode: StageRenderMode = mode === '3D' && view3d ? '3D' : '2D';
      currentMode = effectiveMode;
      stage2dRoot.visible = effectiveMode === '2D';
      if (view3d) {
        view3d.visible = effectiveMode === '3D';
        view3d.eventMode = effectiveMode === '3D' ? 'static' : 'none';
      }
      if (orbitCamera) {
        orbitCamera.enabled = effectiveMode === '3D';
      }
    },

    setStickerOutline(_enabled: boolean, _scale: number) {
      if (destroyed) return;
      // Paper cutout contour is rendered at full native DPR inside capsuleRenderer
      // so puppet2dSprite stays filter-free and never downsamples through a 1x FBO.
      if (puppet2dSprite.filters && puppet2dSprite.filters.length > 0) {
        puppet2dSprite.filters = [];
      }
    },

    updateBackdropCanvas(backdropCanvas: HTMLCanvasElement | null, cw: number, ch: number) {
      if (destroyed) return;
      if (!backdropCanvas) {
        backdropSprite.visible = false;
        return;
      }
      backdropSprite.visible = true;
      if (backdropCanvas !== lastBackdropCanvas) {
        const oldTex = backdropTexture;
        const src = new CanvasSource({
          resource: backdropCanvas,
          resolution,
          antialias: false,
        });
        backdropTexture = new Texture({ source: src });
        backdropSprite.texture = backdropTexture;
        lastBackdropCanvas = backdropCanvas;
        if (oldTex) {
          oldTex.destroy(true);
        }
      } else if (backdropTexture) {
        backdropTexture.source.update();
      }
      backdropSprite.setSize(cw, ch);
    },

    upload2DFrame(layers?: { grid?: boolean; puppet?: boolean; overlay?: boolean }) {
      if (destroyed) return;
      if (!layers || layers.grid !== false) grid2dSource.update();
      if (!layers || layers.puppet !== false) puppet2dSource.update();
      if (!layers || layers.overlay !== false) overlay2dSource.update();
    },

    upload3DPuppet(capsuleHeight: number) {
      if (destroyed || !puppet3dSprite) return;
      const targetH = computeDioramaSpriteHeight(capsuleHeight);
      if (Math.abs(puppet3dSprite.height - targetH) > 0.005) {
        puppet3dSprite.height = targetH;
      }
      puppet3dSource.update();
    },

    stepOrbitCamera(tickerLike?: Ticker): boolean {
      if (destroyed || currentMode !== '3D' || !orbitCamera) return false;
      const moved = orbitCamera.update(tickerLike);
      const nextDir = resolveDirectionFromAzimuth(orbitCamera.azimuthAngle);
      if (nextDir !== lastDioramaDir) {
        lastDioramaDir = nextDir;
        callbacks.onDioramaDirectionChange?.(nextDir);
      }
      return moved;
    },

    getDioramaDirection(): Direction4 {
      if (orbitCamera) {
        return resolveDirectionFromAzimuth(orbitCamera.azimuthAngle);
      }
      return lastDioramaDir;
    },

    resetOrbitCamera() {
      if (destroyed || !orbitCamera) return;
      orbitCamera.reset();
      lastDioramaDir = resolveDirectionFromAzimuth(orbitCamera.azimuthAngle);
      callbacks.onDioramaDirectionChange?.(lastDioramaDir);
    },

    renderNow() {
      if (destroyed) return;
      app.render();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      resizeObserver.disconnect();
      app.renderer.off('resize', handleRendererResize);
      if (orbitCamera) {
        orbitCamera.destroy();
        orbitCamera = null;
      }
      if (backdropTexture) {
        backdropTexture.destroy(true);
        backdropTexture = null;
      }
      grid2dTexture.destroy(true);
      puppet2dTexture.destroy(true);
      overlay2dTexture.destroy(true);
      puppet3dTexture.destroy(true);
      app.destroy(
        { removeView: true, releaseGlobalResources: true },
        { children: true }
      );
    },
  };

  return instance;
}
