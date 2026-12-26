/**
 * Hearth & Roast — Hand-Crafted Ligne Claire Wardrobe Style Catalogs
 */

import type {
  ApronStyleId,
  BottomStyleId,
  EyewearStyleId,
  FaceStyleId,
  FootwearStyleId,
  GarmentStyleId,
  HairBackStyleId,
  HairCrownStyleId,
  HairExtensionStyleId,
  HairFrontStyleId,
  HatStyleId,
  PropStyleId,
  ScarfOrBagStyleId,
  StyleOptionDef,
} from '../types';

export const HAIR_CROWN_STYLES: StyleOptionDef<HairCrownStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'short_crop', label: 'Short Crop', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
  { id: 'cozy_bob', label: 'Cozy Bob', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
  { id: 'curly_puff', label: 'Curly Puff', defaultColorHex: '#3B2621', defaultAccentHex: '#7A5442' },
  { id: 'wavy_shag', label: 'Wavy Shag', defaultColorHex: '#7A5442', defaultAccentHex: '#D9A13B' },
];

export const HAIR_FRONT_STYLES: StyleOptionDef<HairFrontStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'curtain_bangs', label: 'Curtain Bangs', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
  { id: 'blunt_fringe', label: 'Blunt Fringe', defaultColorHex: '#3B2621', defaultAccentHex: '#7A5442' },
  { id: 'side_swept', label: 'Side-Swept', defaultColorHex: '#7A5442', defaultAccentHex: '#D9A13B' },
  { id: 'wispy_part', label: 'Wispy Part', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
];

export const HAIR_BACK_STYLES: StyleOptionDef<HairBackStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'short_nape', label: 'Short Nape', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
  { id: 'shoulder_drape', label: 'Shoulder Drape', defaultColorHex: '#593A2B', defaultAccentHex: '#7A5442' },
  { id: 'long_flow', label: 'Long Flow', defaultColorHex: '#3B2621', defaultAccentHex: '#7A5442' },
  { id: 'low_ponytail', label: 'Low Ponytail', defaultColorHex: '#7A5442', defaultAccentHex: '#C85A3A' },
];

export const HAIR_EXTENSION_STYLES: StyleOptionDef<HairExtensionStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'top_messy_bun', label: 'Top Messy Bun', defaultColorHex: '#593A2B', defaultAccentHex: '#C85A3A' },
  { id: 'high_ponytail', label: 'High Ponytail', defaultColorHex: '#593A2B', defaultAccentHex: '#D9A13B' },
  { id: 'twin_puffs', label: 'Twin Puffs', defaultColorHex: '#3B2621', defaultAccentHex: '#9E4758' },
  { id: 'ahoge_tuft', label: 'Ahoge Tuft', defaultColorHex: '#7A5442', defaultAccentHex: '#7A5442' },
];

export const HAT_STYLES: StyleOptionDef<HatStyleId>[] = [
  { id: 'none', label: 'None' },
  {
    id: 'pom_beanie',
    label: 'Pom-Pom Beanie',
    defaultColorHex: '#F2E6D5',
    defaultAccentHex: '#7A5442',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'newsboy_cap',
    label: 'Barista Newsboy Cap',
    defaultColorHex: '#7A5442',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'bucket_hat',
    label: 'Canvas Bucket Hat',
    defaultColorHex: '#6F8F72',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'baker_beret',
    label: 'Baker Beret',
    defaultColorHex: '#C85A3A',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
];

export const FACE_STYLES: StyleOptionDef<FaceStyleId>[] = [
  { id: 'none', label: 'Blank' },
  { id: 'cozy_smile', label: 'Cozy Smile' },
  { id: 'happy_beam', label: 'Happy Beam' },
  { id: 'calm_focus', label: 'Calm Focus' },
  { id: 'sleepy_rest', label: 'Sleepy Rest' },
  { id: 'wink_cheer', label: 'Cheerful Wink' },
  { id: 'sip_o', label: 'Sip O-Mouth' },
  { id: 'blush_shy', label: 'Shy Blush' },
];

export const EYEWEAR_STYLES: StyleOptionDef<EyewearStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'round_wireframes', label: 'Round Wireframes', defaultColorHex: '#3B2621', defaultAccentHex: '#D9A13B' },
  { id: 'tortoiseshell_frames', label: 'Tortoiseshell Frames', defaultColorHex: '#7A5442', defaultAccentHex: '#D9A13B' },
  { id: 'half_rim_reading', label: 'Half-Rim Reading', defaultColorHex: '#4B636E', defaultAccentHex: '#F2E6D5' },
];

export const GARMENT_STYLES: StyleOptionDef<GarmentStyleId>[] = [
  { id: 'none', label: 'None', sleeveRule: 'bare' },
  {
    id: 'knit_sweater',
    label: 'Knit Crewneck Sweater',
    defaultColorHex: '#F2E6D5',
    defaultAccentHex: '#D9A13B',
    defaultPattern: 'flat_matte',
    sleeveRule: 'cuffed',
  },
  {
    id: 'cafe_shirt',
    label: 'Button-Up Café Shirt',
    defaultColorHex: '#F2E6D5',
    defaultAccentHex: '#4B636E',
    defaultPattern: 'flat_matte',
    sleeveRule: 'short',
  },
  {
    id: 'open_cardigan',
    label: 'Open Cozy Cardigan',
    defaultColorHex: '#6F8F72',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
    sleeveRule: 'long',
  },
  {
    id: 'chore_jacket',
    label: 'Canvas Chore Jacket',
    defaultColorHex: '#D9A13B',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
    sleeveRule: 'cuffed',
  },
];

export const BOTTOM_STYLES: StyleOptionDef<BottomStyleId>[] = [
  { id: 'none', label: 'None' },
  {
    id: 'straight_chinos',
    label: 'Straight Chinos',
    defaultColorHex: '#4B636E',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'rolled_denim',
    label: 'Rolled Denim Jeans',
    defaultColorHex: '#4B636E',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'pleated_skirt',
    label: 'Pleated Midi Skirt',
    defaultColorHex: '#9E4758',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'aline_mini_skirt',
    label: 'A-Line Wrap Skirt',
    defaultColorHex: '#D9A13B',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'cuffed_shorts',
    label: 'Cuffed Twill Shorts',
    defaultColorHex: '#7A5442',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'wide_culottes',
    label: 'Wide-Leg Culottes',
    defaultColorHex: '#6F8F72',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'cozy_joggers',
    label: 'Cozy Knit Joggers',
    defaultColorHex: '#3B2621',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'corduroy_trousers',
    label: 'Corduroy Trousers',
    defaultColorHex: '#C85A3A',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'overalls_skirt',
    label: 'Tiered Jumper Skirt',
    defaultColorHex: '#6F8F72',
    defaultAccentHex: '#D9A13B',
    defaultPattern: 'flat_matte',
  },
];

export const APRON_STYLES: StyleOptionDef<ApronStyleId>[] = [
  { id: 'none', label: 'None' },
  {
    id: 'full_bib_apron',
    label: 'Full Bib Apron',
    defaultColorHex: '#C85A3A',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'waist_bistro_apron',
    label: 'Waist Bistro Apron',
    defaultColorHex: '#4B636E',
    defaultAccentHex: '#F2E6D5',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'pinafore_cross_back',
    label: 'Pinafore Cross-Back',
    defaultColorHex: '#6F8F72',
    defaultAccentHex: '#D9A13B',
    defaultPattern: 'flat_matte',
  },
];

export const SCARF_BAG_STYLES: StyleOptionDef<ScarfOrBagStyleId>[] = [
  { id: 'none', label: 'None' },
  {
    id: 'chunky_knit_scarf',
    label: 'Chunky Knit Scarf',
    defaultColorHex: '#C85A3A',
    defaultAccentHex: '#F2E6D5',
  },
  {
    id: 'cafe_neckerchief',
    label: 'Café Neckerchief',
    defaultColorHex: '#9E4758',
    defaultAccentHex: '#F2E6D5',
  },
  {
    id: 'crossbody_satchel',
    label: 'Crossbody Satchel',
    defaultColorHex: '#7A5442',
    defaultAccentHex: '#D9A13B',
  },
];

export const FOOTWEAR_STYLES: StyleOptionDef<FootwearStyleId>[] = [
  { id: 'none', label: 'None (Bare)' },
  {
    id: 'bare_wool_nubs',
    label: 'Bare Wool Nubs',
    defaultColorHex: '#F2E6D5',
    defaultAccentHex: '#C85A3A',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'canvas_sneakers',
    label: 'Canvas Sneakers',
    defaultColorHex: '#F2E6D5',
    defaultAccentHex: '#4B636E',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'leather_loafers',
    label: 'Leather Loafers',
    defaultColorHex: '#7A5442',
    defaultAccentHex: '#3B2621',
    defaultPattern: 'flat_matte',
  },
  {
    id: 'cozy_ankle_boots',
    label: 'Cozy Ankle Boots',
    defaultColorHex: '#7A5442',
    defaultAccentHex: '#D9A13B',
    defaultPattern: 'flat_matte',
  },
];

export const PROP_STYLES: StyleOptionDef<PropStyleId>[] = [
  { id: 'none', label: 'None' },
  { id: 'ceramic_latte_mug', label: 'Ceramic Latte Mug' },
  { id: 'wooden_serving_tray', label: 'Wooden Serving Tray' },
  { id: 'espresso_pitcher', label: 'Espresso Pitcher' },
  { id: 'paper_pastry_bag', label: 'Paper Pastry Bag' },
  { id: 'order_notepad', label: 'Order Notepad' },
];
