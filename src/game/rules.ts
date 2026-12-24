// What a coast plays by. The night, the forecast, prices, fields and the bots all read this one
// object, so a rule that changes, changes everywhere at once. It is replaced, never edited, and
// never saved: it is worked out again from the coast and the gifts taken on it.
import type { BuildKind, MapDef } from './types';
import { COST, FIELD_NEIGHBOUR, FIELD_YIELD, FIX_TIME, HAND_OIL } from './tuning';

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
}

/** The game as the campaign plays it. */
export const RULES: Rules = {
  fixTime: FIX_TIME, handOil: HAND_OIL, pay: 1, bonus: 0, stipend: 0, upkeepOff: 0, cost: COST,
  field: { yields: FIELD_YIELD, neighbour: FIELD_NEIGHBOUR, full: Infinity, beyond: 0, sells: true },
};

/** The rules a coast opens with. */
export const rulesOf = (map: MapDef): Rules => ({ ...RULES, stipend: map.stipend, ...map.rules });
