import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
  Direction4,
  LookTargetOffset,
  SolvedCapsuleDepthResult,
} from '../types';

export interface StageViewSlot {
  dir: Direction4;
  cx: number;
  floorY: number;
  scale: number;
  mirror: 1 | -1;
  frame: CapsuleEvaluatedFrame;
  /** Optional viewport cell clip rectangle in logical CSS pixels */
  clipRect?: { x: number; y: number; w: number; h: number };
}

export interface StickerScratchBuffer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  dilatedCanvas: HTMLCanvasElement;
  dilatedCtx: CanvasRenderingContext2D;
  sizePx: number;
  pxScale: number;
}

export interface RenderCapsuleStageParams {
  ctx: CanvasRenderingContext2D;
  overlayCtx?: CanvasRenderingContext2D | null;
  clearTransparent?: boolean;
  staticCanvas: HTMLCanvasElement | null;
  stickerBuffer: StickerScratchBuffer | null;
  cw: number;
  ch: number;
  dpr: number;
  views: StageViewSlot[];
  ghostFrames: Record<Direction4, CapsuleEvaluatedFrame> | null;
  onionPrevFrames?: Record<Direction4, CapsuleEvaluatedFrame> | null;
  onionNextFrames?: Record<Direction4, CapsuleEvaluatedFrame> | null;
  preset: CapsuleRigPreset;
  hiddenLayers: Set<CapsuleLayerId>;
  soloLayers: Set<CapsuleLayerId>;
  layerOpacity: Record<CapsuleLayerId, number>;
  useStickerFilter: boolean;
  showGhosts: boolean;
  showSkeleton: boolean;
  debugDepth: boolean;
  solvedDepthByDir: Record<Direction4, SolvedCapsuleDepthResult> | null;
  hoveredNodeKey: string | null;
  activeDragKey: string | null;
  lookTargetOffset?: LookTargetOffset | null;
  onBeforeOverlayView?: (overlayCtx: CanvasRenderingContext2D, view: StageViewSlot) => void;
}

export interface RenderCapsulePuppetOptions {
  originX?: number;
  originY?: number;
  scale?: number;
  dpr?: number;
  clear?: boolean;
  includeShadow?: boolean;
  useStickerFilter?: boolean;
  stickerColor?: string;
  stickerRadius?: number;
  stickerBuffer?: StickerScratchBuffer | null;
  hiddenLayers?: Set<CapsuleLayerId>;
  soloLayers?: Set<CapsuleLayerId>;
  layerOpacity?: Partial<Record<CapsuleLayerId, number>>;
}

export const EMPTY_LAYER_SET = new Set<CapsuleLayerId>();

export const FULL_LAYER_OPACITY: Record<CapsuleLayerId, number> = {
  L01: 1,
  L02: 1,
  L03: 1,
  L04: 1,
  L05: 1,
  L06: 1,
  L07a: 1,
  L07b: 1,
  L08: 1,
  L09: 1,
  L10: 1,
  L11: 1,
  L12: 1,
  L13: 1,
  L14: 1,
  L15: 1,
  L16: 1,
};

export function hiddenWithNoShadow(base: Set<CapsuleLayerId>): Set<CapsuleLayerId> {
  if (base.has('L01')) return base;
  const next = new Set(base);
  next.add('L01');
  return next;
}

export function hasNonShadowLayers(soloLayers: Set<CapsuleLayerId>): boolean {
  if (soloLayers.size === 0) return true;
  for (const id of soloLayers) {
    if (id !== 'L01') return true;
  }
  return false;
}

export function soloWithoutShadow(soloLayers: Set<CapsuleLayerId>): Set<CapsuleLayerId> {
  if (!soloLayers.has('L01')) return soloLayers;
  const next = new Set(soloLayers);
  next.delete('L01');
  return next;
}
