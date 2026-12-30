// Who keeps the coasts of a run: how each of them plants, builds and watches, and what each prefers
// when a gift is held out, a road forks or a stop asks its question.
import type { Building, ShipKind, TwistId, WaterId } from '../src/game/types';
import { harvest } from '../src/game/build';
import type { TradeId } from '../src/game/crew';
import { rulesFor, type GiftId } from '../src/game/gifts';
import { RUN_LEGS, type Leg } from '../src/game/maps/run';
import { tollOf } from '../src/game/night';
import { advanceOf, aheadOf, bravePays, chartOf, choicesOf, giftsOf, isSeen, keptPays, legOf, sentBy, totalOf, type Run } from '../src/game/run';
import { payOf } from '../src/game/rules';
import { lightLamps, newSession, quoteAt, type NightReport, type Session } from '../src/game/session';
import { settle, type Choice, type ChoiceId, type StopId } from '../src/game/stops';
import { COLS, GIFT, RUN, STOP } from '../src/game/tuning';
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
  /** Lanterns put out. */
  readonly lost: number;
  /** Ships that touched bottom, lost or not. */
  readonly touched: number;
  readonly held: number;
  readonly seconds: number;
  /** What became of the derelict, if one sailed. */
  readonly derelict: NightReport['derelict'];
  /** And of the Great Ship. */
  readonly liner: NightReport['liner'];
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
  const report = s.reports.at(-1)!;
  const { lost, scraped, held, derelict, liner } = report;
  return { woke, dusk, ships, lost: tollOf(report), touched: lost + scraped, held, seconds: s.night!.t, derelict, liner };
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

/** Where a gift comes in a keeper's order, for one who holds these already. The lower the better. */
const place = (keeper: Good, id: GiftId, held: readonly GiftId[]): number =>
  TASTE[keeper].indexOf(id) - MATCHED * MATCHES.filter(([a, b]) => (a === id && held.includes(b)) || (b === id && held.includes(a))).length;

const any = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length)]!;

export function choose(keeper: Keeper, offers: readonly GiftId[], held: readonly GiftId[], r: () => number): GiftId {
  if (keeper === 'nobody') return offers[0]!;
  if (keeper === 'careless') return any(offers, r);
  return [...offers].sort((a, b) => place(keeper, a, held) - place(keeper, b, held))[0]!;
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

const LEGS = RUN_LEGS.length;
/** What each would give on the third leg to have a coast without this. What quarantine costs is reckoned instead. */
const TWISTED: Readonly<Record<Good, Readonly<Record<TwistId, number>>>> = {
  builder: { badOil: 20, smoke: 14, green: 15, quarantine: 0 }, hands: { badOil: 20, smoke: 10, green: 14, quarantine: 0 }, grower: { badOil: 20, smoke: 13, green: 13, quarantine: 0 },
};
/** How much worse the same trouble is on each leg than on the third. */
const HEAVY = [0.5, 0.8, 1, 1.3] as const;
/**
 * What each would give on the third leg to have fair water instead. The builder is lost without a chart; the hands, who
 * watch every ship anyway, mind a hard tide more. It is about what the ships there bring on top, so that much else can tip the scales.
 */
const SHY: Readonly<Record<Good, Readonly<Record<WaterId, number>>>> = {
  builder: { fair: 0, rough: 21, uncharted: 52 }, hands: { fair: 0, rough: 29, uncharted: 44 }, grower: { fair: 0, rough: 25, uncharted: 48 },
};
/** How much of what uncharted water is shunned for goes once it is charted. The rest is its tide, which no chart makes weaker. */
const TOLD = 0.5;
/** How much more any of it is feared by a crew for whom the water runs harder and every ship pays double. */
const SIREN = 1.7;
/** What it is worth there to have the tide run a sixth weaker, or not to have it a sixth stronger. */
const TIDE: Readonly<Record<Good, number>> = { builder: 14, hands: 17, grower: 15 };
/** What a free lens, a free bell and mirrors without track save each of them on one coast. The builder and the grower would have laid a bell on most of them anyway; the hands seldom would. */
const SAVES: Readonly<Record<Good, { readonly lens: number; readonly bell: number; readonly track: number }>> = {
  builder: { lens: 10, bell: 23, track: 5 }, hands: { lens: 8, bell: 12, track: 2 }, grower: { lens: 10, bell: 22, track: 4 },
};
/** How much of a trade is worth paying for, since a crew may well learn it for nothing. */
const TAUGHT = 0.7;
/** What a gift one place higher in the order of taste is worth; and to know what lies on a leg before it can be seen. */
const GIFT_PLACE = 1.5;
const KNOWING = 6;

/** What the run would begin the next coast with, but for the stop. */
const aboardOf = ({ accounts }: Run): number => {
  const last = accounts.at(-1);
  return last ? last.carried + totalOf(last.commission) : RUN.startOil;
};
/** The chance that a ship touches bottom, going by the keeper's own record. */
function likelyTouched(run: Run): number {
  const books = run.accounts;
  const ships = sum(books.map((a) => a.home + a.lost));
  const touched = sum(books.map((a) => a.home - a.clean + a.lost));
  return (touched + PRIOR.touched) / (ships + PRIOR.ships);
}
/** How far short of plenty the run would begin the next coast: 0 not at all, 1 with nothing. */
const wantOf = (run: Run): number => Math.max(0, 1 - aboardOf(run) / PLENTY[run.accounts.length]!);

/** What each open answer is worth to this run, best first. */
export function reckon(run: Run, keeper: Good): { readonly choice: ChoiceId; readonly worth: number }[] {
  const want = wantOf(run);
  const now = 1 + DEAR * want;
  const { lanterns } = run.accounts.at(-1)!;
  const dawns = dawnsAfter(run.leg);
  const risk = likelyTouched(run);
  const next = run.leg + 1;
  const last = next === LEGS - 1;
  const heavy = HEAVY[next]! * (1 + want);
  const lantern = (last ? 0 : RUN.commission.lantern) + COAST * RISK.lantern * heavy;
  const chart = chartOf({ ...run, leg: next });
  const { gifts, crew } = chart.run!;
  const rules = rulesFor(chart, [], 0);
  const saves = SAVES[keeper];
  /** Ships that follow. What they pay at the run's last dawn can no longer be spent. */
  const convoy = (kind: ShipKind, { count, night }: { readonly count: number; readonly night: number }): number => {
    const paid = (last && night === chart.nights.length - 1 ? 0 : payOf(kind, rules)) + (last ? 0 : RUN.commission.clean);
    return count * ((1 - risk) * paid - risk * lantern);
  };
  const trade = (id: TradeId): number => {
    if (id === 'growers') return dawns * sum(run.accounts.map((a) => sentBy(a.fields, [...crew, id]) - sentBy(a.fields, crew)));
    return TAUGHT * (LEGS - next) * { lampwrights: saves.lens, bellfounders: saves.bell, glaziers: saves.track }[id];
  };
  // While the man on the quay is watching.
  const touched = risk * sum(legOf(run, next).nights.slice(0, STOP.nights).flatMap((n) => n.ships.map((c) => c.count)));
  const worth = ({ choice, oil, sends, learns, gives, takes }: Choice): number => {
    const paid = oil * now + sends * dawns;
    switch (choice) {
      case 'sleep': return COAST * (RISK.least * (LEGS - next) + RISK.lantern * Math.max(0, RUN.lanterns - lanterns) + RISK.want * want);
      case 'back': return paid + STOP.back.wins * Math.exp(-touched);
      case 'advance': return paid + settle('advance', [], { scraped: 0, lost: touched });
      case 'still': return paid - DREAD[keeper] - COAST * (2 * risk + RISK.lantern * Math.max(0, RUN.lanterns - lanterns));
      case 'row': return paid + STOP.row.sends * STOP.row.dawns;
      // Only what is still to be chosen: the next coast is settled.
      case 'ask': return KNOWING * (LEGS - 1 - next);
      case 'chart': return paid + TOLD * SHY[keeper].uncharted * heavy;
      case 'lens': return saves.lens;
      case 'bell': return paid + saves.bell;
      case 'lantern': return paid + lantern;
      case 'pawn': return paid - lantern;
      case 'learn': case 'learn2': return paid + trade(learns!);
      case 'neap': return paid + TIDE[keeper] * heavy;
      case 'spring': return paid - TIDE[keeper] * heavy;
      case 'sloops': return paid + convoy('sloop', STOP.convoy.sloops);
      case 'freighters': return paid + convoy('freighter', STOP.convoy.freighters);
      case 'swap': case 'swap2': {
        const rest = gifts.filter((g) => g !== gives);
        return GIFT_PLACE * (place(keeper, gives!, rest) - place(keeper, takes!, rest));
      }
      default: return paid;
    }
  };
  return choicesOf(run).filter((c) => c.refusal === null).map((c) => ({ choice: c.choice, worth: worth(c) }))
    .sort((a, b) => b.worth - a.worth);
}

/** `none` leaves every stop as if it had not been there. A single choice is given wherever it is open, and nothing where it is not. */
export type Say = 'none' | ChoiceId;

export function answer(run: Run, keeper: Keeper, say: Say | undefined, r: () => number): ChoiceId {
  const open = choicesOf(run).filter((c) => c.refusal === null).map((c) => c.choice);
  if (say !== undefined && say !== 'none' && open.includes(say)) return say;
  // Slack Water has no way past it, but a crew that sleeps and is never woken might as well not have called; and the pilot's
  // talk changes nothing for whoever does not heed it. The Rich Ship and the hull have none either: whoever is to change
  // nothing lights her in, or takes the casks, and runs.ts takes the oil away again.
  if (say !== undefined || keeper === 'nobody') return (['pass', 'sleep', 'ask', 'guide', 'casks', 'watch'] as const).find((c) => open.includes(c))!;
  return isGood(keeper) ? reckon(run, keeper)[0]!.choice : any(open, r);
}

// ── Roads ────────────────────────────────────────────────────────────────────
/**
 * `chance` goes by the seed alone, so that runs that differ in something else still sail the same way. A kind of water is sailed
 * for wherever a road leads to it, first of all where the road after that does so too, and by chance otherwise.
 */
export type Road = 'first' | 'second' | 'chance' | WaterId;
export const ROADS: readonly Road[] = ['first', 'second', 'chance', 'fair', 'rough', 'uncharted'];

/** In the same coin as answers: how much each lane, and each night of fog, puts a keeper off; and how much two of a mind may differ. */
const TROUBLES = { hands: { lane: 3, fog: 1 }, builder: { lane: 1, fog: 3 }, grower: { lane: 1, fog: 1 } } as const;
const WHIM = 16;
/** How much the water after the next still counts. */
const GLANCE = 0.4;

/** What a stop is worth from afar that does not say until one is there which trades, or which gifts, it has. */
const UNTOLD: Partial<Readonly<Record<StopId, number>>> = { yard: 5, opposite: 4 };

/** How well a coast suits its keeper, going by what the chart shows before one sails. */
function suits(s: Session, keeper: Good): number {
  const { lane, fog } = TROUBLES[keeper];
  const { lanes, nights } = s.map;
  const crop = keeper === 'grower' ? Math.max(0, brings(s, 0) - cheapestField(s)) : 0;
  return crop - lane * lanes.length - fog * nights.filter((n) => n.weather === 'fog').length;
}

/** What the kind of water alone makes of a coast on this leg: what its ships would bring on top, and what it is feared for. All those of a leg see as many ships. */
function lures(run: Run, keeper: Good, at: Pick<Leg, 'water' | 'twist' | 'leg'>): number {
  const { water, twist, leg } = at;
  const ships = sum(RUN_LEGS[leg]![0]!.nights.flatMap((n) => n.ships));
  const heavy = HEAVY[leg]! * (1 + wantOf(run));
  // Without pay there is only what is paid at the end; and a purse that is nearly empty cannot wait for that.
  if (twist === 'quarantine') return keptPays({ twist, leg }) + advanceOf({ twist }) - (RUN.commission.kept[leg] ?? 0) - RUN.stipend * 3 - payOf('sloop', { pay: RUN.pay, bonus: 0, payTimes: 1 }) * ships * (1 + wantOf(run)) - SHY[keeper][water] * heavy;
  const [pay, fear] = giftsOf(run).includes('siren') ? [GIFT.siren.pay, SIREN] : [1, 1];
  return RUN.waters[water] * pay * ships * (1 - likelyTouched(run)) - (SHY[keeper][water] * fear + (twist ? TWISTED[keeper][twist] : 0)) * heavy + bravePays(at);
}
/** The better of the ways on from a coast, by the kind of water; and if the pilot has marked the map, by the coasts as well. */
function onward(there: Run, keeper: Good, leg: number): number {
  const roads = legOf(there, leg).roads;
  if (roads.length === 0) return 0;
  return Math.max(...roads.map(({ to }) => {
    const known = isSeen(there, leg + 1, to) ? suits(newSession(chartOf({ ...there, path: [...there.path, to], leg: leg + 1 })), keeper) : 0;
    // Whether it has a twist is only told once it can be seen.
    const { twist, ...plain } = there.ways[leg + 1]![to]!;
    return lures(there, keeper, isSeen(there, leg + 1, to) ? { ...plain, ...(twist && { twist }) } : plain) + known;
  }));
}

/** Which of the roads that lead to this water to take, by where they lead on to. */
function towards(run: Run, water: WaterId, chance: number): number {
  const ahead = aheadOf(run);
  const on = ahead.map(({ leg }) => leg.roads.some(({ to }) => run.ways[leg.leg + 1]![to]!.water === water));
  const rank = ahead.map(({ leg }, i) => (leg.water === water ? 2 : 0) + (on[i] ? 1 : 0));
  const best = rank.flatMap((x, i) => (x === Math.max(...rank) ? [i] : []));
  return best[Math.floor(chance * best.length)]!;
}

/** Which of the coasts ahead to sail for. */
export function pickRoad(run: Run, keeper: Keeper, road: Road | undefined, by: { r: () => number; chance: () => number }): number {
  const ahead = aheadOf(run);
  const chance = by.chance();
  if (road === 'first' || road === 'second') return Math.min(ahead.length - 1, road === 'first' ? 0 : 1);
  if (road !== undefined && road !== 'chance') return towards(run, road, chance);
  if (road === 'chance' || !isGood(keeper)) return Math.floor(chance * ahead.length);
  const worth = ahead.map(({ leg: place, to, stop }) => {
    const { leg } = place;
    // The run as it would stand there: enough of one to read its chart and its stop.
    const there: Run = { ...run, path: [...run.path, to], calls: stop ? [...run.calls, stop] : [], stage: stop ? 'stop' : run.stage };
    return (stop ? UNTOLD[stop] ?? reckon(there, keeper)[0]!.worth : 0) + suits(newSession(chartOf({ ...there, leg })), keeper)
      + lures(run, keeper, place) + GLANCE * onward(there, keeper, leg) + WHIM * by.r();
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

