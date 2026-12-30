// The gifts of The Long Watch. Each changes a rule rather than a number of casks, so that the best
// place for the next lamp, or the best use of a hand, is somewhere else than it was before.
import type { BuildKind, MapDef } from './types';
import { GIFT } from './tuning';
import { rng } from './rng';
import { rulesOf, type Rules } from './rules';
import { withTrade } from './crew';
import { boonRules, BOONS, type BoonId } from './endless';

export type GiftId = 'bearings' | 'pair' | 'counter' | 'fields' | 'glass' | 'lash' | 'free' | 'two' | 'hall' | 'afterglow' | 'bells' | 'horn' | 'blind' | 'luck' | 'siren' | 'great';
/** Which way of keeping a coast it favours. */
export type Family = 'clockwork' | 'hand' | 'mirrors' | 'bargain';

export interface GiftDef {
  readonly name: string;
  readonly text: string;
  readonly family: Family;
  readonly rules: Partial<Rules>;
  /** Prices it changes. */
  readonly cost?: Partial<Record<BuildKind, number>>;
}

export const GIFTS: Readonly<Record<GiftId, GiftDef>> = {
  bearings: {
    name: 'Cross bearings', family: 'clockwork', rules: { crossFix: GIFT.crossFix },
    text: `A ship lit by two different lamps within ${GIFT.crossWithin} seconds keeps its course ${GIFT.crossFix} times as long.`,
  },
  pair: {
    name: 'Matched pair', family: 'clockwork', rules: { pairReach: GIFT.pairReach },
    text: 'Two lamps that face exactly opposite ways each reach a third further.',
  },
  counter: {
    name: 'Counter-turn', family: 'clockwork', rules: { counterTurn: true },
    text: 'By day you may set any lamp to turn the other way.',
  },
  fields: {
    name: 'Field lights', family: 'clockwork', rules: { fieldLights: true },
    text: 'A lighthouse beside a colza field burns no oil, not even while you hold it.',
  },
  glass: {
    name: 'Burning glass', family: 'hand', rules: { heldReach: GIFT.heldReach },
    text: 'A lamp reaches twice as far while you hold it.',
  },
  lash: {
    name: 'Lashed lamp', family: 'hand', rules: { lash: true },
    text: 'Tie the lamp you are holding and it stays pointing there for no oil, as far as it reaches by itself, until dawn or until you take it again. One at a time.',
  },
  free: {
    name: 'First hand free', family: 'hand', rules: { freeHold: GIFT.freeHold },
    text: `The first ${GIFT.freeHold} seconds of a hold burn no oil. A lamp must fall back into step before it gives them again.`,
  },
  two: {
    name: 'Two hands', family: 'hand', rules: { linger: GIFT.linger },
    text: `A lamp you let go of stays on the ship it was lighting for ${GIFT.linger} seconds, for no oil, as far as it reaches by itself. One at a time.`,
  },
  hall: {
    name: 'Hall of mirrors', family: 'mirrors', rules: { chain: true, mirrorReach: GIFT.mirrorReach }, cost: { mirror: GIFT.mirrorCost },
    text: `Mirrors cost ${GIFT.mirrorCost}, reach a third further, and pass light on to other mirrors.`,
  },
  afterglow: {
    name: 'Afterglow', family: 'mirrors', rules: { afterglow: GIFT.afterglow, mirrorReach: GIFT.mirrorReach }, cost: { mirror: GIFT.mirrorCost },
    text: `Mirrors cost ${GIFT.mirrorCost}, reach a third further, and glow for ${GIFT.afterglow} seconds after the beam has passed. The glow guides ships, but cannot refloat one.`,
  },
  bells: {
    name: 'Woken bells', family: 'mirrors', rules: { wakes: GIFT.wakes }, cost: { buoy: GIFT.bellCost },
    text: `Bell buoys cost ${GIFT.bellCost}, and one struck by light is heard twice as far for ${GIFT.wakes} seconds.`,
  },
  horn: {
    name: 'Harbour horn', family: 'mirrors', rules: { horn: GIFT.horn },
    text: 'Once every turn the harbour sounds a horn, and every ship within earshot of it knows her course again, in fog too.',
  },
  blind: {
    name: 'Blind chart', family: 'bargain', rules: { lampReach: GIFT.blindReach, uncharted: 'all' },
    text: 'Every lamp reaches a third further, but the chart no longer shows where ships will strike, or how many.',
  },
  luck: {
    name: 'Wreckers\' luck', family: 'bargain', rules: { scraped: GIFT.scraped },
    text: 'A ship pulled off the rocks pays double, not half.',
  },
  siren: {
    name: 'Siren coast', family: 'bargain', rules: { payTimes: GIFT.siren.pay, current: GIFT.siren.current },
    text: 'Ships pay double, but the current runs a third stronger.',
  },
  great: {
    name: 'One great light', family: 'bargain', rules: { greatLight: true, mostBuoys: GIFT.greatBuoys },
    text: 'You may keep one lighthouse only, with one plain beam that crosses the whole chart, and moor no more than three bell buoys. Lighthouses that stand now come down, and all their oil is given back.',
  },
};
export const GIFT_IDS = Object.keys(GIFTS) as GiftId[];

/** A gift taken, and the night whose dawn brought it. */
export interface Taken {
  readonly id: BoonId | GiftId;
  readonly night: number;
}

/**
 * Gifts the great light would make useless or that would leave it nothing to give, and two that would
 * leave the night nothing to ask: the rope, with which one touch at nightfall would lay its beam along a
 * whole lane, and the field beside it, which would let it be held from dusk to dawn over the whole chart.
 */
const SPOILED: readonly GiftId[] = ['bearings', 'pair', 'glass', 'blind', 'lash', 'fields'];
/** Two that no run may hold together. */
export const clash = (a: GiftId, b: GiftId): boolean => (a === 'great' && SPOILED.includes(b)) || (b === 'great' && SPOILED.includes(a));

export const withGift = (r: Rules, id: GiftId): Rules => ({ ...r, ...GIFTS[id].rules, cost: { ...r.cost, ...GIFTS[id].cost } });

/** The rules on this night: the coast's own, then what the crew has learnt, then whatever each gift has changed. */
export function rulesFor(map: MapDef, taken: readonly Taken[], night: number): Rules {
  if (map.endless) return boonRules(map, taken, night);
  if (!map.run) return rulesOf(map);
  return [...map.run.gifts, ...taken.map((t) => t.id as GiftId)].reduce(withGift, map.run.crew.reduce(withTrade, rulesOf(map)));
}

const CHOICES = 3;
/** What was agreed on the way to a coast that changes the gifts held out from then on. */
export interface Turn {
  /** How many had been taken by then. */
  readonly at: number;
  /** One was sent away, and another came back. */
  readonly gives?: GiftId;
  readonly takes?: GiftId;
  /** One that is not held out on the coast that follows. */
  readonly shut?: GiftId;
}
/** Every gift taken from an offer, in order, whatever became of it, and the turns between them. */
export interface Offered {
  readonly taken: readonly GiftId[];
  readonly turns: readonly Turn[];
}
/**
 * The gifts on offer once these have been taken, in this order. It follows from the seed, the choices
 * and the turns alone, so nothing is drawn twice. What was just turned down or sent away is not held
 * out again at once.
 */
export function offersOf(seed: number, taken: readonly GiftId[], turns: readonly Turn[] = []): GiftId[] {
  let refused: readonly GiftId[] = [];
  let held: readonly GiftId[] = [];
  let out: GiftId[] = [];
  for (let n = 0; n <= taken.length; n++) {
    const now = turns.filter((t) => t.at === n);
    for (const { gives, takes } of now) {
      if (!gives || !takes) continue;
      held = [...held.filter((id) => id !== gives), takes];
      refused = [...refused, gives];
    }
    const r = rng(seed * 31 + n * 7919);
    const open = GIFT_IDS.filter((id) => !held.includes(id) && !held.some((h) => clash(h, id)) && !now.some((t) => t.shut === id));
    const news = open.filter((id) => !refused.includes(id));
    const pool = news.length >= CHOICES ? news : open;
    out = Array.from({ length: CHOICES }, () => pool.splice(Math.floor(r() * pool.length), 1)[0]!);
    refused = out.filter((id) => id !== taken[n]);
    held = [...held, ...taken.slice(n, n + 1)];
  }
  return out;
}

/** What a gift is called and what it does, on Watch Island or on a run. */
export const giftOf = (id: BoonId | GiftId): { readonly name: string; readonly text: string } =>
  (id in GIFTS ? GIFTS[id as GiftId] : BOONS[id as BoonId]);
