// The stops between the coasts of a run. Each asks one question, whose best answer depends on how
// the run is being kept. All that an answer will do is said before it is given.
import { STOP } from './tuning';

export type StopId = 'slack' | 'quay' | 'seed' | 'rich';
export type ChoiceId = 'sleep' | 'watch' | 'back' | 'advance' | 'sell' | 'dress' | 'row' | 'guide' | 'still' | 'pass';
/** What was agreed on the quay. */
export type Pledge = 'back' | 'advance';

export interface StopDef {
  readonly name: string;
  /** What is met there. */
  readonly scene: string;
  /** What it offers, in a word or two, for whoever is still choosing the way. */
  readonly offers: string;
}
export const STOPS: Readonly<Record<StopId, StopDef>> = {
  slack: { name: 'Slack Water', scene: 'No tide tonight. The crew want to sleep.', offers: 'Rest, or a little oil' },
  quay: { name: 'The Man on the Quay', scene: 'He would like to know how sure you are.', offers: 'A bet on yourself' },
  seed: { name: 'The Seed Ship', scene: 'Her ledger lists all that your fields will still send.', offers: 'A trade in fields' },
  rich: { name: 'The Rich Ship', scene: 'She is low in the water and off her course. Nobody else has seen her.', offers: 'Honest money, or a lot of it' },
};
export const STOP_IDS = Object.keys(STOPS) as StopId[];

/** What a choice does. Plain data, kept with the run. */
export interface Answer {
  readonly stop: StopId;
  readonly choice: ChoiceId;
  /** Oil it brings aboard, or takes. */
  readonly oil: number;
  /** Oil it adds to what every later dawn brings. */
  readonly sends: number;
}
export interface Choice extends Answer {
  readonly name: string;
  readonly text: string;
  /** Why it cannot be chosen; null if it can. */
  readonly refusal: string | null;
}

/** How things stand with a run that calls at a stop. */
export interface Call {
  /** Oil it would begin the next coast with. */
  readonly aboard: number;
  /** Has the crew slept at one before? */
  readonly slept: boolean;
  /** Has the Rich Ship been let go before? */
  readonly letGo: boolean;
  /** Oil the fields left behind send at each dawn, and at how many dawns that can still be spent. */
  readonly sent: number;
  readonly dawns: number;
  /** Only one coast is left. */
  readonly last: boolean;
}

export function choicesAt(stop: StopId, { aboard, slept, letGo, sent, dawns, last }: Call): Choice[] {
  const choice = (id: ChoiceId, name: string, text: string, oil = 0, sends = 0, refusal: string | null = null): Choice =>
    ({ stop, choice: id, oil, sends, name, text, refusal: refusal ?? (aboard + oil < 0 ? 'You have not the oil for it' : null) });
  const pass = (name: string): Choice => choice('pass', name, 'Nothing changes.');
  if (stop === 'slack') {
    return [
      choice('sleep', 'Sleep', 'Once, after a night that went badly, you may wake on its morning and keep it again. Not the last night of the watch.',
        0, 0, slept ? 'The crew has slept once already' : null),
      choice('watch', 'Keep watch', `${STOP.watch} oil comes aboard.`, STOP.watch),
    ];
  }
  if (stop === 'quay') {
    const { back, advance } = STOP;
    return [
      choice('back', 'Back yourself', `Pay ${back.stake} oil now. If no ship touches bottom on the next coast's first two nights, he pays you ${back.wins}.`, -back.stake),
      choice('advance', 'Take his advance', `${advance.pays} oil now. At the next coast's first two dawns he takes ${advance.takes} for each ship that touched bottom, up to ${advance.most} in all.`, advance.pays),
      pass('Sign nothing'),
    ];
  }
  if (stop === 'rich') {
    const { guide, still } = STOP.rich;
    return [
      choice('guide', 'Light her in', `She pays you ${guide} oil.`, guide),
      choice('still', 'Keep your hands still', `${still} oil now. On the last night of the watch she sails again, with nobody at the wheel. She is as slow as a freighter, pays nothing, and once a light has left her keeps her course only half as long. A hand can save her. If she founders, she puts out a lantern.`,
        still, 0, letGo ? 'You have let her go once already' : null),
    ];
  }
  const owed = sent * dawns;
  const none = owed === 0 ? 'You have no fields behind you' : null;
  const adds = Math.max(1, Math.round(sent * STOP.dress.adds));
  const price = Math.max(1, Math.round(adds * dawns * (STOP.dress.costs / STOP.dress.adds)));
  const { row } = STOP;
  return [
    // Early on, a whole run's harvest in one purse would buy the next coast outright.
    last ? choice('sell', 'Sell the harvest', none ? 'Oil now, for most of what your fields would still send.' : `${Math.round(owed * STOP.sell)} oil now, and your fields send you nothing more. Left alone, they would send ${owed}.`, Math.round(owed * STOP.sell), -sent, none)
      : choice('dress', 'Dress the fields', none ? 'Pay oil now, and the fields behind you send half as much again.' : `Pay ${price} oil. The fields behind you send ${adds} more at every dawn: ${adds * dawns} by the end.`, -price, adds, none),
    choice('row', 'Buy a planted row', `Pay ${row.costs} oil. It sends ${row.sends} at each of the next coast's first two dawns, and then it is spent.`, -row.costs),
    pass('Wave her on'),
  ];
}

interface Touched { readonly scraped: number; readonly lost: number }
/**
 * What the man on the quay pays at this dawn, or takes if it is less than nothing. A ship has touched
 * bottom if she was pulled off the rocks or lost on them.
 */
export function settle(pledge: Pledge, before: readonly Touched[], tonight: Touched): number {
  const night = before.length;
  if (night >= STOP.nights) return 0;
  const touched = ({ scraped, lost }: Touched): number => scraped + lost;
  const past = before.reduce((n, r) => n + touched(r), 0);
  if (pledge === 'back') return night === STOP.nights - 1 && past + touched(tonight) === 0 ? STOP.back.wins : 0;
  return due(past) - due(past + touched(tonight)) || 0;
}
const due = (ships: number): number => Math.min(STOP.advance.most, ships * STOP.advance.takes);
/** The most he may still ask for on the advance. */
export const askable = (reports: readonly Touched[]): number =>
  STOP.advance.most - due(reports.slice(0, STOP.nights).reduce((n, r) => n + r.scraped + r.lost, 0));
/** Has the bet been lost already? */
export const forfeit = (reports: readonly Touched[]): boolean => reports.slice(0, STOP.nights).some((r) => r.scraped + r.lost > 0);
