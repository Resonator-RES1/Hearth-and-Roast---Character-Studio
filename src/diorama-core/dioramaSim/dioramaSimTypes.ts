import { GridCoord, LotRotation, SolvedWorldGeometry } from '../dioramaSpatial/types';
import { WalkabilityGrid } from '../dioramaSpatial/walkabilityTypes';
import type { DayPhaseId, NightStage } from './timeOfDay';

export type SimActorRole = 'barista' | 'patron';

export type StaffProfile = 'front' | 'support' | 'flex';

export type PatronArchetype = 'commuter' | 'reader' | 'social_pair' | 'night_regular';

export type SmartPropCategory = 'service' | 'back_of_house' | 'seating';

export type SmartPropArchetypeId =
  | 'bean_crate'
  | 'coffee_block'
  | 'order_register'
  | 'service_counter'
  | 'work_counter'
  | 'keg'
  | 'pour_over_bar'
  | 'pastry_display'
  | 'wash_sink'
  | 'break_nook'
  | 'lounge_seat';

/** Interaction footprint contract: 0-dot bridge, 1-dot front-only, or 2-dot staff/patron passthrough */
export type PropInteractionMode = 'none' | 'single' | 'passthrough';

/** 4-bit cardinal neighbor bitmask (0..15) for auto-connecting counters */
export type CounterBitmask = number;

export interface PropInteractionNodes {
  mode: PropInteractionMode;
  frontNode: GridCoord | null;
  staffNode: GridCoord | null;
  patronNode: GridCoord | null;
  queueNodes: GridCoord[];
}

/** Schema-ready Batch 2 archetypes (deferred from buildable Batch 1 palette) */
export type FuturePropArchetypeId =
  | 'artisan_roaster'
  | 'communal_table'
  | 'hearth_fireplace';

export interface FutureSmartPropHook {
  id: FuturePropArchetypeId;
  shortCode: 'ROAST' | 'GROUP' | 'HEARTH';
  label: string;
  category: SmartPropCategory;
  plannedRole: string;
  implemented: false;
}

export type CarryItem =
  | 'none'
  | 'beans'
  | 'coffee'
  | 'cold_brew'
  | 'tea'
  | 'pastry'
  | 'dirty_mugs';

export type PatronStage = 'arriving' | 'ordered' | 'served' | 'done';

export type AffordanceId =
  | 'restock_beans'
  | 'load_beans'
  | 'brew_coffee'
  | 'serve_coffee'
  | 'place_order'
  | 'pickup_coffee'
  | 'tap_keg'
  | 'serve_cold_brew'
  | 'pickup_cold_brew'
  | 'stock_pastry'
  | 'buy_pastry'
  | 'pour_tea'
  | 'pickup_tea'
  | 'bus_table'
  | 'drop_dirty_mugs'
  | 'wash_dishes'
  | 'take_break'
  | 'queue_standoff'
  | 'sit_and_sip'
  | 'wait_seated'
  | 'tidy_cafe'
  | 'exit_cafe';

export type ReservationSlot = 'default' | 'barista' | 'patron';

export type OrderTicketStatus =
  | 'queued'
  | 'brewing'
  | 'ready'
  | 'picked_up'
  | 'cancelled';

export interface SmartPropStateSlots {
  /** Bean hopper units currently loaded (coffee_block) */
  beanCount: number;
  /** Maximum hopper capacity (coffee_block) */
  maxBeans: number;
  /** Infinite supply indicator (bean_crate) */
  infiniteSupply: boolean;
  /** Ticket ID of a cup currently waiting on the service counter */
  readyCupTicketId: string | null;
  /** Patron ID who owns the ready cup on the counter */
  readyCupPatronId: string | null;
  /** Cold brew keg remaining pours (keg: 0..8) */
  batchCount: number;
  /** Maximum pours per keg batch (keg: 8) */
  maxBatch: number;
  /** Keg line pressure 0..100 (keg: tap_keg restores to 100) */
  pressure: number;
  /** Ready cold brew cup waiting on the keg handoff slot */
  readyColdBrewTicketId: string | null;
  /** Optional patron ID bound to the ready cold brew cup (null = open for any waiting patron) */
  readyColdBrewPatronId: string | null;
  /** Pastry display stocked units (pastry_display: 0..6) */
  pastryCount: number;
  /** Maximum pastry display capacity (pastry_display: 6) */
  maxPastry: number;
  /** Ready pour-over / herbal tea ticket waiting on pour_over_bar */
  readyTeaTicketId: string | null;
  /** Optional patron ID bound to the ready tea cup */
  readyTeaPatronId: string | null;
  /** Dirty ceramic mugs stacked in wash_sink (0..12) */
  dirtyMugCount: number;
  /** Max dirty mug capacity on wash_sink */
  maxDirtyMugs: number;
  /** Dirty mugs resting on a lounge_seat table waiting to be bussed */
  seatDirtyMugs: number;
  /** True while a barista is actively washing dishes (emits wall-clipped noise aura) */
  isWashingActive: boolean;
  /** Barista ID currently resting at break_nook */
  restingBaristaId: string | null;
  /** Total orders served / cycled through this prop */
  servedCount: number;
}

export type SmartPropShortCode =
  | 'BEAN'
  | 'BREW'
  | 'ORDER'
  | 'SERVE'
  | 'BAR'
  | 'KEG'
  | 'POUR'
  | 'PASTRY'
  | 'SINK'
  | 'BREAK'
  | 'SEAT';

export interface SmartProp {
  id: string;
  archetypeId: SmartPropArchetypeId;
  shortCode: SmartPropShortCode;
  label: string;
  lotId: string;
  /** Whole-integer tile where the prop itself rests */
  tile: GridCoord;
  /** 0 = 0°, 1 = 90° CW, 2 = 180°, 3 = 270° CW (synchronously rotates stand offsets & slots) */
  rotation: LotRotation;
  /** Base unrotated forward-facing unit offset for orientation chevron */
  frontOffset: GridCoord;
  /** Base unrotated offset from `tile` to the walkable stand tile */
  standOffset: GridCoord;
  /** Optional base unrotated role-specific stand offsets (e.g. barista behind counter/keg/pour/pastry, patron in front) */
  roleStandOffsets?: Partial<Record<SimActorRole, GridCoord>>;
  state: SmartPropStateSlots;
  /** Optional per-instance Studio Art Style override ID */
  styleId?: import('../dioramaStyles/stylePresets').StudioArtStyleId;
  /** Optional per-instance Studio Art Style field overrides */
  styleOverride?: import('../dioramaStyles/stylePresets').StyleOverridePatch;
}

export interface StashedSmartPropItem {
  id: string;
  archetypeId: SmartPropArchetypeId;
  shortCode: SmartProp['shortCode'];
  label: string;
  stashedAtTick: number;
  reason: 'manual_stash' | 'renovation_displaced';
}

export interface OrderTicket {
  id: string;
  patronId: string;
  patronLabel: string;
  counterPropId: string;
  drinkKind: 'coffee' | 'cold_brew' | 'tea';
  status: OrderTicketStatus;
  createdTick: number;
}

export interface ReservationEntry {
  key: string;
  propId: string;
  slot: ReservationSlot;
  actorId: string;
  affordanceId: AffordanceId;
  claimedTick: number;
}

export interface ReservationLedger {
  entries: Map<string, ReservationEntry>;
}

export interface ActiveActorTask {
  affordanceId: AffordanceId;
  /** Target smart prop ID, or '__sidewalk_exit__' for exit_cafe */
  propId: string;
  propLabel: string;
  reservationSlot: ReservationSlot;
  targetTile: GridCoord;
  /** Remaining BFS waypoints starting from current tile */
  path: GridCoord[];
  /** Index of next waypoint in `path` */
  pathIndex: number;
  /** Fractional progress [0..1] between current tile and next tile */
  stepProgress: number;
  phase: 'moving' | 'executing';
  /** Elapsed execution time in seconds */
  elapsedSec: number;
  /** Total execution duration in seconds */
  durationSec: number;
  /** Utility score recorded when this task was chosen */
  score: number;
  /** Initial BFS path step distance when chosen */
  initialDistance: number;
  /** Ticket ID associated with this task, if any */
  boundTicketId?: string;
}

export interface SimActor {
  id: string;
  label: string;
  role: SimActorRole;
  /** Soft Utility AI priority profile for baristas (no hard class locks) */
  staffProfile?: StaffProfile;
  /** Barista energy 0..100 (drains during work, recovers at BREAK nook) */
  stamina?: number;
  /** Count of rest breaks taken today (feeds Moon-to-Dawn Staff Rested badge) */
  breaksTakenToday?: number;
  /** Behavioral archetype for patrons */
  archetype?: PatronArchetype;
  /** Links spawning Social Pairs so they seek adjacent seating */
  pairGroupId?: string | null;
  /** Prevents infinite Second Order refill loops */
  hasOrderedSecond?: boolean;
  /** Optional pastry grab intent rolled deterministically on arrival */
  wantsPastry?: boolean;
  /** Archetype patience drain multiplier */
  patienceDrainRate?: number;
  /** Archetype seat dwell multiplier */
  dwellMultiplier?: number;
  /** Whole-integer current logical tile */
  tilePos: GridCoord;
  /** Continuous interpolated world tile coordinates for smooth rendering */
  worldX: number;
  worldY: number;
  /** Walk speed in tiles per second */
  moveSpeed: number;
  carrying: CarryItem;
  /** Ticket carried by barista while brewing/serving, or owned by patron */
  activeTicketId: string | null;
  patronStage: PatronStage;
  patience: number;
  satisfaction: number;
  /** Current active task (null when idle and ready to scan) */
  task: ActiveActorTask | null;
  /** Deterministic cooldown timer (seconds) decremented strictly inside stepSmartSim */
  cooldownSec: number;
  /** Concise human-readable status summary for HUD inspection */
  statusText: string;
}

export interface PendingPatronRespawn {
  /** Recycled patron slot label ('P1' .. 'P20') */
  slotLabel: string;
  /** Remaining sim seconds until spawn at exterior sidewalk */
  remainingSec: number;
  /** Optional forced archetype (e.g. from wave spawner or paired arrival) */
  forcedArchetype?: PatronArchetype;
  /** Optional pair link ID for Social Pairs */
  pairGroupId?: string | null;
}

export interface DecisionLogEntry {
  seq: number;
  tick: number;
  simTimeSec: number;
  actorId: string;
  actorLabel: string;
  affordanceId: AffordanceId | 'system';
  propId: string;
  propLabel: string;
  score: number;
  distance: number;
  reason: string;
}

export interface SimDebugLog {
  capacity: number;
  nextSeq: number;
  entries: DecisionLogEntry[];
}

export interface StashedSmartPropNotice {
  propId: string;
  label: string;
  reason: string;
  atTick: number;
}

export interface DayStatsSnapshot {
  coffeesServed: number;
  coldBrewsServed: number;
  teasServed: number;
  pastriesServed: number;
  mugsWashed: number;
  beansRestocked: number;
  patronsDeparted: number;
  satisfactionSum: number;
  revenueEarned: number;
}

export interface DayWrapUpSummary {
  day: number;
  coffeesServed: number;
  coldBrewsServed: number;
  teasServed: number;
  pastriesServed: number;
  mugsWashed: number;
  beansRestocked: number;
  revenueEarned: number;
  patronSatisfactionPct: number;
  tidyPct: number;
  staffRestedReady: boolean;
  renovationQueuedDay: number | null;
  nextWeekdayLabel?: string;
  clearedParcelLabels?: string[];
  clearingTimers?: Array<{
    deedCode: string;
    label: string;
    daysElapsed: number;
    daysRemaining: number;
  }>;
}

export interface SmartSimState {
  tick: number;
  simTimeSec: number;
  /** Optional active calendar day (1-indexed) driving 7-day weekly rhythm */
  day?: number;
  /** Optional active world setting driving café tempo flavor */
  settingId?: import('../dioramaSpatial/dioramaLayouts/worldSettings').WorldSettingId;
  /** Continuous active day progress: 0.0 (06:00 Dawn) -> 1.0 (22:00 Night) */
  timeNormalized: number;
  /** Relaxed minutes past 22:00 during Late Night Service / Closing & Tidy (0..115) */
  nightBufferMinutes: number;
  dayPhase: DayPhaseId;
  nightStage: NightStage;
  /** True during Closing & Tidy / Wrap Up: blocks new spawns & renders CLOSED signage */
  doorsClosed: boolean;
  /** Closing tidy progress 0..100 driven by active baristas during closing_tidy */
  tidyProgress: number;
  /** Per-day operational telemetry displayed on the Moon-to-Dawn summary */
  dayStats: DayStatsSnapshot;
  awarenessRadius: number;
  maxPatrons: number;
  /** Optional debug slider override (0..20); null uses phase & calendar curve */
  targetPatronOverride: number | null;
  /** Desired active barista crew count (1, 2, or 3) */
  activeBaristaCount: 1 | 2 | 3;
  /** Live toggle for wall-clipped SINK noise & sunlit SEAT ambiance overlay */
  showZoningAuras: boolean;
  nextTicketSeq: number;
  nextPatronRunSeq: number;
  nextPairGroupSeq: number;
  nextPropSeq: number;
  cupsCompleted: number;
  beansRestocked: number;
  coldBrewsServed: number;
  teasServed: number;
  pastriesServed: number;
  mugsWashed: number;
  props: SmartProp[];
  stashedProps: StashedSmartPropItem[];
  actors: SimActor[];
  tickets: OrderTicket[];
  ledger: ReservationLedger;
  pendingRespawns: PendingPatronRespawn[];
  log: SimDebugLog;
  stashedNotices: StashedSmartPropNotice[];
}

export interface AffordanceContext {
  state: SmartSimState;
  actor: SimActor;
  prop: SmartProp;
  geometry: SolvedWorldGeometry;
  walkGrid: WalkabilityGrid;
}

export interface PropAffordance {
  id: AffordanceId;
  label: string;
  allowedRoles: readonly SimActorRole[];
  slot: ReservationSlot;
  durationSec: number;
  /** Optional dynamic duration resolver (e.g. reader dwell multiplier, barista stamina drag) */
  resolveDurationSec?: (ctx: AffordanceContext) => number;
  baseUtility: number;
  distanceWeight: number;
  /** Pure precondition check (excluding reservation & reachability, handled by scanner) */
  canRun: (ctx: AffordanceContext) => boolean;
  /** Dynamic need/urgency bonus layered over baseUtility */
  scoreBonus: (ctx: AffordanceContext) => number;
  /** Short human-readable rationale logged when chosen */
  describeReason: (ctx: AffordanceContext) => string;
  /** Pure simulation state mutation applied on task completion */
  onComplete: (ctx: AffordanceContext) => void;
}

export interface SmartPropArchetypeDef {
  id: SmartPropArchetypeId;
  shortCode: SmartPropShortCode;
  label: string;
  category: SmartPropCategory;
  coinCost: number;
  isCore?: boolean;
  /** Optional multi-tile footprint in world tiles (defaults to 1×1 when omitted) */
  footprint?: { readonly width: number; readonly height: number };
  /** Optional unrotated local seat-basin anchor relative to footprint center `(w*0.5, h*0.5)` */
  seatLocalOffset?: { readonly x: number; readonly y: number; readonly z: number };
  /** True if this 1×1 prop fuses seamlessly with adjacent counter blocks via 4-bit cardinal bitmask */
  connectsCounter: boolean;
  /** Clean 0-dot / 1-dot / 2-dot interaction node contract */
  interactionMode: PropInteractionMode;
  /** Base unrotated forward-facing unit offset for Props Mode orientation chevron */
  frontOffset: GridCoord;
  defaultStandOffset: GridCoord;
  roleStandOffsets?: Partial<Record<SimActorRole, GridCoord>>;
  createInitialSlots: () => SmartPropStateSlots;
  affordances: readonly PropAffordance[];
  /** Optional archetype-level Studio Art Style preset override */
  styleId?: import('../dioramaStyles/stylePresets').StudioArtStyleId;
  /** Optional archetype-level style patch overrides */
  styleOverride?: import('../dioramaStyles/stylePresets').StyleOverridePatch;
}

export interface ScoredAffordanceCandidate {
  affordance: PropAffordance;
  prop: SmartProp;
  standTile: GridCoord;
  path: GridCoord[];
  distance: number;
  score: number;
  reason: string;
}

export interface PropPlacementValidation {
  valid: boolean;
  reason: string;
  lotId: string | null;
  standTiles: GridCoord[];
  /** Individual stand tile validity for per-tile crimson highlights */
  blockedStandTiles?: GridCoord[];
  anchorBlocked?: boolean;
}
