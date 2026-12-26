import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eraser,
  Eye,
  FlipHorizontal2,
  Grid2x2,
  Layers,
  Lock,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  Square,
  Trash2,
  Undo2,
  Unlock,
} from 'lucide-react';
import {
  drawLinePixels,
  drawRectPixels,
  ensurePaletteColor,
  floodFillPixels,
  paintBrushStroke,
} from '../../puppetEngine/paintedAssets';
import type {
  PaintedCanvasSide,
  PaintedGridResolution,
  PaintedPieceDesign,
  VectorizeMode,
} from '../../puppetEngine/types';
import { StudioSlider, playStudioSfx, unlockStudioAudio } from '../../shell';
import { buildPieceSilhouetteGuide } from './pieceMaskHelper';

export type PainterToolId = 'pencil' | 'eraser' | 'fill' | 'line' | 'rect' | 'eyedropper';
export type CanvasPreviewMode = 'hybrid' | 'pixels' | 'vector';

export interface PixelVectorCanvasProps {
  piece: PaintedPieceDesign;
  activeSide: PaintedCanvasSide;
  supportsBackSide: boolean;
  onChangeSide: (side: PaintedCanvasSide) => void;
  activeColor: string;
  onPickColor: (hex: string) => void;
  onCommitPixels: (
    nextPixels: number[],
    nextPalette: string[],
    side: PaintedCanvasSide
  ) => void;
  onPreviewPixels: (
    nextPixels: number[],
    nextPalette: string[],
    side: PaintedCanvasSide
  ) => void;
  onCopyFrontToBack: () => void;
  onFlipHorizontal: () => void;
  onClearSide: () => void;
  onChangeVectorize: (patch: { mode?: VectorizeMode; smoothness?: number }) => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  onUndo: () => void;
  onRedo: () => void;
}

const TOOL_BUTTONS: readonly {
  id: PainterToolId;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'pencil', label: 'Pencil', shortcut: 'B', icon: Pencil },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
  { id: 'fill', label: 'Fill', shortcut: 'G', icon: PaintBucket },
  { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'eyedropper', label: 'Pick Color', shortcut: 'I', icon: Pipette },
];

export const PixelVectorCanvas: React.FC<PixelVectorCanvasProps> = ({
  piece,
  activeSide,
  supportsBackSide,
  onChangeSide,
  activeColor,
  onPickColor,
  onCommitPixels,
  onPreviewPixels,
  onCopyFrontToBack,
  onFlipHorizontal,
  onClearSide,
  onChangeVectorize,
  canUndo,
  canRedo,
  undoCount,
  onUndo,
  onRedo,
}) => {
  const [tool, setTool] = useState<PainterToolId>('pencil');
  const [brushSize, setBrushSize] = useState<1 | 2 | 3>(1);
  const [rectFilled, setRectFilled] = useState<boolean>(true);
  const [mirrorX, setMirrorX] = useState<boolean>(false);
  const [maskLock, setMaskLock] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showFrontGhost, setShowFrontGhost] = useState<boolean>(true);
  const [previewMode, setPreviewMode] = useState<CanvasPreviewMode>('hybrid');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    basePixels: number[];
    workingPixels: number[];
    workingPalette: string[];
    colorIndex: number;
  } | null>(null);

  const resolution: PaintedGridResolution = piece.resolution;
  const activePixels = activeSide === 'front' ? piece.frontPixels : piece.backPixels;
  const activeVectors = activeSide === 'front' ? piece.frontVectors : piece.backVectors;
  const tintHex = piece.baseTintHex ?? '#D2A679';

  const silhouetteGuide = useMemo(
    () =>
      buildPieceSilhouetteGuide({
        slotId: piece.slotId,
        baseStyleId: piece.baseStyleId,
        side: activeSide,
        resolution,
        baseTintHex: tintHex,
      }),
    [piece.slotId, piece.baseStyleId, activeSide, resolution, tintHex]
  );

  // Keyboard shortcuts for painting tools & undo/redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'b') setTool('pencil');
      else if (k === 'e') setTool('eraser');
      else if (k === 'g') setTool('fill');
      else if (k === 'l') setTool('line');
      else if (k === 'r') setTool('rect');
      else if (k === 'i') setTool('eyedropper');
      else if (k === 'm') setMirrorX((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUndo, onRedo]);

  // Reset clear confirmation when side/piece changes
  useEffect(() => {
    setConfirmClear(false);
  }, [piece.id, activeSide]);

  const getCellFromPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      const x = Math.max(0, Math.min(resolution - 1, Math.floor(u * resolution)));
      const y = Math.max(0, Math.min(resolution - 1, Math.floor(v * resolution)));
      return { x, y };
    },
    [resolution]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const cell = getCellFromPointer(e);
    if (!cell) return;
    setConfirmClear(false);
    unlockStudioAudio();

    const effectiveTool: PainterToolId = e.altKey ? 'eyedropper' : tool;

    if (effectiveTool === 'eyedropper') {
      const idx = activePixels[cell.y * resolution + cell.x] ?? 0;
      if (idx > 0 && piece.palette[idx]) {
        onPickColor(piece.palette[idx]);
        playStudioSfx('key_tick', 0.7);
      } else if (piece.baseTintHex) {
        onPickColor(piece.baseTintHex);
        playStudioSfx('key_tick', 0.7);
      }
      return;
    }

    const activeMask = maskLock ? silhouetteGuide.mask : null;

    if (effectiveTool === 'fill') {
      const { palette: nextPalette, colorIndex } = ensurePaletteColor(piece.palette, activeColor);
      const filled = floodFillPixels(
        activePixels,
        resolution,
        cell.x,
        cell.y,
        colorIndex,
        activeMask
      );
      onCommitPixels(filled, nextPalette, activeSide);
      playStudioSfx('snap_capture', 0.6);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    const isErase = effectiveTool === 'eraser';
    const { palette: nextPalette, colorIndex } = isErase
      ? { palette: piece.palette, colorIndex: 0 }
      : ensurePaletteColor(piece.palette, activeColor);

    const basePixels = activePixels.slice();
    let workingPixels = basePixels;

    if (effectiveTool === 'pencil' || effectiveTool === 'eraser') {
      workingPixels = paintBrushStroke(
        basePixels,
        resolution,
        cell.x,
        cell.y,
        cell.x,
        cell.y,
        brushSize,
        colorIndex,
        mirrorX,
        activeMask
      );
    } else if (effectiveTool === 'line') {
      workingPixels = drawLinePixels(
        basePixels,
        resolution,
        cell.x,
        cell.y,
        cell.x,
        cell.y,
        colorIndex,
        mirrorX,
        activeMask
      );
    } else if (effectiveTool === 'rect') {
      workingPixels = drawRectPixels(
        basePixels,
        resolution,
        cell.x,
        cell.y,
        cell.x,
        cell.y,
        colorIndex,
        rectFilled,
        mirrorX,
        activeMask
      );
    }

    dragStateRef.current = {
      active: true,
      startX: cell.x,
      startY: cell.y,
      lastX: cell.x,
      lastY: cell.y,
      basePixels,
      workingPixels,
      workingPalette: nextPalette,
      colorIndex,
    };

    onPreviewPixels(workingPixels, nextPalette, activeSide);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cell = getCellFromPointer(e);
    setHoverCell(cell);

    const drag = dragStateRef.current;
    if (!drag || !drag.active || !cell) return;
    if (cell.x === drag.lastX && cell.y === drag.lastY) return;

    const activeMask = maskLock ? silhouetteGuide.mask : null;

    if (tool === 'pencil' || tool === 'eraser') {
      drag.workingPixels = paintBrushStroke(
        drag.workingPixels,
        resolution,
        drag.lastX,
        drag.lastY,
        cell.x,
        cell.y,
        brushSize,
        drag.colorIndex,
        mirrorX,
        activeMask
      );
    } else if (tool === 'line') {
      drag.workingPixels = drawLinePixels(
        drag.basePixels,
        resolution,
        drag.startX,
        drag.startY,
        cell.x,
        cell.y,
        drag.colorIndex,
        mirrorX,
        activeMask
      );
    } else if (tool === 'rect') {
      drag.workingPixels = drawRectPixels(
        drag.basePixels,
        resolution,
        drag.startX,
        drag.startY,
        cell.x,
        cell.y,
        drag.colorIndex,
        rectFilled,
        mirrorX,
        activeMask
      );
    }

    drag.lastX = cell.x;
    drag.lastY = cell.y;
    onPreviewPixels(drag.workingPixels, drag.workingPalette, activeSide);
  };

  const finalizeStroke = () => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active) return;
    drag.active = false;
    onCommitPixels(drag.workingPixels, drag.workingPalette, activeSide);
  };

  // Render interactive HiDPI canvas (silhouette guide + pixels + live compiled vector overlay)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const logicalSize = 480;
    const pxSize = Math.round(logicalSize * dpr);
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logicalSize, logicalSize);

    const cellPx = logicalSize / resolution;

    // 1. Neutral dark studio checkerboard backdrop
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const inside = silhouetteGuide.mask[y * resolution + x];
        const even = (x + y) % 2 === 0;
        if (inside) {
          ctx.fillStyle = even ? '#162324' : '#121D1E';
        } else {
          ctx.fillStyle = even ? '#0B1314' : '#091011';
        }
        ctx.fillRect(x * cellPx, y * cellPx, cellPx + 0.25, cellPx + 0.25);
      }
    }

    // 2. Crisp vector silhouette base guide underlay (shows base fabric color & garment shape)
    ctx.save();
    ctx.globalAlpha = previewMode === 'vector' ? 1 : 0.42;
    ctx.drawImage(silhouetteGuide.guideCanvas, 0, 0, logicalSize, logicalSize);
    ctx.restore();

    // 3. Optional faint Front design ghost when painting Back side
    if (activeSide === 'back' && showFrontGhost && previewMode !== 'vector') {
      ctx.save();
      ctx.globalAlpha = 0.2;
      for (let y = 0; y < resolution; y++) {
        for (let x = 0; x < resolution; x++) {
          const cIdx = piece.frontPixels[y * resolution + x] ?? 0;
          if (cIdx <= 0) continue;
          const hex = piece.palette[cIdx];
          if (!hex) continue;
          ctx.fillStyle = hex;
          ctx.fillRect(x * cellPx, y * cellPx, cellPx + 0.2, cellPx + 0.2);
        }
      }
      ctx.restore();
    }

    // 4. Active artwork pass (Pixels, Hybrid Grid + Vector, or Final Vector Only)
    if (previewMode === 'vector') {
      // Pure vector preview clipped cleanly inside the piece silhouette
      const off = document.createElement('canvas');
      off.width = pxSize;
      off.height = pxSize;
      const oCtx = off.getContext('2d')!;
      oCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      oCtx.drawImage(silhouetteGuide.guideCanvas, 0, 0, logicalSize, logicalSize);
      if (activeVectors.length > 0) {
        oCtx.globalCompositeOperation = 'source-atop';
        oCtx.save();
        oCtx.scale(logicalSize, logicalSize);
        for (const shape of activeVectors) {
          oCtx.fillStyle = shape.color;
          oCtx.fill(new Path2D(shape.d), 'evenodd');
        }
        oCtx.restore();
        oCtx.globalCompositeOperation = 'source-over';
      }
      ctx.drawImage(off, 0, 0, logicalSize, logicalSize);
    } else {
      // Draw editable pixel cells
      ctx.save();
      ctx.globalAlpha = previewMode === 'hybrid' ? 0.88 : 1;
      for (let y = 0; y < resolution; y++) {
        for (let x = 0; x < resolution; x++) {
          const cIdx = activePixels[y * resolution + x] ?? 0;
          if (cIdx <= 0) continue;
          const hex = piece.palette[cIdx];
          if (!hex) continue;
          const inside = silhouetteGuide.mask[y * resolution + x];
          ctx.globalAlpha = !inside && maskLock ? 0.28 : previewMode === 'hybrid' ? 0.86 : 1;
          ctx.fillStyle = hex;
          ctx.fillRect(x * cellPx, y * cellPx, cellPx + 0.25, cellPx + 0.25);
        }
      }
      ctx.restore();

      // Overlay live compiled vector contours so artist sees exact smooth curves in real time!
      if (previewMode === 'hybrid' && activeVectors.length > 0) {
        ctx.save();
        ctx.scale(logicalSize, logicalSize);
        ctx.lineWidth = 1.6 / logicalSize;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        for (const shape of activeVectors) {
          const p = new Path2D(shape.d);
          ctx.strokeStyle = 'rgba(247, 241, 229, 0.82)';
          ctx.stroke(p);
        }
        ctx.restore();
      }
    }

    // 5. Pixel grid hairlines (hidden in Final Vector mode)
    if (showGrid && previewMode !== 'vector') {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 175, 170, 0.14)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let i = 1; i < resolution; i++) {
        const pos = Math.round(i * cellPx) + 0.5;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, logicalSize);
        ctx.moveTo(0, pos);
        ctx.lineTo(logicalSize, pos);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 6. Horizontal symmetry guide line when Mirror X is enabled
    if (mirrorX) {
      ctx.save();
      ctx.strokeStyle = 'rgba(82, 179, 166, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(logicalSize * 0.5, 0);
      ctx.lineTo(logicalSize * 0.5, logicalSize);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Hover cell indicator
    if (hoverCell && previewMode !== 'vector') {
      ctx.save();
      const inside = silhouetteGuide.mask[hoverCell.y * resolution + hoverCell.x];
      ctx.strokeStyle = maskLock && !inside ? 'rgba(212, 96, 58, 0.65)' : '#F7F1E5';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        hoverCell.x * cellPx + 0.75,
        hoverCell.y * cellPx + 0.75,
        cellPx - 1.5,
        cellPx - 1.5
      );
      if (mirrorX) {
        const mx = resolution - 1 - hoverCell.x;
        ctx.strokeStyle = 'rgba(82, 179, 166, 0.75)';
        ctx.strokeRect(
          mx * cellPx + 0.75,
          hoverCell.y * cellPx + 0.75,
          cellPx - 1.5,
          cellPx - 1.5
        );
      }
      ctx.restore();
    }
  }, [
    activePixels,
    activeVectors,
    activeSide,
    piece.frontPixels,
    piece.palette,
    resolution,
    silhouetteGuide,
    previewMode,
    showGrid,
    showFrontGhost,
    mirrorX,
    maskLock,
    hoverCell,
  ]);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0B1415] overflow-hidden">
      {/* Top Canvas Action Bar: Front/Back + Side Operations + Undo/Redo */}
      <div className="px-4 py-2.5 border-b border-[#1D2E2D] bg-[#0E1819] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          {/* Front / Back Canvas Segmented Switcher */}
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#0A1313] border border-[#1E302F]">
            <button
              type="button"
              onClick={() => onChangeSide('front')}
              data-testid="painter-side-front"
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSide === 'front'
                  ? 'bg-[#D4603A]/20 text-[#F7C6A3] border border-[#D4603A]/60'
                  : 'text-[#8FA8A7] hover:text-[#F7F1E5] border border-transparent'
              }`}
            >
              Front (SE/SW)
            </button>
            <button
              type="button"
              disabled={!supportsBackSide}
              onClick={() => onChangeSide('back')}
              data-testid="painter-side-back"
              title={
                supportsBackSide
                  ? 'Paint rear-facing NE/NW design'
                  : 'This slot is front-facing only'
              }
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                !supportsBackSide
                  ? 'text-[#4B6362] cursor-not-allowed border border-transparent'
                  : activeSide === 'back'
                    ? 'bg-[#D4603A]/20 text-[#F7C6A3] border border-[#D4603A]/60 cursor-pointer'
                    : 'text-[#8FA8A7] hover:text-[#F7F1E5] border border-transparent cursor-pointer'
              }`}
            >
              Back (NE/NW)
            </button>
          </div>

          {supportsBackSide && (
            <button
              type="button"
              onClick={onCopyFrontToBack}
              data-testid="painter-copy-front-back"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#223736] bg-[#122021] hover:bg-[#192B2C] text-[11px] font-medium text-[#C5D8D6] transition-colors whitespace-nowrap cursor-pointer"
              title="Copy Front pixel canvas to Back side"
            >
              <Copy className="w-3.5 h-3.5 text-[#8AE0D4]" />
              <span>Copy Front → Back</span>
            </button>
          )}

          {activeSide === 'back' && supportsBackSide && (
            <button
              type="button"
              onClick={() => setShowFrontGhost((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showFrontGhost
                  ? 'border-[#52B3A6]/60 bg-[#52B3A6]/15 text-[#9EE8DD]'
                  : 'border-[#223736] bg-[#122021] text-[#8FA8A7] hover:text-[#F7F1E5]'
              }`}
              title="Show faint Front design underlay to align seams"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Front Ghost</span>
            </button>
          )}
        </div>

        {/* Right Side Canvas Utilities */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFlipHorizontal}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#223736] bg-[#122021] hover:bg-[#192B2C] text-[11px] font-medium text-[#A9C2C0] hover:text-[#F7F1E5] transition-colors whitespace-nowrap cursor-pointer"
            title="Flip active side horizontally"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Flip</span>
          </button>

          {confirmClear ? (
            <div className="inline-flex items-center gap-1 bg-[#2A1512] border border-[#D4603A]/70 rounded-md px-2 py-0.5">
              <span className="text-[11px] text-[#F7C6A3]">Clear {activeSide}?</span>
              <button
                type="button"
                onClick={() => {
                  onClearSide();
                  setConfirmClear(false);
                }}
                className="px-1.5 py-0.5 rounded bg-[#D4603A] text-[#FFF9F2] text-[11px] font-semibold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-1.5 py-0.5 text-[11px] text-[#A6BDBC] hover:text-[#F7F1E5] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#223736] bg-[#122021] hover:border-[#D4603A]/50 hover:text-[#F6B48C] text-[11px] font-medium text-[#A9C2C0] transition-colors whitespace-nowrap cursor-pointer"
              title="Clear pixels on active side"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Clear</span>
            </button>
          )}

          <div className="h-4 w-px bg-[#1E302F] mx-0.5" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
              canUndo
                ? 'border-[#223736] bg-[#122021] text-[#C5D8D6] hover:bg-[#192B2C] cursor-pointer'
                : 'border-[#182625] bg-[#0D1617] text-[#4A6260] cursor-not-allowed'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Shift+Z)"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
              canRedo
                ? 'border-[#223736] bg-[#122021] text-[#C5D8D6] hover:bg-[#192B2C] cursor-pointer'
                : 'border-[#182625] bg-[#0D1617] text-[#4A6260] cursor-not-allowed'
            }`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Raster-to-Vector Converter Control Bar */}
      <div className="px-4 py-2 border-b border-[#1A2B2A] bg-[#0C1516] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#8FA8A7] whitespace-nowrap">
              Vector Output
            </span>
            <div className="inline-flex items-center p-0.5 rounded-md bg-[#091112] border border-[#1E302F]">
              <button
                type="button"
                onClick={() => onChangeVectorize({ mode: 'smooth' })}
                data-testid="vectorize-mode-smooth"
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  piece.vectorize.mode === 'smooth'
                    ? 'bg-[#52B3A6]/20 text-[#9EE8DD] border border-[#52B3A6]/55'
                    : 'text-[#7F9A99] hover:text-[#F7F1E5] border border-transparent'
                }`}
              >
                Smooth Ligne Claire
              </button>
              <button
                type="button"
                onClick={() => onChangeVectorize({ mode: 'crisp' })}
                data-testid="vectorize-mode-crisp"
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  piece.vectorize.mode === 'crisp'
                    ? 'bg-[#52B3A6]/20 text-[#9EE8DD] border border-[#52B3A6]/55'
                    : 'text-[#7F9A99] hover:text-[#F7F1E5] border border-transparent'
                }`}
              >
                Crisp Geometric
              </button>
            </div>
          </div>

          {piece.vectorize.mode === 'smooth' && (
            <div className="w-48">
              <StudioSlider
                label="Smoothness"
                ariaLabel="Vector curve smoothness"
                value={Math.round(piece.vectorize.smoothness * 100)}
                defaultValue={72}
                min={0}
                max={100}
                step={5}
                formatValue={(v) => `${v}%`}
                onChange={(val) => onChangeVectorize({ smoothness: val / 100 })}
                compact
              />
            </div>
          )}
        </div>

        {/* Canvas View Mode */}
        <div className="flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-[#7F9A99]" />
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#091112] border border-[#1E302F]">
            {(
              [
                { id: 'hybrid', label: 'Grid + Vector' },
                { id: 'pixels', label: 'Pixels' },
                { id: 'vector', label: 'Final Vector' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreviewMode(opt.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === opt.id
                    ? 'bg-[#192C2D] text-[#F7F1E5]'
                    : 'text-[#7F9A99] hover:text-[#D7E6E4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Workspace Area: Slim Tool Rail + Centered Interactive Canvas */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Vertical Tool Rail */}
        <div className="w-14 shrink-0 border-r border-[#1D2E2D] bg-[#0E1819] py-3 flex flex-col items-center justify-between gap-2">
          <div className="flex flex-col items-center gap-1.5">
            {TOOL_BUTTONS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    unlockStudioAudio();
                    playStudioSfx('key_tick', 0.65);
                    setTool(t.id);
                  }}
                  title={`${t.label} (${t.shortcut})`}
                  aria-label={t.label}
                  data-testid={`painter-tool-${t.id}`}
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4603A]/20 border-[#D4603A]/75 text-[#F7C6A3]'
                      : 'bg-[#111E1F] border-[#1E302F] text-[#8FA8A7] hover:text-[#F7F1E5] hover:border-[#304D4B]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}

            <div className="w-7 h-px bg-[#1E302F] my-1" />

            {/* Brush Size Selector (when Pencil or Eraser active) */}
            {(tool === 'pencil' || tool === 'eraser') && (
              <div className="flex flex-col items-center gap-1">
                {([1, 2, 3] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBrushSize(sz)}
                    title={`${sz}px brush`}
                    className={`w-9 h-7 rounded border text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                      brushSize === sz
                        ? 'bg-[#1D3233] border-[#52B3A6]/70 text-[#9EE8DD]'
                        : 'bg-[#0F1B1C] border-[#1D2E2D] text-[#7D9796] hover:text-[#F7F1E5]'
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            )}

            {/* Fill/Outline toggle when Rectangle active */}
            {tool === 'rect' && (
              <button
                type="button"
                onClick={() => setRectFilled((v) => !v)}
                title={rectFilled ? 'Filled rectangle' : 'Outlined rectangle'}
                className="w-10 h-8 rounded border border-[#243B39] bg-[#122021] text-[10px] font-medium text-[#A9C2C0] hover:text-[#F7F1E5] cursor-pointer"
              >
                {rectFilled ? 'Fill' : 'Box'}
              </button>
            )}
          </div>

          {/* Bottom Toggles: Mirror X, Silhouette Mask Lock, Grid Lines */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMirrorX((v) => !v)}
              title="Horizontal Symmetry Mirror (M)"
              data-testid="painter-toggle-mirror"
              className={`w-10 h-9 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                mirrorX
                  ? 'bg-[#52B3A6]/20 border-[#52B3A6]/70 text-[#9EE8DD]'
                  : 'bg-[#111E1F] border-[#1E302F] text-[#7D9796] hover:text-[#F7F1E5]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span className="text-[9px] leading-none mt-0.5">Sym</span>
            </button>

            <button
              type="button"
              onClick={() => setMaskLock((v) => !v)}
              title={
                maskLock
                  ? 'Silhouette Mask Lock ON (painting clamped inside garment shape)'
                  : 'Silhouette Mask Lock OFF (free paint across full UV bounds)'
              }
              data-testid="painter-toggle-mask"
              className={`w-10 h-9 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                maskLock
                  ? 'bg-[#52B3A6]/20 border-[#52B3A6]/70 text-[#9EE8DD]'
                  : 'bg-[#111E1F] border-[#1E302F] text-[#7D9796] hover:text-[#F7F1E5]'
              }`}
            >
              {maskLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span className="text-[9px] leading-none mt-0.5">Mask</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title="Toggle pixel grid lines"
              className={`w-10 h-9 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                showGrid
                  ? 'bg-[#172829] border-[#2E4846] text-[#C5D8D6]'
                  : 'bg-[#111E1F] border-[#1E302F] text-[#6B8483] hover:text-[#F7F1E5]'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              <span className="text-[9px] leading-none mt-0.5">Grid</span>
            </button>
          </div>
        </div>

        {/* Center Drafting Stage */}
        <div className="flex-1 min-w-0 flex flex-col items-center justify-center p-4 sm:p-6 overflow-auto">
          <div className="relative rounded-xl border border-[#243937] bg-[#0A1213] p-2 shadow-[0_16px_42px_rgba(0,0,0,0.45)]">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finalizeStroke}
              onPointerCancel={finalizeStroke}
              onPointerLeave={() => setHoverCell(null)}
              data-testid="painter-pixel-canvas"
              className="block w-[min(64vw,460px)] h-[min(64vw,460px)] max-w-[480px] max-h-[480px] rounded-lg select-none touch-none cursor-crosshair"
            />
          </div>

          {/* Quiet Unboxed Coordinate & Vector Path Readout */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#8FA8A7] font-mono tabular-nums">
            <span>
              {hoverCell
                ? `X: ${String(hoverCell.x).padStart(2, '0')} · Y: ${String(hoverCell.y).padStart(2, '0')}`
                : 'X: -- · Y: --'}
            </span>
            <span aria-hidden="true" className="text-[#3A5250]">
              ·
            </span>
            <span>
              {resolution}×{resolution} Grid
            </span>
            <span aria-hidden="true" className="text-[#3A5250]">
              ·
            </span>
            <span>
              {activeVectors.length} vector {activeVectors.length === 1 ? 'path' : 'paths'}
            </span>
            <span aria-hidden="true" className="text-[#3A5250]">
              ·
            </span>
            <span>{undoCount} history</span>
            <span aria-hidden="true" className="text-[#3A5250]">
              ·
            </span>
            <span className="font-sans text-[#789291]">Alt+Click picks color</span>
          </div>
        </div>
      </div>
    </div>
  );
};
