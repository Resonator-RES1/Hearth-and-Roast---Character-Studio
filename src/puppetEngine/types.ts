export type Direction4 = 'NE' | 'NW' | 'SE' | 'SW';
export type ViewOrientation = 'FRONT_34' | 'BACK_34';
export type ActiveViewFilter = 'ALL' | Direction4;

export type MannequinFinishId = 'FELTED_WOOL' | 'GREYSCALE_STUDY';

export type ColorMediumId =
  | 'felted_wool'
  | 'pastel_chalk'
  | 'watercolor'
  | 'oil_painting'
  | 'copic_marker';

export type SwatchPaletteId =
  | 'roast_and_glow'
  | 'hearth_roast'
  | 'pastel_chalk'
  | 'watercolor'
  | 'oil_impasto'
  | 'copic_markers'
  | 'earth_wool';

export interface ColorSwatchDef {
  name: string;
  hex: string;
  code?: string;
}

export interface ColorPaletteCollection {
  id: SwatchPaletteId;
  label: string;
  shortLabel: string;
  recommendedMedium: ColorMediumId;
  desc: string;
  swatches: ColorSwatchDef[];
}

export type AnimPresetId =
  | 'Idle'
  | 'Walk Waddle'
  | 'Hop Turn'
  | 'Carry Serve'
  | 'Wash Sink'
  | 'Sit & Sip'
  | 'Break Rest';

export type CapsuleNodeId =
  | 'root'
  | 'farFoot'
  | 'nearFoot'
  | 'bodyCom'
  | 'chestCrossbar'
  | 'farElbow'
  | 'nearElbow'
  | 'farHand'
  | 'nearHand'
  | 'headFace'
  | 'crownAnchor';

/** L01–L16 Auto-Depth Z-Order Stack with modular L07a (Lower) / L07b (Upper) split */
export type CapsuleLayerId =
  | 'L01'
  | 'L02'
  | 'L03'
  | 'L04'
  | 'L05'
  | 'L06'
  | 'L07a'
  | 'L07b'
  | 'L08'
  | 'L09'
  | 'L10'
  | 'L11'
  | 'L12'
  | 'L13'
  | 'L14'
  | 'L15'
  | 'L16';

export type LayerGroupId = 'BASE' | 'BACKSTAGE' | 'TORSO' | 'HEAD_HAIR' | 'FOREGROUND';

export type WardrobeCategoryId =
  | 'ARCHETYPE'
  | 'HAIR'
  | 'HEAD_ACC'
  | 'FACE'
  | 'UPPER'
  | 'LOWER'
  | 'BODY_ACC'
  | 'FOOTWEAR'
  | 'BASE_NUBS'
  | 'PROPS';

export type CastPresetGroupId =
  | 'staff'
  | 'morning'
  | 'midday'
  | 'evening'
  | 'rush_hour'
  | 'late_night'
  | 'blank'
  | 'custom';

export type WardrobeSlotId =
  | 'bodyArchetype'
  | 'hairCrown'
  | 'hairFront'
  | 'hairBack'
  | 'hairExtension'
  | 'headwear'
  | 'face'
  | 'eyewear'
  | 'garment'
  | 'bottom'
  | 'apron'
  | 'scarfOrBag'
  | 'footwear'
  | 'woolBase'
  | 'feet'
  | 'mainProp'
  | 'offHandProp';

export type BodyArchetypeId =
  | 'classic_bean'
  | 'petite_mochi'
  | 'tall_barista'
  | 'plush_round'
  | 'broad_baker'
  | 'slim_commuter'
  | 'pear_cozy'
  | 'compact_sprite'
  | 'big_head_chibi'
  | 'athletic_roaster';

export type VectorPatternId =
  | 'flat_matte'
  | 'felted_wool'
  | 'ribbed_knit'
  | 'striped_cotton'
  | 'woven_canvas';

/** Sleeve inheritance rule propagated from Upper Body Garment (L07b) to Far/Near Bézier arms (L05/L15) */
export type SleeveRule = 'bare' | 'short' | 'long' | 'cuffed';

/** Shared 3-point quadratic Bézier seam spline (P0 -> P1 -> P2) in body-local space */
export interface QuadraticSeamSpline {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  p2: { x: number; y: number };
}

/** Shoulder attachment oval driving armhole alignment between L07b and L05/L15 sleeves */
export interface ArmholeSocketAnchor {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation: number;
}

/** Combined shoulder socket & cuff seam spline inherited by Far/Near arms (L05/L15) */
export interface ArmSleeveSeamAnchor {
  socket: ArmholeSocketAnchor;
  cuff: QuadraticSeamSpline;
  splitT: number;
}

/** Shared perspective-aware outfit seam anchors locking L07a, L07b, L08, L09, and L05/L15 */
export interface OutfitSeamAnchors {
  /** +1 in Front views (SW/SE — P1.y curves downward), -1 in Back views (NW/NE — P1.y curves upward) */
  curvePolarity: 1 | -1;
  /** Overlap bleed (6–10px) extending L07a above masterWaistSeam underneath L07b when untucked */
  lowerBleedPx: number;
  /** Shared neckline spline (~1.55H) for L07b and L09 */
  collarAnchor: QuadraticSeamSpline;
  /** Shared waist equator spline (~0.85H) for L07a, L07b, and L08 */
  masterWaistSeam: QuadraticSeamSpline;
  /** Lower rounded bean hem (~0.35H) for L07a above the floating feet gap */
  lowerBeanHem: QuadraticSeamSpline;
  /** World-space shoulder socket & cuff spline for Far Arm (L05) */
  farArmSleeve: ArmSleeveSeamAnchor;
  /** World-space shoulder socket & cuff spline for Near Arm (L15) */
  nearArmSleeve: ArmSleeveSeamAnchor;
}

// ── Hand-Crafted Ligne Claire Starter Wardrobe (Section 5) ─────────────────

export type GarmentStyleId =
  | 'none'
  | 'knit_sweater'
  | 'cafe_shirt'
  | 'open_cardigan'
  | 'chore_jacket';

export type BottomStyleId =
  | 'none'
  | 'straight_chinos'
  | 'rolled_denim'
  | 'pleated_skirt'
  | 'aline_mini_skirt'
  | 'cuffed_shorts'
  | 'wide_culottes'
  | 'cozy_joggers'
  | 'corduroy_trousers'
  | 'overalls_skirt';

export type ApronStyleId =
  | 'none'
  | 'full_bib_apron'
  | 'waist_bistro_apron'
  | 'pinafore_cross_back';

export type ScarfOrBagStyleId =
  | 'none'
  | 'chunky_knit_scarf'
  | 'cafe_neckerchief'
  | 'crossbody_satchel';

export type HairCrownStyleId =
  | 'none'
  | 'short_crop'
  | 'cozy_bob'
  | 'curly_puff'
  | 'wavy_shag';

export type HairFrontStyleId =
  | 'none'
  | 'curtain_bangs'
  | 'blunt_fringe'
  | 'side_swept'
  | 'wispy_part';

export type HairBackStyleId =
  | 'none'
  | 'short_nape'
  | 'shoulder_drape'
  | 'long_flow'
  | 'low_ponytail';

export type HairExtensionStyleId =
  | 'none'
  | 'top_messy_bun'
  | 'high_ponytail'
  | 'twin_puffs'
  | 'ahoge_tuft';

export type FaceStyleId =
  | 'none'
  | 'cozy_smile'
  | 'happy_beam'
  | 'calm_focus'
  | 'sleepy_rest'
  | 'wink_cheer'
  | 'sip_o'
  | 'blush_shy';

export type EyewearStyleId =
  | 'none'
  | 'round_wireframes'
  | 'tortoiseshell_frames'
  | 'half_rim_reading';

export type HatStyleId =
  | 'none'
  | 'pom_beanie'
  | 'newsboy_cap'
  | 'bucket_hat'
  | 'baker_beret';

export type FootwearStyleId =
  | 'none'
  | 'bare_wool_nubs'
  | 'canvas_sneakers'
  | 'leather_loafers'
  | 'cozy_ankle_boots';

export type PropStyleId =
  | 'none'
  | 'ceramic_latte_mug'
  | 'wooden_serving_tray'
  | 'espresso_pitcher'
  | 'paper_pastry_bag'
  | 'order_notepad';

export interface Vec2Point {
  x: number;
  y: number;
}

/** Single continuous quadratic Bézier arm curve: Shoulder S → Elbow control C → Hand H */
export interface BezierArmGeometry {
  shoulder: Vec2Point;
  elbow: Vec2Point;
  hand: Vec2Point;
  /** Exact curve midpoint evaluated at t = 0.5 (sleeve break anchor for short sleeves) */
  midpoint: Vec2Point;
  /** Tangent angle in radians at t = 0.5 along the quadratic Bézier curve */
  tangentAngle: number;
  /** Effective bend angle in degrees (5–10° relaxed Idle/Walk, 45–90° Carry/Pour/Wave) */
  bendDeg: number;
  /** Chord length from shoulder to hand in puppet units */
  length: number;
  /** Base shoulder-to-hand rotation angle in radians (0 = straight down) */
  baseRotation: number;
}

export interface CapsuleProportionsConfig {
  /** Compact capsule height ratio (1.15H - 1.45H, default 1.30H) */
  capsuleHeight: number;
  /** Capsule horizontal girth multiplier (0.82 - 1.24, default 1.00) */
  capsuleWidth: number;
  /** Upper dome / head capsule ratio (0.85 - 1.15, default 1.00) */
  headScale: number;
  /** Soft lower-cheek roundness on the teardrop face (0.0 - 1.0, default 0.55) */
  cheekPlushness: number;
  /** Blends upper head dome smoothly into lower capsule body (-4 to +4, default 0) */
  neckSink: number;
  /** Solid felted nub arm length multiplier (0.75 - 1.30, default 1.00) */
  nubArmLength: number;
  /** Resting outward arm splay angle in degrees (-14 to +26, default 8) */
  armRestSplay: number;
  /** Zero-joint stub feet scale multiplier (0.75 - 1.30, default 1.00) */
  stubFeetScale: number;
  /** Horizontal foot stance width multiplier (0.75 - 1.30, default 1.00) */
  stanceWidth: number;
  /** Face feature parallax depth multiplier (0.0 - 2.0, default 1.00) */
  faceParallax: number;
}

export interface CapsulePoseConfig {
  /** Horizontal look-at parallax offset (-1.0 to +1.0, maps to ±20% face shift) */
  headLookX: number;
  /** Vertical look-at parallax offset (-1.0 to +1.0, maps to ±20% face shift) */
  headLookY: number;
  /** Subtle head/face tilt in degrees (-18 to +18) */
  headTilt: number;
  /** Capsule body waddle roll Z in degrees (-18 to +18) */
  bodyRoll: number;
  /** Capsule body forward/back lean pitch X in degrees (-18 to +18) */
  bodyPitch: number;
  /** Synced alternating/shared arm swing in degrees (-45 to +45) */
  armSwing: number;
  /** Synced arm forward reach / carry arc in degrees (-25 to +55) */
  armReach: number;
}

export interface CapsulePhysicsConfig {
  springStiffness: number;
  springDamping: number;
  hairBounce: number;
  apronSway: number;
  /** Multiplier for procedural walk waddle roll (±12 deg base) */
  waddleTilt: number;
  /** Multiplier for procedural Y-hop & squash-stretch amplitude */
  hopBounce: number;
  propSocketX: number;
  propSocketY: number;
  propAutoLevel: boolean;
}

export interface CapsuleWardrobeConfig {
  bodyArchetype?: BodyArchetypeId;
  colorMedium: ColorMediumId;
  woolBaseHex: string;
  inkHex: string;
  inkWidth: number;
  feetTintHex: string;
  footwearStyle: FootwearStyleId;
  footwearHex: string;
  footwearAccentHex?: string;
  footwearPattern: VectorPatternId;
  garmentStyle: GarmentStyleId;
  garmentHex: string;
  garmentAccentHex?: string;
  garmentPattern: VectorPatternId;
  bottomStyle?: BottomStyleId;
  bottomHex?: string;
  bottomAccentHex?: string;
  bottomPattern?: VectorPatternId;
  /** When true, swaps L07a (Lower) above L07b (Upper) and enables L07a's top waistband stroke */
  tucked?: boolean;
  apronStyle: ApronStyleId;
  apronHex: string;
  apronAccentHex?: string;
  apronPattern: VectorPatternId;
  scarfOrBagStyle: ScarfOrBagStyleId;
  scarfOrBagHex: string;
  scarfOrBagAccentHex?: string;
  /** L10 Base Crown / Side Cap (3+1 modular hair) */
  hairCrownStyle?: HairCrownStyleId;
  /** L03 Back Hair (3+1 modular hair) */
  hairBackStyle: HairBackStyleId;
  /** L12 Front Fringe / Bangs (3+1 modular hair, SE/SW only) */
  hairFrontStyle: HairFrontStyleId;
  /** L13 Hair Extension (3+1 modular hair, auto-hides when Headwear L14 is equipped) */
  hairExtensionStyle?: HairExtensionStyleId;
  hairHex: string;
  hairAccentHex?: string;
  faceStyle: FaceStyleId;
  eyewearStyle: EyewearStyleId;
  eyewearHex: string;
  eyewearAccentHex?: string;
  hatStyle: HatStyleId;
  hatHex: string;
  hatAccentHex?: string;
  hatPattern: VectorPatternId;
  mainPropStyle: PropStyleId;
  offHandPropStyle: PropStyleId;
  /** Optional handcrafted pixel-to-vector painted design IDs bound per paintable wardrobe slot */
  paintedPieces?: Partial<Record<PaintableWardrobeSlotId, string>>;
  /** Optional embedded painted piece snapshots carried in exported presets/runtime bundles */
  paintedAssetSnapshots?: Record<string, PaintedPieceDesign>;
}

export type ExpressionPresetId =
  | 'neutral_cozy'
  | 'joyful_beam'
  | 'curious_tilt'
  | 'skeptical_sideeye'
  | 'flustered_shy'
  | 'proud_smug'
  | 'startled_gasp'
  | 'sleepy_drowsy'
  | 'heavy_sigh'
  | 'determined_focus'
  | 'playful_wink'
  | 'pouty_grump'
  | 'starstruck_awe'
  | 'worried_nervous'
  | 'blissful_sip'
  | 'mischievous_cat';

export type ExpressionEyeShape =
  | 'neutral'
  | 'happy_arc'
  | 'soft_droop'
  | 'sparkle'
  | 'wide'
  | 'dizzy';

export type ExpressionMouthShape =
  | 'curve'
  | 'cat'
  | 'wavy'
  | 'o_sip'
  | 'tongue'
  | 'flat';

export type ExpressionTellId =
  | 'none'
  | 'sweat_drop'
  | 'sparkle'
  | 'steam_puff'
  | 'sigh_cloud'
  | 'question_mark'
  | 'heart_pop'
  | 'anger_vein'
  | 'sleep_zzz'
  | 'music_note';

export interface ExpressionConfig {
  presetId: ExpressionPresetId | 'custom';
  intensity: number;
  liveFaceEnabled: boolean;
  eyeOpenLeft: number;
  eyeOpenRight: number;
  eyeSquint: number;
  eyeShape: ExpressionEyeShape;
  pupilScale: number;
  gazeX: number;
  gazeY: number;
  browLeftHeight: number;
  browRightHeight: number;
  browLeftTilt: number;
  browRightTilt: number;
  mouthCurve: number;
  mouthOpen: number;
  mouthWidth: number;
  mouthSkew: number;
  mouthShape: ExpressionMouthShape;
  blushIntensity: number;
  spineBend: number;
  chestPuff: number;
  shoulderShrug: number;
  shoulderTwist: number;
  armCurveNear: number;
  armCurveFar: number;
  headBob: number;
  tellId: ExpressionTellId;
  shiverIntensity: number;
  breathRate: number;
  breathDepth: number;
  autoBlink: boolean;
  eyeDart: boolean;
}

export interface EvaluatedExpressionFrame {
  liveFaceEnabled: boolean;
  eyeOpenLeft: number;
  eyeOpenRight: number;
  blinkWeight: number;
  eyeSquint: number;
  eyeShape: ExpressionEyeShape;
  pupilScale: number;
  gazeX: number;
  gazeY: number;
  browLeftHeight: number;
  browRightHeight: number;
  browLeftTilt: number;
  browRightTilt: number;
  mouthCurve: number;
  mouthOpen: number;
  mouthWidth: number;
  mouthSkew: number;
  mouthShape: ExpressionMouthShape;
  blushIntensity: number;
  spineBend: number;
  chestPuff: number;
  shoulderShrug: number;
  shoulderTwist: number;
  armCurveNear: number;
  armCurveFar: number;
  headBob: number;
  breathSwell: number;
  shiverX: number;
  shiverY: number;
  tellId: ExpressionTellId;
  tellPhase: number;
}

export interface CapsuleRigPreset {
  rigVersion: 'style4-capsule-v1';
  id: string;
  label: string;
  subtitle: string;
  role: 'barista' | 'patron' | 'mannequin' | 'custom';
  group?: CastPresetGroupId;
  isCustom?: boolean;
  finish: MannequinFinishId;
  proportions: CapsuleProportionsConfig;
  wardrobe: CapsuleWardrobeConfig;
  physics: CapsulePhysicsConfig;
  pose: CapsulePoseConfig;
  expression?: ExpressionConfig;
}

export interface LayerManifestEntry {
  id: CapsuleLayerId;
  label: string;
  group: LayerGroupId;
  attachedNode: CapsuleNodeId;
  physicsHook: string;
  frontZ: number;
  backZ: number | null;
}

export interface SolvedCapsuleDepthResult {
  ordered: CapsuleLayerId[];
  culled: Set<CapsuleLayerId>;
  rankMap: Record<CapsuleLayerId, number | null>;
}

export interface NodeTransform2D {
  x: number;
  y: number;
  rotation: number; // radians
  scaleX: number;
  scaleY: number;
}

export interface LayerTransform2D {
  layerId: CapsuleLayerId;
  zIndex: number;
  visible: boolean;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export interface OrientationArrowVector {
  originX: number;
  originY: number;
  tipX: number;
  tipY: number;
  angleRad: number;
}

export interface LookTargetOffset {
  /** Normalized horizontal look target (-1..1 in local facing space) */
  x: number;
  /** Normalized vertical look target (-1..1, negative = up, positive = down) */
  y: number;
}

export interface CapsuleSpringChannel {
  value: number;
  velocity: number;
}

export interface CapsuleSpringRigState {
  hairLag: CapsuleSpringChannel;
  apronLag: CapsuleSpringChannel;
  crownLag: CapsuleSpringChannel;
  hopTurn: CapsuleSpringChannel;
  /** Remaining duration (seconds) of the ~120ms pre-turn anticipation squash */
  turnAnticipationSec?: number;
  /** Queued turn impulse strength released at the end of anticipation */
  turnStrength?: number;
  /** Directional sign (+1 / -1) for 90° turn shoulderTwist wind-up & overshoot */
  turnDirectionSign?: 1 | -1;
  /** Damped spring channel for subtle shoulderTwist overshoot during quadrant turns */
  turnShoulderTwist?: CapsuleSpringChannel;
  /** Damped spring channel for organic two-handed prop roll (±6°) */
  propRoll?: CapsuleSpringChannel;
  /** True once live propRoll spring has been driven via stepCapsuleSprings */
  propRollActive?: boolean;
  /** Damped spring channels for smooth target look-at parallax blending */
  lookX?: CapsuleSpringChannel;
  lookY?: CapsuleSpringChannel;
  /** True once live look-at springs have been driven via stepCapsuleSprings */
  lookActive?: boolean;
  initialized: boolean;
}

/** Single canonical body-local anchor point with exact contour half-width for wardrobe alignment */
export interface BodyAnchorPoint {
  x: number;
  y: number;
  halfW: number;
}

/** Canonical body-local anchor map derived from capsule geometry for centered, archetype-aware wardrobe fitting */
export interface CapsuleWardrobeAnchors {
  crownTop: BodyAnchorPoint;
  hatRim: BodyAnchorPoint;
  browLine: BodyAnchorPoint;
  faceCenter: BodyAnchorPoint;
  napeLine: BodyAnchorPoint;
  neckCollar: BodyAnchorPoint;
  shoulderLine: BodyAnchorPoint;
  chestCenter: BodyAnchorPoint;
  waistLine: BodyAnchorPoint;
  hipLine: BodyAnchorPoint;
  garmentHem: BodyAnchorPoint;
  apronHem: BodyAnchorPoint;
  bellyBottom: BodyAnchorPoint;
  /** Normalized width scale relative to classic bean (capsuleWidth) */
  widthScale: number;
  /** Normalized height scale relative to classic bean (capsuleHeight / 1.3) */
  heightScale: number;
  /** Effective head scale from proportions */
  headScale: number;
  /** Full local width across cheeks/head dome */
  headWidth: number;
  /** Local vertical span from crownTop to napeLine */
  headHeight: number;
  /** Proportional 3/4 horizontal yaw bias at face level (+X in SE/SW, -X in NE/NW) */
  faceYawOffsetX: number;
  /** Proportional 3/4 horizontal yaw bias at torso level (+X in SE/SW, -X in NE/NW) */
  torsoYawOffsetX: number;
  /** Proportional arm capsule diameter matched to body girth */
  armDiam: number;
}

/** Layer-aware radial clearances & active garment flags shared across all wardrobe renderers */
export interface WardrobeLayerFitContext {
  anchors: CapsuleWardrobeAnchors;
  garmentStyle: GarmentStyleId;
  bottomStyle: BottomStyleId;
  apronStyle: ApronStyleId;
  scarfOrBagStyle: ScarfOrBagStyleId;
  hasGarment: boolean;
  hasBottom: boolean;
  hasAnyApron: boolean;
  hasBibApron: boolean;
  hasScarf: boolean;
  hasHairUnderHat: boolean;
  hasBackHair: boolean;
  hasHat: boolean;
  garmentFlareTop: number;
  garmentWaistFlare: number;
  garmentHipFlare: number;
  garmentFlareBot: number;
  /** Effective top garment hem Y (rides above bottom waistband when a bottom is worn) */
  topHemY: number;
  /** Bottom garment top waistband Y, hem Y, and radial flares */
  bottomTopY: number;
  bottomHemY: number;
  bottomFlareTop: number;
  bottomFlareBot: number;
  apronSkirtTopFlare: number;
  apronSkirtBotFlare: number;
  apronBibHalfW: number;
  /** Half-width for scarf/collar wrapping strictly outside garment + apron straps/bib */
  neckWrapHalfW: number;
  /** Half-width for crossbody satchel strap/pouch clearing garment + apron skirt */
  hipWrapHalfW: number;
  /** Half-width for hat rim/brim expanding naturally over underlying hair volume */
  hatRimHalfW: number;
  /** True when L07a renders above L07b (tucked in) */
  tucked: boolean;
  /** Shared 3-point quadratic Bézier seam anchors (Front downward / Back upward polarity) */
  seamAnchors: OutfitSeamAnchors;
  isFront: boolean;
  spineBend: number;
}

export interface CapsuleEvaluatedFrame {
  direction: Direction4;
  orientation: ViewOrientation;
  mirrorX: 1 | -1;
  animState: AnimPresetId;
  phase: number;
  isSitting: boolean;
  hopY: number;
  squashX: number;
  squashY: number;
  shadowScale: number;
  waddleRollRad: number;
  bodyPitchRad: number;
  faceParallaxX: number;
  faceParallaxY: number;
  hairLagRad: number;
  apronLagRad: number;
  crownLagY: number;
  crownLagRad: number;
  farFootBobY: number;
  nearFootBobY: number;
  footForwardTuckX: number;
  spineBend: number;
  chestPuff: number;
  shoulderShrug: number;
  shoulderTwist: number;
  armCurveNear: number;
  armCurveFar: number;
  /** Unified quadratic Bézier arm curve for Far Arm (L05) with exposed t=0.5 elbow midpoint */
  farArmCurve: BezierArmGeometry;
  /** Unified quadratic Bézier arm curve for Near Arm (L15) with exposed t=0.5 elbow midpoint */
  nearArmCurve: BezierArmGeometry;
  /** Propagated sleeve inheritance rule from active Upper Body Garment (L07b) */
  sleeveRule: SleeveRule;
  /** True when L07a is tucked above L07b at the masterWaistSeam */
  tucked: boolean;
  /** Shared 3-point quadratic Bézier seam anchors locking L07a, L07b, L08, L09, and sleeves */
  seamAnchors: OutfitSeamAnchors;
  /** True when L13 Hair Extension is automatically suppressed because L14 Headwear is equipped */
  hairExtensionHiddenByHat: boolean;
  /** True when mainPropStyle uses two-handed midpoint anchoring (wooden_serving_tray / espresso_pitcher) */
  isTwoHandedProp: boolean;
  /** True while the ~120ms pre-turn anticipation squash window is active */
  turnAnticipationActive: boolean;
  /** Evaluated live facial & tell state for L11 & diegetic emotes */
  expression: EvaluatedExpressionFrame;
  /** Canonical body-local anchor points used to center and size all wardrobe pieces */
  anchors: CapsuleWardrobeAnchors;
  nodes: Record<CapsuleNodeId, NodeTransform2D>;
  layers: Record<CapsuleLayerId, LayerTransform2D>;
  drawOrder: CapsuleLayerId[];
  orientationArrow: OrientationArrowVector;
}

export interface CapturedPoseKeyframe {
  id: string;
  name: string;
  capturedAt: string;
  animPreset: AnimPresetId;
  pose: CapsulePoseConfig;
  expression?: ExpressionConfig;
}

export interface StudioUndoSnapshot {
  finish: MannequinFinishId;
  proportions: CapsuleProportionsConfig;
  wardrobe: CapsuleWardrobeConfig;
  physics: CapsulePhysicsConfig;
  pose: CapsulePoseConfig;
  expression?: ExpressionConfig;
}

export interface DragFeedbackInfo {
  nodeId: CapsuleNodeId;
  label: string;
  readout: string;
}

export interface StyleOptionDef<T extends string = string> {
  id: T;
  label: string;
  shortLabel?: string;
  desc?: string;
  defaultColorHex?: string;
  defaultAccentHex?: string;
  defaultPattern?: VectorPatternId;
  sleeveRule?: SleeveRule;
}

export type KeyframeEasing = 'step' | 'linear' | 'smooth' | 'easeIn' | 'easeOut';

export interface StopMotionPose {
  hopY: number;
  seatDropY: number;
  squashX: number;
  squashY: number;
  bodyRollDeg: number;
  bodyPitchDeg: number;
  headTiltDeg: number;
  headLookX: number;
  headLookY: number;
  nearArmDeg: number;
  farArmDeg: number;
  nearFootBobY: number;
  farFootBobY: number;
  nearFootStrideX: number;
  farFootStrideX: number;
  nearFootPitchDeg: number;
  farFootPitchDeg: number;
  footForwardTuckX: number;
  propTiltDeg: number;
  isSitting: boolean;
  expression?: ExpressionConfig;
}

export interface AnimationKeyframe {
  id: string;
  timeSec: number;
  label?: string;
  easing: KeyframeEasing;
  pose: StopMotionPose;
}

export interface AnimationClip {
  schemaVersion: 'style4-anim-v1';
  id: string;
  name: string;
  description?: string;
  durationSec: number;
  fps: number;
  loop: boolean;
  isBuiltIn?: boolean;
  keyframes: AnimationKeyframe[];
}

export interface AnimationSheetPayload {
  schemaVersion: 'style4-anim-v1';
  exportedFrom: string;
  clips: AnimationClip[];
}

// ── Handcrafted Pixel-to-Vector Painted Asset Contracts ────────────────────

export type PaintedAssetDomainId = 'character_wardrobe';

export type PaintableWardrobeSlotId =
  | 'garment'
  | 'bottom'
  | 'apron'
  | 'scarfOrBag'
  | 'headwear'
  | 'eyewear'
  | 'footwear'
  | 'hairCrown'
  | 'hairFront'
  | 'hairBack'
  | 'hairExtension';

export type PaintedCategoryId =
  | 'upper_lower'
  | 'aprons_acc'
  | 'head_eye'
  | 'hair'
  | 'footwear';

export type PaintedGridResolution = 16 | 24 | 32;

export type PaintedCanvasSide = 'front' | 'back';

export type VectorizeMode = 'smooth' | 'crisp';

export interface VectorizeSettings {
  mode: VectorizeMode;
  /** 0..1 corner-cutting and quadratic curve smoothing factor (used when mode === 'smooth') */
  smoothness: number;
}

/** Resolution-independent compiled vector shape in normalized 0..1 piece UV coordinates */
export interface VectorPathShape {
  color: string;
  /** Closed SVG path data in [0, 1] x [0, 1] UV space (rendered with evenodd fill rule) */
  d: string;
}

export interface PaintedPieceDesign {
  id: string;
  name: string;
  domain: PaintedAssetDomainId;
  slotId: PaintableWardrobeSlotId;
  /** Structural wardrobe style silhouette ID (e.g. 'knit_sweater', 'full_bib_apron') */
  baseStyleId: string;
  resolution: PaintedGridResolution;
  /** Palette hex entries; index 0 is always reserved for transparent */
  palette: string[];
  /** Editable front (SE/SW) pixel grid of length resolution * resolution (0 = transparent) */
  frontPixels: number[];
  /** Editable back (NE/NW) pixel grid of length resolution * resolution (0 = transparent) */
  backPixels: number[];
  /** Raster-to-vector conversion settings */
  vectorize: VectorizeSettings;
  /** Deterministically compiled resolution-independent vector paths for Front (SE/SW) */
  frontVectors: VectorPathShape[];
  /** Deterministically compiled resolution-independent vector paths for Back (NE/NW) */
  backVectors: VectorPathShape[];
  /** Optional base fabric dye color shown behind transparent regions */
  baseTintHex?: string;
  isBuiltIn?: boolean;
  updatedAt: number;
}

export type PaintedSetKind = 'outfit_set' | 'component_group';

export interface PaintedAssetSet {
  id: string;
  name: string;
  description?: string;
  kind: PaintedSetKind;
  /** Optional component slot focus when kind === 'component_group' */
  slotId?: PaintableWardrobeSlotId;
  pieceIds: string[];
  isBuiltIn?: boolean;
  updatedAt: number;
}

export interface PaintedAssetLibraryState {
  schemaVersion: 'style4-painted-assets-v1';
  pieces: PaintedPieceDesign[];
  sets: PaintedAssetSet[];
  customSwatches: string[];
  starterSeeded: boolean;
}

export interface PaintedAssetPackPayload {
  schemaVersion: 'style4-painted-assets-v1';
  exportedFrom: string;
  exportedAt: string;
  pieces: PaintedPieceDesign[];
  sets: PaintedAssetSet[];
  customSwatches?: string[];
}

