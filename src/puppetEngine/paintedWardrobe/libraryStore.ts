/**
 * Hearth & Roast — Painted Asset Library Store & Wardrobe Sync Bus
 *
 * Sanitization, browser localStorage repository, live change subscription bus,
 * piece/set CRUD helpers, and wardrobe equip patch builders.
 */

import { compactPiecePalette, createBlankPixels, normalizeHex } from './pixelCanvasOps';
import {
  DEFAULT_VECTORIZE_SETTINGS,
  getStyleLabelForSlot,
  isPaintableWardrobeSlot,
  PAINTABLE_SLOT_MAP,
  PAINTED_ASSETS_SCHEMA_VERSION,
  PAINTED_ASSETS_STORAGE_KEY,
  PAINTED_HEX_RE,
} from './slotRegistry';
import { createDefaultPaintedAssetLibrary } from './starterDesigns';
import { compilePieceVectors } from './vectorTracer';
import type {
  CapsuleWardrobeConfig,
  PaintableWardrobeSlotId,
  PaintedAssetLibraryState,
  PaintedAssetSet,
  PaintedGridResolution,
  PaintedPieceDesign,
  VectorizeSettings,
} from '../types';

function sanitizeResolution(val: unknown): PaintedGridResolution {
  return val === 16 || val === 32 ? val : 24;
}

export function sanitizePaintedPiece(raw: unknown): PaintedPieceDesign | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.slotId !== 'string' || !isPaintableWardrobeSlot(obj.slotId)) return null;

  const slotDef = PAINTABLE_SLOT_MAP[obj.slotId];
  const resolution = sanitizeResolution(obj.resolution);
  const expectedLen = resolution * resolution;

  const validStyle =
    typeof obj.baseStyleId === 'string' && slotDef.styles.some((s) => s.id === obj.baseStyleId)
      ? obj.baseStyleId
      : slotDef.styles[0]?.id ?? 'none';

  const rawPalette = Array.isArray(obj.palette) ? obj.palette : [''];
  const palette: string[] = [''];
  for (let i = 1; i < rawPalette.length; i++) {
    const c = rawPalette[i];
    palette.push(typeof c === 'string' && PAINTED_HEX_RE.test(c) ? c.toUpperCase() : '#D4603A');
  }

  const sanitizeGrid = (arr: unknown): number[] => {
    const out = createBlankPixels(resolution);
    if (!Array.isArray(arr)) return out;
    const len = Math.min(expectedLen, arr.length);
    for (let i = 0; i < len; i++) {
      const v = Number(arr[i]);
      out[i] = Number.isInteger(v) && v >= 0 && v < palette.length ? v : 0;
    }
    return out;
  };

  const frontPixels = sanitizeGrid(obj.frontPixels);
  const backPixels = sanitizeGrid(obj.backPixels);

  const rawVec = (obj.vectorize && typeof obj.vectorize === 'object'
    ? obj.vectorize
    : {}) as Record<string, unknown>;
  const vectorize: VectorizeSettings = {
    mode: rawVec.mode === 'crisp' ? 'crisp' : 'smooth',
    smoothness:
      typeof rawVec.smoothness === 'number' && Number.isFinite(rawVec.smoothness)
        ? Math.max(0, Math.min(1, rawVec.smoothness))
        : DEFAULT_VECTORIZE_SETTINGS.smoothness,
  };

  const baseTintHex =
    typeof obj.baseTintHex === 'string' && PAINTED_HEX_RE.test(obj.baseTintHex)
      ? obj.baseTintHex.toUpperCase()
      : slotDef.defaultTintHex;

  return compilePieceVectors({
    id: obj.id.trim(),
    name:
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 60)
        : `Custom ${slotDef.shortLabel}`,
    domain: 'character_wardrobe',
    slotId: obj.slotId,
    baseStyleId: validStyle,
    resolution,
    palette,
    frontPixels,
    backPixels,
    vectorize,
    frontVectors: [],
    backVectors: [],
    baseTintHex,
    isBuiltIn: Boolean(obj.isBuiltIn),
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  });
}

export function sanitizePaintedSet(raw: unknown, validPieceIds: Set<string>): PaintedAssetSet | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  const pieceIds = Array.isArray(obj.pieceIds)
    ? Array.from(
        new Set(
          obj.pieceIds.filter((id): id is string => typeof id === 'string' && validPieceIds.has(id))
        )
      )
    : [];
  const kind = obj.kind === 'component_group' ? 'component_group' : 'outfit_set';
  const slotId =
    typeof obj.slotId === 'string' && isPaintableWardrobeSlot(obj.slotId) ? obj.slotId : undefined;

  return {
    id: obj.id.trim(),
    name:
      typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 60) : 'Untitled Set',
    description: typeof obj.description === 'string' ? obj.description.trim().slice(0, 180) : undefined,
    kind,
    slotId,
    pieceIds,
    isBuiltIn: Boolean(obj.isBuiltIn),
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  };
}

let cachedLibrary: PaintedAssetLibraryState | null = null;
const libraryListeners = new Set<(lib: PaintedAssetLibraryState) => void>();

function notifyLibraryListeners(lib: PaintedAssetLibraryState): void {
  for (const fn of libraryListeners) {
    try {
      fn(lib);
    } catch {
      // Isolate listener errors
    }
  }
}

export function loadPaintedAssetLibrary(): PaintedAssetLibraryState {
  if (cachedLibrary) return cachedLibrary;

  if (typeof window === 'undefined') {
    cachedLibrary = createDefaultPaintedAssetLibrary();
    return cachedLibrary;
  }

  try {
    const rawText = window.localStorage.getItem(PAINTED_ASSETS_STORAGE_KEY);
    if (!rawText) {
      cachedLibrary = createDefaultPaintedAssetLibrary();
      savePaintedAssetLibrary(cachedLibrary);
      return cachedLibrary;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const pieces = (Array.isArray(parsed.pieces) ? parsed.pieces : [])
      .map(sanitizePaintedPiece)
      .filter((p): p is PaintedPieceDesign => Boolean(p));

    const validIds = new Set(pieces.map((p) => p.id));
    const sets = (Array.isArray(parsed.sets) ? parsed.sets : [])
      .map((s) => sanitizePaintedSet(s, validIds))
      .filter((s): s is PaintedAssetSet => Boolean(s));

    const customSwatches = Array.isArray(parsed.customSwatches)
      ? Array.from(
          new Set(
            parsed.customSwatches
              .filter((c): c is string => typeof c === 'string' && PAINTED_HEX_RE.test(c))
              .map((c) => c.toUpperCase())
          )
        )
      : [];

    cachedLibrary = {
      schemaVersion: PAINTED_ASSETS_SCHEMA_VERSION,
      pieces,
      sets,
      customSwatches,
      starterSeeded: true,
    };
    return cachedLibrary;
  } catch {
    cachedLibrary = createDefaultPaintedAssetLibrary();
    return cachedLibrary;
  }
}

export function savePaintedAssetLibrary(lib: PaintedAssetLibraryState): PaintedAssetLibraryState {
  cachedLibrary = lib;
  if (typeof window !== 'undefined') {
    try {
      // Omit compiled vector strings from localStorage to keep storage tiny; recompiled cleanly on load
      const compactPayload = {
        ...lib,
        pieces: lib.pieces.map((p) => ({
          ...compactPiecePalette(p),
          frontVectors: undefined,
          backVectors: undefined,
        })),
      };
      window.localStorage.setItem(PAINTED_ASSETS_STORAGE_KEY, JSON.stringify(compactPayload));
    } catch {
      // Ignore quota errors in restricted sandboxes
    }
  }
  notifyLibraryListeners(lib);
  return lib;
}

export function subscribePaintedAssetLibrary(
  listener: (lib: PaintedAssetLibraryState) => void
): () => void {
  libraryListeners.add(listener);
  return () => {
    libraryListeners.delete(listener);
  };
}

export function getPaintedPieceById(pieceId: string): PaintedPieceDesign | null {
  const lib = loadPaintedAssetLibrary();
  return lib.pieces.find((p) => p.id === pieceId) ?? null;
}

export function upsertPaintedPiece(piece: PaintedPieceDesign): PaintedAssetLibraryState {
  const lib = loadPaintedAssetLibrary();
  const compiled = compilePieceVectors(compactPiecePalette({ ...piece, updatedAt: Date.now() }));
  const idx = lib.pieces.findIndex((p) => p.id === compiled.id);
  const nextPieces =
    idx >= 0
      ? lib.pieces.map((p, i) => (i === idx ? compiled : p))
      : [compiled, ...lib.pieces];
  return savePaintedAssetLibrary({ ...lib, pieces: nextPieces });
}

export function deletePaintedPiece(pieceId: string): PaintedAssetLibraryState {
  const lib = loadPaintedAssetLibrary();
  const nextPieces = lib.pieces.filter((p) => p.id !== pieceId);
  const nextSets = lib.sets.map((s) => ({
    ...s,
    pieceIds: s.pieceIds.filter((id) => id !== pieceId),
  }));
  return savePaintedAssetLibrary({ ...lib, pieces: nextPieces, sets: nextSets });
}

export function duplicatePaintedPiece(pieceId: string): PaintedPieceDesign | null {
  const src = getPaintedPieceById(pieceId);
  if (!src) return null;
  const copy: PaintedPieceDesign = compilePieceVectors({
    ...src,
    id: `piece_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${src.name} Copy`.slice(0, 60),
    palette: [...src.palette],
    frontPixels: [...src.frontPixels],
    backPixels: [...src.backPixels],
    isBuiltIn: false,
    updatedAt: Date.now(),
  });
  upsertPaintedPiece(copy);
  return copy;
}

export function upsertPaintedAssetSet(set: PaintedAssetSet): PaintedAssetLibraryState {
  const lib = loadPaintedAssetLibrary();
  const nextSet: PaintedAssetSet = { ...set, updatedAt: Date.now() };
  const idx = lib.sets.findIndex((s) => s.id === nextSet.id);
  const nextSets =
    idx >= 0 ? lib.sets.map((s, i) => (i === idx ? nextSet : s)) : [nextSet, ...lib.sets];
  return savePaintedAssetLibrary({ ...lib, sets: nextSets });
}

export function deletePaintedAssetSet(setId: string): PaintedAssetLibraryState {
  const lib = loadPaintedAssetLibrary();
  return savePaintedAssetLibrary({
    ...lib,
    sets: lib.sets.filter((s) => s.id !== setId),
  });
}

export function addCustomPainterSwatch(hex: string): PaintedAssetLibraryState {
  const clean = normalizeHex(hex);
  const lib = loadPaintedAssetLibrary();
  if (lib.customSwatches.includes(clean)) return lib;
  return savePaintedAssetLibrary({
    ...lib,
    customSwatches: [clean, ...lib.customSwatches].slice(0, 24),
  });
}

export function removeCustomPainterSwatch(hex: string): PaintedAssetLibraryState {
  const clean = normalizeHex(hex);
  const lib = loadPaintedAssetLibrary();
  return savePaintedAssetLibrary({
    ...lib,
    customSwatches: lib.customSwatches.filter((c) => c !== clean),
  });
}

export function createNewPaintedPiece(params: {
  slotId: PaintableWardrobeSlotId;
  baseStyleId?: string;
  resolution?: PaintedGridResolution;
  name?: string;
  baseTintHex?: string;
}): PaintedPieceDesign {
  const slotDef = PAINTABLE_SLOT_MAP[params.slotId];
  const baseStyleId =
    params.baseStyleId && slotDef.styles.some((s) => s.id === params.baseStyleId)
      ? params.baseStyleId
      : slotDef.styles[0]?.id ?? 'none';
  const resolution: PaintedGridResolution = params.resolution ?? 24;
  return {
    id: `piece_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: params.name?.trim() || `Custom ${getStyleLabelForSlot(params.slotId, baseStyleId)}`,
    domain: 'character_wardrobe',
    slotId: params.slotId,
    baseStyleId,
    resolution,
    palette: [''],
    frontPixels: createBlankPixels(resolution),
    backPixels: createBlankPixels(resolution),
    vectorize: { ...DEFAULT_VECTORIZE_SETTINGS },
    frontVectors: [],
    backVectors: [],
    baseTintHex: params.baseTintHex ?? slotDef.defaultTintHex,
    isBuiltIn: false,
    updatedAt: Date.now(),
  };
}

/**
 * Resolves the active PaintedPieceDesign for a wardrobe slot.
 * Checks embedded preset snapshots first (self-contained in exported runtimes),
 * then falls back to the live studio library.
 */
export function resolvePaintedPieceForWardrobe(
  wardrobe: CapsuleWardrobeConfig,
  slotId: PaintableWardrobeSlotId
): PaintedPieceDesign | null {
  const pieceId = wardrobe.paintedPieces?.[slotId];
  if (!pieceId) return null;

  const snapshot = wardrobe.paintedAssetSnapshots?.[pieceId];
  if (snapshot) {
    if (
      (snapshot.frontVectors && snapshot.frontVectors.length > 0) ||
      (snapshot.backVectors && snapshot.backVectors.length > 0)
    ) {
      return snapshot;
    }
    return compilePieceVectors(snapshot);
  }

  return getPaintedPieceById(pieceId);
}

/** Collects self-contained compiled snapshots for all painted pieces referenced by a wardrobe */
export function collectWardrobePaintedSnapshots(
  wardrobe: CapsuleWardrobeConfig
): Record<string, PaintedPieceDesign> | undefined {
  const bindings = wardrobe.paintedPieces;
  if (!bindings) return undefined;

  const snapshots: Record<string, PaintedPieceDesign> = {};
  let count = 0;

  for (const [slotKey, pieceId] of Object.entries(bindings)) {
    if (!pieceId || !isPaintableWardrobeSlot(slotKey)) continue;
    const resolved = resolvePaintedPieceForWardrobe(wardrobe, slotKey);
    if (resolved) {
      snapshots[pieceId] = compilePieceVectors(compactPiecePalette(resolved));
      count++;
    }
  }

  return count > 0 ? snapshots : undefined;
}

/** Builds a wardrobe patch that equips a painted piece AND sets its matching base silhouette */
export function buildEquipPaintedPiecePatch(
  wardrobe: CapsuleWardrobeConfig,
  piece: PaintedPieceDesign
): Partial<CapsuleWardrobeConfig> {
  const slotDef = PAINTABLE_SLOT_MAP[piece.slotId];
  const nextBindings = {
    ...(wardrobe.paintedPieces ?? {}),
    [piece.slotId]: piece.id,
  };
  const nextSnapshots = {
    ...(wardrobe.paintedAssetSnapshots ?? {}),
    [piece.id]: compilePieceVectors(piece),
  };
  const patch: Partial<CapsuleWardrobeConfig> = {
    [slotDef.styleKey]: piece.baseStyleId,
    paintedPieces: nextBindings,
    paintedAssetSnapshots: nextSnapshots,
  };
  if (piece.baseTintHex && PAINTED_HEX_RE.test(piece.baseTintHex)) {
    (patch as Record<string, unknown>)[slotDef.colorKey] = piece.baseTintHex;
  }
  return patch;
}

/** Builds a wardrobe patch equipping every piece inside a PaintedAssetSet */
export function buildEquipPaintedSetPatch(
  wardrobe: CapsuleWardrobeConfig,
  set: PaintedAssetSet,
  library: PaintedAssetLibraryState = loadPaintedAssetLibrary()
): Partial<CapsuleWardrobeConfig> {
  let working: CapsuleWardrobeConfig = { ...wardrobe };
  const combined: Partial<CapsuleWardrobeConfig> = {};

  for (const pieceId of set.pieceIds) {
    const piece = library.pieces.find((p) => p.id === pieceId);
    if (!piece) continue;
    const patch = buildEquipPaintedPiecePatch(working, piece);
    Object.assign(combined, patch);
    working = { ...working, ...patch };
  }

  return combined;
}
