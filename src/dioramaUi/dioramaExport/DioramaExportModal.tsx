import React, { useMemo, useState } from 'react';
import {
  Box,
  Copy,
  Download,
  FileJson,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Package,
  Upload,
} from 'lucide-react';
import {
  ExportActionTile,
  ExportImportPane,
  ExportModalShell,
  ExportPrimaryBanner,
  type ExportNavTab,
} from '../../shell';
import { DIORAMA_ENGINE_VERSION, type DioramaExportDomain } from './dioramaExportCore';
import { getDioramaExportModuleRecords } from './dioramaRuntimeBundle';

type ExportTab = 'asset' | 'runtime' | 'import';

export interface DioramaExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  domain: DioramaExportDomain;
  assetLabel: string;
  assetSubtitle: string;
  activePackName: string;
  slotCount: number;
  modifiedSlotCount: number;
  // Tab 1: Active Asset Exports
  onDownloadConfigJson: () => void;
  onCopyConfigJson: () => void;
  onDownloadObjMesh: () => void;
  onDownloadTransparentPng: () => void;
  onDownloadTurnaroundPng: () => void;
  onDownloadBlueprintOverridesJson: () => void;
  onCopyBlueprintOverridesJson: () => void;
  // Tab 2: Game Runtime ZIP
  onDownloadStarterKitZip: () => void;
  // Tab 3: Import JSON
  onImportJson: (jsonText: string) => void;
}

export const DioramaExportModal: React.FC<DioramaExportModalProps> = ({
  isOpen,
  onClose,
  domain,
  assetLabel,
  assetSubtitle,
  activePackName,
  slotCount,
  modifiedSlotCount,
  onDownloadConfigJson,
  onCopyConfigJson,
  onDownloadObjMesh,
  onDownloadTransparentPng,
  onDownloadTurnaroundPng,
  onDownloadBlueprintOverridesJson,
  onCopyBlueprintOverridesJson,
  onDownloadStarterKitZip,
  onImportJson,
}) => {
  const [activeTab, setActiveTab] = useState<ExportTab>('asset');
  const [railStatus, setRailStatus] = useState<string | null>(null);

  const isRooms = domain === 'rooms';
  const domainNoun = isRooms ? 'Room' : 'Prop';
  const domainTitle = isRooms ? 'Room Architect' : 'Object Gallery';

  const moduleCount = useMemo(
    () => (isOpen ? getDioramaExportModuleRecords(domain).length : 0),
    [isOpen, domain]
  );

  const tabs: ExportNavTab<ExportTab>[] = [
    { id: 'asset', label: 'Export Asset', icon: Download, testId: 'export-tab-asset' },
    { id: 'runtime', label: 'Game Runtime', icon: Package, testId: 'export-tab-runtime' },
    { id: 'import', label: 'Import', icon: Upload, testId: 'export-tab-import' },
  ];

  return (
    <ExportModalShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="diorama-export-modal-title"
      title={`${domainTitle} Export`}
      assetLabel={assetLabel}
      assetSubtitle={assetSubtitle}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      statusMessage={railStatus}
      modalTestId={`diorama-export-modal-${domain}`}
      closeTestId="diorama-export-close"
    >
      {activeTab === 'asset' && (
        <div className="space-y-5">
          {/* Primary Data Rows with Inline Copy */}
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
              Configuration &amp; Material Overrides
            </h3>

            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <ExportActionTile
                  title={`${domainNoun} Config (.json)`}
                  subtitle="Specimen settings, active pack, and camera framing"
                  icon={FileJson}
                  accentClass="text-[#52B3A6]"
                  testId="export-config-json"
                  onClick={() => {
                    onDownloadConfigJson();
                    setRailStatus(`Saved ${domainNoun.toLowerCase()} config (.json)`);
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onCopyConfigJson();
                  setRailStatus(`Copied ${domainNoun.toLowerCase()} config JSON`);
                }}
                title="Copy config JSON to clipboard"
                data-testid="export-copy-config-json"
                className="px-3.5 rounded-xl border border-white/[0.08] bg-[#101C1D] hover:bg-[#162728] hover:border-white/[0.18] text-[#B8CBC9] hover:text-[#F7F1E5] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <Copy className="w-4 h-4 text-[#E3B261]" />
                <span className="text-[10px] font-medium">Copy</span>
              </button>
            </div>

            {slotCount > 0 && (
              <div className="flex items-stretch gap-2">
                <div className="flex-1 min-w-0">
                  <ExportActionTile
                    title="Blueprint Material Overrides (.json)"
                    subtitle={`${activePackName} · ${slotCount} slots · ${
                      modifiedSlotCount > 0 ? `${modifiedSlotCount} customized` : 'defaults'
                    }`}
                    icon={Layers}
                    accentClass="text-[#7DD4C8]"
                    testId="export-blueprint-overrides-json"
                    onClick={() => {
                      onDownloadBlueprintOverridesJson();
                      setRailStatus('Saved Blueprint overrides (.json)');
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCopyBlueprintOverridesJson();
                    setRailStatus('Copied Blueprint overrides JSON');
                  }}
                  title="Copy Blueprint overrides JSON to clipboard"
                  data-testid="export-copy-blueprint-overrides"
                  className="px-3.5 rounded-xl border border-white/[0.08] bg-[#101C1D] hover:bg-[#162728] hover:border-white/[0.18] text-[#B8CBC9] hover:text-[#F7F1E5] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <Copy className="w-4 h-4 text-[#E3B261]" />
                  <span className="text-[10px] font-medium">Copy</span>
                </button>
              </div>
            )}
          </div>

          {/* Visual & 3D Asset Formats */}
          <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8FA8A7]">
              Mesh &amp; Render Formats
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ExportActionTile
                title="3D Geometry (.obj)"
                subtitle="Wavefront mesh with material groups"
                icon={Box}
                accentClass="text-[#D4603A]"
                testId="export-obj-mesh"
                onClick={() => {
                  onDownloadObjMesh();
                  setRailStatus('Exported Wavefront OBJ mesh');
                }}
              />
              <ExportActionTile
                title="Transparent Cutout (.png)"
                subtitle="Alpha-channel isolated render"
                icon={ImageIcon}
                accentClass="text-[#7DD4C8]"
                testId="export-transparent-png"
                onClick={() => {
                  onDownloadTransparentPng();
                  setRailStatus('Exported transparent cutout PNG');
                }}
              />
              <ExportActionTile
                title="4-Angle Turnaround (.png)"
                subtitle="SE / SW / NW / NE orthographic sheet"
                icon={Grid2x2}
                accentClass="text-[#E3B261]"
                testId="export-turnaround-png"
                fullWidth
                onClick={() => {
                  onDownloadTurnaroundPng();
                  setRailStatus('Exported 4-angle turnaround PNG');
                }}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'runtime' && (
        <div className="space-y-5">
          <ExportPrimaryBanner
            title={`${domainTitle} Game Runtime`}
            meta={`${moduleCount} modules · ${DIORAMA_ENGINE_VERSION}`}
            description={`Single self-contained ZIP bundling the diorama-core engine, active ${domainNoun.toLowerCase()} preset, Wavefront OBJ mesh, active swatch overrides, and integration readme.`}
            primaryLabel="Download Game Runtime (.zip)"
            primarySublabel={`Includes diorama-core, ${assetLabel} preset, OBJ & overrides`}
            primaryIcon={Package}
            primaryTestId="export-download-starter-zip"
            onPrimaryClick={() => {
              onDownloadStarterKitZip();
              setRailStatus(`Downloaded ${domainNoun.toLowerCase()} game runtime (.zip)`);
            }}
          />

          <div className="rounded-xl border border-white/[0.07] bg-[#0B1414] px-4 py-3 flex items-center justify-between gap-4 text-[11.5px] text-[#8FA8A7]">
            <span>Active Pack</span>
            <span className="font-mono text-[#DCE6E4] truncate">
              {activePackName} · {slotCount} slots
            </span>
          </div>
        </div>
      )}

      {activeTab === 'import' && (
        <ExportImportPane
          heading={`Import ${domainNoun} JSON`}
          description={`Drop or paste a saved ${domainNoun.toLowerCase()} config or Blueprint material overrides file (.json) to restore it directly in the stage.`}
          dropzoneLabel={`Drop ${domainNoun.toLowerCase()} JSON here, or click to browse`}
          dropzoneHint={`Supports exported ${domainNoun.toLowerCase()} presets and Blueprint overrides (.json)`}
          pastePlaceholder={`Paste ${domainNoun.toLowerCase()} or Blueprint JSON here...`}
          pasteAriaLabel={`Paste saved ${domainNoun.toLowerCase()} JSON`}
          submitLabel={`Import ${domainNoun} JSON`}
          textareaTestId="export-import-textarea"
          submitTestId="export-import-submit"
          errorTestId="export-import-error"
          onImportText={(text) => {
            onImportJson(text);
            onClose();
          }}
        />
      )}
    </ExportModalShell>
  );
};
