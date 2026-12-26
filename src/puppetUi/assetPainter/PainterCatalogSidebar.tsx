import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getStyleLabelForSlot,
  PAINTABLE_SLOT_DEFS,
  PAINTABLE_SLOT_MAP,
  PAINTABLE_WARDROBE_CATEGORIES,
} from '../../puppetEngine/paintedAssets';
import type {
  PaintableWardrobeSlotId,
  PaintedAssetLibraryState,
  PaintedAssetSet,
  PaintedCategoryId,
  PaintedGridResolution,
  PaintedPieceDesign,
  PaintedSetKind,
} from '../../puppetEngine/types';
import { renderPaintedPieceThumbnail } from './pieceMaskHelper';

interface PieceThumbProps {
  piece: PaintedPieceDesign;
}

const PieceVectorThumb: React.FC<PieceThumbProps> = ({ piece }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    renderPaintedPieceThumbnail(ref.current, piece, 'front');
  }, [piece]);

  return (
    <canvas
      ref={ref}
      width={96}
      height={96}
      className="w-11 h-11 shrink-0 rounded-md bg-[#0A1313] border border-[#1E302F]"
    />
  );
};

export interface PainterCatalogSidebarProps {
  library: PaintedAssetLibraryState;
  activePieceId: string;
  hasUnsavedChanges: boolean;
  onSelectPiece: (piece: PaintedPieceDesign) => void;
  onCreatePiece: (params: {
    slotId: PaintableWardrobeSlotId;
    baseStyleId: string;
    resolution: PaintedGridResolution;
    name: string;
  }) => void;
  onDuplicatePiece: (pieceId: string) => void;
  onDeletePiece: (pieceId: string) => void;
  onUpsertSet: (set: PaintedAssetSet) => void;
  onDeleteSet: (setId: string) => void;
  onEquipSet: (set: PaintedAssetSet) => void;
  onExportPackJson: (set?: PaintedAssetSet) => void;
  onImportPackJson: (jsonText: string) => void;
}

export const PainterCatalogSidebar: React.FC<PainterCatalogSidebarProps> = ({
  library,
  activePieceId,
  hasUnsavedChanges,
  onSelectPiece,
  onCreatePiece,
  onDuplicatePiece,
  onDeletePiece,
  onUpsertSet,
  onDeleteSet,
  onEquipSet,
  onExportPackJson,
  onImportPackJson,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'pieces' | 'sets'>('pieces');
  const [categoryFilter, setCategoryFilter] = useState<PaintedCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showNewPieceForm, setShowNewPieceForm] = useState<boolean>(false);
  const [newSlotId, setNewSlotId] = useState<PaintableWardrobeSlotId>('garment');
  const [newStyleId, setNewStyleId] = useState<string>('knit_sweater');
  const [newRes, setNewRes] = useState<PaintedGridResolution>(24);
  const [newName, setNewName] = useState<string>('');

  // Set creation / editing state
  const [showNewSetForm, setShowNewSetForm] = useState<boolean>(false);
  const [setName, setSetName] = useState<string>('');
  const [setKind, setSetKind] = useState<PaintedSetKind>('outfit_set');
  const [setDesc, setSetDesc] = useState<string>('');
  const [editingSetId, setEditingSetId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleChangeNewSlot = (slotId: PaintableWardrobeSlotId) => {
    setNewSlotId(slotId);
    const firstStyle = PAINTABLE_SLOT_MAP[slotId].styles[0]?.id ?? 'none';
    setNewStyleId(firstStyle);
  };

  const filteredPieces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return library.pieces.filter((piece) => {
      if (categoryFilter !== 'all') {
        const slotDef = PAINTABLE_SLOT_MAP[piece.slotId];
        if (slotDef.categoryId !== categoryFilter) return false;
      }
      if (q) {
        const slotLabel = PAINTABLE_SLOT_MAP[piece.slotId].label.toLowerCase();
        const styleLabel = getStyleLabelForSlot(piece.slotId, piece.baseStyleId).toLowerCase();
        return (
          piece.name.toLowerCase().includes(q) ||
          slotLabel.includes(q) ||
          styleLabel.includes(q)
        );
      }
      return true;
    });
  }, [library.pieces, categoryFilter, searchQuery]);

  const handleSubmitNewPiece = (e: React.FormEvent) => {
    e.preventDefault();
    onCreatePiece({
      slotId: newSlotId,
      baseStyleId: newStyleId,
      resolution: newRes,
      name: newName.trim() || `Custom ${getStyleLabelForSlot(newSlotId, newStyleId)}`,
    });
    setNewName('');
    setShowNewPieceForm(false);
  };

  const handleSubmitNewSet = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = setName.trim();
    if (!trimmed) return;
    const newSet: PaintedAssetSet = {
      id: `set_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 60),
      description: setDesc.trim() || undefined,
      kind: setKind,
      pieceIds: activePieceId ? [activePieceId] : [],
      isBuiltIn: false,
      updatedAt: Date.now(),
    };
    onUpsertSet(newSet);
    setSetName('');
    setSetDesc('');
    setShowNewSetForm(false);
    setEditingSetId(newSet.id);
  };

  const handleTogglePieceInSet = (set: PaintedAssetSet, pieceId: string) => {
    const exists = set.pieceIds.includes(pieceId);
    const nextIds = exists
      ? set.pieceIds.filter((id) => id !== pieceId)
      : [...set.pieceIds, pieceId];
    onUpsertSet({ ...set, pieceIds: nextIds });
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportPackJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside className="w-[272px] shrink-0 border-r border-[#1D2E2D] bg-[#0E1819] flex flex-col overflow-hidden">
      {/* Sidebar Header & Pieces/Sets Segmented Tabs */}
      <div className="p-3 border-b border-[#1D2E2D] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[#F7F1E5]">Wardrobe Catalog</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import Painted Asset Pack JSON"
              className="p-1.5 rounded-md border border-[#1E302F] bg-[#111E1F] text-[#8FA8A7] hover:text-[#F7F1E5] hover:border-[#324E4C] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onExportPackJson()}
              title="Export Full Library JSON Pack"
              className="p-1.5 rounded-md border border-[#1E302F] bg-[#111E1F] text-[#8FA8A7] hover:text-[#F7F1E5] hover:border-[#324E4C] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0A1313] border border-[#1E302F]">
          <button
            type="button"
            onClick={() => setSidebarTab('pieces')}
            data-testid="catalog-tab-pieces"
            className={`py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              sidebarTab === 'pieces'
                ? 'bg-[#D4603A]/20 text-[#F7C6A3] border border-[#D4603A]/60'
                : 'text-[#8FA8A7] hover:text-[#F7F1E5] border border-transparent'
            }`}
          >
            Pieces ({library.pieces.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('sets')}
            data-testid="catalog-tab-sets"
            className={`py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              sidebarTab === 'sets'
                ? 'bg-[#D4603A]/20 text-[#F7C6A3] border border-[#D4603A]/60'
                : 'text-[#8FA8A7] hover:text-[#F7F1E5] border border-transparent'
            }`}
          >
            Saved Sets ({library.sets.length})
          </button>
        </div>
      </div>

      {sidebarTab === 'pieces' ? (
        <>
          {/* Search + New Piece + Category Filters */}
          <div className="p-3 border-b border-[#1D2E2D] space-y-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#688281] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pieces..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[#0A1313] border border-[#1E302F] focus:border-[#52B3A6]/70 focus:outline-none text-[12px] text-[#F7F1E5] placeholder:text-[#5F7978]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowNewPieceForm((v) => !v)}
                data-testid="catalog-new-piece-btn"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>

            {/* Category Filter Buttons */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#1A2E2F] text-[#F7F1E5] border border-[#365654]'
                    : 'bg-[#0B1415] text-[#7D9796] hover:text-[#D5E3E1] border border-[#192827]'
                }`}
              >
                All
              </button>
              {PAINTABLE_WARDROBE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-[#1A2E2F] text-[#F7F1E5] border border-[#365654]'
                      : 'bg-[#0B1415] text-[#7D9796] hover:text-[#D5E3E1] border border-[#192827]'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>

            {/* Inline New Piece Form */}
            {showNewPieceForm && (
              <form
                onSubmit={handleSubmitNewPiece}
                className="pt-2.5 mt-1 border-t border-[#1D2E2D] space-y-2"
              >
                <div className="text-[11px] font-semibold text-[#E8D8C3]">New Handcrafted Piece</div>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Piece name (e.g. Espresso Knit)"
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1313] border border-[#243937] text-[12px] text-[#F7F1E5] focus:border-[#D4603A]/70 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={newSlotId}
                    onChange={(e) => handleChangeNewSlot(e.target.value as PaintableWardrobeSlotId)}
                    className="px-2 py-1.5 rounded-md bg-[#0A1313] border border-[#243937] text-[11px] text-[#F7F1E5] focus:outline-none"
                  >
                    {PAINTABLE_SLOT_DEFS.map((slot) => (
                      <option key={slot.slotId} value={slot.slotId}>
                        {slot.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newStyleId}
                    onChange={(e) => setNewStyleId(e.target.value)}
                    className="px-2 py-1.5 rounded-md bg-[#0A1313] border border-[#243937] text-[11px] text-[#F7F1E5] focus:outline-none"
                  >
                    {PAINTABLE_SLOT_MAP[newSlotId].styles.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  <div className="inline-flex items-center gap-1">
                    {([16, 24, 32] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setNewRes(r)}
                        className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer ${
                          newRes === r
                            ? 'bg-[#52B3A6]/20 text-[#9EE8DD] border border-[#52B3A6]/60'
                            : 'bg-[#0A1313] text-[#7D9796] border border-[#1E302F]'
                        }`}
                      >
                        {r}×{r}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowNewPieceForm(false)}
                      className="px-2 py-1 text-[11px] text-[#8FA8A7] hover:text-[#F7F1E5] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      data-testid="catalog-create-piece-submit"
                      className="px-2.5 py-1 rounded bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] text-[11px] font-semibold cursor-pointer"
                    >
                      Create
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Scrollable Piece Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#182726]">
            {filteredPieces.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-[12px] text-[#8FA8A7]">
                  No painted pieces match this category yet.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewPieceForm(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#182A2B] border border-[#2C4644] hover:border-[#D4603A]/60 text-[11px] font-semibold text-[#F7F1E5] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Piece</span>
                </button>
              </div>
            ) : (
              filteredPieces.map((piece) => {
                const selected = piece.id === activePieceId;
                const styleLabel = getStyleLabelForSlot(piece.slotId, piece.baseStyleId);
                const modeLabel = piece.vectorize.mode === 'smooth' ? 'Smooth Vector' : 'Crisp Vector';
                return (
                  <div
                    key={piece.id}
                    onClick={() => onSelectPiece(piece)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPiece(piece);
                      }
                    }}
                    data-testid={`catalog-piece-${piece.id}`}
                    className={`group px-3 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#172829] text-[#F7F1E5]'
                        : 'hover:bg-[#122021] text-[#C8DBD9]'
                    }`}
                  >
                    <PieceVectorThumb piece={piece} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12px] font-semibold truncate text-[#F7F1E5]">
                          {piece.name}
                          {selected && hasUnsavedChanges ? ' *' : ''}
                        </span>
                      </div>
                      {/* Quiet unboxed metadata with typographic separators */}
                      <div className="mt-0.5 text-[11px] text-[#829D9C] truncate">
                        <span>{styleLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {piece.resolution}×{piece.resolution}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#6B8584] truncate">
                        <span>{PAINTABLE_SLOT_MAP[piece.slotId].shortLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{modeLabel}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicatePiece(piece.id);
                        }}
                        title="Duplicate piece"
                        className="p-1 rounded hover:bg-[#223837] text-[#8FA8A7] hover:text-[#F7F1E5] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePiece(piece.id);
                        }}
                        title="Delete piece"
                        className="p-1 rounded hover:bg-[#351A16] text-[#8FA8A7] hover:text-[#F6B48C] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* Saved Sets & Component Groups Tab */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[#1D2E2D] space-y-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewSetForm((v) => !v)}
              data-testid="catalog-new-set-btn"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Create New Set</span>
            </button>

            {showNewSetForm && (
              <form onSubmit={handleSubmitNewSet} className="pt-2 space-y-2 border-t border-[#1D2E2D]">
                <input
                  type="text"
                  value={setName}
                  onChange={(e) => setSetName(e.target.value)}
                  placeholder="Set name (e.g. Autumn Uniform)"
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1313] border border-[#243937] text-[12px] text-[#F7F1E5] focus:border-[#D4603A]/70 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setSetKind('outfit_set')}
                    className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                      setKind === 'outfit_set'
                        ? 'bg-[#1C3031] text-[#F7F1E5] border border-[#52B3A6]/60'
                        : 'bg-[#0A1313] text-[#7D9796] border border-[#1E302F]'
                    }`}
                  >
                    Outfit Set
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetKind('component_group')}
                    className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                      setKind === 'component_group'
                        ? 'bg-[#1C3031] text-[#F7F1E5] border border-[#52B3A6]/60'
                        : 'bg-[#0A1313] text-[#7D9796] border border-[#1E302F]'
                    }`}
                  >
                    Piece Group
                  </button>
                </div>
                <input
                  type="text"
                  value={setDesc}
                  onChange={(e) => setSetDesc(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0A1313] border border-[#243937] text-[11px] text-[#D8E5E3] focus:outline-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewSetForm(false)}
                    className="px-2 py-1 text-[11px] text-[#8FA8A7] hover:text-[#F7F1E5] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded bg-[#D4603A] text-[#FFF9F2] text-[11px] font-semibold cursor-pointer"
                  >
                    Save Set
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#182726]">
            {library.sets.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#8FA8A7]">
                No saved sets yet. Group multiple painted pieces into outfits or per-component collections.
              </div>
            ) : (
              library.sets.map((set) => {
                const isEditing = editingSetId === set.id;
                const memberPieces = set.pieceIds
                  .map((id) => library.pieces.find((p) => p.id === id))
                  .filter((p): p is PaintedPieceDesign => Boolean(p));

                return (
                  <div key={set.id} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#F7F1E5] truncate">
                          {set.name}
                        </div>
                        <div className="text-[11px] text-[#7D9796]">
                          <span>{set.kind === 'outfit_set' ? 'Outfit Set' : 'Piece Group'}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">
                            {memberPieces.length} {memberPieces.length === 1 ? 'piece' : 'pieces'}
                          </span>
                        </div>
                        {set.description && (
                          <p className="mt-1 text-[11px] text-[#8FA8A7] leading-snug">
                            {set.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSet(set.id)}
                        title="Delete set"
                        className="p-1 rounded text-[#789291] hover:text-[#F6B48C] hover:bg-[#351A16] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Member thumbnails */}
                    {memberPieces.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {memberPieces.map((mp) => (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => onSelectPiece(mp)}
                            title={`Edit ${mp.name}`}
                            className="cursor-pointer hover:ring-1 hover:ring-[#D4603A] rounded-md"
                          >
                            <PieceVectorThumb piece={mp} />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Set Actions */}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onEquipSet(set)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#182B2C] hover:bg-[#213B3C] border border-[#2D4A48] text-[11px] font-semibold text-[#F7F1E5] cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[#F6B48C]" />
                        <span>Equip Set</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSetId(isEditing ? null : set.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#111E1F] hover:bg-[#192A2B] border border-[#1E302F] text-[11px] text-[#A9C2C0] cursor-pointer"
                      >
                        <Layers className="w-3 h-3" />
                        <span>{isEditing ? 'Done' : 'Pieces'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportPackJson(set)}
                        title="Export this set as JSON"
                        className="p-1.5 rounded bg-[#111E1F] hover:bg-[#192A2B] border border-[#1E302F] text-[#A9C2C0] hover:text-[#F7F1E5] cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Expandable Piece Membership Checklist */}
                    {isEditing && (
                      <div className="pt-2 border-t border-[#1A2B2A] space-y-1 max-h-40 overflow-y-auto">
                        {library.pieces.map((p) => {
                          const included = set.pieceIds.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleTogglePieceInSet(set, p.id)}
                              className={`w-full px-2 py-1 rounded text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                                included
                                  ? 'bg-[#192D2E] text-[#F7F1E5]'
                                  : 'hover:bg-[#122021] text-[#8FA8A7]'
                              }`}
                            >
                              <span className="truncate">
                                {p.name} · {PAINTABLE_SLOT_MAP[p.slotId].shortLabel}
                              </span>
                              {included && <Check className="w-3.5 h-3.5 text-[#52B3A6] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
