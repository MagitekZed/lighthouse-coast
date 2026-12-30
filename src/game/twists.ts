// What a run may find on a coast besides its water. A twist changes one rule for all of a coast's nights, and is
// known before one sails there. A last night is the end of the whole watch, and is known from its first minute.
import { FIX_TIME, LAST, TWIST } from './tuning';
import type { Rules } from './rules';
import type { LastId, TwistId } from './types';

export interface TwistDef {
  readonly name: string;
  readonly text: string;
  readonly rules: Partial<Omit<Rules, 'stipend'>>;
  /** Oil the harbour sends each dawn, and what it pays for keeping the coast, where that is not as usual; and what it pays on arrival. */
  readonly stipend?: number;
  readonly advance?: number;
  readonly kept?: number;
}
const percent = (x: number): string => `${Math.round((1 - x) * 100)}%`;

export const TWISTS: Readonly<Record<TwistId, TwistDef>> = {
  badOil: {
    name: 'Bad oil', rules: { badOil: true },
    text: 'Every night the lighthouse that can light the most of the channels in use goes out for the middle third. If it is your only one it burns low instead.',
  },
  smoke: {
    name: 'Sea smoke', rules: { turningReach: TWIST.smoke.reach },
    text: `Lighthouses left to turn reach ${percent(TWIST.smoke.reach)} less. Only one that you hold burns through it.`,
  },
  green: {
    name: 'Green crews', rules: { fixTime: FIX_TIME * TWIST.green.keeps },
    text: `Ships keep their course ${percent(TWIST.green.keeps)} less long once the light has left them.`,
  },
  quarantine: {
    name: 'Quarantine', rules: { pay: 0, bonus: 0 }, stipend: 0, ...TWIST.quarantine,
    text: `Ships pay nothing here, and the harbour sends nothing at dawn. It pays you ${TWIST.quarantine.advance} oil on arrival, and ${TWIST.quarantine.kept} for keeping the coast.`,
  },
};
export const TWIST_IDS = Object.keys(TWISTS) as TwistId[];

export interface LastDef {
  readonly name: string;
  /** Said of it, before what it does. */
  readonly saying: string;
  readonly text: string;
}
export const LASTS: Readonly<Record<LastId, LastDef>> = {
  storm: {
    name: 'The Great Storm', saying: 'The glass is falling. Whatever comes, it will come from both sides.',
    text: `At midnight the tide turns right round and runs harder. From then until dawn lighthouses reach ${percent(LAST.storm.reach)} less, and ships keep their course ${percent(LAST.storm.fix)} less long.`,
  },
  dark: {
    name: 'The Long Dark', saying: 'The lamps have been burning since autumn. They will not all last.',
    text: 'Your lighthouses go out for good, one after another, the one furthest from the harbour first. The nearest burns until dawn. If you have only one it burns low for the middle third of the night.',
  },
  ship: {
    name: 'The Great Ship', saying: 'Nine hundred aboard, and no pilot who will take her in.',
    text: `In the middle of the night one enormous ship comes in. She is slower than any freighter, and once a light has left her, she keeps her course only a quarter as long. If she founders, she puts out ${['no', 'one', 'two', 'three', 'four'][LAST.ship.lanterns]} lanterns.`,
  },
};
export const LAST_IDS = Object.keys(LASTS) as LastId[];
