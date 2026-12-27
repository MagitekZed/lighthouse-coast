// Who keeps the coasts of a run: how each of them plants, builds and watches, and what each prefers
// when a gift is held out, a road forks or a stop asks its question.
import type { Building } from '../src/game/types';
import { harvest } from '../src/game/build';
import type { GiftId } from '../src/game/gifts';
import { RUN_LEGS } from '../src/game/maps/run';
import { aheadOf, chartOf, choicesOf, legOf, sentBy, totalOf, type Run } from '../src/game/run';
import { lightLamps, newSession, quoteAt, type NightReport, type Session } from '../src/game/session';
import { settle, type Choice, type ChoiceId } from '../src/game/stops';
import { COLS, RUN, STOP } from '../src/game/tuning';
import { Hand, plant, staked, work, type Bot } from './bots';
import { sum } from './figures';
import { expected, outlook } from './planner';

export type Keeper = 'builder' | 'hands' | 'grower' | 'careless' | 'nobody';
/**
 * How each of them builds. By night the builder trusts the clockwork and only goes to ships already
 * aground; the grower builds like one and holds like the other, round the fields.
 */
const PLAYS: Readonly<Record<Keeper, Bot>> = { builder: 'builder', hands: 'hands', grower: 'both', careless: 'careless', nobody: 'nobody' };
export const KEEPERS = Object.keys(PLAYS) as Keeper[];
export type Good = 'builder' | 'hands' | 'grower';
export const GOOD: readonly Good[] = ['builder', 'hands', 'grower'];
export const isGood = (k: Keeper): k is Good => (GOOD as readonly Keeper[]).includes(k);

/** What one oil is worth in trouble. Ships pay less here than in the campaign, so a keeper thinks longer before spending. */
export const THRIFT = [0.015, 0.01, 0.022] as const;
/** One lighthouse with its track and its oil. */
export const ONE_LAMP = 34;

// ── Fields ───────────────────────────────────────────────────────────────────
export const fieldsOf = (bs: readonly Building[]): readonly Building[] => bs.filter((b) => b.kind === 'field');
/** Dawns on the coasts after this leg whose oil can still be spent. The run's last is too late. */
const dawnsAfter = (leg: number): number => Math.max(0, sum(RUN_LEGS.slice(leg + 1).map((l) => l[0]!.nights.length)) - 1);

/** What the nth field on this coast (from 0) brings in by the end, planted today. */
export function brings(s: Session, nth: number, day = s.nightIndex): number {
  const { leg, crew } = s.map.run!;
  // Set well apart, so that none is anyone's neighbour.
  const row = Array.from({ length: nth + 1 }, (_, i) => ({ kind: 'field', cell: { col: i * 2, row: 0 } }) as Building);
  const now = harvest(row, s.rules) - harvest(row.slice(1), s.rules);
  const after = sentBy(nth + 1, crew) - sentBy(nth, crew);
  const later = dawnsAfter(leg);
  const stay = s.map.nights.length - day;
  return later > 0 ? now * stay + after * later : now * (stay - 1);
}
export const cheapestField = (s: Session): number =>
  Math.min(...[...s.world.meadowCells].map((k) => quoteAt(s, 'field', { col: k % COLS, row: Math.floor(k / COLS) }))
    .filter((q) => q.refusal === null || q.refusal === 'oil').map((q) => q.cost));

/** What the next fields here would bring, one by one, as many as are ever worth planting. */
const cropsOf = (s: Session): number[] => {
  const n = fieldsOf(s.buildings).length;
  return Array.from({ length: Math.max(0, RUN.field.full - n) }, (_, i) => brings(s, n + i));
};

/** Plant while it pays, up to `most` on this coast, and never below `keep` oil. */
function sow(s: Session, keep: number, most: number): void {
  for (;;) {
    const n = fieldsOf(s.buildings).length;
    if (n >= most) return;
    const cost = cheapestField(s);
    if (brings(s, n) <= cost || s.oil - cost < keep) return;
    plant(s, n + 1);
    if (fieldsOf(s.buildings).length === n) return;
  }
}

// ── A day and its night ──────────────────────────────────────────────────────
export interface Watch {
  /** Ships in trouble as the keeper wakes, before a finger is lifted; and at dusk. */
  readonly woke: number;
  readonly dusk: number;
  readonly ships: number;
  readonly lost: number;
  /** Ships that touched bottom, lost or not. */
  readonly touched: number;
  readonly held: number;
  readonly seconds: number;
  /** What became of the derelict, if one sailed. */
  readonly derelict: NightReport['derelict'];
}
export interface Habits {
  readonly thrift: number;
  /** Fields wanted on a coast. */
  readonly fields: number;
  /** After a bad dream: spend what is usually kept back, and plant nothing. */
  readonly afresh?: boolean;
}

/** The most that a keeper fresh from a bad dream still thinks of the price. */
const SHAKEN = 0.004;

/** Build by day and watch by night. `tick` is one step of time. */
export function keepNight(s: Session, keeper: Keeper, r: () => number, { thrift, fields, afresh = false }: Habits, tick: () => void): Watch {
  const bot = PLAYS[keeper];
  const good = isGood(keeper);
  const most = afresh ? 0 : fields;
  const care = afresh ? Math.min(thrift, SHAKEN) : thrift;
  const woke = outlook(s).trouble;
  // The first rows go in before anything else, while there is still a lighthouse's price left.
  if (s.nightIndex === 0) sow(s, ONE_LAMP, Math.min(most, s.map.run!.leg === 0 ? 1 : 2));
  const crops = (): number[] => (good && s.rules.fieldLights ? cropsOf(s) : []);
  work(s, bot, r, care, afresh, crops());
  if (good && expected(s) >= 1) work(s, bot, r, care, true, crops());
  if (most > 0 && expected(s) < 1) sow(s, 12, most);
  lightLamps(s);
  const { trouble: dusk, ships } = outlook(s);
  // With oil riding on it, even the builder lends a hand before a ship strikes.
  const hand = good ? new Hand(r, keeper === 'builder' && !staked(s)) : null;
  while (s.phase === 'dusk' || s.phase === 'night') {
    hand?.act(s);
    tick();
  }
  const { lost, scraped, held, derelict } = s.reports.at(-1)!;
  return { woke, dusk, ships, lost, touched: lost + scraped, held, seconds: s.night!.t, derelict };
}

// ── Gifts ────────────────────────────────────────────────────────────────────
/**
 * What each keeper would rather have, best first. All are glad of further reach and of double pay, which
 * the solver's table of gifts bears out; after that the builder wants what helps the clockwork, the hands
 * what makes a touch go further, and the grower a little of both. Few build mirrors, so few want theirs.
 * The careless take whatever comes, and nobody takes the first.
 */
const TASTE: Readonly<Record<Good, readonly GiftId[]>> = {
  builder: ['pair', 'great', 'siren', 'blind', 'bells', 'fields', 'bearings', 'horn', 'counter', 'free', 'two', 'lash', 'afterglow', 'hall', 'luck', 'glass'],
  hands: ['glass', 'free', 'pair', 'great', 'two', 'siren', 'lash', 'horn', 'blind', 'counter', 'fields', 'bearings', 'luck', 'bells', 'afterglow', 'hall'],
  grower: ['pair', 'great', 'free', 'siren', 'fields', 'blind', 'glass', 'horn', 'bells', 'two', 'lash', 'bearings', 'counter', 'luck', 'afterglow', 'hall'],
};
/** Two that do more together than apart. */
const MATCHES: readonly (readonly [GiftId, GiftId])[] = [
  ['hall', 'afterglow'], ['hall', 'bells'], ['great', 'hall'], ['great', 'bells'],
  ['counter', 'bearings'], ['pair', 'bearings'], ['pair', 'blind'], ['luck', 'lash'], ['luck', 'free'], ['glass', 'lash'],
  ['fields', 'glass'], ['siren', 'luck'], ['two', 'luck'], ['two', 'glass'],
];
/** Places in the order of taste that a match with a gift already held is worth. */
const MATCHED = 3;

const any = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length)]!;

export function choose(keeper: Keeper, offers: readonly GiftId[], held: readonly GiftId[], r: () => number): GiftId {
  if (keeper === 'nobody') return offers[0]!;
  if (keeper === 'careless') return any(offers, r);
  const matches = (id: GiftId): number => MATCHES.filter(([a, b]) => (a === id && held.includes(b)) || (b === id && held.includes(a))).length;
  const place = (id: GiftId): number => TASTE[keeper].indexOf(id) - MATCHED * matches(id);
  return [...offers].sort((a, b) => place(a) - place(b))[0]!;
}

// ── Answers ──────────────────────────────────────────────────────────────────
// Everything a stop offers is reckoned in the same coin: oil at some later dawn.

/** Oil with which a keeper wants to begin a coast, leg by leg; and how much dearer oil is to one who has none. */
const PLENTY = [60, 110, 130, 150] as const;
const DEAR = 2;
/** What it is worth to have a coast that was lost back again, in oil. */
const COAST = 60;
/**
 * The chance of losing each coast still ahead, for a dream is good on any of them; and what each
 * lantern lost on the last coast, and want of oil, add to it on the next.
 */
const RISK = { least: 0.08, lantern: 0.06, want: 0.4 };
/** Before there is much to go by, a keeper reckons with a few ships more, of which so many touched bottom. */
const PRIOR = { ships: 12, touched: 0.3 };

/**
 * What each would give not to meet the derelict on the last night. The hands know that they can reach her; the clockwork that
 * the builder trusts was made for ships that remember twice as long. Besides that, she is expected to strike twice as often as other ships have.
 */
const DREAD: Readonly<Record<Good, number>> = { builder: 15, hands: 11, grower: 13 };

/** What the run would begin the next coast with, but for the stop. */
const aboardOf = (run: Run): number => {
  const last = run.accounts.at(-1)!;
  return last.carried + totalOf(last.commission);
};
/** The chance that a ship touches bottom, going by the keeper's own record. */
function likelyTouched(run: Run): number {
  const books = run.accounts;
  const ships = sum(books.map((a) => a.home + a.lost));
  const touched = sum(books.map((a) => a.home - a.clean + a.lost));
  return (touched + PRIOR.touched) / (ships + PRIOR.ships);
}
/** How far short of plenty the run would begin the next coast: 0 not at all, 1 with nothing. */
const wantOf = (run: Run): number => Math.max(0, 1 - aboardOf(run) / PLENTY[run.leg + 1]!);

/** What each open answer is worth to this run, best first. */
export function reckon(run: Run, keeper: Good): { readonly choice: ChoiceId; readonly worth: number }[] {
  const want = wantOf(run);
  const now = 1 + DEAR * want;
  const { lanterns } = run.accounts.at(-1)!;
  const dawns = dawnsAfter(run.leg);
  const risk = likelyTouched(run);
  // While the man on the quay is watching.
  const touched = risk * sum(legOf(run, run.leg + 1).nights.slice(0, STOP.nights).flatMap((n) => n.ships.map((c) => c.count)));
  const worth = ({ choice, oil, sends }: Choice): number => {
    const paid = oil * now + sends * dawns;
    if (choice === 'sleep') return COAST * (RISK.least * (RUN_LEGS.length - 1 - run.leg) + RISK.lantern * (RUN.lanterns - lanterns) + RISK.want * want);
    if (choice === 'back') return paid + STOP.back.wins * Math.exp(-touched);
    if (choice === 'advance') return paid + settle('advance', [], { scraped: 0, lost: touched });
    if (choice === 'still') return paid - DREAD[keeper] - COAST * (2 * risk + RISK.lantern * (RUN.lanterns - lanterns));
    return choice === 'row' ? paid + STOP.row.sends * STOP.row.dawns : paid;
  };
  return choicesOf(run).filter((c) => c.refusal === null).map((c) => ({ choice: c.choice, worth: worth(c) }))
    .sort((a, b) => b.worth - a.worth);
}

/** `none` leaves every stop as if it had not been there. A single choice is given wherever it is open, and nothing where it is not. */
export type Say = 'none' | ChoiceId;

export function answer(run: Run, keeper: Keeper, say: Say | undefined, r: () => number): ChoiceId {
  const open = choicesOf(run).filter((c) => c.refusal === null).map((c) => c.choice);
  if (say !== undefined && say !== 'none' && open.includes(say)) return say;
  // Slack Water has no way past it, but a crew that sleeps and is never woken might as well not have called.
  // Nor has the Rich Ship: whoever is to change nothing lights her in, and runs.ts takes her oil away again.
  if (say !== undefined || keeper === 'nobody') return (['pass', 'sleep', 'guide', 'watch'] as const).find((c) => open.includes(c))!;
  return isGood(keeper) ? reckon(run, keeper)[0]!.choice : any(open, r);
}

// ── Roads ────────────────────────────────────────────────────────────────────
/** `chance` goes by the seed alone, so that runs that differ in something else still sail the same way. */
export type Road = 'first' | 'second' | 'chance';
export const ROADS: readonly Road[] = ['first', 'second', 'chance'];

/** In the same coin as answers: how much each lane, and each night of fog, puts a keeper off; and how much two of a mind may differ. */
const TROUBLES = { hands: { lane: 3, fog: 1 }, builder: { lane: 1, fog: 3 }, grower: { lane: 1, fog: 1 } } as const;
const WHIM = 16;

/** How well a coast suits its keeper, going by what the chart shows before one sails. */
function suits(s: Session, keeper: Good): number {
  const { lane, fog } = TROUBLES[keeper];
  const { lanes, nights } = s.map;
  const crop = keeper === 'grower' ? Math.max(0, brings(s, 0) - cheapestField(s)) : 0;
  return crop - lane * lanes.length - fog * nights.filter((n) => n.weather === 'fog').length;
}

/** Which of the coasts ahead to sail for. */
export function pickRoad(run: Run, keeper: Keeper, road: Road | undefined, by: { r: () => number; chance: () => number }): number {
  const ahead = aheadOf(run);
  const drawn = Math.floor(by.chance() * ahead.length);
  if (road === 'first' || road === 'second') return Math.min(ahead.length - 1, road === 'first' ? 0 : 1);
  if (ahead.length === 1 || road === 'chance' || !isGood(keeper)) return drawn;
  const worth = ahead.map((_, i) => {
    const setOut = run.stage === 'setting-out';
    // The run as it would stand there: enough of one to read its chart and its stop.
    const there: Run = { ...run, path: [...run.path, i], stage: setOut ? run.stage : 'stop' };
    const chart = chartOf(setOut ? there : { ...there, leg: run.leg + 1 });
    return (setOut ? 0 : reckon(there, keeper)[0]!.worth) + suits(newSession(chart), keeper) + WHIM * by.r();
  });
  return worth.indexOf(Math.max(...worth));
}

// ── Dreams ───────────────────────────────────────────────────────────────────
/** A night that cost so many lanterns, and left no more than so many, is worth waking from. */
const NIGHTMARE = { cost: 2, left: 2 };
/** Would this keeper rather have dreamt the night just gone? Nobody lets a coast go who need not. */
export function wouldWake({ phase, reports, lives }: Session, keeper: Keeper): boolean {
  if (phase === 'lost') return keeper !== 'nobody';
  return isGood(keeper) && phase === 'dawn' && reports.at(-1)!.lost >= NIGHTMARE.cost && lives <= NIGHTMARE.left;
}

