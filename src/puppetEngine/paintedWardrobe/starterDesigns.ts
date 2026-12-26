/**
 * Hearth & Roast — Curated Starter Painted Wardrobe Designs & Sets
 *
 * Pure ASCII-to-vector seed definitions creating the default Asset Maker library
 * when no user saves exist yet.
 */

import { createBlankPixels, normalizeHex } from './pixelCanvasOps';
import { DEFAULT_VECTORIZE_SETTINGS, PAINTED_ASSETS_SCHEMA_VERSION } from './slotRegistry';
import { compilePieceVectors } from './vectorTracer';
import type {
  PaintableWardrobeSlotId,
  PaintedAssetLibraryState,
  PaintedAssetSet,
  PaintedGridResolution,
  PaintedPieceDesign,
  VectorizeSettings,
} from '../types';

function buildPieceFromAscii(params: {
  id: string;
  name: string;
  slotId: PaintableWardrobeSlotId;
  baseStyleId: string;
  resolution: PaintedGridResolution;
  legend: Record<string, string>;
  frontRows: string[];
  backRows?: string[];
  vectorize?: VectorizeSettings;
  baseTintHex?: string;
}): PaintedPieceDesign {
  const palette: string[] = [''];
  const charToIdx = new Map<string, number>([['.', 0], [' ', 0]]);

  for (const [ch, hex] of Object.entries(params.legend)) {
    const clean = normalizeHex(hex);
    charToIdx.set(ch, palette.length);
    palette.push(clean);
  }

  const parseRows = (rows: string[]): number[] => {
    const out = createBlankPixels(params.resolution);
    for (let y = 0; y < params.resolution; y++) {
      const row = rows[y] ?? '';
      for (let x = 0; x < params.resolution; x++) {
        const ch = row[x] ?? '.';
        out[y * params.resolution + x] = charToIdx.get(ch) ?? 0;
      }
    }
    return out;
  };

  const frontPixels = parseRows(params.frontRows);
  const backPixels = params.backRows ? parseRows(params.backRows) : frontPixels.slice();

  return compilePieceVectors({
    id: params.id,
    name: params.name,
    domain: 'character_wardrobe',
    slotId: params.slotId,
    baseStyleId: params.baseStyleId,
    resolution: params.resolution,
    palette,
    frontPixels,
    backPixels,
    vectorize: params.vectorize ?? { ...DEFAULT_VECTORIZE_SETTINGS },
    frontVectors: [],
    backVectors: [],
    baseTintHex: params.baseTintHex,
    isBuiltIn: true,
    updatedAt: 1740000000000,
  });
}

function createStarterPieces(): PaintedPieceDesign[] {
  // 1. Striped Barista Knit (24x24, Smooth Vector)
  const sweaterFront: string[] = [];
  const sweaterBack: string[] = [];
  for (let y = 0; y < 24; y++) {
    let row = '';
    for (let x = 0; x < 24; x++) {
      if (y <= 3) row += 'T'; // Terracotta collar trim
      else if (y === 6 || y === 7 || y === 12 || y === 13 || y === 18 || y === 19) row += 'E'; // Espresso stripes
      else if (y === 9 && x >= 14 && x <= 17) row += 'G'; // Gold roast emblem stitch
      else if (y === 10 && x >= 15 && x <= 16) row += 'G';
      else row += 'C'; // Warm cream knit fill
    }
    sweaterFront.push(row);
    sweaterBack.push(
      y <= 3
        ? 'T'.repeat(24)
        : y === 6 || y === 7 || y === 12 || y === 13 || y === 18 || y === 19
          ? 'E'.repeat(24)
          : 'C'.repeat(24)
    );
  }

  // 2. Roastery Crest Bib Apron (24x24, Smooth Vector)
  const apronFront: string[] = [];
  const apronBack: string[] = [];
  for (let y = 0; y < 24; y++) {
    let fRow = '';
    let bRow = '';
    for (let x = 0; x < 24; x++) {
      // Front: cream embroidered bean crest on chest + terracotta pocket band
      if (y >= 6 && y <= 10 && x >= 9 && x <= 14) {
        const dx = x - 11.5;
        const dy = y - 8;
        if (dx * dx + dy * dy <= 5.5) {
          fRow += Math.abs(x - 11.5) < 0.8 ? 'B' : 'C';
        } else {
          fRow += '.';
        }
      } else if (y === 15 || y === 16) {
        fRow += x >= 5 && x <= 18 ? 'T' : '.';
      } else if (y === 21 || y === 22) {
        fRow += 'C';
      } else {
        fRow += '.';
      }

      // Back: neat cream hem stripe & golden bow knot
      if (y >= 11 && y <= 13 && x >= 10 && x <= 13) bRow += 'G';
      else if (y === 21 || y === 22) bRow += 'C';
      else bRow += '.';
    }
    apronFront.push(fRow);
    apronBack.push(bRow);
  }

  // 3. Autumn Tartan Pleated Skirt (24x24, Crisp Vector)
  const tartanRows: string[] = [];
  for (let y = 0; y < 24; y++) {
    let row = '';
    for (let x = 0; x < 24; x++) {
      const hGold = y % 6 === 0;
      const vGold = x % 6 === 0;
      const hRed = y % 6 === 3;
      const vRed = x % 6 === 3;
      if (hGold && vGold) row += 'C';
      else if (hGold || vGold) row += 'G';
      else if (hRed || vRed) row += 'T';
      else row += 'S';
    }
    tartanRows.push(row);
  }

  // 4. Pastry Check Baker Beret (24x24, Smooth Vector)
  const beretRows: string[] = [];
  for (let y = 0; y < 24; y++) {
    let row = '';
    for (let x = 0; x < 24; x++) {
      if (y >= 16 && y <= 19) row += 'T'; // Warm band
      else if ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0) row += 'C';
      else row += 'W';
    }
    beretRows.push(row);
  }

  // 5. Matcha Ribbed Scarf (16x16, Smooth Vector)
  const scarfRows: string[] = [];
  for (let y = 0; y < 16; y++) {
    let row = '';
    for (let x = 0; x < 16; x++) {
      if (y === 4 || y === 5 || y === 10 || y === 11) row += 'C';
      else if (y === 7 || y === 8) row += 'G';
      else row += 'M';
    }
    scarfRows.push(row);
  }

  return [
    buildPieceFromAscii({
      id: 'starter_barista_striped_knit',
      name: 'Striped Barista Knit',
      slotId: 'garment',
      baseStyleId: 'knit_sweater',
      resolution: 24,
      legend: { C: '#F4E8D6', E: '#4E342A', T: '#C85A3A', G: '#D9A13B' },
      frontRows: sweaterFront,
      backRows: sweaterBack,
      vectorize: { mode: 'smooth', smoothness: 0.65 },
      baseTintHex: '#F4E8D6',
    }),
    buildPieceFromAscii({
      id: 'starter_roastery_crest_apron',
      name: 'Roastery Crest Bib',
      slotId: 'apron',
      baseStyleId: 'full_bib_apron',
      resolution: 24,
      legend: { C: '#F4E8D6', B: '#4E342A', T: '#C85A3A', G: '#D9A13B' },
      frontRows: apronFront,
      backRows: apronBack,
      vectorize: { mode: 'smooth', smoothness: 0.72 },
      baseTintHex: '#6B7D5C',
    }),
    buildPieceFromAscii({
      id: 'starter_autumn_tartan_skirt',
      name: 'Autumn Tartan Pleats',
      slotId: 'bottom',
      baseStyleId: 'pleated_skirt',
      resolution: 24,
      legend: { S: '#3F585E', T: '#B54D32', G: '#D9A13B', C: '#F6EBD8' },
      frontRows: tartanRows,
      vectorize: { mode: 'crisp', smoothness: 0 },
      baseTintHex: '#3F585E',
    }),
    buildPieceFromAscii({
      id: 'starter_pastry_check_beret',
      name: 'Pastry Check Beret',
      slotId: 'headwear',
      baseStyleId: 'baker_beret',
      resolution: 24,
      legend: { C: '#F4E8D6', W: '#C89B6E', T: '#B54D32' },
      frontRows: beretRows,
      vectorize: { mode: 'smooth', smoothness: 0.6 },
      baseTintHex: '#E8D5B8',
    }),
    buildPieceFromAscii({
      id: 'starter_matcha_rib_scarf',
      name: 'Matcha Ribbed Scarf',
      slotId: 'scarfOrBag',
      baseStyleId: 'chunky_knit_scarf',
      resolution: 16,
      legend: { M: '#6D8563', C: '#F4E8D6', G: '#D9A13B' },
      frontRows: scarfRows,
      vectorize: { mode: 'smooth', smoothness: 0.65 },
      baseTintHex: '#6D8563',
    }),
  ];
}

function createStarterSets(): PaintedAssetSet[] {
  return [
    {
      id: 'starter_set_roastery_uniform',
      name: 'Roastery Barista Uniform',
      description: 'Striped knit sweater paired with the embroidered café crest bib and tartan skirt.',
      kind: 'outfit_set',
      pieceIds: [
        'starter_barista_striped_knit',
        'starter_roastery_crest_apron',
        'starter_autumn_tartan_skirt',
      ],
      isBuiltIn: true,
      updatedAt: 1740000000000,
    },
    {
      id: 'starter_set_pastry_accents',
      name: 'Cozy Café Accents',
      description: 'Checkered baker beret and woven matcha scarf for morning shifts.',
      kind: 'outfit_set',
      pieceIds: ['starter_pastry_check_beret', 'starter_matcha_rib_scarf'],
      isBuiltIn: true,
      updatedAt: 1740000000000,
    },
  ];
}

export function createDefaultPaintedAssetLibrary(): PaintedAssetLibraryState {
  return {
    schemaVersion: PAINTED_ASSETS_SCHEMA_VERSION,
    pieces: createStarterPieces(),
    sets: createStarterSets(),
    customSwatches: ['#F4E8D6', '#C85A3A', '#D9A13B', '#6D8563', '#4B636E', '#593A2B'],
    starterSeeded: true,
  };
}
