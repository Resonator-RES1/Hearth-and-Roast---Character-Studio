/**
 * Hearth & Roast — Painted Asset JSON Pack & Standalone SVG Codecs
 *
 * Pure serialization and validation helpers for importing/exporting painted
 * wardrobe packs and standalone normalized SVG silhouettes.
 */

import { sanitizePaintedPiece, sanitizePaintedSet } from './libraryStore';
import { compactPiecePalette } from './pixelCanvasOps';
import { PAINTED_ASSETS_SCHEMA_VERSION, PAINTED_HEX_RE } from './slotRegistry';
import { compilePieceVectors } from './vectorTracer';
import type {
  PaintedAssetPackPayload,
  PaintedAssetSet,
  PaintedCanvasSide,
  PaintedPieceDesign,
} from '../types';

export function buildPaintedAssetPackJson(params: {
  pieces: PaintedPieceDesign[];
  sets?: PaintedAssetSet[];
  customSwatches?: string[];
}): string {
  const payload: PaintedAssetPackPayload = {
    schemaVersion: PAINTED_ASSETS_SCHEMA_VERSION,
    exportedFrom: 'Hearth & Roast Asset Maker',
    exportedAt: new Date().toISOString(),
    pieces: params.pieces.map((p) => compilePieceVectors(compactPiecePalette(p))),
    sets: params.sets ?? [],
    ...(params.customSwatches && params.customSwatches.length > 0
      ? { customSwatches: params.customSwatches }
      : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePaintedAssetPackJson(jsonText: string): {
  pieces: PaintedPieceDesign[];
  sets: PaintedAssetSet[];
  customSwatches: string[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Provide a valid Style 4 Painted Assets JSON file.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Painted asset pack must be a JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== PAINTED_ASSETS_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported schemaVersion "${String(obj.schemaVersion)}". Expected "${PAINTED_ASSETS_SCHEMA_VERSION}".`
    );
  }

  const pieces = (Array.isArray(obj.pieces) ? obj.pieces : [])
    .map(sanitizePaintedPiece)
    .filter((p): p is PaintedPieceDesign => Boolean(p));

  const validIds = new Set(pieces.map((p) => p.id));
  const sets = (Array.isArray(obj.sets) ? obj.sets : [])
    .map((s) => sanitizePaintedSet(s, validIds))
    .filter((s): s is PaintedAssetSet => Boolean(s));

  const customSwatches = Array.isArray(obj.customSwatches)
    ? Array.from(
        new Set(
          obj.customSwatches
            .filter((c): c is string => typeof c === 'string' && PAINTED_HEX_RE.test(c))
            .map((c) => c.toUpperCase())
        )
      )
    : [];

  if (pieces.length === 0) {
    throw new Error('Pack contains no valid painted wardrobe pieces.');
  }

  return { pieces, sets, customSwatches };
}

/** Exports a piece's compiled vector shapes for a side as a clean standalone scalable SVG */
export function buildStandalonePieceSvg(
  piece: PaintedPieceDesign,
  side: PaintedCanvasSide = 'front',
  sizePx = 512
): string {
  const compiled = compilePieceVectors(piece);
  const shapes = side === 'front' ? compiled.frontVectors : compiled.backVectors;
  const pathMarkup = shapes
    .map((s) => `    <path d="${s.d}" fill="${s.color}" fill-rule="evenodd"/>`)
    .join('\n');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 1 1" shape-rendering="geometricPrecision">`,
    `  <!-- Hearth & Roast Asset Maker · ${compiled.name} (${side}, ${compiled.vectorize.mode}) -->`,
    `  <g id="vector-layer-${side}">`,
    pathMarkup,
    `  </g>`,
    `</svg>`,
  ].join('\n');
}
