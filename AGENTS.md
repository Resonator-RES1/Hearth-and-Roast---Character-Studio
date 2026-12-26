# AGENTS.md — Hearth & Roast Studio Architecture & Visual Rules

## Domain Layout (Strict Unique Folder Names)

Every directory name under `src/` is globally unique to prevent import ambiguity across workbenches (`HUB`, `PUPPET`, `ROOMS`, `PROPS`, `SWATCHES`):

```
scripts/
  check-boundaries.mjs           # Automated cross-platform CI domain boundary checker
src/
  App.tsx                        # Thin multi-domain shell routing StudioRouteId & shared lightingConfig
  main.tsx                       # React root mount
  index.css                      # Global Tailwind CSS and shared studio control styling
  shell/                         # Shared, domain-agnostic studio infrastructure
    index.ts                     # Barrel export
    types.ts                     # StudioWorkbenchId, StudioRouteId, Direction4, clamp()
    studioLighting.ts            # Shared pure Studio shader modes (5) & lighting rig presets (5)
    download.ts                  # triggerFileDownload(), triggerBinaryDownload()
    zipStore.ts                  # Deterministic STORE ZIP builder & IEEE 802.3 CRC-32
    StudioSlider.tsx             # Shared range slider component
    StudioHub.tsx                # Atmospheric Title / Hub landing screen routing into workbenches
    StudioTopBar.tsx             # Compact persistent top navigation bar across active workbenches
    stage/                       # Shared WebGL capability probe & procedural audio
      rendererCapabilities.ts    # WebGL software rasterizer probe for 3D stages
      studioAudio.ts             # Procedural @pixi/sound foley engine
  puppetEngine/                  # Pure headless 2D/2.5D Ligne Claire Puppet Engine (zero React/DOM/Pixi)
    index.ts                     # Barrel export
    types.ts                     # Rig, IK, animation, layer, lighting & preset contracts
    catalog.ts                   # Declarative skin, face, stackable hair/headwear, outfit, prop & presets
    rigSolver.ts                 # Master Root + Pelvis split, 5-node spine, 2-bone analytical Foot/Arm IK
    animationController.ts       # Procedural Idle, Walk, Carry & Sit clip sampler
    layerSorter.ts               # Angle-aware 12-layer Z-order stack resolver (NE/NW/SE/SW)
    ligneClaireSvg.ts            # Flat-vector Ligne Claire path & crisp 2-tone cel-shadow builder
    presets.ts                   # Local browser preset persistence & JSON export codec
    puppetEngine.test.ts         # Deterministic node:test suite for Foot IK, Z-order, lighting & presets
  puppetUi/                      # Isolated dark-themed Puppet Studio workbench (pure SVG stage)
    index.ts                     # Barrel export
    PuppetWorkbench.tsx          # Workbench shell, mode toggle, presets, transport dock & shortcuts
    PuppetStudioStage.tsx        # Pure SVG isometric grid, Master Root ring, 12-layer puppet & overlays
    PuppetSwatchPreview.tsx      # Flat-vector Ligne Claire mini-SVG swatch previews
    RigMotionPanel.tsx           # Left panel: Idle/Walk/Carry/Sit, overlays, light sync & rig state
    ModularStackPanel.tsx        # Right panel: 5-tab 12-layer modular stack & Z-order inspector
  diorama-core/                  # Isolated Building, Room, Prop, Swatch & Material Core
    index.ts                     # Barrel export (namespaced sub-domains + primary compilers/registries)
    swatches/                    # Unified 15-pack Swatch Registry (Packs 01–15) & procedural painters
    dioramaSpatial/              # Spatial types, grid solver, pure parcel math, footprints, WalkabilityGrid
      dioramaCamera/             # Isometric projection & @pixi/3d camera math
      dioramaLayouts/            # Lot/room catalog, economy config, starter/freeform/devTest layouts
    dioramaSim/                  # Pure headless room/zone & prop placement rules (zero React/DOM/PixiJS)
      dioramaSimTypes.ts         # Shared sim contracts (decoupled from agents/pathfinder)
      slotLedger.ts              # Slot reservation ledger
      timeOfDay.ts               # Pacing curves used by smartPropCatalog
      weeklyRhythm.ts            # Pure calendar math used by parcels
      dioramaRooms/              # Room zones, room validator, spatial auras
      dioramaPlacement/          # Smart/decor prop catalogs, wall occupancy, surface slots, counter bitmask
    dioramaMaterials/            # Procedural canvas texture packs & central MaterialRegistry
    dioramaArchitecture/         # Composite compiler, boundary solver & 3D wall/timber/glasshouse builders
    dioramaProps/                # 3D/card prop builders, counter fuser, registry, wall-prop culler & animator
  dioramaUi/                     # Isolated Buildings & Rooms + Props & Assets + Swatches workbenches
    index.ts                     # Barrel export (RoomsWorkbench, PropsWorkbench, SwatchesWorkbench, Lighting)
    DioramaStageBar.tsx          # Shared compact single-row camera, zoom, lighting & shader cycle bar
    UnifiedLightingPanel.tsx     # Shared look-dev lighting rig & 5-mode shader inspector panel
    RoomsWorkbench.tsx           # Live @pixi/3d cutaway room specimen, multi-room composites & Blueprint mode
    PropsWorkbench.tsx           # Live @pixi/3d prop inspection stage, adaptive pedestals & Blueprint mode
    SwatchesWorkbench.tsx        # Unified 15-pack Swatch Catalog & live material override studio
    dioramaBlueprint/            # Exploded-view Blueprint mode slot contracts & two-rail callout overlay
    dioramaExport/               # Rooms & Props Export Center (JSON, TS, Manifest, Runtime ZIPs)
    dioramaLogic/                # Pure headless room/prop specimen compilation & node:test suite
      dioramaShaderSystem.ts     # Unified lighting rig calibration delegating to src/shell/studioLighting.ts
      dioramaSpecimens.ts        # Room specimen builder, unified prop catalog, pedestals & lighting keyframes
      dioramaSpecimens.test.ts   # Deterministic node:test suite for room, prop, gauge & shader logic
    dioramaStage/                # Isolated @pixi/3d specimen stage engine & mesh bridge
      dioramaMeshBridge.ts       # Geometry3D bridge, 0.5T wall sub-grid overlay & adaptive mount pedestals
      dioramaViewportEngine.ts   # StrictMode-safe PixiJS v8 + @pixi/3d viewport & PropAnimator host
```

---

## Code Domain Boundary Import Matrix (Enforced by `npm run check:boundaries`)

| Source Domain | Allowed Imports | Strictly Forbidden |
|---|---|---|
| **`src/shell/**`** | External UI/Pixi/sound packages & sibling `src/shell/**` | `puppetEngine`, `puppetUi`, `diorama-core`, `dioramaUi` |
| **`src/puppetEngine/**`** | Sibling `src/puppetEngine/**` pure TS modules only | `react`, `react-dom`, `pixi.js`, `@pixi/*`, `src/shell`, `src/puppetUi`, `src/diorama-core`, `src/dioramaUi` |
| **`src/puppetUi/**`** | `src/puppetEngine/**`, `src/shell/**`, React/UI packages | `src/diorama-core`, `src/dioramaUi` |
| **`src/diorama-core/**`** | Sibling `src/diorama-core/**`, `pixi.js`, `@pixi/3d` *(rendering folders only)* | `react`, `react-dom`, `src/dioramaUi`, `src/puppetEngine`, `src/puppetUi`, `src/shell` |
| **`src/diorama-core/{dioramaSim,dioramaSpatial,swatches}/**`** | Pure headless TS modules only | `react`, `pixi.js`, `@pixi/*`, DOM APIs |
| **`src/dioramaUi/dioramaLogic/**`** | `src/diorama-core/**`, `src/shell/studioLighting` | `react`, `pixi.js`, `@pixi/*`, `pixi-filters` |
| **`src/dioramaUi/**`** | `src/diorama-core/**`, `src/shell/**`, React/UI packages | `src/puppetEngine`, `src/puppetUi` |

### Additional Lifecycle & Packaging Invariants
- **WebGL & Route Lifecycle Hygiene**: Switching between `HUB`, `PUPPET`, `ROOMS`, `PROPS`, and `SWATCHES` unmounts the outgoing workbench so its `Application`, `View3D`, `MaterialRegistry`, geometries, and RAF loops are disposed cleanly with zero leaked GPU contexts.
- **Export Pipeline Delegation**: Generic downloading (`triggerFileDownload`, `triggerBinaryDownload`) and deterministic ZIP encoding (`buildStoreZip`, `computeCrc32`) live exclusively in `src/shell/`.
- **Unique Subfolder Names**: Never introduce duplicate folder names anywhere under `src/` (avoid generic `hooks/`, `utils/`, `components/`, `types/`, `tests/`).

---

## Modularity, File-Size & Interconnectedness Rules

1. **500-Line Module Cap (Zero New Monoliths)**:
   - Every new module and every extracted sub-module must stay **under 500 lines**.
   - Never append a new subsystem, catalog, renderer pass, builder, or large helper into an existing file that is already near or over 500 lines — extract it into a focused, single-responsibility sibling module instead.
   - When decomposing an overgrown file, convert the original path into a **thin backward-compatible re-export facade / orchestrator** so public barrels and runtime bundle contracts remain intact without churning callers.
2. **Acyclic Single-Responsibility Sub-Packages**:
   - Group related extracted modules inside a descriptive, globally unique sub-folder under the owning domain (e.g., `paintedWardrobe/`, `puppetCatalog/`, `capsuleKinematics/`, `wardrobeDraw/`, `stageDraw/`, `compositePasses/`, `wallGeometry/`, `smartPropParts/`).
   - Keep intra-domain dependency graphs strictly **acyclic** (contracts/math → primitives/passes → builders/assemblers → thin orchestrator/facade). Never create circular imports across sibling modules.
3. **Single-Source-of-Truth & Interconnectedness**:
   - Shared cross-workbench contracts, state schemas, lighting rigs, export delta tracking, file downloads, and ZIP encoders live exclusively in `src/shell/` (or their owning domain barrel) — never copy-paste parallel helpers or local config tables across `puppetUi` and `dioramaUi`.
   - Wire every new feature, prop, wardrobe item, shader, or panel into existing declarative **registries, catalogs, and barrels** rather than adding ad-hoc switch-chains, duplicate types, or siloed side-state.
   - Keep UI components thin and presentation-only: delegate calculations, validation, compilation, and serialization to pure headless modules in `puppetEngine/`, `diorama-core/{dioramaSim,dioramaSpatial,swatches}/`, `dioramaUi/dioramaLogic/`, or `shell/`.
4. **Runtime Discovery & Export Audit Compatibility**:
   - Any nested sub-modules added under `src/puppetEngine/` or `src/diorama-core/` must be picked up automatically by recursive `import.meta.glob` runtime bundlers and closed-import export audit tests. Always run the full unit test suite after moving or splitting engine files.
5. **Pre-Commit / Pre-Finish Size Audit**:
   - Before finishing any task that creates or expands modules, verify line counts for touched files (no new or extracted file over 500 lines) and run `npm run lint` (`check:boundaries` + `tsc --noEmit`).

---

## Building 5-Domain Architectural & Visual Ruleset

1. **Domain 1 — Grid & Structural Metric Proportions**:
   - Standalone room baseline is **`8×8` tiles**; multi-room composites merge seamlessly across shared partitions and T/X-junctions.
   - Canonical structural gauges: `0.45T` wall core thickness, `1.00T` brick dado plinth height, `0.62T` corner masonry piers, `0.54T × 0.45T` timber eave headers.
2. **Domain 2 — Camera-Driven Cutaway & Enclosure**:
   - Supports 4-quadrant (`SE`, `SW`, `NW`, `NE`) **S-curve cutaway half-walls** with watertight enclosed cross-section caps, plus **Full Enclosure** inspection mode and dynamic Glasshouse roof/curtain-wall clipping behind the Cutaway Collar.
3. **Domain 3 — Ligne Claire Vector Surface Abstraction**:
   - Default Studio shader mode is **`ligne_claire`** (non-destructive alongside `storybook_toon`, `studio_pbr`, `gouache_phong`, and `clay_matte`).
   - In `ligne_claire`, micro-noise grain across all 15 Swatch Packs and procedural architectural/prop textures clamps automatically to **0** (flat matte vector fills with clamped roughness and zero specular glare) while preserving crisp architectural seams and intentional graphic motifs.
4. **Domain 4 — 3-Tier Espresso Ink Ribbon Hierarchy**:
   - All architectural silhouettes, structural junctions, and bevel edges use warm dark-espresso ink **`#2B1B17`** (`0x2b1b17`) organized in 3-tier curve-safe 3D ink ribbons (Tier 1 heavy outer silhouette, Tier 2 medium structural seams/openings, Tier 3 subtle interior surface lines).
5. **Domain 5 — Data-Driven 22-Component Master Registry**:
   - All structural, glazing, fixture, and trim slots map cleanly to the 22-component Master Registry and shared Blueprint Exploded-View Material Slot contract without room-specific hardcoded overrides.

---

## Verification Commands

- Domain boundary guardrails: `npm run check:boundaries`
- Combined lint (boundaries + TypeScript): `npm run lint`
- Module size audit (flag files over 500 lines): `find src -type f \( -name '*.ts' -o -name '*.tsx' \) -exec wc -l {} + | awk '$1 > 500 && $2 != "total"' | sort -nr`
- Puppet engine IK, Z-order & preset unit tests: `npx tsx --test src/puppetEngine/puppetEngine.test.ts`
- Diorama specimen, prop gauge & shader unit tests: `npx tsx --test src/dioramaUi/dioramaLogic/dioramaSpecimens.test.ts`
- Production build: `npm run build`
