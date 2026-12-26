/**
 * Hearth & Roast — Browser Runtime Folder Packager (Character Engine)
 *
 * Automatically discovers every runtime TypeScript source file under
 * `src/puppetEngine/**` via Vite `import.meta.glob` with `?raw` so exported
 * runtime bundles, full system updates, selective delta ZIPs, and single-file
 * exports stay 100% in sync with modularized puppetEngine sub-folders.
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
  assemblePuppetSystemUpdateEntries,
  assembleRuntimeBundleEntries,
  buildMainGameIntegrationPrompt,
  buildPuppetExportModuleRecords,
  buildPuppetSystemUpdateManifest,
  buildPuppetSystemUpdatePrompt,
  buildStoreZip,
  ENGINE_VERSION,
  PUPPET_RECENT_REVISION_HINTS,
  type ExtraPuppetModuleSource,
  type RuntimeBundleBuildInputs,
  type SystemUpdateSourceFiles,
} from './runtimeZipCore';

export {
  buildMainGameIntegrationPrompt,
  buildPuppetSystemUpdatePrompt,
  ENGINE_VERSION,
  PUPPET_RECENT_REVISION_HINTS,
  triggerBinaryDownload,
};

const PUPPET_ENGINE_PREFIX = '../../puppetEngine/';

const RAW_PUPPET_ENGINE_FILES = import.meta.glob('../../puppetEngine/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const CANONICAL_ROOT_FILES = new Set([
  'types.ts',
  'constants.ts',
  'outfitSeams.ts',
  'paintedAssets.ts',
  'expressionEngine.ts',
  'expressionRenderer.ts',
  'capsuleEngine.ts',
  'curatedBottomRenderer.ts',
  'curatedWardrobeRenderer.ts',
  'capsuleRenderer.ts',
  'capsuleSvgExport.ts',
  'wardrobeCatalog.ts',
  'wardrobeRandomizer.ts',
  'animationSystem.ts',
  'dioramaMath.ts',
]);

function inferSubmoduleRole(relPath: string): string {
  const folder = relPath.includes('/') ? relPath.split('/')[0] : 'core';
  switch (folder) {
    case 'paintedWardrobe':
      return 'Painted wardrobe sub-module (pixel-to-vector, storage, or codecs)';
    case 'puppetCatalog':
      return 'Puppet catalog & cast preset sub-module';
    case 'capsuleKinematics':
      return 'Capsule kinematics, depth & wardrobe fit sub-module';
    case 'wardrobeDraw':
      return 'Ligne Claire curated wardrobe renderer sub-module';
    case 'stageDraw':
      return 'Canvas2D stage backdrop & puppet compositor sub-module';
    default:
      return 'Puppet engine runtime module';
  }
}

function buildLiveSources(): SystemUpdateSourceFiles {
  const byRelPath = new Map<string, string>();
  for (const [fullPath, content] of Object.entries(RAW_PUPPET_ENGINE_FILES)) {
    const rel = fullPath.startsWith(PUPPET_ENGINE_PREFIX)
      ? fullPath.slice(PUPPET_ENGINE_PREFIX.length)
      : fullPath;
    if (rel.endsWith('.test.ts') || rel.endsWith('.d.ts')) continue;
    byRelPath.set(rel, content);
  }

  const requireFile = (rel: string): string => {
    const content = byRelPath.get(rel);
    if (content === undefined) {
      throw new Error(`Missing puppetEngine runtime file in bundle discovery: ${rel}`);
    }
    return content;
  };

  const extraModules: ExtraPuppetModuleSource[] = [...byRelPath.entries()]
    .filter(([rel]) => !CANONICAL_ROOT_FILES.has(rel))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, content]) => ({
      file,
      role: inferSubmoduleRole(file),
      content,
    }));

  return {
    typesTs: requireFile('types.ts'),
    constantsTs: requireFile('constants.ts'),
    outfitSeamsTs: byRelPath.get('outfitSeams.ts'),
    paintedAssetsTs: byRelPath.get('paintedAssets.ts'),
    expressionEngineTs: requireFile('expressionEngine.ts'),
    expressionRendererTs: requireFile('expressionRenderer.ts'),
    capsuleEngineTs: requireFile('capsuleEngine.ts'),
    curatedBottomRendererTs: byRelPath.get('curatedBottomRenderer.ts'),
    curatedWardrobeRendererTs: requireFile('curatedWardrobeRenderer.ts'),
    capsuleRendererTs: requireFile('capsuleRenderer.ts'),
    capsuleSvgExportTs: byRelPath.get('capsuleSvgExport.ts'),
    wardrobeCatalogTs: requireFile('wardrobeCatalog.ts'),
    wardrobeRandomizerTs: byRelPath.get('wardrobeRandomizer.ts'),
    animationSystemTs: byRelPath.get('animationSystem.ts'),
    dioramaMathTs: byRelPath.get('dioramaMath.ts'),
    extraModules,
  };
}

const LIVE_SOURCES: SystemUpdateSourceFiles = buildLiveSources();

export function getPuppetExportModuleRecords(): ExportModuleRecord[] {
  return buildPuppetExportModuleRecords(LIVE_SOURCES);
}

export function buildMainGameRuntimeZip(inputs: RuntimeBundleBuildInputs): Uint8Array {
  const entries = assembleRuntimeBundleEntries(inputs, LIVE_SOURCES);
  saveFullExportBaseline('character', getPuppetExportModuleRecords(), ENGINE_VERSION);
  return buildStoreZip(entries);
}

export function getPuppetSystemUpdateManifest() {
  return buildPuppetSystemUpdateManifest(LIVE_SOURCES);
}

export function buildPuppetSystemUpdateZip(): Uint8Array {
  const entries = assemblePuppetSystemUpdateEntries(LIVE_SOURCES);
  saveFullExportBaseline('character', getPuppetExportModuleRecords(), ENGINE_VERSION);
  return buildStoreZip(entries);
}

export function downloadPuppetSingleModuleFile(file: string): string | null {
  const allModules = getPuppetExportModuleRecords();
  const target = allModules.find((m) => m.file === file);
  if (!target) return null;

  const basename = getFileBasename(target.file);
  triggerFileDownload(basename, target.content, 'text/typescript;charset=utf-8');
  recordExportedFilesInBaseline(
    'character',
    allModules,
    [target.file],
    ENGINE_VERSION,
    PUPPET_RECENT_REVISION_HINTS
  );
  return basename;
}

export function downloadPuppetDeltaUpdateZip(selectedFiles: string[]): {
  exportedCount: number;
  filename: string;
} | null {
  const allModules = getPuppetExportModuleRecords();
  const wanted = new Set(selectedFiles);
  const selected = allModules.filter((m) => wanted.has(m.file));
  if (selected.length === 0) return null;

  if (selected.length === 1) {
    const basename = downloadPuppetSingleModuleFile(selected[0].file);
    return basename ? { exportedCount: 1, filename: basename } : null;
  }

  const zipBytes = buildDeltaSystemUpdateZip({
    domainLabel: 'Puppet Engine',
    engineVersion: ENGINE_VERSION,
    rootFolder: 'puppet-delta-update',
    targetRepoDir: 'src/puppets/style4-capsule-runtime',
    selectedModules: selected,
    allModulesForManifest: allModules,
  });

  const filename = `puppet-delta-update-${selected.length}files.zip`;
  triggerBinaryDownload(filename, zipBytes, 'application/zip');
  recordExportedFilesInBaseline(
    'character',
    allModules,
    selected.map((m) => m.file),
    ENGINE_VERSION,
    PUPPET_RECENT_REVISION_HINTS
  );
  return { exportedCount: selected.length, filename };
}
