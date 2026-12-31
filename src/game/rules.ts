// What a coast plays by. The night, the forecast, prices, fields and the bots all read this one
// object, so a rule that changes, changes everywhere at once. It is replaced, never edited, and
// never saved: it is worked out again from the coast and the gifts taken on it.
import type { BuildKind, MapDef, ShipKind } from './types';
import { COST, FIELD_NEIGHBOUR, FIELD_YIELD, FIX_TIME, HAND_OIL, MAX_BUOYS, SHIP } from './tuning';

export interface FieldRule {
  /** Oil a dawn from a field. */
  readonly yields: number;
  /** Extra for each neighbouring field, up to two. */
  readonly neighbour: number;
  /** How many fields on one coast yield in full. */
  readonly full: number;
  /** Oil a dawn from each field after those. */
  readonly beyond: number;
  /** Whether half the price of one planted on an earlier day comes back when it is removed. */
  readonly sells: boolean;
}

export interface Rules {
  /** Seconds a ship keeps its course after the light leaves it. */
  readonly fixTime: number;
  /** Oil per second while holding a lamp. */
  readonly handOil: number;
  /** Share of the usual pay that ships bring. */
  readonly pay: number;
  /** Oil on top of that for every ship home, whatever she is. */
  readonly bonus: number;
  /** Oil the harbour sends each dawn. */
  readonly stipend: number;
  /** Oil the lamps are spared each night, all together. */
  readonly upkeepOff: number;
  /** Before track and lenses. */
  readonly cost: Readonly<Record<BuildKind, number>>;
  readonly field: FieldRule;
  /** Share of its pay that a ship pulled off the rocks still brings. */
  readonly scraped: number;

  // What the crew of a run has learnt: see crew.ts.
  /** The first lens fitted on a coast is free. */
  readonly firstLens: boolean;
  /** The first bell buoy laid on a coast is free. */
  readonly firstBuoy: boolean;
  /** Mirrors must be reached by track. */
  readonly mirrorTrack: boolean;

  // What the gifts of The Long Watch change: see gifts.ts. Times are in seconds, and nothing is none.
  /** How much longer a ship keeps its course once two lamps have lit it together. */
  readonly crossFix: number;
  /** How much further two lamps reach that face opposite ways. */
  readonly pairReach: number;
  /** Lamps may be set to turn the other way. */
  readonly counterTurn: boolean;
  /** How much further a lamp reaches while held. */
  readonly heldReach: number;
  /** A held lamp may be tied where it points. */
  readonly lash: boolean;
  /** How long each hold burns no oil. */
  readonly freeHold: number;
  /** How much further a mirror throws its light. */
  readonly mirrorReach: number;
  /** Mirrors light other mirrors. */
  readonly chain: boolean;
  /** How long a mirror shines after the light has left it. */
  readonly afterglow: number;
  /** How long a bell struck by light is heard further. */
  readonly wakes: number;
  /** How much further every lamp reaches. */
  readonly lampReach: number;
  /**
   * The water of which the chart says nothing: none of it, lanes that open once the first night is over and that no
   * ship has sailed yet, every lane no ship has sailed yet, or all of it.
   */
  readonly uncharted: 'none' | 'new' | 'unsailed' | 'all';
  /** Flat water: none, or one piece of it, which lies by the lamp that has burned the most nights running and comes to a light in the hand. */
  readonly flat: 'none' | 'company';
  /** One lighthouse only, whose light crosses the whole chart. */
  readonly greatLight: boolean;
  /** How many bell buoys may lie on one coast. */
  readonly mostBuoys: number;
  /** A lighthouse beside a field burns no oil, left to itself or in the hand. */
  readonly fieldLights: boolean;
  /** How long a lamp stays on the ship it was lighting once it is let go. */
  readonly linger: number;
  /** How far off the harbour's horn is heard, once every turn, in world units. */
  readonly horn: number;
  /** How many times over every ship pays. */
  readonly payTimes: number;
  /** How much harder the water runs. */
  readonly current: number;

  // What the twists of a run change: see twists.ts.
  /** The lighthouse that overlooks the most water goes out for a part of each night. */
  readonly badOil: boolean;
  /** How far a lamp reaches that nobody holds, as a share. */
  readonly turningReach: number;
}

/** The game as the campaign plays it. */
export const RULES: Rules = {
  fixTime: FIX_TIME, handOil: HAND_OIL, pay: 1, bonus: 0, stipend: 0, upkeepOff: 0, cost: COST,
  field: { yields: FIELD_YIELD, neighbour: FIELD_NEIGHBOUR, full: Infinity, beyond: 0, sells: true },
  scraped: 0.5, firstLens: false, firstBuoy: false, mirrorTrack: true, crossFix: 1, pairReach: 1, counterTurn: false, heldReach: 1, lash: false, freeHold: 0,
  mirrorReach: 1, chain: false, afterglow: 0, wakes: 0, lampReach: 1, uncharted: 'none', flat: 'none', greatLight: false, mostBuoys: MAX_BUOYS,
  fieldLights: false, linger: 0, horn: 0, payTimes: 1, current: 1, badOil: false, turningReach: 1,
};

/** What a ship pays that comes home without a scrape. A derelict has nobody aboard to pay anything. */
export const payOf = (kind: ShipKind, { pay, bonus, payTimes }: Pick<Rules, 'pay' | 'bonus' | 'payTimes'>): number =>
  (SHIP[kind].pay === 0 ? 0 : (Math.ceil(SHIP[kind].pay * pay) + bonus) * payTimes);

/** The rules a coast opens with. */
export const rulesOf = (map: MapDef): Rules => ({ ...RULES, stipend: map.stipend, ...map.rules });
