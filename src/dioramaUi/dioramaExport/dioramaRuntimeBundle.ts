/**
 * Hearth & Roast — Browser Vite `?raw` Packager for Diorama Export Center
 *
 * Collects the isolated `src/diorama-core/**\/*.ts` source tree verbatim via Vite's
 * compile-time glob raw import and delegates ZIP encoding, CRC-32 ledger tracking,
 * and browser downloads to `src/shell/`.
 */

import {
  buildDeltaSystemUpdateZip,
  getFileBasename,
  recordExportedFilesInBaseline,
  saveFullExportBaseline,
  triggerBinaryDownload,
  triggerFileDownload,
  type ExportModuleRecord,
} from '../../shell';
import {
  DIORAMA_ENGINE_VERSION,
  assembleDioramaSystemUpdateEntries,
  assemblePropRuntimeBundleEntries,
  assembleRoomRuntimeBundleEntries,
  buildDioramaExportModuleRecords,
  buildDioramaIntegrationPrompt,
  buildDioramaSystemUpdateManifest,
  buildDioramaSystemUpdatePrompt,
  buildStoreZip,
  filterModulesForDomain,
  getDioramaRecentRevisionHints,
  inferDioramaModuleRole,
  slugifyAssetFilename,
  type DioramaExportDomain,
  type DioramaSourceModuleEntry,
  type DioramaSystemUpdateManifest,
  type PropExportSnapshot,
  type RoomExportSnapshot,
} from './dioramaExportCore';

const RAW_DIORAMA_CORE_MODULES = import.meta.glob<string>(
  '../../diorama-core/**/*.ts',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  }
);

let cachedCoreSources: DioramaSourceModuleEntry[] | null = null;

function getBundledDioramaCoreSources(): readonly DioramaSourceModuleEntry[] {
  if (cachedCoreSources) return cachedCoreSources;

  const entries: DioramaSourceModuleEntry[] = [];
  for (const [rawPath, content] of Object.entries(RAW_DIORAMA_CORE_MODULES)) {
    if (rawPath.endsWith('.test.ts') || rawPath.endsWith('.d.ts')) continue;
    const prefix = '../../diorama-core/';
    const relativePath = rawPath.startsWith(prefix)
      ? rawPath.slice(prefix.length)
      : rawPath;
    entries.push({
      relativePath,
      role: inferDioramaModuleRole(relativePath),
      content,
    });
  }
  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  cachedCoreSources = entries;
  return entries;
}

export function getDioramaExportModuleRecords(
  domain: DioramaExportDomain
): ExportModuleRecord[] {
  const sources = filterModulesForDomain(domain, getBundledDioramaCoreSources());
  return buildDioramaExportModuleRecords(sources);
}

export function getDioramaSystemUpdateManifest(
  domain: DioramaExportDomain
): DioramaSystemUpdateManifest {
  const sources = filterModulesForDomain(domain, getBundledDioramaCoreSources());
  return buildDioramaSystemUpdateManifest(domain, sources);
}

export function downloadRoomStarterKitZip(snapshot: RoomExportSnapshot): string {
  const sources = getBundledDioramaCoreSources();
  const entries = assembleRoomRuntimeBundleEntries(snapshot, sources);
  const zipBytes = buildStoreZip(entries);
  const slug = slugifyAssetFilename(snapshot.config.presetId);
  const filename = `hearth-roast-room-${slug}-kit.zip`;
  triggerBinaryDownload(filename, zipBytes, 'application/zip');
  saveFullExportBaseline('rooms', getDioramaExportModuleRecords('rooms'), DIORAMA_ENGINE_VERSION);
  return filename;
}

export function downloadPropStarterKitZip(
  snapshot: PropExportSnapshot,
  objContent?: string | null
): string {
  const sources = getBundledDioramaCoreSources();
  const entries = assemblePropRuntimeBundleEntries(snapshot, sources, objContent);
  const zipBytes = buildStoreZip(entries);
  const slug = slugifyAssetFilename(snapshot.item.id);
  const filename = `hearth-roast-prop-${slug}-kit.zip`;
  triggerBinaryDownload(filename, zipBytes, 'application/zip');
  saveFullExportBaseline('props', getDioramaExportModuleRecords('props'), DIORAMA_ENGINE_VERSION);
  return filename;
}

export function downloadDioramaSystemUpdateZip(domain: DioramaExportDomain): string {
  const sources = filterModulesForDomain(domain, getBundledDioramaCoreSources());
  const entries = assembleDioramaSystemUpdateEntries(domain, sources);
  const zipBytes = buildStoreZip(entries);
  const filename =
    domain === 'rooms'
      ? 'hearth-roast-rooms-system-update.zip'
      : 'hearth-roast-props-system-update.zip';
  triggerBinaryDownload(filename, zipBytes, 'application/zip');
  saveFullExportBaseline(domain, getDioramaExportModuleRecords(domain), DIORAMA_ENGINE_VERSION);
  return filename;
}

export function downloadDioramaSingleModuleFile(
  domain: DioramaExportDomain,
  file: string
): string | null {
  const allModules = getDioramaExportModuleRecords(domain);
  const target = allModules.find((m) => m.file === file);
  if (!target) return null;

  const basename = getFileBasename(target.file);
  triggerFileDownload(basename, target.content, 'text/typescript;charset=utf-8');
  recordExportedFilesInBaseline(
    domain,
    allModules,
    [target.file],
    DIORAMA_ENGINE_VERSION,
    getDioramaRecentRevisionHints(domain)
  );
  return basename;
}

export function downloadDioramaDeltaUpdateZip(
  domain: DioramaExportDomain,
  selectedFiles: string[]
): { exportedCount: number; filename: string } | null {
  const allModules = getDioramaExportModuleRecords(domain);
  const wanted = new Set(selectedFiles);
  const selected = allModules.filter((m) => wanted.has(m.file));
  if (selected.length === 0) return null;

  if (selected.length === 1) {
    const basename = downloadDioramaSingleModuleFile(domain, selected[0].file);
    return basename ? { exportedCount: 1, filename: basename } : null;
  }

  const rootFolder =
    domain === 'rooms' ? 'diorama-rooms-delta-update' : 'diorama-props-delta-update';
  const zipBytes = buildDeltaSystemUpdateZip({
    domainLabel: domain === 'rooms' ? 'Room Architect' : 'Object Gallery',
    engineVersion: DIORAMA_ENGINE_VERSION,
    rootFolder,
    targetRepoDir: 'src/diorama-core',
    subFolderPrefix: 'diorama-core/',
    selectedModules: selected,
    allModulesForManifest: allModules,
  });

  const filename = `hearth-roast-${domain}-delta-${selected.length}files.zip`;
  triggerBinaryDownload(filename, zipBytes, 'application/zip');
  recordExportedFilesInBaseline(
    domain,
    allModules,
    selected.map((m) => m.file),
    DIORAMA_ENGINE_VERSION,
    getDioramaRecentRevisionHints(domain)
  );
  return { exportedCount: selected.length, filename };
}

export function downloadDataUrlPng(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export {
  buildDioramaIntegrationPrompt,
  buildDioramaSystemUpdatePrompt,
  getDioramaRecentRevisionHints,
  triggerFileDownload,
};
