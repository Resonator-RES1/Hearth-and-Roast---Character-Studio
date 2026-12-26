import React, { useCallback, useEffect, useState } from 'react';
import {
  addCustomPainterSwatch,
  buildEquipPaintedPiecePatch,
  buildEquipPaintedSetPatch,
  buildPaintedAssetPackJson,
  buildStandalonePieceSvg,
  compilePieceVectors,
  createBlankPixels,
  createNewPaintedPiece,
  deletePaintedPiece,
  deletePaintedAssetSet,
  duplicatePaintedPiece,
  flipPixelsHorizontal,
  loadPaintedAssetLibrary,
  PAINTABLE_SLOT_MAP,
  parsePaintedAssetPackJson,
  removeCustomPainterSwatch,
  resamplePixels,
  savePaintedAssetLibrary,
  subscribePaintedAssetLibrary,
  upsertPaintedAssetSet,
  upsertPaintedPiece,
} from '../../puppetEngine/paintedAssets';
import {
  DEFAULT_PHYSICS,
  DEFAULT_POSE,
  DEFAULT_PRESET,
  DEFAULT_PROPORTIONS,
} from '../../puppetEngine/constants';
import { loadStudioData, saveStudioData, type PersistedStudioData } from '../../puppetEngine/storage';
import type {
  PaintableWardrobeSlotId,
  PaintedAssetLibraryState,
  PaintedAssetSet,
  PaintedCanvasSide,
  PaintedGridResolution,
  PaintedPieceDesign,
  VectorizeMode,
} from '../../puppetEngine/types';
import { playStudioSfx, triggerFileDownload, unlockStudioAudio } from '../../shell';
import { PainterCatalogSidebar } from './PainterCatalogSidebar';
import { PainterPreviewInspector } from './PainterPreviewInspector';
import { PixelVectorCanvas } from './PixelVectorCanvas';

export interface PainterLaunchTarget {
  slotId: PaintableWardrobeSlotId;
  baseStyleId?: string;
  pieceId?: string;
  baseTintHex?: string;
}

export interface AssetPainterWorkbenchProps {
  launchTarget?: PainterLaunchTarget | null;
  onClearLaunchTarget?: () => void;
  onNavigateToPuppets?: () => void;
}

const MAX_UNDO_STEPS = 60;

interface PieceHistorySnapshot {
  resolution: PaintedGridResolution;
  palette: string[];
  frontPixels: number[];
  backPixels: number[];
}

function captureSnapshot(p: PaintedPieceDesign): PieceHistorySnapshot {
  return {
    resolution: p.resolution,
    palette: [...p.palette],
    frontPixels: [...p.frontPixels],
    backPixels: [...p.backPixels],
  };
}

export const AssetPainterWorkbench: React.FC<AssetPainterWorkbenchProps> = ({
  launchTarget,
  onClearLaunchTarget,
  onNavigateToPuppets,
}) => {
  const [library, setLibrary] = useState<PaintedAssetLibraryState>(() => loadPaintedAssetLibrary());
  const [draft, setDraft] = useState<PaintedPieceDesign>(() => {
    const initial = loadPaintedAssetLibrary();
    return initial.pieces[0] ?? createNewPaintedPiece({ slotId: 'garment', baseStyleId: 'knit_sweater' });
  });
  const [activeSide, setActiveSide] = useState<PaintedCanvasSide>('front');
  const [activeColor, setActiveColor] = useState<string>('#C85A3A');
  const [recentColors, setRecentColors] = useState<string[]>(['#C85A3A', '#F4E8D6', '#4E342A', '#D9A13B']);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [undoStack, setUndoStack] = useState<PieceHistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<PieceHistorySnapshot[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Keep synchronized with external library updates
  useEffect(() => {
    return subscribePaintedAssetLibrary((nextLib) => {
      setLibrary(nextLib);
    });
  }, []);

  // Handle direct jump from Puppet Studio ("Paint This Piece")
  useEffect(() => {
    if (!launchTarget) return;
    const lib = loadPaintedAssetLibrary();
    if (launchTarget.pieceId) {
      const existing = lib.pieces.find((p) => p.id === launchTarget.pieceId);
      if (existing) {
        setDraft(compilePieceVectors({ ...existing }));
        setActiveSide('front');
        setUndoStack([]);
        setRedoStack([]);
        setHasUnsavedChanges(false);
        onClearLaunchTarget?.();
        return;
      }
    }
    const fresh = createNewPaintedPiece({
      slotId: launchTarget.slotId,
      baseStyleId: launchTarget.baseStyleId,
      baseTintHex: launchTarget.baseTintHex,
      resolution: 24,
    });
    const nextLib = upsertPaintedPiece(fresh);
    setLibrary(nextLib);
    setDraft(fresh);
    setActiveSide('front');
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(false);
    showToast(`Created new ${PAINTABLE_SLOT_MAP[fresh.slotId].label} canvas`);
    onClearLaunchTarget?.();
  }, [launchTarget, onClearLaunchTarget, showToast]);

  const handleSelectColor = useCallback((hex: string) => {
    const clean = hex.toUpperCase();
    setActiveColor(clean);
    setRecentColors((prev) => [clean, ...prev.filter((c) => c !== clean)].slice(0, 10));
  }, []);

  const pushUndo = useCallback((current: PaintedPieceDesign) => {
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), captureSnapshot(current)]);
    setRedoStack([]);
  }, []);

  const handleSelectPiece = useCallback(
    (piece: PaintedPieceDesign) => {
      if (hasUnsavedChanges) {
        upsertPaintedPiece(draft);
      }
      setDraft(compilePieceVectors({ ...piece }));
      setActiveSide('front');
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(false);
    },
    [draft, hasUnsavedChanges]
  );

  const handleCreatePiece = useCallback(
    (params: {
      slotId: PaintableWardrobeSlotId;
      baseStyleId: string;
      resolution: PaintedGridResolution;
      name: string;
    }) => {
      if (hasUnsavedChanges) {
        upsertPaintedPiece(draft);
      }
      const created = createNewPaintedPiece(params);
      const nextLib = upsertPaintedPiece(created);
      setLibrary(nextLib);
      setDraft(created);
      setActiveSide('front');
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(false);
      showToast(`Created "${created.name}"`);
    },
    [draft, hasUnsavedChanges, showToast]
  );

  const handleDuplicatePiece = useCallback(
    (pieceId: string) => {
      const copy = duplicatePaintedPiece(pieceId);
      if (copy) {
        setDraft(copy);
        setUndoStack([]);
        setRedoStack([]);
        setHasUnsavedChanges(false);
        showToast(`Duplicated "${copy.name}"`);
      }
    },
    [showToast]
  );

  const handleDeletePiece = useCallback(
    (pieceId: string) => {
      const nextLib = deletePaintedPiece(pieceId);
      setLibrary(nextLib);
      if (draft.id === pieceId) {
        const fallback =
          nextLib.pieces[0] ?? createNewPaintedPiece({ slotId: 'garment', baseStyleId: 'knit_sweater' });
        setDraft(fallback);
        setUndoStack([]);
        setRedoStack([]);
        setHasUnsavedChanges(false);
      }
      showToast('Deleted piece');
    },
    [draft.id, showToast]
  );

  // Live stroke preview (updates vectors immediately without polluting undo stack per pixel)
  const handlePreviewPixels = useCallback(
    (nextPixels: number[], nextPalette: string[], side: PaintedCanvasSide) => {
      setDraft((prev) =>
        compilePieceVectors({
          ...prev,
          palette: nextPalette,
          frontPixels: side === 'front' ? nextPixels : prev.frontPixels,
          backPixels: side === 'back' ? nextPixels : prev.backPixels,
        })
      );
      setHasUnsavedChanges(true);
    },
    []
  );

  // Commit completed stroke to undo stack
  const handleCommitPixels = useCallback(
    (nextPixels: number[], nextPalette: string[], side: PaintedCanvasSide) => {
      setDraft((prev) => {
        pushUndo(prev);
        return compilePieceVectors({
          ...prev,
          palette: nextPalette,
          frontPixels: side === 'front' ? nextPixels : prev.frontPixels,
          backPixels: side === 'back' ? nextPixels : prev.backPixels,
        });
      });
      setHasUnsavedChanges(true);
    },
    [pushUndo]
  );

  const handleCopyFrontToBack = useCallback(() => {
    setDraft((prev) => {
      pushUndo(prev);
      return compilePieceVectors({
        ...prev,
        backPixels: [...prev.frontPixels],
      });
    });
    setHasUnsavedChanges(true);
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.75);
    showToast('Copied Front design to Back side');
  }, [pushUndo, showToast]);

  const handleFlipHorizontal = useCallback(() => {
    setDraft((prev) => {
      pushUndo(prev);
      const flipped = flipPixelsHorizontal(
        activeSide === 'front' ? prev.frontPixels : prev.backPixels,
        prev.resolution
      );
      return compilePieceVectors({
        ...prev,
        frontPixels: activeSide === 'front' ? flipped : prev.frontPixels,
        backPixels: activeSide === 'back' ? flipped : prev.backPixels,
      });
    });
    setHasUnsavedChanges(true);
  }, [activeSide, pushUndo]);

  const handleClearSide = useCallback(() => {
    setDraft((prev) => {
      pushUndo(prev);
      const blank = createBlankPixels(prev.resolution);
      return compilePieceVectors({
        ...prev,
        frontPixels: activeSide === 'front' ? blank : prev.frontPixels,
        backPixels: activeSide === 'back' ? blank : prev.backPixels,
      });
    });
    setHasUnsavedChanges(true);
    showToast(`Cleared ${activeSide} canvas`);
  }, [activeSide, pushUndo, showToast]);

  const handleChangeVectorize = useCallback(
    (patch: { mode?: VectorizeMode; smoothness?: number }) => {
      setDraft((prev) =>
        compilePieceVectors({
          ...prev,
          vectorize: {
            mode: patch.mode ?? prev.vectorize.mode,
            smoothness: patch.smoothness ?? prev.vectorize.smoothness,
          },
        })
      );
      setHasUnsavedChanges(true);
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const last = prevUndo[prevUndo.length - 1];
      setDraft((curr) => {
        setRedoStack((prevRedo) => [...prevRedo.slice(-(MAX_UNDO_STEPS - 1)), captureSnapshot(curr)]);
        return compilePieceVectors({
          ...curr,
          resolution: last.resolution,
          palette: [...last.palette],
          frontPixels: [...last.frontPixels],
          backPixels: [...last.backPixels],
        });
      });
      setHasUnsavedChanges(true);
      return prevUndo.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      setDraft((curr) => {
        setUndoStack((prevUndo) => [...prevUndo.slice(-(MAX_UNDO_STEPS - 1)), captureSnapshot(curr)]);
        return compilePieceVectors({
          ...curr,
          resolution: next.resolution,
          palette: [...next.palette],
          frontPixels: [...next.frontPixels],
          backPixels: [...next.backPixels],
        });
      });
      setHasUnsavedChanges(true);
      return prevRedo.slice(0, -1);
    });
  }, []);

  const handleUpdatePieceMeta = useCallback(
    (patch: {
      name?: string;
      slotId?: PaintableWardrobeSlotId;
      baseStyleId?: string;
      baseTintHex?: string;
    }) => {
      setDraft((prev) => {
        const nextSlot = patch.slotId ?? prev.slotId;
        if (!PAINTABLE_SLOT_MAP[nextSlot].supportsBackSide) {
          setActiveSide('front');
        }
        return {
          ...prev,
          ...patch,
        };
      });
      setHasUnsavedChanges(true);
    },
    []
  );

  const handleChangeResolution = useCallback(
    (nextRes: PaintedGridResolution) => {
      if (nextRes === draft.resolution) return;
      setDraft((prev) => {
        pushUndo(prev);
        return compilePieceVectors({
          ...prev,
          resolution: nextRes,
          frontPixels: resamplePixels(prev.frontPixels, prev.resolution, nextRes),
          backPixels: resamplePixels(prev.backPixels, prev.resolution, nextRes),
        });
      });
      setHasUnsavedChanges(true);
      showToast(`Resampled grid to ${nextRes}×${nextRes} & re-vectorized`);
    },
    [draft.resolution, pushUndo, showToast]
  );

  const handleSavePiece = useCallback(() => {
    const nextLib = upsertPaintedPiece(draft);
    const saved = nextLib.pieces.find((p) => p.id === draft.id);
    if (saved) setDraft(saved);
    setLibrary(nextLib);
    setHasUnsavedChanges(false);
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    showToast(`Saved "${draft.name}" (${draft.frontVectors.length + draft.backVectors.length} vector paths)`);
  }, [draft, showToast]);

  const getOrCreateStudioData = useCallback((): PersistedStudioData => {
    return (
      loadStudioData() ?? {
        finish: DEFAULT_PRESET.finish,
        proportions: { ...DEFAULT_PROPORTIONS },
        wardrobe: { ...DEFAULT_PRESET.wardrobe },
        physics: { ...DEFAULT_PHYSICS },
        pose: { ...DEFAULT_POSE },
        capturedKeyframes: [],
        customPresets: [],
      }
    );
  }, []);

  const handleEquipInPuppetStudio = useCallback(() => {
    const nextLib = upsertPaintedPiece(draft);
    const saved = nextLib.pieces.find((p) => p.id === draft.id) ?? compilePieceVectors(draft);
    setLibrary(nextLib);
    setHasUnsavedChanges(false);

    // Persist directly onto the active Puppet Studio character state so switching to Puppets equips it immediately
    const studioData = getOrCreateStudioData();
    const patch = buildEquipPaintedPiecePatch(studioData.wardrobe, saved);
    saveStudioData({
      ...studioData,
      wardrobe: { ...studioData.wardrobe, ...patch },
    });

    unlockStudioAudio();
    playStudioSfx('switch_mode', 0.85);
    if (onNavigateToPuppets) {
      onNavigateToPuppets();
    } else {
      showToast(`Equipped "${saved.name}" on active character`);
    }
  }, [draft, getOrCreateStudioData, onNavigateToPuppets, showToast]);

  const handleEquipSet = useCallback(
    (set: PaintedAssetSet) => {
      if (hasUnsavedChanges) {
        upsertPaintedPiece(draft);
        setHasUnsavedChanges(false);
      }
      const lib = loadPaintedAssetLibrary();
      const studioData = getOrCreateStudioData();
      const patch = buildEquipPaintedSetPatch(studioData.wardrobe, set, lib);
      saveStudioData({
        ...studioData,
        wardrobe: { ...studioData.wardrobe, ...patch },
      });
      unlockStudioAudio();
      playStudioSfx('switch_mode', 0.85);
      if (onNavigateToPuppets) {
        onNavigateToPuppets();
      } else {
        showToast(`Equipped set "${set.name}" in Cast Stage`);
      }
    },
    [draft, getOrCreateStudioData, hasUnsavedChanges, onNavigateToPuppets, showToast]
  );

  const handleExportPackJson = useCallback(
    (set?: PaintedAssetSet) => {
      const lib = hasUnsavedChanges ? upsertPaintedPiece(draft) : loadPaintedAssetLibrary();
      if (set) {
        const setPieces = set.pieceIds
          .map((id) => lib.pieces.find((p) => p.id === id))
          .filter((p): p is PaintedPieceDesign => Boolean(p));
        const json = buildPaintedAssetPackJson({ pieces: setPieces, sets: [set] });
        const slug = set.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        triggerFileDownload(`hearth-roast-set-${slug}.json`, json, 'application/json;charset=utf-8');
        showToast(`Exported set "${set.name}"`);
      } else {
        const json = buildPaintedAssetPackJson({
          pieces: lib.pieces,
          sets: lib.sets,
          customSwatches: lib.customSwatches,
        });
        triggerFileDownload(
          'hearth-roast-painted-wardrobe-pack.json',
          json,
          'application/json;charset=utf-8'
        );
        showToast(`Exported ${lib.pieces.length} pieces & ${lib.sets.length} sets`);
      }
    },
    [draft, hasUnsavedChanges, showToast]
  );

  const handleImportPackJson = useCallback(
    (jsonText: string) => {
      try {
        const imported = parsePaintedAssetPackJson(jsonText);
        const curr = loadPaintedAssetLibrary();
        const pieceMap = new Map(curr.pieces.map((p) => [p.id, p]));
        for (const p of imported.pieces) pieceMap.set(p.id, p);

        const setMap = new Map(curr.sets.map((s) => [s.id, s]));
        for (const s of imported.sets) setMap.set(s.id, s);

        const nextLib = savePaintedAssetLibrary({
          ...curr,
          pieces: Array.from(pieceMap.values()),
          sets: Array.from(setMap.values()),
          customSwatches: Array.from(new Set([...imported.customSwatches, ...curr.customSwatches])).slice(
            0,
            24
          ),
        });
        setLibrary(nextLib);
        if (imported.pieces[0]) {
          setDraft(imported.pieces[0]);
          setUndoStack([]);
          setRedoStack([]);
          setHasUnsavedChanges(false);
        }
        showToast(`Imported ${imported.pieces.length} pieces & ${imported.sets.length} sets`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import asset pack');
      }
    },
    [showToast]
  );

  const handleDownloadPieceSvg = useCallback(() => {
    const svg = buildStandalonePieceSvg(draft, activeSide, 512);
    const slug = draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(`${slug}-${activeSide}-vector.svg`, svg, 'image/svg+xml;charset=utf-8');
    showToast(`Exported scalable vector SVG (${activeSide})`);
  }, [draft, activeSide, showToast]);

  const handleDownloadPieceJson = useCallback(() => {
    const json = buildPaintedAssetPackJson({ pieces: [draft], sets: [] });
    const slug = draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(`${slug}.json`, json, 'application/json;charset=utf-8');
    showToast(`Exported "${draft.name}" JSON`);
  }, [draft, showToast]);

  const supportsBackSide = PAINTABLE_SLOT_MAP[draft.slotId].supportsBackSide;

  return (
    <div
      className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-[#0A1313] relative"
      data-testid="asset-painter-workbench"
    >
      <PainterCatalogSidebar
        library={library}
        activePieceId={draft.id}
        hasUnsavedChanges={hasUnsavedChanges}
        onSelectPiece={handleSelectPiece}
        onCreatePiece={handleCreatePiece}
        onDuplicatePiece={handleDuplicatePiece}
        onDeletePiece={handleDeletePiece}
        onUpsertSet={(set) => setLibrary(upsertPaintedAssetSet(set))}
        onDeleteSet={(id) => setLibrary(deletePaintedAssetSet(id))}
        onEquipSet={handleEquipSet}
        onExportPackJson={handleExportPackJson}
        onImportPackJson={handleImportPackJson}
      />

      <PixelVectorCanvas
        piece={draft}
        activeSide={activeSide}
        supportsBackSide={supportsBackSide}
        onChangeSide={setActiveSide}
        activeColor={activeColor}
        onPickColor={handleSelectColor}
        onCommitPixels={handleCommitPixels}
        onPreviewPixels={handlePreviewPixels}
        onCopyFrontToBack={handleCopyFrontToBack}
        onFlipHorizontal={handleFlipHorizontal}
        onClearSide={handleClearSide}
        onChangeVectorize={handleChangeVectorize}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        undoCount={undoStack.length}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      <PainterPreviewInspector
        piece={draft}
        activeSide={activeSide}
        activeColor={activeColor}
        recentColors={recentColors}
        customSwatches={library.customSwatches}
        hasUnsavedChanges={hasUnsavedChanges}
        onSelectColor={handleSelectColor}
        onAddCustomSwatch={(hex) => setLibrary(addCustomPainterSwatch(hex))}
        onRemoveCustomSwatch={(hex) => setLibrary(removeCustomPainterSwatch(hex))}
        onUpdatePieceMeta={handleUpdatePieceMeta}
        onChangeResolution={handleChangeResolution}
        onSavePiece={handleSavePiece}
        onEquipInPuppetStudio={handleEquipInPuppetStudio}
        onDownloadPieceSvg={handleDownloadPieceSvg}
        onDownloadPieceJson={handleDownloadPieceJson}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-lg bg-[#142425] border border-[#52B3A6]/60 text-[12px] font-medium text-[#F7F1E5] shadow-[0_12px_32px_rgba(0,0,0,0.45)] z-50"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
