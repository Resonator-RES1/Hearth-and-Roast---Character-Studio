/**
 * Hearth & Roast — Pure Pixel Canvas Editing Operations
 *
 * Immutable palette-indexed drawing primitives: blank grid allocation, hex
 * normalization, Bresenham brush/line strokes, rectangles, flood fill,
 * horizontal mirroring, grid resampling, and palette compaction.
 */

import { PAINTED_HEX_RE } from './slotRegistry';
import type { PaintedGridResolution, PaintedPieceDesign } from '../types';

export function createBlankPixels(resolution: PaintedGridResolution): number[] {
  return new Array<number>(resolution * resolution).fill(0);
}

export function normalizeHex(hex: string): string {
  const trimmed = hex.trim().toUpperCase();
  return PAINTED_HEX_RE.test(trimmed) ? trimmed : '#D4603A';
}

/** Ensures a color exists in palette (index >= 1, since 0 is transparent) */
export function ensurePaletteColor(
  palette: readonly string[],
  hex: string
): { palette: string[]; colorIndex: number } {
  const clean = normalizeHex(hex);
  const base = palette.length > 0 ? [...palette] : [''];
  if (base[0] !== '') base[0] = '';

  const existing = base.findIndex((c, idx) => idx > 0 && c.toUpperCase() === clean);
  if (existing > 0) {
    return { palette: base, colorIndex: existing };
  }
  base.push(clean);
  return { palette: base, colorIndex: base.length - 1 };
}

export function paintPixelCell(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  x: number,
  y: number,
  colorIndex: number,
  mirrorX = false,
  mask?: readonly boolean[] | null
): number[] {
  const next = pixels.slice();
  const plot = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= resolution || py >= resolution) return;
    const idx = py * resolution + px;
    if (mask && !mask[idx]) return;
    next[idx] = colorIndex;
  };
  plot(x, y);
  if (mirrorX) plot(resolution - 1 - x, y);
  return next;
}

/** Bresenham continuous brush stroke with 1px / 2px / 3px nib size */
export function paintBrushStroke(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  brushSize: 1 | 2 | 3,
  colorIndex: number,
  mirrorX = false,
  mask?: readonly boolean[] | null
): number[] {
  const next = pixels.slice();
  const radius = brushSize === 1 ? 0 : brushSize === 2 ? 0.8 : 1.15;

  const stamp = (cx: number, cy: number) => {
    const minD = brushSize === 1 ? 0 : brushSize === 2 ? 0 : -1;
    const maxD = brushSize === 1 ? 0 : 1;
    for (let dy = minD; dy <= maxD; dy++) {
      for (let dx = minD; dx <= maxD; dx++) {
        if (brushSize === 3 && Math.hypot(dx, dy) > radius + 0.35) continue;
        const px = cx + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= resolution || py >= resolution) continue;
        const idx = py * resolution + px;
        if (mask && !mask[idx]) continue;
        next[idx] = colorIndex;
      }
    }
  };

  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  for (;;) {
    stamp(cx, cy);
    if (mirrorX) stamp(resolution - 1 - cx, cy);
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }

  return next;
}

export function drawLinePixels(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colorIndex: number,
  mirrorX = false,
  mask?: readonly boolean[] | null
): number[] {
  return paintBrushStroke(pixels, resolution, x0, y0, x1, y1, 1, colorIndex, mirrorX, mask);
}

export function drawRectPixels(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colorIndex: number,
  filled: boolean,
  mirrorX = false,
  mask?: readonly boolean[] | null
): number[] {
  const next = pixels.slice();
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(resolution - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(resolution - 1, Math.max(y0, y1));

  const plot = (px: number, py: number) => {
    const idx = py * resolution + px;
    if (mask && !mask[idx]) return;
    next[idx] = colorIndex;
  };

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!filled && x !== minX && x !== maxX && y !== minY && y !== maxY) continue;
      plot(x, y);
      if (mirrorX) plot(resolution - 1 - x, y);
    }
  }
  return next;
}

export function floodFillPixels(
  pixels: readonly number[],
  resolution: PaintedGridResolution,
  startX: number,
  startY: number,
  colorIndex: number,
  mask?: readonly boolean[] | null
): number[] {
  if (startX < 0 || startY < 0 || startX >= resolution || startY >= resolution) {
    return pixels.slice();
  }
  const startIdx = startY * resolution + startX;
  if (mask && !mask[startIdx]) return pixels.slice();

  const target = pixels[startIdx];
  if (target === colorIndex) return pixels.slice();

  const next = pixels.slice();
  const queue: number[] = [startX, startY];
  const visited = new Uint8Array(resolution * resolution);
  visited[startIdx] = 1;

  while (queue.length > 0) {
    const cy = queue.pop()!;
    const cx = queue.pop()!;
    const idx = cy * resolution + cx;
    next[idx] = colorIndex;

    const neighbors: [number, number][] = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= resolution || ny >= resolution) continue;
      const nIdx = ny * resolution + nx;
      if (visited[nIdx]) continue;
      if (mask && !mask[nIdx]) continue;
      if (next[nIdx] !== target) continue;
      visited[nIdx] = 1;
      queue.push(nx, ny);
    }
  }

  return next;
}

export function flipPixelsHorizontal(
  pixels: readonly number[],
  resolution: PaintedGridResolution
): number[] {
  const next = new Array<number>(resolution * resolution).fill(0);
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      next[y * resolution + (resolution - 1 - x)] = pixels[y * resolution + x] ?? 0;
    }
  }
  return next;
}

export function resamplePixels(
  pixels: readonly number[],
  fromRes: PaintedGridResolution,
  toRes: PaintedGridResolution
): number[] {
  if (fromRes === toRes) return pixels.slice();
  const next = new Array<number>(toRes * toRes).fill(0);
  for (let y = 0; y < toRes; y++) {
    const sy = Math.min(fromRes - 1, Math.floor((y / toRes) * fromRes));
    for (let x = 0; x < toRes; x++) {
      const sx = Math.min(fromRes - 1, Math.floor((x / toRes) * fromRes));
      next[y * toRes + x] = pixels[sy * fromRes + sx] ?? 0;
    }
  }
  return next;
}

/** Prunes unused palette entries and remaps front/back pixel indices compactly */
export function compactPiecePalette(piece: PaintedPieceDesign): PaintedPieceDesign {
  const used = new Set<number>();
  for (const v of piece.frontPixels) if (v > 0) used.add(v);
  for (const v of piece.backPixels) if (v > 0) used.add(v);

  const nextPalette: string[] = [''];
  const remap = new Map<number, number>([[0, 0]]);
  for (let i = 1; i < piece.palette.length; i++) {
    if (!used.has(i)) continue;
    const hex = piece.palette[i];
    if (!PAINTED_HEX_RE.test(hex)) continue;
    remap.set(i, nextPalette.length);
    nextPalette.push(hex.toUpperCase());
  }

  return {
    ...piece,
    palette: nextPalette,
    frontPixels: piece.frontPixels.map((v) => remap.get(v) ?? 0),
    backPixels: piece.backPixels.map((v) => remap.get(v) ?? 0),
  };
}
