import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Cuboid,
  Layers2,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Unlink2,
} from 'lucide-react';
import {
  applyCapsuleSpringImpulse,
  areCapsuleSpringsSettled,
  clamp,
  createCapsuleSprings,
  evaluateCapsuleRig,
  hitTestCapsuleWardrobeSlot,
  isTwoHandedPropStyle,
  solveCapsuleDepthOrder,
  stepCapsuleSprings,
  TWO_HANDED_PROP_MAX_ROLL_RAD,
} from '../puppetEngine/capsuleEngine';
import { evaluateAnimationClipPose } from '../puppetEngine/animationSystem';
import {
  ensureStickerBuffer,
  renderCapsulePuppetToContext,
  renderCapsuleStageFrame,
  type StageViewSlot,
  type StickerScratchBuffer,
} from '../puppetEngine/capsuleRenderer';
import {
  createQuadStaticBackdrop,
  drawIsoGridUnderlayForCell,
  drawIsoOverlayForCell,
} from '../puppetEngine/isoStageRenderer';
import {
  CANONICAL_PUPPET_HEIGHT_H,
  computeIsoViewportRects,
  createInitialQuadCameras,
  createIsoProjectionContext,
  DEFAULT_ISO_CAMERA,
  DEFAULT_ISO_OVERLAYS,
  hitTestIsoViewport,
  MAX_ISO_ZOOM,
  MIN_ISO_ZOOM,
  type IsoCameraState,
  type IsoProjectionContext,
  type IsoStageOverlays,
} from '../puppetEngine/isoWorldGrid';
import { renderStyle4VectorSvgSheet } from '../puppetEngine/capsuleSvgExport';
import { DIRECTION_META, DIRECTIONS } from '../puppetEngine/constants';
import {
  createPixiStudioStage,
  type PixiStageInstance,
} from './puppetStage/pixiStageEngine';
import type { StageRenderMode } from '../puppetEngine/dioramaMath';
import { playStudioSfx, unlockStudioAudio } from '../shell';
import type {
  ActiveViewFilter,
  AnimationClip,
  AnimPresetId,
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleNodeId,
  CapsulePoseConfig,
  CapsuleRigPreset,
  Direction4,
  DragFeedbackInfo,
  LookTargetOffset,
  SolvedCapsuleDepthResult,
  StopMotionPose,
  WardrobeSlotId,
} from '../puppetEngine/types';

export interface SpriteStripExportOptions {
  transparent?: boolean;
}

export interface PuppetViewportProps {
  exportSvgFnRef: React.MutableRefObject<(() => string | null) | null>;
  exportSpriteStripFnRef?: React.MutableRefObject<
    ((clip: AnimationClip, options?: SpriteStripExportOptions) => string | null) | null
  >;
  activeView: ActiveViewFilter;
  showRig: boolean;
  showGhosts: boolean;
  debugDepth: boolean;
  useStickerFilter: boolean;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  animPreset: AnimPresetId;
  isPlaying: boolean;
  animSpeed: number;
  scrubTime: number | null;
  impulseTrigger: number;
  hopTurnTrigger: number;
  hopTurnSign?: 1 | -1;
  lookTargetOffset?: LookTargetOffset | null;
  preset: CapsuleRigPreset;
  onUpdatePose: (patch: Partial<CapsulePoseConfig>) => void;
  onDragCommit?: () => void;
  hiddenLayers: Set<CapsuleLayerId>;
  soloLayers: Set<CapsuleLayerId>;
  layerOpacity: Record<CapsuleLayerId, number>;
  userLayerOrder: CapsuleLayerId[];
  useManualOrderOverride: boolean;
  onDragFeedback: (info: DragFeedbackInfo | null) => void;
  onSelectSlot: (slotId: WardrobeSlotId) => void;
  onAnimTimeSample?: (timeSec: number) => void;
  // Stop-motion Animate mode props
  isAnimateMode?: boolean;
  customMotion?: StopMotionPose | null;
  prevOnionMotion?: StopMotionPose | null;
  nextOnionMotion?: StopMotionPose | null;
  showOnionSkin?: boolean;
  onSculptStart?: () => void;
  onSculptMotion?: (patch: Partial<StopMotionPose>) => void;
  onSculptCommit?: () => void;
  // Anchored isometric grid & quad-viewport controls
  linkedCamera?: boolean;
  onToggleLinkedCamera?: () => void;
  overlays?: IsoStageOverlays;
  onToggleGhostWorkstation?: () => void;
  isDrawerOpen?: boolean;
  onToggleDrawer?: () => void;
}

const DRAGGABLE_NODES: { id: CapsuleNodeId; label: string }[] = [
  { id: 'headFace', label: 'Head Look-At Parallax' },
  { id: 'bodyCom', label: 'Capsule Roll & Lean' },
  { id: 'nearHand', label: 'Near Arm Reach & Swing' },
  { id: 'farHand', label: 'Far Arm Swing' },
  { id: 'crownAnchor', label: 'Head Tilt' },
];

const ANIMATE_DRAGGABLE_NODES: { id: CapsuleNodeId; label: string }[] = [
  { id: 'headFace', label: 'Head Look-At' },
  { id: 'bodyCom', label: 'Body Hop & Roll' },
  { id: 'nearHand', label: 'Near Arm' },
  { id: 'farHand', label: 'Far Arm' },
  { id: 'crownAnchor', label: 'Head Tilt' },
  { id: 'nearFoot', label: 'Near Foot' },
  { id: 'farFoot', label: 'Far Foot' },
];

export const PuppetViewport = React.memo(function PuppetViewport({
  exportSvgFnRef,
  exportSpriteStripFnRef,
  activeView,
  showRig,
  showGhosts,
  debugDepth,
  useStickerFilter,
  zoom,
  onZoomChange,
  animPreset,
  isPlaying,
  animSpeed,
  scrubTime,
  impulseTrigger,
  hopTurnTrigger,
  hopTurnSign = 1,
  lookTargetOffset = null,
  preset,
  onUpdatePose,
  onDragCommit,
  hiddenLayers,
  soloLayers,
  layerOpacity,
  userLayerOrder,
  useManualOrderOverride,
  onDragFeedback,
  onSelectSlot,
  onAnimTimeSample,
  isAnimateMode = false,
  customMotion = null,
  prevOnionMotion = null,
  nextOnionMotion = null,
  showOnionSkin = false,
  onSculptStart,
  onSculptMotion,
  onSculptCommit,
  linkedCamera = true,
  onToggleLinkedCamera,
  overlays = DEFAULT_ISO_OVERLAYS,
  onToggleGhostWorkstation,
  isDrawerOpen,
  onToggleDrawer,
}: PuppetViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pixiMountRef = useRef<HTMLDivElement | null>(null);
  const pixiStageRef = useRef<PixiStageInstance | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticKeyRef = useRef<string>('');
  const stickerBufferRef = useRef<StickerScratchBuffer | null>(null);

  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 960, h: 560 });
  const [quadCameras, setQuadCameras] = useState<Record<Direction4, IsoCameraState>>(
    () => createInitialQuadCameras()
  );
  const [hoveredCellDir, setHoveredCellDir] = useState<Direction4 | null>(null);
  const [stageMode, setStageMode] = useState<StageRenderMode>('2D');
  const [dioramaDir, setDioramaDir] = useState<Direction4>('SE');
  const [pixiReady, setPixiReady] = useState<boolean>(false);

  const hoveredNodeKeyRef = useRef<string | null>(null);
  const activeDragKeyRef = useRef<string | null>(null);
  const springsRef = useRef(createCapsuleSprings());
  const animTimeRef = useRef<number>(0);
  const lastSampleReportRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(true);
  const lastFramesRef = useRef<Record<Direction4, CapsuleEvaluatedFrame> | null>(null);

  const hoveredCellDirRef = useRef<Direction4 | null>(null);
  const prevZoomPropRef = useRef<number>(zoom);

  // Sync external zoom slider changes into quad cameras cleanly
  useEffect(() => {
    if (Math.abs(prevZoomPropRef.current - zoom) < 0.001) return;
    prevZoomPropRef.current = zoom;
    const clampedZoom = clamp(zoom, MIN_ISO_ZOOM, MAX_ISO_ZOOM);
    setQuadCameras((prev) => {
      if (linkedCamera || activeView === 'ALL') {
        return {
          NE: { ...prev.NE, zoom: clampedZoom },
          NW: { ...prev.NW, zoom: clampedZoom },
          SE: { ...prev.SE, zoom: clampedZoom },
          SW: { ...prev.SW, zoom: clampedZoom },
        };
      }
      return {
        ...prev,
        [activeView]: { ...prev[activeView], zoom: clampedZoom },
      };
    });
  }, [zoom, linkedCamera, activeView]);

  const handleResetView = useCallback(() => {
    unlockStudioAudio();
    playStudioSfx('switch_mode', 1.0);
    setQuadCameras(createInitialQuadCameras());
    prevZoomPropRef.current = DEFAULT_ISO_CAMERA.zoom;
    onZoomChange(DEFAULT_ISO_CAMERA.zoom);
  }, [onZoomChange]);

  const dpr = pixiStageRef.current
    ? pixiStageRef.current.app.renderer.resolution
    : typeof window !== 'undefined'
      ? Math.min(window.devicePixelRatio || 1, 2)
      : 1;
  const cw = viewportSize.w;
  const ch = viewportSize.h;
  const isQuadView = activeView === 'ALL';
  const viewportRects = useMemo(
    () => computeIsoViewportRects(cw, ch, activeView),
    [cw, ch, activeView]
  );

  const projections = useMemo(() => {
    const map = {} as Record<Direction4, IsoProjectionContext>;
    for (const r of viewportRects) {
      map[r.dir] = createIsoProjectionContext(r, quadCameras[r.dir], !isQuadView);
    }
    return map;
  }, [viewportRects, quadCameras, isQuadView]);

  const hasCameraMoved = useMemo(() => {
    return viewportRects.some((r) => {
      const c = quadCameras[r.dir];
      return Math.abs(c.zoom - 1) > 0.01;
    });
  }, [viewportRects, quadCameras]);

  const solvedDepthByDir = useMemo(() => {
    if (!debugDepth) return null;
    const hatEquipped = preset.wardrobe.hatStyle !== 'none';
    const tucked = Boolean(preset.wardrobe.tucked);
    const twoHandedProp = isTwoHandedPropStyle(preset.wardrobe.mainPropStyle);
    const map = {} as Record<Direction4, SolvedCapsuleDepthResult>;
    for (const d of DIRECTIONS) {
      map[d] = solveCapsuleDepthOrder(d, userLayerOrder, useManualOrderOverride, {
        hatEquipped,
        tucked,
        twoHandedProp,
      });
    }
    return map;
  }, [
    debugDepth,
    userLayerOrder,
    useManualOrderOverride,
    preset.wardrobe.hatStyle,
    preset.wardrobe.tucked,
    preset.wardrobe.mainPropStyle,
  ]);

  const layoutSlots = useMemo(
    () =>
      viewportRects.map((rect) => {
        const vp = projections[rect.dir];
        const meta = DIRECTION_META[rect.dir];
        return {
          dir: rect.dir,
          cx: vp.originX,
          floorY: vp.originY,
          scale: vp.puppetScale,
          mirror: (meta.mirror ? -1 : 1) as 1 | -1,
          clipRect: rect,
        };
      }),
    [viewportRects, projections]
  );

  const layoutSlotsRef = useRef(layoutSlots);
  layoutSlotsRef.current = layoutSlots;
  const viewportRectsRef = useRef(viewportRects);
  viewportRectsRef.current = viewportRects;
  const projectionsRef = useRef(projections);
  projectionsRef.current = projections;
  const quadCamerasRef = useRef(quadCameras);
  quadCamerasRef.current = quadCameras;

  const baseStaticKey = useMemo(
    () => `${cw}x${ch}@${dpr}|${activeView}`,
    [cw, ch, dpr, activeView]
  );

  const configRef = useRef({
    cw,
    ch,
    dpr,
    isQuadView,
    activeView,
    showRig,
    showGhosts,
    debugDepth,
    useStickerFilter,
    animPreset,
    isPlaying,
    animSpeed,
    scrubTime,
    lookTargetOffset,
    preset,
    hiddenLayers,
    soloLayers,
    layerOpacity,
    userLayerOrder,
    useManualOrderOverride,
    solvedDepthByDir,
    baseStaticKey,
    onAnimTimeSample,
    isAnimateMode,
    customMotion,
    prevOnionMotion,
    nextOnionMotion,
    showOnionSkin,
    stageMode,
    zoom,
    linkedCamera,
    overlays,
    onZoomChange,
    onUpdatePose,
    onDragCommit,
    onDragFeedback,
    onSelectSlot,
    onSculptStart,
    onSculptMotion,
    onSculptCommit,
  });
  configRef.current = {
    cw,
    ch,
    dpr,
    isQuadView,
    activeView,
    showRig,
    showGhosts,
    debugDepth,
    useStickerFilter,
    animPreset,
    isPlaying,
    animSpeed,
    scrubTime,
    lookTargetOffset,
    preset,
    hiddenLayers,
    soloLayers,
    layerOpacity,
    userLayerOrder,
    useManualOrderOverride,
    solvedDepthByDir,
    baseStaticKey,
    onAnimTimeSample,
    isAnimateMode,
    customMotion,
    prevOnionMotion,
    nextOnionMotion,
    showOnionSkin,
    stageMode,
    zoom,
    linkedCamera,
    overlays,
    onZoomChange,
    onUpdatePose,
    onDragCommit,
    onDragFeedback,
    onSelectSlot,
    onSculptStart,
    onSculptMotion,
    onSculptCommit,
  };

  const wakeLoopRef = useRef<() => void>(() => {});
  dirtyRef.current = true;
  wakeLoopRef.current();

  // Sync 2D/3D stage visibility on the PixiJS Application
  useEffect(() => {
    const stage = pixiStageRef.current;
    if (!stage) return;
    stage.setMode(stageMode);
    dirtyRef.current = true;
    wakeLoopRef.current();
  }, [stageMode, pixiReady]);

  // Register Pure-Vector SVG Export callback
  useEffect(() => {
    exportSvgFnRef.current = () => {
      const cfg = configRef.current;
      const t = cfg.scrubTime !== null ? cfg.scrubTime : animTimeRef.current;
      const views = layoutSlotsRef.current.map((slot) => ({
        ...slot,
        frame: evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
          direction: slot.dir,
          userLayerOrder: cfg.userLayerOrder,
          useManualOrderOverride: cfg.useManualOrderOverride,
          springs: cfg.isAnimateMode ? null : springsRef.current,
          customMotion: cfg.isAnimateMode ? cfg.customMotion : null,
          lookTargetOffset: cfg.lookTargetOffset,
        }),
      }));
      return renderStyle4VectorSvgSheet({
        cw: cfg.cw,
        ch: cfg.ch,
        views,
        preset: cfg.preset,
        hiddenLayers: cfg.hiddenLayers,
        soloLayers: cfg.soloLayers,
        layerOpacity: cfg.layerOpacity,
        showRig: cfg.showRig,
      });
    };
    return () => {
      exportSvgFnRef.current = null;
    };
  }, [exportSvgFnRef]);

  // Register PNG Contact Strip & Transparent Game Sprite-Sheet exporter
  useEffect(() => {
    if (!exportSpriteStripFnRef) return;
    exportSpriteStripFnRef.current = (clip: AnimationClip, opts?: SpriteStripExportOptions) => {
      const cfg = configRef.current;
      const transparent = Boolean(opts?.transparent);
      const dir: Direction4 = cfg.activeView === 'ALL' ? 'SE' : cfg.activeView;
      const totalFrames = clamp(Math.round(clip.durationSec * Math.min(clip.fps, 12)), 2, 16);
      const cols = Math.min(totalFrames, 8);
      const rows = Math.ceil(totalFrames / cols);
      const cellW = transparent ? 180 : 192;
      const cellH = transparent ? 200 : 224;
      const pad = transparent ? 0 : 16;
      const headerH = transparent ? 0 : 28;

      const sheet = document.createElement('canvas');
      sheet.width = cols * cellW + pad * 2;
      sheet.height = rows * cellH + pad * 2 + headerH;
      const ctx = sheet.getContext('2d');
      if (!ctx) return null;

      if (transparent) {
        ctx.clearRect(0, 0, sheet.width, sheet.height);
      } else {
        ctx.fillStyle = '#0A1313';
        ctx.fillRect(0, 0, sheet.width, sheet.height);
        ctx.fillStyle = '#F7F1E5';
        ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          `${clip.name}  ·  ${dir}  ·  ${clip.fps} fps  ·  ${clip.durationSec.toFixed(2)}s  ·  ${totalFrames} frames`,
          pad,
          22
        );
      }

      for (let i = 0; i < totalFrames; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const t = (i / totalFrames) * clip.durationSec;
        const motion = evaluateAnimationClipPose(clip, t, false);
        const frame = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
          direction: dir,
          userLayerOrder: cfg.userLayerOrder,
          useManualOrderOverride: cfg.useManualOrderOverride,
          customMotion: motion,
        });
        const x = pad + col * cellW;
        const y = pad + headerH + row * cellH;
        const footY = y + cellH - (transparent ? 24 : 36);

        if (!transparent) {
          ctx.fillStyle = '#112020';
          ctx.strokeStyle = 'rgba(92, 194, 174, 0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(x + 3, y + 3, cellW - 6, cellH - 6, 8);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(92, 194, 174, 0.16)';
          ctx.beginPath();
          ctx.moveTo(x + 14, footY);
          ctx.lineTo(x + cellW - 14, footY);
          ctx.stroke();
        }

        renderCapsulePuppetToContext(ctx, frame, cfg.preset, {
          originX: x + cellW * 0.5,
          originY: footY,
          scale: transparent ? 0.96 : 0.92,
          dpr: 1,
          clear: false,
          includeShadow: true,
          hiddenLayers: cfg.hiddenLayers,
          soloLayers: cfg.soloLayers,
          layerOpacity: cfg.layerOpacity,
        });

        if (!transparent) {
          ctx.fillStyle = 'rgba(247, 241, 229, 0.65)';
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillText(
            `F${String(i + 1).padStart(2, '0')} · ${t.toFixed(2)}s`,
            x + 12,
            y + cellH - 14
          );
        }
      }

      return sheet.toDataURL('image/png');
    };
    return () => {
      exportSpriteStripFnRef.current = null;
    };
  }, [exportSpriteStripFnRef]);

  useEffect(() => {
    if (scrubTime !== null) {
      animTimeRef.current = scrubTime;
      dirtyRef.current = true;
      wakeLoopRef.current();
    }
  }, [scrubTime]);

  useEffect(() => {
    if (impulseTrigger > 0) {
      applyCapsuleSpringImpulse(springsRef.current, 1.0, false);
      playStudioSfx('pop_hop', 1.0);
      dirtyRef.current = true;
      wakeLoopRef.current();
    }
  }, [impulseTrigger]);

  useEffect(() => {
    if (hopTurnTrigger > 0) {
      applyCapsuleSpringImpulse(springsRef.current, 1.0, true, hopTurnSign);
      playStudioSfx('pop_hop', 1.12);
      dirtyRef.current = true;
      wakeLoopRef.current();
    }
  }, [hopTurnTrigger, hopTurnSign]);

  // Re-sync static backdrop cleanly whenever view layout changes (cameras stay intact!)
  useEffect(() => {
    staticKeyRef.current = '';
    dirtyRef.current = true;
    wakeLoopRef.current();
  }, [activeView]);

  // ============================================================================
  // SINGLE-MOUNTED PIXIJS v8 + @PIXI/3D STAGE LIFECYCLE & POINTER INTERACTION
  // ============================================================================
  useEffect(() => {
    const mountEl = pixiMountRef.current;
    if (!mountEl) return;

    let cancelled = false;
    let rafId = 0;
    let lastTs = 0;
    let stage: PixiStageInstance | null = null;
    let pointerHandlersAttached = false;

    const dragSessionRef: {
      current: {
        type: 'NODE';
        dir: Direction4;
        nodeId: CapsuleNodeId;
        label: string;
        startX: number;
        startY: number;
        startPose: CapsulePoseConfig;
        startMotion: StopMotionPose | null;
      } | null;
    } = { current: null };

    const getCanvasCoords = (clientX: number, clientY: number) => {
      if (!stage) return { x: 0, y: 0 };
      const rect = stage.canvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const findHitNode = (x: number, y: number) => {
      const frames = lastFramesRef.current;
      if (!frames) return null;
      const slots = layoutSlotsRef.current;
      const nodeList = configRef.current.isAnimateMode ? ANIMATE_DRAGGABLE_NODES : DRAGGABLE_NODES;
      let best: {
        dir: Direction4;
        nodeId: CapsuleNodeId;
        label: string;
        key: string;
        dist: number;
      } | null = null;
      for (const slot of slots) {
        const frame = frames[slot.dir];
        if (!frame) continue;
        const lx = (x - slot.cx) / (slot.scale * slot.mirror);
        const ly = (y - slot.floorY) / slot.scale;
        for (const spec of nodeList) {
          const pos = frame.nodes[spec.id];
          const dist = Math.hypot(lx - pos.x, ly - pos.y) * slot.scale;
          if (dist <= 20 && (!best || dist < best.dist)) {
            best = {
              dir: slot.dir,
              nodeId: spec.id,
              label: spec.label,
              key: `${slot.dir}:${spec.id}`,
              dist,
            };
          }
        }
      }
      return best;
    };

    const onPointerDown = (e: PointerEvent) => {
      unlockStudioAudio();
      const cfg = configRef.current;
      // In 3D Diorama mode, OrbitCamera owns pointer dragging — just wake the loop for smooth damping
      if (cfg.stageMode === '3D') {
        dirtyRef.current = true;
        wake();
        return;
      }
      if (e.button !== 0 && e.button !== 1) return;
      if (!stage) return;
      const { x, y } = getCanvasCoords(e.clientX, e.clientY);

      if (cfg.showRig) {
        const hit = findHitNode(x, y);
        if (hit) {
          stage.canvas.setPointerCapture(e.pointerId);
          if (cfg.isAnimateMode) {
            cfg.onSculptStart?.();
          } else {
            cfg.onDragCommit?.();
          }
          dragSessionRef.current = {
            type: 'NODE',
            dir: hit.dir,
            nodeId: hit.nodeId,
            label: hit.label,
            startX: e.clientX,
            startY: e.clientY,
            startPose: { ...cfg.preset.pose },
            startMotion: cfg.isAnimateMode && cfg.customMotion ? { ...cfg.customMotion } : null,
          };
          activeDragKeyRef.current = hit.key;
          dirtyRef.current = true;
          wake();
          cfg.onDragFeedback({ nodeId: hit.nodeId, label: hit.label, readout: 'Drag to sculpt' });
          return;
        }
      }

      // Locked camera: zero click-and-drag panning; left-click selects wardrobe slot when rig is hidden
      if (e.button === 0 && !cfg.showRig && lastFramesRef.current) {
        for (const slot of layoutSlotsRef.current) {
          const frame = lastFramesRef.current[slot.dir];
          if (!frame) continue;
          const lx = (x - slot.cx) / (slot.scale * slot.mirror);
          const ly = (y - slot.floorY) / slot.scale;
          const hitSlot = hitTestCapsuleWardrobeSlot(lx, ly, frame, cfg.preset);
          if (hitSlot) {
            cfg.onSelectSlot(hitSlot);
            break;
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const cfg = configRef.current;
      if (cfg.stageMode === '3D') {
        if (e.buttons !== 0) {
          dirtyRef.current = true;
          wake();
        }
        return;
      }
      if (!stage) return;
      const session = dragSessionRef.current;
      const { x, y } = getCanvasCoords(e.clientX, e.clientY);
      const hitCell = hitTestIsoViewport(x, y, viewportRectsRef.current);
      const nextCellDir = hitCell?.dir ?? null;
      if (hoveredCellDirRef.current !== nextCellDir) {
        hoveredCellDirRef.current = nextCellDir;
        setHoveredCellDir(nextCellDir);
        dirtyRef.current = true;
        wake();
      }

      if (!session) {
        if (cfg.showRig) {
          const hit = findHitNode(x, y);
          const nextKey = hit?.key ?? null;
          if (hoveredNodeKeyRef.current !== nextKey) {
            hoveredNodeKeyRef.current = nextKey;
            dirtyRef.current = true;
            wake();
          }
          stage.canvas.style.cursor = nextKey ? 'grab' : 'default';
        } else {
          if (hoveredNodeKeyRef.current !== null) {
            hoveredNodeKeyRef.current = null;
            dirtyRef.current = true;
            wake();
          }
          stage.canvas.style.cursor = 'default';
        }
        return;
      }

      const slot = layoutSlotsRef.current.find((s) => s.dir === session.dir);
      const mirror = slot?.mirror ?? 1;
      const scale = slot?.scale ?? 1;
      const dx = (e.clientX - session.startX) * mirror;
      const dy = e.clientY - session.startY;

      if (cfg.isAnimateMode && cfg.onSculptMotion && session.startMotion) {
        const m = session.startMotion;
        if (session.nodeId === 'headFace') {
          const headLookX = clamp(+(m.headLookX + dx / 65).toFixed(2), -1, 1);
          const headLookY = clamp(+(m.headLookY + dy / 65).toFixed(2), -1, 1);
          cfg.onSculptMotion({ headLookX, headLookY });
          cfg.onDragFeedback({
            nodeId: 'headFace',
            label: 'Head Look-At',
            readout: `X ${Math.round(headLookX * 20)}% · Y ${Math.round(headLookY * 20)}%`,
          });
        } else if (session.nodeId === 'bodyCom') {
          const bodyRollDeg = clamp(+(m.bodyRollDeg + dx / 3.5).toFixed(1), -32, 32);
          const hopY = clamp(+(m.hopY - dy / Math.max(0.7, scale)).toFixed(1), -12, 42);
          cfg.onSculptMotion({ bodyRollDeg, hopY });
          cfg.onDragFeedback({
            nodeId: 'bodyCom',
            label: 'Body Hop & Roll',
            readout: `Hop ${hopY.toFixed(1)} · Roll ${bodyRollDeg > 0 ? '+' : ''}${bodyRollDeg}°`,
          });
        } else if (session.nodeId === 'crownAnchor') {
          const headTiltDeg = clamp(+(m.headTiltDeg + dx / 3.2).toFixed(1), -30, 30);
          cfg.onSculptMotion({ headTiltDeg });
          cfg.onDragFeedback({
            nodeId: 'crownAnchor',
            label: 'Head Tilt',
            readout: `${headTiltDeg > 0 ? '+' : ''}${headTiltDeg}°`,
          });
        } else if (session.nodeId === 'nearHand') {
          const nearArmDeg = clamp(+(m.nearArmDeg + dx * 0.9 - dy * 1.15).toFixed(1), -70, 155);
          cfg.onSculptMotion({ nearArmDeg });
          cfg.onDragFeedback({
            nodeId: 'nearHand',
            label: 'Near Arm',
            readout: `${nearArmDeg > 0 ? '+' : ''}${nearArmDeg}°`,
          });
        } else if (session.nodeId === 'farHand') {
          const farArmDeg = clamp(+(m.farArmDeg + dx * 0.9 - dy * 1.15).toFixed(1), -70, 155);
          cfg.onSculptMotion({ farArmDeg });
          cfg.onDragFeedback({
            nodeId: 'farHand',
            label: 'Far Arm',
            readout: `${farArmDeg > 0 ? '+' : ''}${farArmDeg}°`,
          });
        } else if (session.nodeId === 'nearFoot') {
          const nearFootStrideX = clamp(
            +(m.nearFootStrideX + dx / Math.max(0.7, scale)).toFixed(1),
            -28,
            28
          );
          const nearFootBobY = clamp(+(m.nearFootBobY - dy / Math.max(0.7, scale)).toFixed(1), 0, 24);
          cfg.onSculptMotion({ nearFootStrideX, nearFootBobY });
          cfg.onDragFeedback({
            nodeId: 'nearFoot',
            label: 'Near Foot',
            readout: `X ${nearFootStrideX > 0 ? '+' : ''}${nearFootStrideX} · Lift ${nearFootBobY}`,
          });
        } else if (session.nodeId === 'farFoot') {
          const farFootStrideX = clamp(
            +(m.farFootStrideX + dx / Math.max(0.7, scale)).toFixed(1),
            -28,
            28
          );
          const farFootBobY = clamp(+(m.farFootBobY - dy / Math.max(0.7, scale)).toFixed(1), 0, 24);
          cfg.onSculptMotion({ farFootStrideX, farFootBobY });
          cfg.onDragFeedback({
            nodeId: 'farFoot',
            label: 'Far Foot',
            readout: `X ${farFootStrideX > 0 ? '+' : ''}${farFootStrideX} · Lift ${farFootBobY}`,
          });
        }
        return;
      }

      if (session.nodeId === 'headFace') {
        const headLookX = clamp(+(session.startPose.headLookX + dx / 65).toFixed(2), -1, 1);
        const headLookY = clamp(+(session.startPose.headLookY + dy / 65).toFixed(2), -1, 1);
        cfg.onUpdatePose({ headLookX, headLookY });
        cfg.onDragFeedback({
          nodeId: 'headFace',
          label: 'Head Look-At',
          readout: `X ${Math.round(headLookX * 20)}% · Y ${Math.round(headLookY * 20)}%`,
        });
      } else if (session.nodeId === 'bodyCom') {
        const bodyRoll = clamp(+(session.startPose.bodyRoll + dx / 4).toFixed(1), -18, 18);
        const bodyPitch = clamp(+(session.startPose.bodyPitch + dy / 5).toFixed(1), -18, 18);
        cfg.onUpdatePose({ bodyRoll, bodyPitch });
        cfg.onDragFeedback({
          nodeId: 'bodyCom',
          label: 'Capsule Roll & Lean',
          readout: `Roll ${bodyRoll > 0 ? '+' : ''}${bodyRoll}°`,
        });
      } else if (session.nodeId === 'nearHand' || session.nodeId === 'farHand') {
        const armSwing = clamp(+(session.startPose.armSwing + dx / 2.2).toFixed(1), -45, 45);
        const armReach = clamp(+(session.startPose.armReach - dy / 2.2).toFixed(1), -25, 55);
        cfg.onUpdatePose({ armSwing, armReach });
        cfg.onDragFeedback({
          nodeId: session.nodeId,
          label: 'Nub Arms',
          readout: `Swing ${armSwing > 0 ? '+' : ''}${armSwing}° · Reach ${armReach}°`,
        });
      } else if (session.nodeId === 'crownAnchor') {
        const headTilt = clamp(+(session.startPose.headTilt + dx / 4).toFixed(1), -18, 18);
        cfg.onUpdatePose({ headTilt });
        cfg.onDragFeedback({
          nodeId: 'crownAnchor',
          label: 'Head Tilt',
          readout: `${headTilt > 0 ? '+' : ''}${headTilt}°`,
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const cfg = configRef.current;
      if (cfg.stageMode === '3D') return;
      const session = dragSessionRef.current;
      if (!session || !stage) return;
      try {
        stage.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (session.type === 'NODE') {
        if (cfg.isAnimateMode) {
          cfg.onSculptCommit?.();
        }
        activeDragKeyRef.current = null;
        dirtyRef.current = true;
        wake();
        cfg.onDragFeedback(null);
      }

      stage.canvas.style.cursor = 'default';
      dragSessionRef.current = null;
    };

    const onPointerLeave = () => {
      let needsWake = false;
      if (hoveredNodeKeyRef.current && !dragSessionRef.current) {
        hoveredNodeKeyRef.current = null;
        needsWake = true;
      }
      if (hoveredCellDirRef.current !== null) {
        hoveredCellDirRef.current = null;
        setHoveredCellDir(null);
        needsWake = true;
      }
      if (needsWake) {
        dirtyRef.current = true;
        wake();
      }
    };

    const onWheel = (e: WheelEvent) => {
      const cfg = configRef.current;
      e.preventDefault();
      if (cfg.stageMode === '3D') {
        dirtyRef.current = true;
        wake();
        return;
      }
      if (!stage || Math.abs(e.deltaY) === 0) return;
      const { x, y } = getCanvasCoords(e.clientX, e.clientY);
      const hitCell = hitTestIsoViewport(x, y, viewportRectsRef.current);
      const cellDir: Direction4 = hitCell?.dir ?? 'SE';
      const delta = e.deltaY > 0 ? -0.1 : 0.1;

      if (cfg.linkedCamera) {
        const nextZoom = clamp(
          +(quadCamerasRef.current[cellDir].zoom + delta).toFixed(2),
          MIN_ISO_ZOOM,
          MAX_ISO_ZOOM
        );
        prevZoomPropRef.current = nextZoom;
        setQuadCameras((prev) => ({
          NE: { ...prev.NE, zoom: nextZoom },
          NW: { ...prev.NW, zoom: nextZoom },
          SE: { ...prev.SE, zoom: nextZoom },
          SW: { ...prev.SW, zoom: nextZoom },
        }));
        cfg.onZoomChange(nextZoom);
      } else {
        setQuadCameras((prev) => {
          const nextZoom = clamp(
            +(prev[cellDir].zoom + delta).toFixed(2),
            MIN_ISO_ZOOM,
            MAX_ISO_ZOOM
          );
          return {
            ...prev,
            [cellDir]: { ...prev[cellDir], zoom: nextZoom },
          };
        });
      }
    };

    // Demand-driven PixiJS 2D + 3D simulation loop (zero CPU burn when paused & settled)
    const tick = (ts: number) => {
      rafId = 0;
      if (cancelled || !stage) return;

      const rawDt = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
      lastTs = ts;
      const dt = clamp(rawDt, 0.001, 0.05);

      const cfg = configRef.current;
      const orbitMoved = cfg.stageMode === '3D' ? stage.stepOrbitCamera() : false;
      const shouldAdvanceClock =
        !cfg.isAnimateMode && cfg.scrubTime === null && cfg.isPlaying;
      const canSleep =
        !shouldAdvanceClock &&
        !dirtyRef.current &&
        !orbitMoved &&
        (cfg.isAnimateMode || areCapsuleSpringsSettled(springsRef.current));

      if (!canSleep) {
        dirtyRef.current = false;
        if (shouldAdvanceClock) {
          animTimeRef.current += dt * cfg.animSpeed;
        }
        const t = cfg.scrubTime !== null ? cfg.scrubTime : animTimeRef.current;

        if (!cfg.isAnimateMode) {
          const refSample = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
            direction: 'SE',
            lookTargetOffset: cfg.lookTargetOffset,
          });
          stepCapsuleSprings(
            springsRef.current,
            {
              hairTarget: refSample.hairLagRad,
              apronTarget: refSample.apronLagRad,
              crownTarget: refSample.crownLagY,
              propRollTarget: clamp(
                refSample.waddleRollRad * 0.35,
                -TWO_HANDED_PROP_MAX_ROLL_RAD,
                TWO_HANDED_PROP_MAX_ROLL_RAD
              ),
              lookTargetX: cfg.lookTargetOffset?.x ?? 0,
              lookTargetY: cfg.lookTargetOffset?.y ?? 0,
            },
            cfg.preset.physics,
            dt
          );
        }

        if (cfg.stageMode === '3D') {
          const dir3d = stage.getDioramaDirection();
          const frame3d = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
            direction: dir3d,
            userLayerOrder: cfg.userLayerOrder,
            useManualOrderOverride: cfg.useManualOrderOverride,
            springs: cfg.isAnimateMode ? null : springsRef.current,
            customMotion: cfg.isAnimateMode ? cfg.customMotion : null,
            lookTargetOffset: cfg.lookTargetOffset,
          });
          renderCapsulePuppetToContext(stage.puppet3dCtx, frame3d, cfg.preset, {
            originX: 256,
            originY: 438,
            scale: 2.43,
            dpr: 1,
            clear: true,
            includeShadow: true,
            useStickerFilter: cfg.useStickerFilter,
            hiddenLayers: cfg.hiddenLayers,
            soloLayers: cfg.soloLayers,
            layerOpacity: cfg.layerOpacity,
          });
          stage.upload3DPuppet(cfg.preset.proportions.capsuleHeight);
          stage.renderNow();
        } else {
          const slots = layoutSlotsRef.current;
          const framesByDir = {} as Record<Direction4, CapsuleEvaluatedFrame>;
          const views: StageViewSlot[] = slots.map((slot) => {
            const frame = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
              direction: slot.dir,
              userLayerOrder: cfg.userLayerOrder,
              useManualOrderOverride: cfg.useManualOrderOverride,
              springs: cfg.isAnimateMode ? null : springsRef.current,
              customMotion: cfg.isAnimateMode ? cfg.customMotion : null,
              lookTargetOffset: cfg.lookTargetOffset,
            });
            framesByDir[slot.dir] = frame;
            return { ...slot, frame };
          });
          lastFramesRef.current = framesByDir;

          let ghostFrames: Record<Direction4, CapsuleEvaluatedFrame> | null = null;
          if (!cfg.isAnimateMode && cfg.showGhosts) {
            ghostFrames = {} as Record<Direction4, CapsuleEvaluatedFrame>;
            for (const slot of slots) {
              ghostFrames[slot.dir] = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t - 0.14, {
                direction: slot.dir,
                userLayerOrder: cfg.userLayerOrder,
                useManualOrderOverride: cfg.useManualOrderOverride,
              });
            }
          }

          let onionPrevFrames: Record<Direction4, CapsuleEvaluatedFrame> | null = null;
          let onionNextFrames: Record<Direction4, CapsuleEvaluatedFrame> | null = null;
          if (cfg.isAnimateMode && cfg.showOnionSkin) {
            if (cfg.prevOnionMotion) {
              onionPrevFrames = {} as Record<Direction4, CapsuleEvaluatedFrame>;
              for (const slot of slots) {
                onionPrevFrames[slot.dir] = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
                  direction: slot.dir,
                  userLayerOrder: cfg.userLayerOrder,
                  useManualOrderOverride: cfg.useManualOrderOverride,
                  customMotion: cfg.prevOnionMotion,
                });
              }
            }
            if (cfg.nextOnionMotion) {
              onionNextFrames = {} as Record<Direction4, CapsuleEvaluatedFrame>;
              for (const slot of slots) {
                onionNextFrames[slot.dir] = evaluateCapsuleRig(cfg.preset, cfg.animPreset, t, {
                  direction: slot.dir,
                  userLayerOrder: cfg.userLayerOrder,
                  useManualOrderOverride: cfg.useManualOrderOverride,
                  customMotion: cfg.nextOnionMotion,
                });
              }
            }
          }

          const isSitting = views[0]?.frame.isSitting ?? false;
          const res = stage.app.renderer.resolution;
          const rects = viewportRectsRef.current;
          const projs = projectionsRef.current;
          const nextStaticKey = `${cfg.baseStaticKey}|r${res}`;
          if (staticKeyRef.current !== nextStaticKey) {
            staticKeyRef.current = nextStaticKey;
            staticCanvasRef.current = createQuadStaticBackdrop({
              cw: cfg.cw,
              ch: cfg.ch,
              dpr: res,
              rects,
            });
            stage.updateBackdropCanvas(staticCanvasRef.current, cfg.cw, cfg.ch);
          }

          // Clear & draw world-space isometric floor grid, 1x1 tile, Master Root ring, ruler lines, and rear Ghost Workstation
          const gCtx = stage.grid2dCtx;
          gCtx.setTransform(1, 0, 0, 1, 0, 0);
          gCtx.clearRect(0, 0, gCtx.canvas.width, gCtx.canvas.height);
          gCtx.setTransform(res, 0, 0, res, 0, 0);
          for (const rect of rects) {
            const vp = projs[rect.dir];
            if (vp) {
              drawIsoGridUnderlayForCell(gCtx, vp, cfg.overlays, isSitting);
            }
          }

          const needScratchBuffer =
            cfg.useStickerFilter ||
            (cfg.isAnimateMode && cfg.showOnionSkin) ||
            (!cfg.isAnimateMode && cfg.showGhosts);
          if (needScratchBuffer) {
            stickerBufferRef.current = ensureStickerBuffer(
              stickerBufferRef.current,
              (views[0]?.scale ?? 1) * res
            );
          }

          const capsuleHeightH =
            (cfg.preset.proportions.capsuleHeight / 1.3) * CANONICAL_PUPPET_HEIGHT_H;

          stage.setStickerOutline(false, 1);
          renderCapsuleStageFrame({
            ctx: stage.puppet2dCtx,
            overlayCtx: stage.overlay2dCtx,
            clearTransparent: true,
            staticCanvas: null,
            stickerBuffer: needScratchBuffer ? stickerBufferRef.current : null,
            cw: cfg.cw,
            ch: cfg.ch,
            dpr: res,
            views,
            ghostFrames,
            onionPrevFrames,
            onionNextFrames,
            preset: cfg.preset,
            hiddenLayers: cfg.hiddenLayers,
            soloLayers: cfg.soloLayers,
            layerOpacity: cfg.layerOpacity,
            useStickerFilter: cfg.useStickerFilter,
            showGhosts: !cfg.isAnimateMode && cfg.showGhosts,
            showSkeleton: cfg.showRig,
            debugDepth: cfg.debugDepth,
            solvedDepthByDir: cfg.solvedDepthByDir,
            hoveredNodeKey: hoveredNodeKeyRef.current,
            activeDragKey: activeDragKeyRef.current,
            lookTargetOffset: cfg.lookTargetOffset,
            onBeforeOverlayView: (overlayCtx, view) => {
              const vp = projs[view.dir];
              if (!vp) return;
              drawIsoOverlayForCell(overlayCtx, vp, cfg.overlays, {
                isQuadView: cfg.isQuadView,
                isLinked: cfg.linkedCamera,
                isHovered: hoveredCellDirRef.current === view.dir,
                capsuleHeightH,
              });
            },
          });
          stage.upload2DFrame();
          stage.renderNow();
        }

        if (cfg.onAnimTimeSample && shouldAdvanceClock && ts - lastSampleReportRef.current > 50) {
          lastSampleReportRef.current = ts;
          cfg.onAnimTimeSample(animTimeRef.current);
        }
      }

      const stillActive =
        orbitMoved ||
        (!cfg.isAnimateMode && cfg.scrubTime === null && cfg.isPlaying) ||
        dirtyRef.current ||
        (!cfg.isAnimateMode && !areCapsuleSpringsSettled(springsRef.current));
      if (stillActive) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    const wake = () => {
      if (!cancelled && stage && rafId === 0) {
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeLoopRef.current = wake;

    const initPromise = createPixiStudioStage(mountEl, {
      onResize: (w, h) => {
        if (cancelled) return;
        const safeW = Math.max(320, Math.floor(w));
        const safeH = Math.max(280, Math.floor(h));
        setViewportSize((prev) =>
          prev.w === safeW && prev.h === safeH ? prev : { w: safeW, h: safeH }
        );
        staticKeyRef.current = '';
        dirtyRef.current = true;
        wake();
      },
      onDioramaDirectionChange: (dir) => {
        if (!cancelled) {
          setDioramaDir(dir);
          dirtyRef.current = true;
          wake();
        }
      },
    })
      .then((created) => {
        if (cancelled) {
          created.destroy();
          return;
        }
        stage = created;
        pixiStageRef.current = created;
        created.setMode(configRef.current.stageMode);

        const c = created.canvas;
        c.addEventListener('pointerdown', onPointerDown);
        c.addEventListener('pointermove', onPointerMove);
        c.addEventListener('pointerup', onPointerUp);
        c.addEventListener('pointercancel', onPointerUp);
        c.addEventListener('pointerleave', onPointerLeave);
        c.addEventListener('wheel', onWheel, { passive: false });
        pointerHandlersAttached = true;

        setPixiReady(true);
        dirtyRef.current = true;
        wake();
      })
      .catch((err) => {
        console.error('[PuppetViewport] Failed to initialize PixiJS stage:', err);
      });

    return () => {
      cancelled = true;
      wakeLoopRef.current = () => {};
      if (rafId !== 0) cancelAnimationFrame(rafId);
      void initPromise.then(() => {
        if (stage) {
          if (pointerHandlersAttached) {
            const c = stage.canvas;
            c.removeEventListener('pointerdown', onPointerDown);
            c.removeEventListener('pointermove', onPointerMove);
            c.removeEventListener('pointerup', onPointerUp);
            c.removeEventListener('pointercancel', onPointerUp);
            c.removeEventListener('pointerleave', onPointerLeave);
            c.removeEventListener('wheel', onWheel);
          }
          stage.destroy();
          stage = null;
          pixiStageRef.current = null;
        }
      });
    };
  }, []);

  const handleToggleStageMode = (nextMode: StageRenderMode) => {
    unlockStudioAudio();
    if (nextMode === stageMode) return;
    playStudioSfx('switch_mode', nextMode === '3D' ? 1.08 : 0.94);
    setStageMode(nextMode);
  };

  return (
    <div
      ref={containerRef}
      data-testid="puppet-stage-container"
      data-stage-mode={stageMode}
      data-diorama-dir={dioramaDir}
      data-linked-camera={linkedCamera ? 'on' : 'off'}
      data-ghost-workstation={overlays.ghostWorkstation ? 'on' : 'off'}
      data-hovered-quad={hoveredCellDir ?? ''}
      style={{ contain: 'strict' }}
      className="flex-1 min-h-0 flex flex-col bg-[#0C1819] overflow-hidden"
    >
      {/* Compact Quad-Viewport Drafting Control Strip (never overlaps 01·NE / 02·NW cell captions) */}
      <div className="shrink-0 h-[38px] px-2.5 bg-[#0A1415] border-b border-white/[0.08] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleDrawer && (
            <button
              type="button"
              aria-label={isDrawerOpen ? 'Hide tools panel' : 'Show tools panel'}
              title={isDrawerOpen ? 'Hide tools panel ([)' : 'Show tools panel ([)'}
              onClick={onToggleDrawer}
              className="hidden lg:flex items-center justify-center p-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.09] text-[#F7F1E5]/70 hover:text-[#F7F1E5] transition-colors"
            >
              {isDrawerOpen ? (
                <PanelLeftClose className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <span className="hidden sm:inline text-[10.5px] font-mono uppercase tracking-wider text-[#F7F1E5]/48 px-1.5 whitespace-nowrap">
            {isQuadView ? '2×2 Quad · 1×1×2.5H' : `${activeView} Focus`}
          </span>

          {stageMode === '2D' && (
            <>
              {isQuadView && onToggleLinkedCamera && (
                <button
                  type="button"
                  onClick={onToggleLinkedCamera}
                  aria-pressed={linkedCamera}
                  title="Sync zoom across all 4 isometric quadrants"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    linkedCamera
                      ? 'bg-[#52B3A6]/20 border-[#52B3A6]/50 text-[#8CE6DA]'
                      : 'bg-white/[0.04] border-white/[0.1] text-[#F7F1E5]/65 hover:text-[#F7F1E5]'
                  }`}
                >
                  {linkedCamera ? (
                    <Link2 className="w-3.5 h-3.5" />
                  ) : (
                    <Unlink2 className="w-3.5 h-3.5" />
                  )}
                  Linked Camera: {linkedCamera ? 'ON' : 'OFF'}
                </button>
              )}

              {onToggleGhostWorkstation && (
                <button
                  type="button"
                  onClick={onToggleGhostWorkstation}
                  aria-pressed={overlays.ghostWorkstation}
                  title="Toggle translucent 1×1 × 1.10H wireframe café counter directly in front of character"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    overlays.ghostWorkstation
                      ? 'bg-[#D4603A]/24 border-[#D4603A]/70 text-[#F8BAA4]'
                      : 'bg-white/[0.04] border-white/[0.1] text-[#F7F1E5]/65 hover:text-[#F7F1E5]'
                  }`}
                >
                  <Cuboid className="w-3.5 h-3.5" />
                  Ghost Workstation
                </button>
              )}

              <button
                type="button"
                onClick={handleResetView}
                disabled={!hasCameraMoved}
                title="Reset zoom to 100% centered on world origin"
                className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.09] disabled:opacity-35 text-[11px] font-medium text-[#F7F1E5]/80 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset View
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {stageMode === '3D' && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0D1A1A] border border-white/[0.1] text-[10.5px] font-mono tabular-nums text-[#8AE0D4]">
              <span>{dioramaDir}</span>
              <button
                type="button"
                onClick={() => {
                  pixiStageRef.current?.resetOrbitCamera();
                  dirtyRef.current = true;
                  wakeLoopRef.current();
                }}
                aria-label="Reset 3D camera"
                title="Reset 3D camera"
                className="p-0.5 rounded hover:bg-white/10 text-[#F7F1E5]/70 hover:text-[#F7F1E5] transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          )}
          <div
            role="group"
            aria-label="Stage render mode"
            className="flex items-center p-0.5 rounded-md bg-[#0D1A1A] border border-white/[0.1]"
          >
            <button
              type="button"
              onClick={() => handleToggleStageMode('2D')}
              aria-pressed={stageMode === '2D'}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                stageMode === '2D'
                  ? 'bg-[#52B3A6]/25 text-[#8AE0D4]'
                  : 'text-[#F7F1E5]/60 hover:text-[#F7F1E5]'
              }`}
            >
              <Layers2 className="w-3 h-3" />
              2D Stage
            </button>
            <button
              type="button"
              onClick={() => handleToggleStageMode('3D')}
              aria-pressed={stageMode === '3D'}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                stageMode === '3D'
                  ? 'bg-[#D4603A]/28 text-[#F5B097]'
                  : 'text-[#F7F1E5]/60 hover:text-[#F7F1E5]'
              }`}
            >
              <Box className="w-3 h-3" />
              3D Diorama
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated empty mount target for single PixiJS v8 + @pixi/3d canvas */}
      <div ref={pixiMountRef} className="flex-1 min-h-0 relative w-full" />
    </div>
  );
});
