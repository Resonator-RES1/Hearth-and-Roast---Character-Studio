import { GridCoord, LotRotation } from '../../dioramaSpatial/types';
import {
  AffordanceContext,
  FutureSmartPropHook,
  OrderTicket,
  PropInteractionNodes,
  SimActorRole,
  SmartProp,
  SmartPropArchetypeDef,
  SmartPropArchetypeId,
  SmartPropCategory,
  SmartPropStateSlots,
} from '../dioramaSimTypes';
import type { WalkabilityGrid } from '../../dioramaSpatial/walkabilityTypes';
import { isReservedByOther } from '../slotLedger';
import { evaluateSeatAura } from '../dioramaRooms/spatialAuras';
import { evaluatePhasePacingCurves } from '../timeOfDay';

export const COFFEE_BLOCK_START_BEANS = 2;
export const COFFEE_BLOCK_MAX_BEANS = 4;
export const KEG_MAX_BATCH = 8;
export const KEG_PRESSURE_LOW_THRESHOLD = 30;
export const KEG_PRESSURE_POUR_DROP = 22;
export const PASTRY_MAX_BATCH = 6;
export const SINK_MAX_DIRTY_MUGS = 12;
export const SINK_WASH_BATCH_SIZE = 3;
export const BARISTA_LOW_STAMINA_THRESHOLD = 20;

export const PROP_COIN_COSTS: Record<SmartPropArchetypeId, number> = {
  bean_crate: 100,
  coffee_block: 250,
  order_register: 140,
  service_counter: 160,
  work_counter: 60,
  keg: 180,
  pour_over_bar: 220,
  pastry_display: 200,
  wash_sink: 150,
  break_nook: 120,
  lounge_seat: 100,
};

export const PLACEABLE_SMART_PROPS: readonly SmartPropArchetypeId[] = [
  'order_register',
  'service_counter',
  'work_counter',
  'coffee_block',
  'keg',
  'pour_over_bar',
  'pastry_display',
  'bean_crate',
  'wash_sink',
  'break_nook',
  'lounge_seat',
] as const;

export const PROPS_BY_CATEGORY: Record<SmartPropCategory, readonly SmartPropArchetypeId[]> = {
  service: [
    'order_register',
    'service_counter',
    'work_counter',
    'coffee_block',
    'keg',
    'pour_over_bar',
    'pastry_display',
  ],
  back_of_house: ['bean_crate', 'wash_sink', 'break_nook'],
  seating: ['lounge_seat'],
};

/** Schema-ready Batch 2 Smart Object hooks (reserved for future expansion, not buildable yet) */
export const FUTURE_SMART_PROP_HOOKS: readonly FutureSmartPropHook[] = [
  {
    id: 'artisan_roaster',
    shortCode: 'ROAST',
    label: 'Artisan Roaster',
    category: 'back_of_house',
    plannedRole: 'On-site bean supply & warm roast aroma aura',
    implemented: false,
  },
  {
    id: 'communal_table',
    shortCode: 'GROUP',
    label: 'Communal Table',
    category: 'seating',
    plannedRole: '2–4 patron linked seating for Dusk social waves',
    implemented: false,
  },
  {
    id: 'hearth_fireplace',
    shortCode: 'HEARTH',
    label: 'Hearth Fireplace',
    category: 'seating',
    plannedRole: 'Passive evening warmth & ambiance emitter',
    implemented: false,
  },
] as const;

export function rotateGridOffset(offset: GridCoord, rotation: LotRotation): GridCoord {
  const r = ((rotation % 4) + 4) % 4;
  switch (r) {
    case 1:
      return { x: -offset.y, y: offset.x };
    case 2:
      return { x: -offset.x, y: -offset.y };
    case 3:
      return { x: offset.y, y: -offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

/** Deterministic integer hash [0..99] for tick-rate independent rolls */
function deterministicRoll100(seedA: number, seedB: number, seedC: number): number {
  let h = (seedA * 374761393 + seedB * 668265263 + seedC * 2147483647) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  h = h ^ (h >> 16);
  return ((h % 100) + 100) % 100;
}

function getStaminaWorkMultiplier(ctx: AffordanceContext): number {
  if (ctx.actor.role !== 'barista') return 1;
  const stamina = ctx.actor.stamina ?? 100;
  if (stamina < BARISTA_LOW_STAMINA_THRESHOLD) return 1.28;
  return 1;
}

function drainBaristaStamina(ctx: AffordanceContext, amount: number): void {
  if (ctx.actor.role !== 'barista') return;
  const cur = ctx.actor.stamina ?? 100;
  ctx.actor.stamina = Math.max(0, cur - amount);
}

function findOldestQueuedTicket(
  ctx: AffordanceContext,
  drinkKind: OrderTicket['drinkKind'] = 'coffee'
): OrderTicket | undefined {
  return ctx.state.tickets.find((t) => t.status === 'queued' && t.drinkKind === drinkKind);
}

function findBaristaBrewingTicket(ctx: AffordanceContext): OrderTicket | undefined {
  if (ctx.actor.activeTicketId) {
    const owned = ctx.state.tickets.find(
      (t) => t.id === ctx.actor.activeTicketId && t.status === 'brewing'
    );
    if (owned) return owned;
  }
  return ctx.state.tickets.find((t) => t.status === 'brewing');
}

function findPatronActiveTicket(ctx: AffordanceContext): OrderTicket | undefined {
  return ctx.state.tickets.find(
    (t) =>
      t.patronId === ctx.actor.id &&
      (t.status === 'queued' || t.status === 'brewing' || t.status === 'ready')
  );
}

function anyCoffeeBlockNeedsBeans(ctx: AffordanceContext, threshold: number): boolean {
  return ctx.state.props.some(
    (p) => p.archetypeId === 'coffee_block' && p.state.beanCount <= threshold
  );
}

function hasPatronWaitingForColdBrew(ctx: AffordanceContext): boolean {
  return ctx.state.actors.some(
    (a) =>
      a.role === 'patron' &&
      a.carrying === 'none' &&
      (a.patronStage === 'arriving' || a.patronStage === 'ordered') &&
      !ctx.state.props.some(
        (p) =>
          (p.archetypeId === 'service_counter' &&
            p.state.readyCupPatronId === a.id &&
            p.state.readyCupTicketId !== null) ||
          (p.archetypeId === 'keg' &&
            p.state.readyColdBrewPatronId === a.id &&
            p.state.readyColdBrewTicketId !== null) ||
          (p.archetypeId === 'pour_over_bar' &&
            p.state.readyTeaPatronId === a.id &&
            p.state.readyTeaTicketId !== null)
      )
  );
}

function hasPatronWantingPourOver(ctx: AffordanceContext): boolean {
  const curves = evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage);
  return ctx.state.actors.some((a) => {
    if (a.role !== 'patron' || a.carrying !== 'none') return false;
    if (a.patronStage !== 'arriving' && a.patronStage !== 'ordered') return false;
    if (
      ctx.state.props.some(
        (p) =>
          (p.archetypeId === 'service_counter' && p.state.readyCupPatronId === a.id) ||
          (p.archetypeId === 'pour_over_bar' && p.state.readyTeaPatronId === a.id)
      )
    ) {
      return false;
    }
    if (a.archetype === 'night_regular' || curves.isDecafMode) return true;
    if (a.archetype === 'reader' || a.archetype === 'social_pair') return true;
    return ctx.state.dayPhase === 'afternoon' || ctx.state.dayPhase === 'dusk' || ctx.state.dayPhase === 'night';
  });
}

function hasSinkWithSpace(ctx: AffordanceContext): boolean {
  return ctx.state.props.some(
    (p) => p.archetypeId === 'wash_sink' && p.state.dirtyMugCount < p.state.maxDirtyMugs
  );
}

function createEmptySlots(): SmartPropStateSlots {
  return {
    beanCount: 0,
    maxBeans: 0,
    infiniteSupply: false,
    readyCupTicketId: null,
    readyCupPatronId: null,
    batchCount: 0,
    maxBatch: 0,
    pressure: 0,
    readyColdBrewTicketId: null,
    readyColdBrewPatronId: null,
    pastryCount: 0,
    maxPastry: 0,
    readyTeaTicketId: null,
    readyTeaPatronId: null,
    dirtyMugCount: 0,
    maxDirtyMugs: 0,
    seatDirtyMugs: 0,
    isWashingActive: false,
    restingBaristaId: null,
    servedCount: 0,
  };
}

export const SMART_PROP_CATALOG: Record<SmartPropArchetypeId, SmartPropArchetypeDef> = {
  bean_crate: {
    id: 'bean_crate',
    shortCode: 'BEAN',
    label: 'Bean Crate',
    category: 'back_of_house',
    coinCost: PROP_COIN_COSTS.bean_crate,
    isCore: true,
    connectsCounter: false,
    interactionMode: 'single',
    frontOffset: { x: 1, y: 0 },
    defaultStandOffset: { x: 1, y: 0 },
    createInitialSlots: () => ({
      ...createEmptySlots(),
      beanCount: 99,
      maxBeans: 99,
      infiniteSupply: true,
    }),
    affordances: [
      {
        id: 'restock_beans',
        label: 'Restock Beans',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 1.05,
        resolveDurationSec: (ctx) => 1.05 * getStaminaWorkMultiplier(ctx),
        baseUtility: 78,
        distanceWeight: 0.9,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.state.nightStage === 'closing_tidy') {
            return ctx.state.props.some(
              (p) => p.archetypeId === 'coffee_block' && p.state.beanCount < p.state.maxBeans
            );
          }
          const hasQueued = ctx.state.tickets.some((t) => t.status === 'queued');
          if (anyCoffeeBlockNeedsBeans(ctx, 0)) return true;
          if (!hasQueued && anyCoffeeBlockNeedsBeans(ctx, 1)) return true;
          return false;
        },
        scoreBonus: (ctx) => {
          const curves = evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage);
          const empty = anyCoffeeBlockNeedsBeans(ctx, 0);
          const hasQueued = ctx.state.tickets.some((t) => t.status === 'queued');
          if (empty && hasQueued) return 22 + curves.restockUrgencyBonus;
          if (empty) return 14 + curves.restockUrgencyBonus;
          return curves.restockUrgencyBonus;
        },
        describeReason: (ctx) =>
          ctx.state.nightStage === 'closing_tidy'
            ? 'Closing prep — topping up Coffee Block hopper to 4/4'
            : anyCoffeeBlockNeedsBeans(ctx, 0)
              ? 'Coffee hopper empty — fetching beans from Pantry'
              : 'Hopper low (1/4) — proactive Pantry restock',
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 4);
          ctx.actor.carrying = 'beans';
          ctx.actor.statusText = 'Carrying beans to Brew Hall';
        },
      },
    ],
  },

  coffee_block: {
    id: 'coffee_block',
    shortCode: 'BREW',
    label: 'Coffee Block',
    category: 'service',
    coinCost: PROP_COIN_COSTS.coffee_block,
    isCore: true,
    connectsCounter: true,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => ({
      ...createEmptySlots(),
      beanCount: COFFEE_BLOCK_START_BEANS,
      maxBeans: COFFEE_BLOCK_MAX_BEANS,
    }),
    affordances: [
      {
        id: 'load_beans',
        label: 'Load Beans',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 0.95,
        resolveDurationSec: (ctx) => 0.95 * getStaminaWorkMultiplier(ctx),
        baseUtility: 94,
        distanceWeight: 0.8,
        canRun: (ctx) =>
          ctx.actor.carrying === 'beans' && ctx.prop.state.beanCount < ctx.prop.state.maxBeans,
        scoreBonus: (ctx) => (ctx.prop.state.beanCount === 0 ? 12 : 4),
        describeReason: (ctx) =>
          `Refilling hopper (${ctx.prop.state.beanCount}/${ctx.prop.state.maxBeans} -> ${ctx.prop.state.maxBeans}/${ctx.prop.state.maxBeans})`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 3);
          ctx.prop.state.beanCount = ctx.prop.state.maxBeans;
          ctx.actor.carrying = 'none';
          ctx.state.beansRestocked += 1;
          ctx.state.dayStats.beansRestocked += 1;
          ctx.actor.statusText = 'Hopper full — ready to brew';
        },
      },
      {
        id: 'brew_coffee',
        label: 'Brew Coffee',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 4.2,
        resolveDurationSec: (ctx) => 4.2 * getStaminaWorkMultiplier(ctx),
        baseUtility: 88,
        distanceWeight: 1.0,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.beanCount <= 0) return false;
          return findOldestQueuedTicket(ctx, 'coffee') !== undefined;
        },
        scoreBonus: (ctx) => {
          const queuedCount = ctx.state.tickets.filter(
            (t) => t.status === 'queued' && t.drinkKind === 'coffee'
          ).length;
          return Math.min(14, queuedCount * 4);
        },
        describeReason: (ctx) => {
          const ticket = findOldestQueuedTicket(ctx, 'coffee');
          return `Brewing ${ticket?.patronLabel ?? 'order'} (${ctx.prop.state.beanCount}/${ctx.prop.state.maxBeans} beans)`;
        },
        onComplete: (ctx) => {
          const ticket = findOldestQueuedTicket(ctx, 'coffee');
          if (!ticket) return;
          drainBaristaStamina(ctx, 6);
          ctx.prop.state.beanCount = Math.max(0, ctx.prop.state.beanCount - 1);
          ctx.prop.state.servedCount += 1;
          ticket.status = 'brewing';
          ctx.actor.carrying = 'coffee';
          ctx.actor.activeTicketId = ticket.id;
          ctx.actor.statusText = `Carrying coffee for ${ticket.patronLabel}`;
        },
      },
    ],
  },

  order_register: {
    id: 'order_register',
    shortCode: 'ORDER',
    label: 'Order Register',
    category: 'service',
    coinCost: PROP_COIN_COSTS.order_register,
    isCore: true,
    connectsCounter: true,
    interactionMode: 'passthrough',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    roleStandOffsets: {
      barista: { x: 0, y: -1 },
      patron: { x: 0, y: 1 },
    },
    createInitialSlots: () => createEmptySlots(),
    affordances: [
      {
        id: 'place_order',
        label: 'Place Order',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 3.0,
        baseUtility: 88,
        distanceWeight: 0.85,
        canRun: (ctx) =>
          !ctx.state.doorsClosed &&
          ctx.actor.patronStage === 'arriving' &&
          ctx.actor.carrying === 'none' &&
          findPatronActiveTicket(ctx) === undefined,
        scoreBonus: (ctx) => 10 + Math.max(0, (100 - ctx.actor.patience) * 0.15),
        describeReason: (ctx) =>
          evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage).isDecafMode
            ? 'Late-night guest — ordering cozy decaf at register'
            : `Arrived (${ctx.actor.archetype ?? 'guest'}) — placing order at register`,
        onComplete: (ctx) => {
          const ticketId = `tkt-${ctx.state.nextTicketSeq++}`;
          ctx.state.tickets.push({
            id: ticketId,
            patronId: ctx.actor.id,
            patronLabel: ctx.actor.label,
            counterPropId: ctx.prop.id,
            drinkKind: 'coffee',
            status: 'queued',
            createdTick: ctx.state.tick,
          });
          ctx.prop.state.servedCount += 1;
          ctx.actor.activeTicketId = ticketId;
          ctx.actor.patronStage = 'ordered';
          ctx.actor.statusText = 'Order placed — heading to pickup counter';
        },
      },
    ],
  },

  service_counter: {
    id: 'service_counter',
    shortCode: 'SERVE',
    label: 'Drink Pickup',
    category: 'service',
    coinCost: PROP_COIN_COSTS.service_counter,
    isCore: true,
    connectsCounter: true,
    interactionMode: 'passthrough',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    roleStandOffsets: {
      barista: { x: 0, y: -1 },
      patron: { x: 0, y: 1 },
    },
    createInitialSlots: () => createEmptySlots(),
    affordances: [
      {
        id: 'serve_coffee',
        label: 'Serve Coffee',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 0.72,
        baseUtility: 96,
        distanceWeight: 0.8,
        canRun: (ctx) =>
          ctx.actor.carrying === 'coffee' && ctx.prop.state.readyCupTicketId === null,
        scoreBonus: () => 8,
        describeReason: (ctx) => {
          const ticket = findBaristaBrewingTicket(ctx);
          return `Placing ready cup for ${ticket?.patronLabel ?? 'patron'}`;
        },
        onComplete: (ctx) => {
          const ticket = findBaristaBrewingTicket(ctx);
          drainBaristaStamina(ctx, 2);
          ctx.actor.carrying = 'none';
          ctx.actor.activeTicketId = null;
          if (ticket) {
            ticket.status = 'ready';
            ticket.counterPropId = ctx.prop.id;
            ctx.prop.state.readyCupTicketId = ticket.id;
            ctx.prop.state.readyCupPatronId = ticket.patronId;
            ctx.prop.state.servedCount += 1;
            ctx.actor.statusText = `Served ${ticket.patronLabel} at counter`;
          } else {
            ctx.actor.statusText = 'Ready for next order';
          }
        },
      },
      {
        id: 'pickup_coffee',
        label: 'Pickup Coffee',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 1.75,
        resolveDurationSec: (ctx) => (ctx.actor.archetype === 'commuter' ? 2.0 : 1.75),
        baseUtility: 95,
        distanceWeight: 0.7,
        canRun: (ctx) =>
          ctx.actor.carrying === 'none' &&
          ctx.prop.state.readyCupTicketId !== null &&
          ctx.prop.state.readyCupPatronId === ctx.actor.id,
        scoreBonus: () => 10,
        describeReason: () => 'Order ready on pickup counter — grabbing cup',
        onComplete: (ctx) => {
          const ticketId = ctx.prop.state.readyCupTicketId;
          const ticket = ctx.state.tickets.find((t) => t.id === ticketId);
          if (ticket) ticket.status = 'picked_up';
          ctx.prop.state.readyCupTicketId = null;
          ctx.prop.state.readyCupPatronId = null;
          ctx.actor.carrying = 'coffee';
          ctx.actor.satisfaction = Math.min(100, ctx.actor.satisfaction + 12);

          const curves = evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage);
          const isCommuter = ctx.actor.archetype === 'commuter';
          const isGrabAndGo = !ctx.state.doorsClosed && isCommuter;

          if (isGrabAndGo) {
            ctx.actor.carrying = 'none';
            ctx.actor.activeTicketId = null;
            ctx.actor.patronStage = 'done';
            ctx.state.cupsCompleted += 1;
            ctx.state.dayStats.coffeesServed += 1;
            ctx.state.dayStats.revenueEarned += 18;
            ctx.state.dayStats.patronsDeparted += 1;
            ctx.state.dayStats.satisfactionSum += ctx.actor.satisfaction;
            ctx.actor.statusText = 'Grab-and-go coffee — heading out';
          } else {
            ctx.actor.patronStage = 'served';
            ctx.actor.statusText = curves.isDecafMode
              ? 'Got late-night decaf — looking for a seat'
              : 'Got coffee — looking for a seat';
          }
        },
      },
      {
        id: 'place_order',
        label: 'Place Order',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 3.0,
        baseUtility: 84,
        distanceWeight: 0.85,
        canRun: (ctx) =>
          !ctx.state.doorsClosed &&
          ctx.actor.patronStage === 'arriving' &&
          ctx.actor.carrying === 'none' &&
          findPatronActiveTicket(ctx) === undefined &&
          !ctx.state.props.some((p) => p.archetypeId === 'order_register'),
        scoreBonus: (ctx) => Math.max(0, (100 - ctx.actor.patience) * 0.15),
        describeReason: (ctx) =>
          evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage).isDecafMode
            ? 'Late-night guest — ordering cozy decaf at counter'
            : `Arrived (${ctx.actor.archetype ?? 'guest'}) — placing coffee order`,
        onComplete: (ctx) => {
          const ticketId = `tkt-${ctx.state.nextTicketSeq++}`;
          ctx.state.tickets.push({
            id: ticketId,
            patronId: ctx.actor.id,
            patronLabel: ctx.actor.label,
            counterPropId: ctx.prop.id,
            drinkKind: 'coffee',
            status: 'queued',
            createdTick: ctx.state.tick,
          });
          ctx.actor.activeTicketId = ticketId;
          ctx.actor.patronStage = 'ordered';
          ctx.actor.statusText = 'Order placed — waiting for brew';
        },
      },
      {
        id: 'tidy_cafe',
        label: 'Tidy & Clean',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 2.0,
        baseUtility: 76,
        distanceWeight: 0.6,
        canRun: (ctx) =>
          ctx.state.nightStage === 'closing_tidy' &&
          ctx.actor.carrying === 'none' &&
          ctx.state.tidyProgress < 100,
        scoreBonus: (ctx) => {
          const openTickets = ctx.state.tickets.some(
            (t) => t.status === 'queued' || t.status === 'brewing'
          );
          const needsBeans = ctx.state.props.some(
            (p) => p.archetypeId === 'coffee_block' && p.state.beanCount < p.state.maxBeans
          );
          const needsKeg = ctx.state.props.some(
            (p) =>
              p.archetypeId === 'keg' &&
              (p.state.batchCount < p.state.maxBatch || p.state.pressure < 100)
          );
          const dirtySeats = ctx.state.props.some(
            (p) => p.archetypeId === 'lounge_seat' && p.state.seatDirtyMugs > 0
          );
          const dirtySink = ctx.state.props.some(
            (p) => p.archetypeId === 'wash_sink' && p.state.dirtyMugCount > 0
          );
          return !openTickets && !needsBeans && !needsKeg && !dirtySeats && !dirtySink ? 16 : -10;
        },
        describeReason: (ctx) =>
          `Closing ritual — sweeping & wiping counter (${Math.round(ctx.state.tidyProgress)}%)`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 4);
          ctx.state.tidyProgress = Math.min(100, ctx.state.tidyProgress + 34);
          ctx.actor.statusText =
            ctx.state.tidyProgress >= 100
              ? 'Café tidy & stocked — ready to wrap up'
              : `Tidying café (${Math.round(ctx.state.tidyProgress)}%)`;
        },
      },
    ],
  },

  work_counter: {
    id: 'work_counter',
    shortCode: 'BAR',
    label: 'Work Counter',
    category: 'service',
    coinCost: PROP_COIN_COSTS.work_counter,
    connectsCounter: true,
    interactionMode: 'none',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 0 },
    createInitialSlots: () => createEmptySlots(),
    affordances: [],
  },

  keg: {
    id: 'keg',
    shortCode: 'KEG',
    label: 'Cold Brew Keg',
    category: 'service',
    coinCost: PROP_COIN_COSTS.keg,
    connectsCounter: false,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => ({
      ...createEmptySlots(),
      batchCount: KEG_MAX_BATCH,
      maxBatch: KEG_MAX_BATCH,
      pressure: 100,
    }),
    affordances: [
      {
        id: 'tap_keg',
        label: 'Tap & Pressurize Keg',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 1.2,
        resolveDurationSec: (ctx) => 1.2 * getStaminaWorkMultiplier(ctx),
        baseUtility: 86,
        distanceWeight: 0.85,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.state.nightStage === 'closing_tidy') {
            return ctx.prop.state.batchCount < ctx.prop.state.maxBatch || ctx.prop.state.pressure < 100;
          }
          return ctx.prop.state.batchCount <= 0 || ctx.prop.state.pressure < KEG_PRESSURE_LOW_THRESHOLD;
        },
        scoreBonus: (ctx) => {
          if (ctx.state.nightStage === 'closing_tidy') return 14;
          return ctx.prop.state.batchCount <= 0 ? 10 : 6;
        },
        describeReason: (ctx) =>
          ctx.state.nightStage === 'closing_tidy'
            ? `Closing prep — restoring keg to ${ctx.prop.state.maxBatch}/${ctx.prop.state.maxBatch} & 100% psi`
            : ctx.prop.state.batchCount <= 0
              ? `Swapping empty keg batch (0/${ctx.prop.state.maxBatch} -> ${ctx.prop.state.maxBatch}/${ctx.prop.state.maxBatch})`
              : `Re-pressurizing keg (${Math.round(ctx.prop.state.pressure)}% -> 100%)`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 4);
          if (ctx.state.nightStage === 'closing_tidy' || ctx.prop.state.batchCount <= 0) {
            ctx.prop.state.batchCount = ctx.prop.state.maxBatch;
          }
          ctx.prop.state.pressure = 100;
          ctx.actor.statusText = `Keg pressurized (${ctx.prop.state.batchCount}/${ctx.prop.state.maxBatch})`;
        },
      },
      {
        id: 'serve_cold_brew',
        label: 'Serve Cold Brew',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 3.8,
        resolveDurationSec: (ctx) => 3.8 * getStaminaWorkMultiplier(ctx),
        baseUtility: 85,
        distanceWeight: 0.8,
        canRun: (ctx) => {
          if (ctx.state.doorsClosed) return false;
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.batchCount <= 0) return false;
          if (ctx.prop.state.pressure < KEG_PRESSURE_LOW_THRESHOLD) return false;
          if (ctx.prop.state.readyColdBrewTicketId !== null) return false;
          return hasPatronWaitingForColdBrew(ctx);
        },
        scoreBonus: (ctx) => {
          const curves = evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage);
          const hasQueuedEspresso = ctx.state.tickets.some(
            (t) => t.status === 'queued' && t.drinkKind === 'coffee'
          );
          const phaseDemandLift = (curves.coldBrewBias - 0.3) * 18;
          return (hasQueuedEspresso ? 2 : 9) + phaseDemandLift;
        },
        describeReason: (ctx) =>
          `Pouring cold brew at keg (${ctx.prop.state.batchCount}/${ctx.prop.state.maxBatch}, ${Math.round(ctx.prop.state.pressure)}% psi)`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 4);
          const ticketId = `cb-${ctx.state.nextTicketSeq++}`;
          ctx.prop.state.batchCount = Math.max(0, ctx.prop.state.batchCount - 1);
          ctx.prop.state.pressure = Math.max(0, ctx.prop.state.pressure - KEG_PRESSURE_POUR_DROP);
          ctx.prop.state.readyColdBrewTicketId = ticketId;
          ctx.prop.state.readyColdBrewPatronId = null;
          ctx.prop.state.servedCount += 1;
          ctx.state.coldBrewsServed += 1;
          ctx.state.dayStats.coldBrewsServed += 1;
          ctx.state.dayStats.revenueEarned += 22;
          ctx.actor.statusText = `Poured cold brew (${ctx.prop.state.batchCount}/${ctx.prop.state.maxBatch})`;
        },
      },
      {
        id: 'pickup_cold_brew',
        label: 'Pickup Cold Brew',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 1.75,
        resolveDurationSec: (ctx) => (ctx.actor.archetype === 'commuter' ? 2.0 : 1.75),
        baseUtility: 94,
        distanceWeight: 0.75,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.actor.patronStage !== 'arriving' && ctx.actor.patronStage !== 'ordered') {
            return false;
          }
          if (ctx.prop.state.readyColdBrewTicketId === null) return false;
          if (
            ctx.prop.state.readyColdBrewPatronId !== null &&
            ctx.prop.state.readyColdBrewPatronId !== ctx.actor.id
          ) {
            return false;
          }
          const hasOwnCounterCup = ctx.state.props.some(
            (p) =>
              p.archetypeId === 'service_counter' &&
              p.state.readyCupPatronId === ctx.actor.id &&
              p.state.readyCupTicketId !== null
          );
          return !hasOwnCounterCup;
        },
        scoreBonus: (ctx) => {
          const socialBoost = ctx.actor.archetype === 'social_pair' ? 8 : 0;
          return (ctx.actor.patronStage === 'arriving' ? 6 : 2) + socialBoost;
        },
        describeReason: () => 'Fresh cold brew tapped at keg — picking up directly',
        onComplete: (ctx) => {
          if (ctx.actor.activeTicketId) {
            const old = ctx.state.tickets.find((t) => t.id === ctx.actor.activeTicketId);
            if (old && (old.status === 'queued' || old.status === 'brewing')) {
              old.status = 'cancelled';
            }
          }
          ctx.prop.state.readyColdBrewTicketId = null;
          ctx.prop.state.readyColdBrewPatronId = null;
          ctx.actor.activeTicketId = null;
          ctx.actor.carrying = 'cold_brew';
          ctx.actor.patronStage = 'served';
          ctx.actor.satisfaction = Math.min(100, ctx.actor.satisfaction + 14);
          ctx.actor.statusText = 'Got cold brew — looking for a seat';
        },
      },
    ],
  },

  pour_over_bar: {
    id: 'pour_over_bar',
    shortCode: 'POUR',
    label: 'Tea & Pour-Over',
    category: 'service',
    coinCost: PROP_COIN_COSTS.pour_over_bar,
    connectsCounter: true,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => createEmptySlots(),
    affordances: [
      {
        id: 'pour_tea',
        label: 'Brew Pour-Over',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 4.8,
        resolveDurationSec: (ctx) => 4.8 * getStaminaWorkMultiplier(ctx),
        baseUtility: 82,
        distanceWeight: 0.85,
        canRun: (ctx) => {
          if (ctx.state.doorsClosed) return false;
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.readyTeaTicketId !== null) return false;
          return hasPatronWantingPourOver(ctx);
        },
        scoreBonus: (ctx) => {
          const curves = evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage);
          if (curves.isDecafMode) return 18;
          if (ctx.state.dayPhase === 'dusk' || ctx.state.dayPhase === 'afternoon') return 11;
          return -6;
        },
        describeReason: (ctx) =>
          evaluatePhasePacingCurves(ctx.state.timeNormalized, ctx.state.nightStage).isDecafMode
            ? 'Late-night decaf herbal pour-over steaming'
            : 'Hand-pouring high-margin tea & single-origin carafe',
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 7);
          const ticketId = `tea-${ctx.state.nextTicketSeq++}`;
          ctx.prop.state.readyTeaTicketId = ticketId;
          ctx.prop.state.readyTeaPatronId = null;
          ctx.prop.state.servedCount += 1;
          ctx.state.teasServed += 1;
          ctx.state.dayStats.teasServed += 1;
          ctx.state.dayStats.revenueEarned += 28;
          ctx.actor.statusText = 'Pour-over ready on bar';
        },
      },
      {
        id: 'pickup_tea',
        label: 'Pickup Pour-Over',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 1.75,
        resolveDurationSec: (ctx) => (ctx.actor.archetype === 'commuter' ? 2.0 : 1.75),
        baseUtility: 94,
        distanceWeight: 0.75,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.actor.patronStage !== 'arriving' && ctx.actor.patronStage !== 'ordered') {
            return false;
          }
          if (ctx.prop.state.readyTeaTicketId === null) return false;
          if (
            ctx.prop.state.readyTeaPatronId !== null &&
            ctx.prop.state.readyTeaPatronId !== ctx.actor.id
          ) {
            return false;
          }
          return true;
        },
        scoreBonus: (ctx) => {
          if (ctx.actor.archetype === 'night_regular') return 16;
          if (ctx.actor.archetype === 'reader') return 10;
          return 2;
        },
        describeReason: (ctx) =>
          ctx.actor.archetype === 'night_regular'
            ? 'Night regular picking up decaf herbal pour-over'
            : 'Picking up artisan pour-over carafe',
        onComplete: (ctx) => {
          if (ctx.actor.activeTicketId) {
            const old = ctx.state.tickets.find((t) => t.id === ctx.actor.activeTicketId);
            if (old && (old.status === 'queued' || old.status === 'brewing')) {
              old.status = 'cancelled';
            }
          }
          ctx.prop.state.readyTeaTicketId = null;
          ctx.prop.state.readyTeaPatronId = null;
          ctx.actor.activeTicketId = null;
          ctx.actor.carrying = 'tea';
          ctx.actor.patronStage = 'served';
          ctx.actor.satisfaction = Math.min(100, ctx.actor.satisfaction + 18);
          ctx.actor.statusText = 'Got pour-over — seeking a calm seat';
        },
      },
    ],
  },

  pastry_display: {
    id: 'pastry_display',
    shortCode: 'PASTRY',
    label: 'Pastry Display',
    category: 'service',
    coinCost: PROP_COIN_COSTS.pastry_display,
    connectsCounter: true,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => ({
      ...createEmptySlots(),
      pastryCount: PASTRY_MAX_BATCH,
      maxPastry: PASTRY_MAX_BATCH,
    }),
    affordances: [
      {
        id: 'stock_pastry',
        label: 'Restock Pastries',
        allowedRoles: ['barista'],
        slot: 'barista',
        durationSec: 1.35,
        resolveDurationSec: (ctx) => 1.35 * getStaminaWorkMultiplier(ctx),
        baseUtility: 80,
        distanceWeight: 0.85,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.state.nightStage === 'closing_tidy') {
            return ctx.prop.state.pastryCount < ctx.prop.state.maxPastry;
          }
          return ctx.prop.state.pastryCount <= 1;
        },
        scoreBonus: (ctx) => {
          const empty = ctx.prop.state.pastryCount === 0;
          const phaseBoost =
            ctx.state.dayPhase === 'dawn' || ctx.state.dayPhase === 'morning' ? 12 : 2;
          return (empty ? 16 : 6) + phaseBoost;
        },
        describeReason: (ctx) =>
          `Batch-stocking display tray (${ctx.prop.state.pastryCount}/${ctx.prop.state.maxPastry} -> ${ctx.prop.state.maxPastry}/${ctx.prop.state.maxPastry})`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 5);
          ctx.prop.state.pastryCount = ctx.prop.state.maxPastry;
          ctx.actor.statusText = `Pastry case stocked (${ctx.prop.state.maxPastry}/${ctx.prop.state.maxPastry})`;
        },
      },
      {
        id: 'buy_pastry',
        label: 'Grab Pastry',
        allowedRoles: ['patron'],
        slot: 'patron',
        durationSec: 0.6,
        baseUtility: 83,
        distanceWeight: 0.85,
        canRun: (ctx) => {
          if (ctx.state.doorsClosed) return false;
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.pastryCount <= 0) return false;
          if (ctx.actor.patronStage !== 'arriving') return false;
          if (ctx.actor.wantsPastry) return true;
          const queuedEspresso = ctx.state.tickets.filter((t) => t.status === 'queued').length;
          return queuedEspresso >= 2;
        },
        scoreBonus: (ctx) => {
          const commuterBoost = ctx.actor.archetype === 'commuter' ? 14 : 0;
          const morningBoost =
            ctx.state.dayPhase === 'dawn' || ctx.state.dayPhase === 'morning' ? 8 : 0;
          return commuterBoost + morningBoost;
        },
        describeReason: (ctx) =>
          `Grabbing pastry from case (${ctx.prop.state.pastryCount}/${ctx.prop.state.maxPastry}) — eases brew line`,
        onComplete: (ctx) => {
          ctx.prop.state.pastryCount = Math.max(0, ctx.prop.state.pastryCount - 1);
          ctx.prop.state.servedCount += 1;
          ctx.state.pastriesServed += 1;
          ctx.state.dayStats.pastriesServed += 1;
          ctx.state.dayStats.revenueEarned += 14;
          ctx.actor.wantsPastry = false;
          ctx.actor.satisfaction = Math.min(100, ctx.actor.satisfaction + 12);

          if (ctx.actor.archetype === 'commuter') {
            ctx.actor.carrying = 'none';
            ctx.actor.patronStage = 'done';
            ctx.state.dayStats.patronsDeparted += 1;
            ctx.state.dayStats.satisfactionSum += ctx.actor.satisfaction;
            ctx.actor.statusText = 'Grab-and-go pastry — heading out';
          } else {
            ctx.actor.carrying = 'pastry';
            ctx.actor.patronStage = 'served';
            ctx.actor.statusText = 'Got pastry — looking for a seat';
          }
        },
      },
    ],
  },

  wash_sink: {
    id: 'wash_sink',
    shortCode: 'SINK',
    label: 'Dish Bus & Sink',
    category: 'back_of_house',
    coinCost: PROP_COIN_COSTS.wash_sink,
    connectsCounter: true,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => ({
      ...createEmptySlots(),
      maxDirtyMugs: SINK_MAX_DIRTY_MUGS,
    }),
    affordances: [
      {
        id: 'drop_dirty_mugs',
        label: 'Drop Dirty Mugs',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 0.55,
        baseUtility: 95,
        distanceWeight: 0.7,
        canRun: (ctx) =>
          ctx.actor.carrying === 'dirty_mugs' &&
          ctx.prop.state.dirtyMugCount < ctx.prop.state.maxDirtyMugs,
        scoreBonus: () => 12,
        describeReason: (ctx) =>
          `Stacking bussed mugs into sink (${ctx.prop.state.dirtyMugCount}/${ctx.prop.state.maxDirtyMugs})`,
        onComplete: (ctx) => {
          ctx.actor.carrying = 'none';
          ctx.prop.state.dirtyMugCount = Math.min(
            ctx.prop.state.maxDirtyMugs,
            ctx.prop.state.dirtyMugCount + 2
          );
          ctx.actor.statusText = `Sink stack: ${ctx.prop.state.dirtyMugCount}/${ctx.prop.state.maxDirtyMugs}`;
        },
      },
      {
        id: 'wash_dishes',
        label: 'Wash Dishes',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 1.85,
        resolveDurationSec: (ctx) => 1.85 * getStaminaWorkMultiplier(ctx),
        baseUtility: 79,
        distanceWeight: 0.85,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.dirtyMugCount <= 0) return false;
          if (ctx.state.nightStage === 'closing_tidy') return true;
          return ctx.prop.state.dirtyMugCount >= 2;
        },
        scoreBonus: (ctx) => {
          const stackBonus = Math.min(20, ctx.prop.state.dirtyMugCount * 3);
          const closingBonus = ctx.state.nightStage === 'closing_tidy' ? 14 : 0;
          return stackBonus + closingBonus;
        },
        describeReason: (ctx) =>
          `Washing dirty mug batch (${ctx.prop.state.dirtyMugCount} in sink)`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 5);
          const washed = Math.min(SINK_WASH_BATCH_SIZE, ctx.prop.state.dirtyMugCount);
          ctx.prop.state.dirtyMugCount = Math.max(0, ctx.prop.state.dirtyMugCount - washed);
          ctx.prop.state.isWashingActive = false;
          ctx.prop.state.servedCount += washed;
          ctx.state.mugsWashed += washed;
          ctx.state.dayStats.mugsWashed += washed;
          if (ctx.state.nightStage === 'closing_tidy') {
            ctx.state.tidyProgress = Math.min(100, ctx.state.tidyProgress + 20);
          }
          ctx.actor.statusText =
            ctx.prop.state.dirtyMugCount === 0
              ? 'Sink sparkling clean'
              : `Washed ${washed} mugs (${ctx.prop.state.dirtyMugCount} left)`;
        },
      },
    ],
  },

  break_nook: {
    id: 'break_nook',
    shortCode: 'BREAK',
    label: 'Staff Rest Nest',
    category: 'back_of_house',
    coinCost: PROP_COIN_COSTS.break_nook,
    footprint: { width: 2, height: 1 },
    seatLocalOffset: { x: -0.38, y: 0.05, z: 0.30 },
    connectsCounter: false,
    interactionMode: 'single',
    frontOffset: { x: 0, y: 1 },
    defaultStandOffset: { x: 0, y: 1 },
    createInitialSlots: () => createEmptySlots(),
    affordances: [
      {
        id: 'take_break',
        label: 'Take Breather',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 2.6,
        baseUtility: 66,
        distanceWeight: 0.7,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.state.nightStage === 'closing_tidy') return false;
          const stamina = ctx.actor.stamina ?? 100;
          if (stamina < 25) return true;
          const openTickets = ctx.state.tickets.some((t) => t.status === 'queued');
          return !openTickets && stamina < 62;
        },
        scoreBonus: (ctx) => {
          const stamina = ctx.actor.stamina ?? 100;
          return Math.max(0, (75 - stamina) * 0.72);
        },
        describeReason: (ctx) =>
          `Stamina at ${Math.round(ctx.actor.stamina ?? 100)}% — recharging in Staff Break Nook`,
        onComplete: (ctx) => {
          ctx.actor.stamina = 100;
          ctx.actor.breaksTakenToday = (ctx.actor.breaksTakenToday ?? 0) + 1;
          ctx.prop.state.restingBaristaId = null;
          ctx.prop.state.servedCount += 1;
          ctx.actor.statusText = 'Rested & focused (100% stamina)';
        },
      },
    ],
  },

  lounge_seat: {
    id: 'lounge_seat',
    shortCode: 'SEAT',
    label: 'Bean Nest Table',
    category: 'seating',
    coinCost: PROP_COIN_COSTS.lounge_seat,
    footprint: { width: 2, height: 2 },
    seatLocalOffset: { x: 0, y: -0.55, z: 0.24 },
    connectsCounter: false,
    interactionMode: 'single',
    frontOffset: { x: 0, y: -1 },
    defaultStandOffset: { x: 0, y: -1 },
    createInitialSlots: () => createEmptySlots(),
    affordances: [
      {
        id: 'bus_table',
        label: 'Bus Dirty Mugs',
        allowedRoles: ['barista'],
        slot: 'default',
        durationSec: 0.85,
        baseUtility: 77,
        distanceWeight: 0.9,
        canRun: (ctx) => {
          if (ctx.actor.carrying !== 'none') return false;
          if (ctx.prop.state.seatDirtyMugs <= 0) return false;
          return hasSinkWithSpace(ctx);
        },
        scoreBonus: (ctx) => {
          const mugBonus = ctx.prop.state.seatDirtyMugs * 8;
          const closingBonus = ctx.state.nightStage === 'closing_tidy' ? 16 : 0;
          return mugBonus + closingBonus;
        },
        describeReason: (ctx) =>
          `Clearing ${ctx.prop.state.seatDirtyMugs} dirty mug(s) from ${ctx.prop.label}`,
        onComplete: (ctx) => {
          drainBaristaStamina(ctx, 3);
          ctx.prop.state.seatDirtyMugs = 0;
          ctx.actor.carrying = 'dirty_mugs';
          ctx.actor.statusText = 'Carrying dirty mugs to Pantry sink';
        },
      },
      {
        id: 'sit_and_sip',
        label: 'Sit & Sip',
        allowedRoles: ['patron'],
        slot: 'default',
        durationSec: 18.0,
        resolveDurationSec: (ctx) => {
          const seedA = Number(ctx.actor.id.split('-').pop() ?? '0');
          const variance = deterministicRoll100(seedA, ctx.state.cupsCompleted + 3, ctx.state.day ?? 1) / 100;
          if (ctx.actor.archetype === 'reader') {
            return Math.round((30 + variance * 15) * 10) / 10;
          }
          if (ctx.actor.archetype === 'social_pair' || ctx.actor.archetype === 'night_regular') {
            return Math.round((15 + variance * 10) * 10) / 10;
          }
          if (ctx.actor.archetype === 'commuter') {
            return 2.0;
          }
          const phaseMul = evaluatePhasePacingCurves(
            ctx.state.timeNormalized,
            ctx.state.nightStage
          ).sitDwellMultiplier;
          const archMul = ctx.actor.dwellMultiplier ?? 1.0;
          return Math.max(15, Math.min(25, Math.round(18 * phaseMul * archMul * 10) / 10));
        },
        baseUtility: 86,
        distanceWeight: 0.9,
        canRun: (ctx) =>
          (ctx.actor.carrying === 'coffee' ||
            ctx.actor.carrying === 'cold_brew' ||
            ctx.actor.carrying === 'tea' ||
            ctx.actor.carrying === 'pastry') &&
          ctx.actor.patronStage === 'served',
        scoreBonus: (ctx) => {
          const phaseBonus = evaluatePhasePacingCurves(
            ctx.state.timeNormalized,
            ctx.state.nightStage
          ).seatPreferenceBonus;
          const aura = evaluateSeatAura(ctx.prop, ctx.state, ctx.geometry);
          return 8 + phaseBonus + aura.comfortDelta;
        },
        describeReason: (ctx) => {
          const aura = evaluateSeatAura(ctx.prop, ctx.state, ctx.geometry);
          const tag = aura.hasSinkNoise
            ? ' (noisy near sink)'
            : aura.isSunlit && aura.isClean
              ? ' (sunlit spot)'
              : '';
          if (ctx.actor.carrying === 'tea') return `Sipping pour-over tea${tag}`;
          if (ctx.actor.carrying === 'cold_brew') return `Sipping cold brew${tag}`;
          if (ctx.actor.carrying === 'pastry') return `Enjoying warm pastry${tag}`;
          return `Enjoying coffee in Hearth Lounge${tag}`;
        },
        onComplete: (ctx) => {
          const item = ctx.actor.carrying;
          const aura = evaluateSeatAura(ctx.prop, ctx.state, ctx.geometry);
          ctx.actor.carrying = 'none';
          ctx.actor.activeTicketId = null;
          ctx.prop.state.servedCount += 1;
          ctx.prop.state.seatDirtyMugs = Math.min(2, ctx.prop.state.seatDirtyMugs + 1);
          ctx.actor.satisfaction = Math.max(
            0,
            Math.min(100, ctx.actor.satisfaction + 22 + aura.comfortDelta * 0.6)
          );

          // Deterministic Reader / Lingerer Second Order on clean sunlit tables!
          const seedA = Number(ctx.actor.id.split('-').pop() ?? '0');
          const wantsSecond =
            !ctx.state.doorsClosed &&
            !ctx.actor.hasOrderedSecond &&
            (ctx.actor.archetype === 'reader' || ctx.actor.archetype === 'night_regular') &&
            aura.isClean &&
            !aura.hasSinkNoise &&
            deterministicRoll100(seedA, ctx.state.tick, ctx.state.cupsCompleted) <
              Math.round((0.3 + aura.secondOrderBonus) * 100);

          if (item === 'coffee') {
            ctx.state.cupsCompleted += 1;
            ctx.state.dayStats.coffeesServed += 1;
            ctx.state.dayStats.revenueEarned += 18;
          } else if (item === 'cold_brew' || item === 'tea') {
            ctx.state.cupsCompleted += 1;
          }

          if (wantsSecond) {
            ctx.actor.hasOrderedSecond = true;
            ctx.actor.patronStage = 'arriving';
            ctx.actor.wantsPastry = true;
            ctx.actor.statusText = 'Loved the sunlit seat — ordering a refill';
            return;
          }

          ctx.actor.patronStage = 'done';
          ctx.state.dayStats.patronsDeparted += 1;
          ctx.state.dayStats.satisfactionSum += ctx.actor.satisfaction;
          ctx.actor.statusText = 'Finished cup — heading to sidewalk';
        },
      },
      {
        id: 'wait_seated',
        label: 'Wait Seated',
        allowedRoles: ['patron'],
        slot: 'default',
        durationSec: 2.6,
        baseUtility: 56,
        distanceWeight: 0.75,
        canRun: (ctx) => {
          if (ctx.state.doorsClosed) return false;
          if (ctx.actor.carrying !== 'none') return false;
          const hasReadyDrink = ctx.state.props.some(
            (p) =>
              (p.archetypeId === 'service_counter' &&
                p.state.readyCupPatronId === ctx.actor.id &&
                p.state.readyCupTicketId !== null) ||
              (p.archetypeId === 'keg' &&
                p.state.readyColdBrewTicketId !== null &&
                (p.state.readyColdBrewPatronId === null ||
                  p.state.readyColdBrewPatronId === ctx.actor.id)) ||
              (p.archetypeId === 'pour_over_bar' &&
                p.state.readyTeaTicketId !== null &&
                (p.state.readyTeaPatronId === null ||
                  p.state.readyTeaPatronId === ctx.actor.id))
          );
          if (hasReadyDrink) return false;
          if (ctx.actor.patronStage === 'ordered') return true;
          if (ctx.actor.patronStage === 'arriving') {
            const hasOrderReg = ctx.state.props.some((p) => p.archetypeId === 'order_register');
            const orderPoints = ctx.state.props.filter((p) =>
              hasOrderReg ? p.archetypeId === 'order_register' : p.archetypeId === 'service_counter'
            );
            return (
              orderPoints.length > 0 &&
              orderPoints.every((c) => isReservedByOther(ctx.state.ledger, c.id, ctx.actor.id, 'patron'))
            );
          }
          return false;
        },
        scoreBonus: (ctx) => {
          const aura = evaluateSeatAura(ctx.prop, ctx.state, ctx.geometry);
          return (ctx.actor.patronStage === 'ordered' ? 10 : 0) + aura.comfortDelta * 0.5;
        },
        describeReason: (ctx) =>
          ctx.actor.patronStage === 'ordered'
            ? 'Waiting comfortably in lounge for order'
            : 'Counter busy — taking a seat briefly',
        onComplete: (ctx) => {
          const aura = evaluateSeatAura(ctx.prop, ctx.state, ctx.geometry);
          const patienceGain = aura.hasSinkNoise ? 1 : 4;
          ctx.actor.patience = Math.min(100, ctx.actor.patience + patienceGain);
          ctx.actor.statusText =
            ctx.actor.patronStage === 'ordered'
              ? 'Checking counter for drink'
              : 'Checking counter queue';
        },
      },
    ],
  },
};

/**
 * Returns the effective world-grid footprint `(width, height)` for a SmartProp archetype
 * at the given quarter-turn rotation (`0..3`). Defaults to `{ width: 1, height: 1 }`.
 */
export function getSmartPropFootprint(
  archetypeId: SmartPropArchetypeId,
  rotation: LotRotation = 0
): { width: number; height: number } {
  const base = SMART_PROP_CATALOG[archetypeId]?.footprint ?? { width: 1, height: 1 };
  const r = ((rotation % 4) + 4) % 4;
  return r === 1 || r === 3
    ? { width: base.height, height: base.width }
    : { width: base.width, height: base.height };
}

/**
 * Enumerates every integer world grid tile occupied by a placed SmartProp
 * according to its footprint and quarter-turn rotation.
 */
export function getSmartPropOccupiedTiles(prop: Pick<SmartProp, 'archetypeId' | 'tile' | 'rotation'>): GridCoord[] {
  const fp = getSmartPropFootprint(prop.archetypeId, prop.rotation);
  const tiles: GridCoord[] = [];
  for (let dy = 0; dy < fp.height; dy++) {
    for (let dx = 0; dx < fp.width; dx++) {
      tiles.push({ x: prop.tile.x + dx, y: prop.tile.y + dy });
    }
  }
  return tiles;
}

/**
 * Rotates an unrotated tile-grid offset `(ox, oy)` relative to a `(baseW, baseH)`
 * SmartProp anchor tile `(0, 0)` so stand tiles stay strictly outside multi-tile footprints.
 */
function rotateFootprintGridOffset(
  offset: GridCoord,
  baseW: number,
  baseH: number,
  rotation: LotRotation
): GridCoord {
  const r = ((rotation % 4) + 4) % 4;
  switch (r) {
    case 1:
      return { x: baseH - 1 - offset.y, y: offset.x };
    case 2:
      return { x: baseW - 1 - offset.x, y: baseH - 1 - offset.y };
    case 3:
      return { x: offset.y, y: baseW - 1 - offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

/**
 * Resolves the exact continuous world-space seat basin anchor `(worldX, worldY, elevationZ)`
 * for seating/rest SmartProps (such as the 2-tile Bean Nest Chair inside `lounge_seat`
 * or the primary pouf of `break_nook`), rotated synchronously with `prop.rotation`.
 */
export function resolveSmartPropSeatAnchor(
  prop: Pick<SmartProp, 'archetypeId' | 'tile' | 'rotation'>
): { worldX: number; worldY: number; elevationZ: number } | null {
  const def = SMART_PROP_CATALOG[prop.archetypeId];
  if (!def?.seatLocalOffset) return null;
  const fp = getSmartPropFootprint(prop.archetypeId, prop.rotation);
  const cx = prop.tile.x + fp.width * 0.5;
  const cy = prop.tile.y + fp.height * 0.5;
  const { x: lx, y: ly, z } = def.seatLocalOffset;
  const r = ((prop.rotation % 4) + 4) % 4;
  let dx = lx;
  let dy = ly;
  if (r === 1) {
    dx = -ly;
    dy = lx;
  } else if (r === 2) {
    dx = -lx;
    dy = -ly;
  } else if (r === 3) {
    dx = ly;
    dy = -lx;
  }
  return { worldX: cx + dx, worldY: cy + dy, elevationZ: z };
}

/**
 * Resolves the world-grid stand tile for a SmartProp & actor role,
 * synchronously rotating `standOffset` / `roleStandOffsets` with `prop.rotation` (0..3).
 */
export function resolvePropStandTile(prop: SmartProp, role: SimActorRole): GridCoord {
  const def = SMART_PROP_CATALOG[prop.archetypeId];
  const baseFp = def?.footprint ?? { width: 1, height: 1 };
  const baseOffset = prop.roleStandOffsets?.[role] ?? prop.standOffset;
  const rotated = rotateFootprintGridOffset(baseOffset, baseFp.width, baseFp.height, prop.rotation);
  return {
    x: prop.tile.x + rotated.x,
    y: prop.tile.y + rotated.y,
  };
}

/**
 * Resolves the rotated forward-facing unit vector `(dx, dy)` for orientation chevrons.
 */
export function resolveArchetypeFrontOffset(
  archetypeId: SmartPropArchetypeId,
  rotation: LotRotation
): GridCoord {
  const def = SMART_PROP_CATALOG[archetypeId];
  return rotateGridOffset(def.frontOffset, rotation);
}

/**
 * Returns all unique rotated stand tiles required for a given archetype at `(tile, rotation)`.
 */
export function resolveArchetypeStandTiles(
  archetypeId: SmartPropArchetypeId,
  tile: GridCoord,
  rotation: LotRotation,
  customStandOffset?: GridCoord,
  customRoleOffsets?: Partial<Record<SimActorRole, GridCoord>>
): GridCoord[] {
  const def = SMART_PROP_CATALOG[archetypeId];
  if (def.interactionMode === 'none') {
    return [];
  }
  const baseFp = def.footprint ?? { width: 1, height: 1 };
  const roleOffsets =
    def.interactionMode === 'passthrough'
      ? (customRoleOffsets ?? def.roleStandOffsets)
      : undefined;
  const baseDefault = customStandOffset ?? def.defaultStandOffset;
  const raw: GridCoord[] = roleOffsets
    ? [roleOffsets.barista ?? baseDefault, roleOffsets.patron ?? baseDefault]
    : [baseDefault];

  const out: GridCoord[] = [];
  const seen = new Set<string>();
  for (const off of raw) {
    const rot = rotateFootprintGridOffset(off, baseFp.width, baseFp.height, rotation);
    const coord = { x: tile.x + rot.x, y: tile.y + rot.y };
    const k = `${coord.x},${coord.y}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(coord);
    }
  }
  return out;
}

/**
 * Resolves the clean 0-dot / 1-dot / 2-dot interaction nodes for a SmartProp.
 * For `'passthrough'` stations (`service_counter`, `pastry_display`), FIFO `queueNodes`
 * extend strictly behind `patronNode` along walkable interior tiles, never overlapping
 * `staffNode`, the prop's own tile, or any other placed prop tile.
 */
export function resolvePropInteractionNodes(
  prop: SmartProp,
  allProps?: readonly SmartProp[],
  walkGrid?: WalkabilityGrid
): PropInteractionNodes {
  const def = SMART_PROP_CATALOG[prop.archetypeId];
  if (def.interactionMode === 'none') {
    return {
      mode: 'none',
      frontNode: null,
      staffNode: null,
      patronNode: null,
      queueNodes: [],
    };
  }

  if (def.interactionMode === 'single') {
    const frontNode = resolvePropStandTile(prop, 'patron');
    return {
      mode: 'single',
      frontNode,
      staffNode: null,
      patronNode: null,
      queueNodes: [],
    };
  }

  // 'passthrough' (2-dot: staffNode behind + patronNode in front + FIFO queue behind patronNode)
  const staffNode = resolvePropStandTile(prop, 'barista');
  const patronNode = resolvePropStandTile(prop, 'patron');
  const fwd = rotateGridOffset(prop.frontOffset, prop.rotation);
  const lateralA = { x: -fwd.y, y: fwd.x };
  const lateralB = { x: fwd.y, y: -fwd.x };

  const blockedKeys = new Set<string>([
    ...getSmartPropOccupiedTiles(prop).map((t) => `${t.x},${t.y}`),
    `${staffNode.x},${staffNode.y}`,
    `${patronNode.x},${patronNode.y}`,
  ]);
  if (allProps) {
    for (let i = 0; i < allProps.length; i++) {
      const other = allProps[i];
      if (other.id === prop.id) continue;
      for (const ot of getSmartPropOccupiedTiles(other)) {
        blockedKeys.add(`${ot.x},${ot.y}`);
      }
    }
  }

  const isQueueTileUsable = (c: GridCoord): boolean => {
    const k = `${c.x},${c.y}`;
    if (blockedKeys.has(k)) return false;
    if (walkGrid) {
      if (walkGrid.exteriorKeys.has(k) || !walkGrid.reachableKeys.has(k)) return false;
    }
    return true;
  };

  // Single-file primary queue extending straight behind patronNode, with gentle lateral fallbacks
  const candidates: GridCoord[] = [
    { x: patronNode.x + fwd.x, y: patronNode.y + fwd.y },
    { x: patronNode.x + fwd.x * 2, y: patronNode.y + fwd.y * 2 },
    { x: patronNode.x + fwd.x * 3, y: patronNode.y + fwd.y * 3 },
    { x: patronNode.x + fwd.x + lateralA.x, y: patronNode.y + fwd.y + lateralA.y },
    { x: patronNode.x + fwd.x + lateralB.x, y: patronNode.y + fwd.y + lateralB.y },
    { x: patronNode.x + lateralA.x, y: patronNode.y + lateralA.y },
    { x: patronNode.x + lateralB.x, y: patronNode.y + lateralB.y },
  ];

  const queueNodes: GridCoord[] = [];
  for (let i = 0; i < candidates.length && queueNodes.length < 3; i++) {
    const cand = candidates[i];
    if (!isQueueTileUsable(cand)) continue;
    queueNodes.push(cand);
    blockedKeys.add(`${cand.x},${cand.y}`);
  }

  return {
    mode: 'passthrough',
    frontNode: patronNode,
    staffNode,
    patronNode,
    queueNodes,
  };
}

/**
 * Returns up to 3 deterministic FIFO queue stand-off tiles strictly behind `patronNode`
 * for 2-dot passthrough service stations (`service_counter`, `pastry_display`).
 */
export function resolvePropQueueStandoffTiles(
  prop: SmartProp,
  allProps?: readonly SmartProp[],
  walkGrid?: WalkabilityGrid
): GridCoord[] {
  return resolvePropInteractionNodes(prop, allProps, walkGrid).queueNodes;
}

export function isSplitSideStation(archetypeId: SmartPropArchetypeId): boolean {
  return SMART_PROP_CATALOG[archetypeId].interactionMode === 'passthrough';
}

export function isCounterConnectable(archetypeId: SmartPropArchetypeId): boolean {
  return SMART_PROP_CATALOG[archetypeId].connectsCounter;
}

export function createSmartProp(
  id: string,
  archetypeId: SmartPropArchetypeId,
  lotId: string,
  tile: GridCoord,
  overrides?: {
    label?: string;
    rotation?: LotRotation;
    standOffset?: GridCoord;
    roleStandOffsets?: Partial<Record<SimActorRole, GridCoord>>;
    initialBeanCount?: number;
  }
): SmartProp {
  const def = SMART_PROP_CATALOG[archetypeId];
  const slots = def.createInitialSlots();
  if (overrides?.initialBeanCount !== undefined) {
    slots.beanCount = Math.max(0, Math.min(slots.maxBeans, overrides.initialBeanCount));
  }
  return {
    id,
    archetypeId,
    shortCode: def.shortCode,
    label: overrides?.label ?? def.label,
    lotId,
    tile: { x: tile.x, y: tile.y },
    rotation: overrides?.rotation ?? 0,
    frontOffset: { ...def.frontOffset },
    standOffset: overrides?.standOffset ?? { ...def.defaultStandOffset },
    roleStandOffsets: overrides?.roleStandOffsets ?? def.roleStandOffsets,
    state: slots,
  };
}
