import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileJson,
  Film,
  Image as ImageIcon,
  Package,
  Upload,
} from 'lucide-react';
import {
  ExportActionTile,
  ExportImportPane,
  ExportModalShell,
  ExportPrimaryBanner,
  type ExportNavTab,
} from '../shell';
import {
  ENGINE_VERSION,
  getPuppetExportModuleRecords,
} from './puppetExport/runtimeBundle';

type ExportTab = 'asset' | 'runtime' | 'import';

export interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  assetLabel?: string;
  assetSubtitle?: string;
  // Tab 1: Active Asset Exports
  onCopyRigJson: () => void;
  onDownloadRigJson: () => void;
  onDownloadSvg: () => void;
  onDownloadTransparentSpriteSheetPng: () => void;
  onDownloadSpriteStripPng: () => void;
  activeClipName: string;
  activeClipCount: number;
  onDownloadActiveClipJson: () => void;
  onCopyActiveClipJson: () => void;
  onDownloadAllClipsJson: () => void;
  // Tab 2: Game Runtime ZIP
  onDownloadRuntimeZip: () => void;
  onStatusMessage?: (msg: string) => void;
  // Tab 3: Import JSON
  onImportJson: (jsonText: string) => void;
  onImportAnimationsJson: (jsonText: string) => void;
}

export function ExportModal({
  isOpen,
  onClose,
  assetLabel = 'Character Rig',
  assetSubtitle = 'style4-capsule-v1 · L01–L16',
  onCopyRigJson,
  onDownloadRigJson,
  onDownloadSvg,
  onDownloadTransparentSpriteSheetPng,
  onDownloadSpriteStripPng,
  activeClipName,
  activeClipCount,
  onDownloadActiveClipJson,
  onCopyActiveClipJson,
  onDownloadAllClipsJson,
  onDownloadRuntimeZip,
  onStatusMessage,
  onImportJson,
  onImportAnimationsJson,
}: ExportModalProps) {
  const [activeTab, setActiveTab] = useState<ExportTab>('asset');
  const [railStatus, setRailStatus] = useState<string | null>(null);

  const moduleCount = useMemo(
    () => (isOpen ? getPuppetExportModuleRecords().length : 0),
    [isOpen]
  );

  const tabs: ExportNavTab<ExportTab>[] = [
    { id: 'asset', label: 'Export Asset', icon: Download, testId: 'export-tab-asset' },
    { id: 'runtime', label: 'Game Runtime', icon: Package, testId: 'export-tab-runtime' },
    { id: 'import', label: 'Import', icon: Upload, testId: 'export-tab-import' },
  ];

  const notify = (msg: string) => {
    setRailStatus(msg);
    onStatusMessage?.(msg);
  };

  return (
    <ExportModalShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="export-modal-title"
      title="Character Export"
      assetLabel={assetLabel}
      assetSubtitle={assetSubtitle}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      statusMessage={railStatus}
    >
      {activeTab === 'asset' && (
        <div className="space-y-5">
          {/* Character Data & Vector Formats */}
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
              Character Preset &amp; Vector Art
            </h3>

            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <ExportActionTile
                  title="Character Preset (.json)"
                  subtitle="Portable style4-capsule-v1 wardrobe, colors & rig"
                  icon={FileJson}
                  accentClass="text-[#52B3A6]"
                  onClick={() => {
                    onDownloadRigJson();
                    notify('Saved character preset (.json)');
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onCopyRigJson();
                  notify('Copied character preset JSON');
                }}
                title="Copy preset JSON to clipboard"
                className="px-3.5 rounded-xl border border-white/[0.08] bg-[#101C1D] hover:bg-[#162728] hover:border-white/[0.18] text-[#B8CBC9] hover:text-[#F7F1E5] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <Copy className="w-4 h-4 text-[#E3B261]" />
                <span className="text-[10px] font-medium">Copy</span>
              </button>
            </div>

            <ExportActionTile
              title="4-Way Vector Turnaround (.svg)"
              subtitle="Crisp scalable vector sheet across SE / SW / NW / NE"
              icon={ImageIcon}
              accentClass="text-[#E3B261]"
              fullWidth
              onClick={() => {
                onDownloadSvg();
                notify('Exported 4-way vector turnaround (.svg)');
              }}
            />
          </div>

          {/* Animation Sprites & Sheets */}
          <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
              Sprites &amp; Animation Sheets
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ExportActionTile
                title="Transparent Sprite Sheet (.png)"
                subtitle={`Uniform frame grid · ${activeClipName}`}
                icon={ImageIcon}
                accentClass="text-[#7DD4C8]"
                onClick={() => {
                  onDownloadTransparentSpriteSheetPng();
                  notify(`Exported ${activeClipName} sprite sheet (.png)`);
                }}
              />
              <ExportActionTile
                title="Contact Strip (.png)"
                subtitle={`Labeled frame strip · ${activeClipName}`}
                icon={Film}
                accentClass="text-[#52B3A6]"
                onClick={() => {
                  onDownloadSpriteStripPng();
                  notify(`Exported ${activeClipName} contact strip (.png)`);
                }}
              />
            </div>

            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <ExportActionTile
                  title={`Active Clip JSON · ${activeClipName}`}
                  subtitle="Single style4-anim-v1 action clip"
                  icon={FileJson}
                  accentClass="text-[#52B3A6]"
                  onClick={() => {
                    onDownloadActiveClipJson();
                    notify(`Saved ${activeClipName} clip (.json)`);
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onCopyActiveClipJson();
                  notify(`Copied ${activeClipName} clip JSON`);
                }}
                title="Copy active clip JSON to clipboard"
                className="px-3.5 rounded-xl border border-white/[0.08] bg-[#101C1D] hover:bg-[#162728] hover:border-white/[0.18] text-[#B8CBC9] hover:text-[#F7F1E5] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <Copy className="w-4 h-4 text-[#E3B261]" />
                <span className="text-[10px] font-medium">Copy</span>
              </button>
            </div>

            <ExportActionTile
              title="Full Animation Sheet (.json)"
              subtitle={`All ${activeClipCount} starter & custom action clips`}
              icon={Film}
              accentClass="text-[#7DD4C8]"
              fullWidth
              onClick={() => {
                onDownloadAllClipsJson();
                notify(`Saved all ${activeClipCount} clips (.json)`);
              }}
            />
          </div>
        </div>
      )}

      {activeTab === 'runtime' && (
        <div className="space-y-5">
          <ExportPrimaryBanner
            title="Character Game Runtime"
            meta={`${moduleCount} modules · ${ENGINE_VERSION}`}
            description="Single self-contained ZIP bundling the 16-layer puppet engine, Canvas2D renderer, PixiJS v8 adapter, handcrafted painted assets, and all saved cast presets."
            primaryLabel="Download Game Runtime (.zip)"
            primarySublabel="Includes engine modules, PixiJS adapter, presets & painted assets"
            primaryIcon={Package}
            onPrimaryClick={() => {
              onDownloadRuntimeZip();
              notify('Downloaded character game runtime (.zip)');
            }}
          />

          <div className="rounded-xl border border-white/[0.07] bg-[#0B1414] px-4 py-3 flex items-center justify-between gap-4 text-[11.5px] text-[#8FA8A7]">
            <span>Active Clip Included</span>
            <span className="font-mono text-[#DCE6E4] truncate">
              {activeClipName} · {activeClipCount} total clips
            </span>
          </div>
        </div>
      )}

      {activeTab === 'import' && (
        <ExportImportPane
          heading="Import Character or Action JSON"
          description={
            <>
              Drop or paste a <span className="font-mono text-[#F7F1E5]/82">style4-capsule-v1</span>{' '}
              character preset or a{' '}
              <span className="font-mono text-[#F7F1E5]/82">style4-anim-v1</span> animation sheet.
            </>
          }
          dropzoneLabel="Drop character or animation JSON here, or click to browse"
          dropzoneHint="Supports saved character presets and animation sheets (.json)"
          pastePlaceholder="Paste style4-capsule-v1 or style4-anim-v1 JSON here..."
          pasteAriaLabel="Paste Style 4 preset or animation JSON"
          submitLabel="Import Pasted JSON"
          onImportText={(text) => {
            if (text.includes('"style4-anim-v1"')) {
              onImportAnimationsJson(text);
            } else {
              onImportJson(text);
            }
            onClose();
          }}
        />
      )}
    </ExportModalShell>
  );
}
