// The gate for The Long Watch: bots sail whole runs, coast after coast, through the real run layer.
//   npx vite-node tools/solve.ts run [runs] [seedSet] [keeper] [road]
//   npx vite-node tools/solve.ts gifts [runs] [seedSet] [keeper] [gift]   what each gift is worth by itself
//   npx vite-node tools/solve.ts stops [runs] [seedSet] [keeper] [answer]   and each answer at a stop
// With `-j4` anywhere among these, four processes share the work: see spread.ts.
// One coast of a run by itself is in lab.ts.
// Name one keeper to play only that one; with none, all of them play and the gates are checked. A road
// is `first` or `second`, to take that side of every fork, `chance`, or a kind of water to sail for: `fair`, `rough` or `uncharted`.
import type { Building, Cell, Flip, LastId, LensKind, TwistId, WaterId } from '../src/game/types';
import { LAST_IDS, LASTS, TWIST_IDS, TWISTS } from '../src/game/twists';
import { DT, LENS, RUN, TAU } from '../src/game/tuning';
import { hash, rng } from '../src/game/rng';
import { TRADE_IDS, TRADES, type TradeId } from '../src/game/crew';
import { GIFT_IDS, GIFTS, type GiftId } from '../src/game/gifts';
import { drawLeg, RUN_LEGS, runCoast } from '../src/game/maps/run';
import { STOP_IDS, STOPS, type Choice, type ChoiceId, type StopId } from '../src/game/stops';
import { beginDay, newSession, quoteAt, takeBoon, type Session } from '../src/game/session';
import {
  aheadOf, answerStop, canWake, chartOf, chooseCoast, choicesOf, crewOf, giftsOf, giveIn, lastOf, leaveCoast, legOf, newRun, stepRun, stopOf, summaryOf, wake,
  type Account, type Run,
} from '../src/game/run';
import { aligned, mean, nightly, pct, rank, share, spread, sum } from './figures';
import {
  answer, brings, cheapestField, choose, fieldsOf, GOOD, keepNight, KEEPERS, ONE_LAMP, pickRoad, ROADS, THRIFT, wouldWake,
  type Keeper, type Road, type Say, type Watch,
} from './keepers';
import { Chart, sites } from './planner';
import type { Verdict } from './solve';
import { spread as shared, work } from './spread';

const LEGS = RUN_LEGS.length;
const NIGHTS = 3;
export const WATERS: readonly WaterId[] = ['fair', 'rough', 'uncharted'];

interface Stay {
  readonly coast: string;
  readonly water: WaterId;
  readonly flip: Flip;
  readonly twist: TwistId | undefined;
  readonly arrived: number;
  /** Nights as they were kept in the end; one that turned out to be a dream is left out. */
  readonly nights: readonly Watch[];
  readonly buildings: readonly Building[];
  readonly books: Account;
}
interface Call {
  readonly stop: StopId;
  /** What could be answered there, and what was. */
  readonly open: readonly Choice[];
  readonly said: ChoiceId;
}
const wasOpen = ({ open }: Call, id: ChoiceId): boolean => open.some((c) => c.choice === id);
export interface Voyage {
  readonly seed: number;
  readonly won: boolean;
  /** The night it was to end with, reached or not. */
  readonly last: LastId;
  readonly stays: readonly Stay[];
  readonly calls: readonly Call[];
  /** The leg on which the crew woke from a bad night, and whether that coast was kept after all. */
  readonly dream: { readonly leg: number; readonly kept: boolean } | null;
  readonly crew: readonly TradeId[];
  /** What fields brought in, and what they cost. */
  readonly grown: number;
  readonly sown: number;
  /** In the order they were taken. */
  readonly gifts: readonly GiftId[];
}

/** Every coast on every leg it may stand on, as one year finds it, for a run that brings nothing to it. */
export const everyStand = (flip: Flip = 'plain', water: WaterId = 'fair'): ReturnType<typeof runCoast>[][] => RUN_LEGS.map((coasts, leg) => coasts.map((c) =>
  runCoast(drawLeg(c, leg, water, rng(1), flip), RUN.startOil, [], { seed: 1, gifts: [], crew: [], pledge: null })));
/** For each coast that may stand on a leg and each day: what the first field there earns over its cost, on the track it would really need. */
export function harvestTable(): number[][][] {
  return everyStand().map((charts) => charts.map((map) => {
    const s = newSession(map);
    return map.nights.map((_, day) => brings(s, 0, day) - cheapestField(s));
  }));
}
/** Every place that a year holds, chosen or not, as it stands for a run that brings nothing to it. */
export const everyChart = (seed: number): ReturnType<typeof chartOf>[][] => {
  const { ways } = newRun(seed);
  return ways.map((places, leg) => places.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));
};

// ── Gifts ────────────────────────────────────────────────────────────────────
/** `none` sets every offer aside; a single gift is taken at the start, as if offered, and no other after it. */
export type Fate = 'none' | GiftId;

function accept(run: Run, keeper: Keeper, fate: Fate | undefined, r: () => number): void {
  const s = run.session;
  if (s.boons.length === 0) return;
  if (fate === undefined) return takeBoon(s, choose(keeper, s.boons as GiftId[], giftsOf(run), r));
  s.boons = fate === 'none' || giftsOf(run).length > 0 ? [] : [fate];
  if (s.boons.length > 0) takeBoon(s, s.boons[0]!);
}

// ── A run ────────────────────────────────────────────────────────────────────
interface Options {
  readonly thrift?: number;
  readonly fields?: number;
  readonly fate?: Fate;
  readonly say?: Say;
  readonly road?: Road;
  /** Take the roads that lead to this stop. Every year has one, for each stop lies between some two legs. */
  readonly bound?: StopId;
}

/** May a run still call at this stop once it has been to this place? */
const leadsTo = (ways: Run['ways'], leg: number, place: number, stop: StopId): boolean =>
  ways[leg]![place]!.roads.some((x) => x.stop === stop || leadsTo(ways, leg + 1, x.to, stop));

export function voyage(keeper: Keeper, seed: number, opts: Options = {}): Voyage {
  const run = newRun(seed);
  const r = rng(seed ^ hash(keeper));
  const chance = rng(seed ^ hash('road'));
  const thrift = opts.thrift ?? THRIFT[0];
  const fields = keeper === 'grower' ? opts.fields ?? RUN.field.full : 0;
  const sleeper = opts.say === undefined || opts.say === 'sleep';
  const stays: Stay[] = [];
  const calls: Call[] = [];
  let woke: number | null = null;
  let sown = 0;

  const setSail = (): void => {
    const drawn = pickRoad(run, keeper, opts.road, { r, chance });
    const { bound } = opts;
    const there = bound ? aheadOf(run).flatMap(({ leg: { leg }, to, stop }, i) => (stop === bound || leadsTo(run.ways, leg, to, bound) ? [i] : [])) : [];
    chooseCoast(run, there.length === 0 || there.includes(drawn) ? drawn : there[Math.floor(chance() * there.length)]!);
    const stop = stopOf(run);
    if (!stop) return;
    const said = answer(run, keeper, opts.say, r);
    calls.push({ stop, open: choicesOf(run).filter((c) => c.refusal === null), said });
    answerStop(run, said);
    // Whoever was only passing by, where there is no passing by, leaves the oil behind.
    if (opts.say === undefined || opts.say === said || run.answers.at(-1)!.oil === 0) return;
    Object.assign(run.answers.at(-1)!, { oil: 0 });
    run.session = newSession(chartOf(run), run.session.seed);
  };

  while (run.stage !== 'over') {
    setSail();
    const arrived = run.session.oil;
    const nights: Watch[] = [];
    let afresh = false;
    while (run.stage === 'coast') {
      accept(run, keeper, opts.fate, r);
      nights.push(keepNight(run.session, keeper, r, { thrift, fields, afresh }, () => stepRun(run, DT)));
      afresh = sleeper && canWake(run) && wouldWake(run.session, keeper);
      if (afresh) {
        wake(run);
        woke = run.leg;
        nights.pop();
      } else if (run.session.phase === 'dawn') {
        accept(run, keeper, opts.fate, r);
        beginDay(run.session);
      } else if (!leaveCoast(run)) giveIn(run);
    }
    const { buildings } = run.session;
    sown += sum(fieldsOf(buildings).map((b) => b.paid));
    const books = run.accounts.at(-1)!;
    const { flip, water, twist } = legOf(run, run.leg);
    stays.push({ coast: books.coast, water, flip, twist, arrived, nights, buildings, books });
  }
  const { won, income } = summaryOf(run);
  return {
    seed, won, last: lastOf(run), stays, calls, dream: woke === null ? null : { leg: woke, kept: stays[woke]!.books.lanterns > 0 },
    crew: crewOf(run), grown: income.fields + income.sent, sown, gifts: giftsOf(run),
  };
}
const VOYAGE = work('voyage', ({ keeper, seed, opts }: { readonly keeper: Keeper; readonly seed: number; readonly opts: Options }) => voyage(keeper, seed, opts));

// ── What the year alone makes of a coast ─────────────────────────────────────
export interface Look {
  readonly coast: string;
  /** The best place for a first lighthouse, plain lens, and what it leaves in trouble that night. */
  readonly first: { readonly cell: Cell; readonly trouble: number };
  /** Lights that could keep the coast alone on all three nights, aimed afresh each day: site and lens. */
  readonly alone: readonly string[];
}
const AIMS = Array.from({ length: 12 }, (_, k) => (k / 12) * TAU);
/** Trouble below which nobody would build another. */
const SOLVED = 0.4;

/** Place by place on each leg of that year. */
export const look = (seed: number): Look[][] => everyChart(seed).map((charts) => charts.map(lookAt));
const LOOK = work('look', look);

function lookAt(map: Session['map']): Look {
  let left: { cell: Cell; lens: LensKind }[] | null = null;
  let first: Look['first'] | null = null;
  map.nights.forEach((def, n) => {
    const s = newSession({ ...map, nights: [def], startOil: 999, lanes: map.lanes.map((l) => ({ ...l, opens: 0 })) });
    const chart = new Chart(s.world, def, s.rules, 0);
    const least = (cell: Cell, lens: LensKind): number =>
      Math.min(...AIMS.map((facing) => chart.judge([{ kind: 'lamp', cell, facing, lens, id: null }]).trouble));
    const ground = sites(s, 'lamp', 420);
    if (n === 0) {
      const all = ground.map((cell) => ({ cell, trouble: least(cell, 'standard') })).sort((a, b) => a.trouble - b.trouble);
      // Of those as good as each other, the one with the least track.
      const cost = new Map(all.filter((x) => x.trouble < all[0]!.trouble + 0.2).map((x) => [x, quoteAt(s, 'lamp', x.cell).cost]));
      first = [...cost.keys()].sort((a, b) => cost.get(a)! - cost.get(b)!)[0]!;
    }
    const lights = left ?? (Object.keys(LENS) as LensKind[]).flatMap((lens) => ground.map((cell) => ({ cell, lens })));
    left = lights.filter((l) => least(l.cell, l.lens) < SOLVED);
  });
  return { coast: map.run!.from, first: first!, alone: left!.map((l) => `${l.lens}@${l.cell.col},${l.cell.row}`) };
}

// ── Report ───────────────────────────────────────────────────────────────────
const lostOn = (s: Stay): number => sum(s.nights.map((w) => w.lost));
const lostIn = (v: Voyage): number => sum(v.stays.map(lostOn));
const kept = (s: Stay): boolean => s.books.lanterns > 0;
/** How many of these runs finished, and lanterns they lost. */
const fared = (vs: readonly Voyage[]): string[] => (vs.length > 0 ? [pct(share(vs, (v) => v.won)), mean(vs.map(lostIn)).toFixed(2)] : ['-', '-']);
const stood = (stays: readonly Stay[], kind: Building['kind'], digits = 1): string =>
  mean(stays.map((s) => s.buildings.filter((b) => b.kind === kind).length)).toFixed(digits);
/** Bells on a coast where neither gift that leans on them was held, and where one was: the average of the two hides both. */
function bellsBy(vs: readonly Voyage[]): string {
  const leans = (v: Voyage, leg: number): boolean => v.gifts.slice(0, leg + 2).some((id) => id === 'bells' || id === 'great');
  const [without, holding] = [false, true].map((held) => vs.flatMap((v) => v.stays.filter((_, leg) => leans(v, leg) === held)));
  return `  bells a coast: ${stood([...without!, ...holding!], 'buoy', 2)}; without ${GIFTS.bells.name} or ${GIFTS.great.name}, ${stood(without!, 'buoy', 2)} on ${without!.length}; with either, ${stood(holding!, 'buoy', 2)} on ${holding!.length}`;
}
const staysOn = (vs: readonly Voyage[], leg: number, coast: string, water?: WaterId): Stay[] =>
  vs.flatMap((v) => (v.stays[leg]?.coast === coast && (!water || v.stays[leg]!.water === water) ? [v.stays[leg]!] : []));
/** One list for each night of these stays. */
const nightsOf = (ss: readonly Stay[]): Watch[][] => Array.from({ length: NIGHTS }, (_, n) => ss.flatMap((s) => s.nights[n] ?? []));

const COAST_HEADS = ['water, coast', 'runs', 'kept', 'finish', 'lost', 'oil', 'woke to', 'at dusk', 'lost a night', 'held s', 'seconds', 'lamps', 'mirrors', 'buoys', 'fields', 'lanterns', 'commission'];
function reportCoast(name: string, by: readonly Voyage[], leg: number): string[] {
  const stays = by.map((v) => v.stays[leg]!);
  const nights = nightsOf(stays);
  const each = (figure: (w: Watch) => number, digits: number): string => nightly(nights.map((ws) => ws.map(figure)), digits);
  const last = stays.filter((s) => s.nights.length === NIGHTS);
  const paid = stays.filter((s) => s.books.income.commission > 0).map((s) => s.books.income.commission);
  return [
    name, `${stays.length}`, pct(share(stays, kept)), pct(share(by, (v) => v.won)), mean(stays.map(lostOn)).toFixed(2), spread(stays.map((s) => s.arrived)),
    each((w) => w.woke, 1), each((w) => w.dusk, 1), each((w) => w.lost, 2), each((w) => w.held, 0), each((w) => w.seconds, 0),
    stood(last, 'lamp'), stood(last, 'mirror'), stood(last, 'buoy'), stood(last, 'field'), mean(stays.map((s) => s.books.lanterns)).toFixed(1),
    paid.length > 0 ? spread(paid) : '-',
  ];
}
/** One leg: each kind of water, and under it each coast that was sailed in it. */
function reportLeg(vs: readonly Voyage[], leg: number): string[] {
  const here = vs.filter((v) => v.stays[leg]);
  if (here.length === 0) return [];
  const rows = WATERS.flatMap((water) => {
    const by = here.filter((v) => v.stays[leg]!.water === water);
    return by.length === 0 ? [] : [reportCoast(water, by, leg), ...RUN_LEGS[leg]!.flatMap(({ chart: { id, name } }) => {
      const on = by.filter((v) => v.stays[leg]!.coast === id);
      return on.length > 0 ? [reportCoast(`  ${name}`, on, leg)] : [];
    })];
  });
  return [`  coast ${leg + 1}, ${here.length} runs. Oil is on arrival, and what stands is at the end:`, ...aligned([COAST_HEADS, ...rows])];
}

/** Of the coasts before the last, how many lay in hard water. */
const hardWay = (v: Voyage): number => v.stays.slice(0, LEGS - 1).filter((s) => s.water !== 'fair').length;
/** The runs that reached the last coast, by how much hard water lay on the way: what they brought, what it cost them, and how it went on. */
const byWay = (vs: readonly Voyage[]): { readonly hard: number; readonly there: readonly Voyage[]; readonly purse: number; readonly lost: number }[] =>
  Array.from({ length: LEGS }, (_, hard) => {
    const there = vs.filter((v) => v.stays.length === LEGS && hardWay(v) === hard);
    return { hard, there, purse: mean(there.map((v) => v.stays[LEGS - 1]!.arrived)), lost: mean(there.map((v) => sum(v.stays.slice(0, LEGS - 1).map(lostOn)))) };
  });
function reportWay(vs: readonly Voyage[]): string[] {
  const rows = byWay(vs).filter((x) => x.there.length > 0).map(({ hard, there, purse, lost }) =>
    [`${hard} of ${LEGS - 1}`, `${there.length}`, purse.toFixed(0), lost.toFixed(2), pct(share(there, (v) => v.won))]);
  return rows.length === 0 ? [] : [`  runs that reached coast ${LEGS}, by how many coasts before it lay in rough or uncharted water:`, ...aligned([['', 'runs', 'oil then', 'lost by then', 'finish'], ...rows])];
}

/** Every coast that may have a twist, by which it had: a leg at a time, for what is mild on one may be cruel on the next. */
function reportTwists(vs: readonly Voyage[]): string[] {
  const rows = RUN_LEGS.flatMap((_, leg) => [...TWIST_IDS, undefined].flatMap((twist) => {
    const here = vs.flatMap((v) => (v.stays[leg]?.twist === twist && v.stays[leg] ? [{ stay: v.stays[leg]!, on: v.stays[leg + 1] }] : []));
    if (here.length === 0 || leg === 0 || leg === LEGS - 1) return [];
    const stays = here.map((x) => x.stay);
    return [[`${leg + 1} ${twist ? TWISTS[twist].name : 'none'}`, `${here.length}`, pct(share(stays, kept)), mean(stays.map(lostOn)).toFixed(2), nightly(nightsOf(stays).map((ws) => ws.map((w) => w.dusk)), 1),
      mean(stays.map((s) => s.arrived)).toFixed(0), mean(here.flatMap((x) => (x.on ? [x.on.arrived] : []))).toFixed(0)]];
  }));
  return rows.length === 0 ? [] : ['  twists, by coast:', ...aligned([['', 'stays', 'kept', 'lost', 'at dusk', 'oil', 'oil next'], ...rows])];
}
/** The last night, by which it was, of the runs that reached it. */
function reportLast(vs: readonly Voyage[]): string[] {
  const rows = LAST_IDS.flatMap((last) => {
    const there = vs.filter((v) => v.last === last && v.stays[LEGS - 1]?.nights[NIGHTS - 1]);
    if (there.length === 0) return [];
    const nights = there.map((v) => v.stays[LEGS - 1]!.nights[NIGHTS - 1]!);
    const her = nights.flatMap((w) => w.liner ?? []);
    return [[LASTS[last].name, `${there.length}`, pct(share(there, (v) => v.won)), mean(nights.map((w) => w.woke)).toFixed(1), mean(nights.map((w) => w.dusk)).toFixed(1), mean(nights.map((w) => w.touched)).toFixed(1),
      mean(nights.map((w) => w.lost)).toFixed(2), mean(nights.map((w) => w.held)).toFixed(0), her.length > 0 ? (['home', 'scraped', 'lost'] as const).map((f) => `${f} ${her.filter((x) => x === f).length}`).join(', ') : '']];
  });
  return rows.length === 0 ? [] : ['  the last night, for the runs that came to it:', ...aligned([['', 'runs', 'kept', 'woke to', 'at dusk', 'touched', 'lost', 'held s', 'her'], ...rows])];
}

/** What may be answered at each stop, besides nothing. */
const ANSWERS: Readonly<Record<StopId, readonly ChoiceId[]>> = {
  slack: ['sleep', 'watch'], quay: ['back', 'advance'], seed: ['dress', 'sell', 'row'], rich: ['guide', 'still'],
  pilot: ['ask', 'chart', 'log'], hull: ['casks', 'lens', 'bell'], chandler: ['lantern', 'pawn'], yard: ['learn', 'learn2'],
  waiting: ['neap', 'spring'], anchorage: ['sloops', 'freighters'], opposite: ['swap', 'swap2'],
};
/** Which of two trades or gifts is held out first is chance, so an answer goes by the trade it teaches, and one exchange counts as another. */
const wordOf = ({ choice, learns }: Choice): string => (learns ? `learn ${learns}` : choice === 'swap2' ? 'swap' : choice);
const saidAt = (c: Call): string => wordOf(c.open.find((x) => x.choice === c.said)!);

/** Every answer: at how many calls it was open, at how many it was given, and how the runs that gave it fared. */
function reportStops(vs: readonly Voyage[]): string[] {
  const calls = vs.flatMap((v) => v.calls);
  if (calls.length === 0) return [];
  const rows = STOP_IDS.flatMap((stop) => {
    const here = calls.filter((c) => c.stop === stop);
    return [...new Set(here.flatMap((c) => c.open.map(wordOf)))].sort((a, b) => Number(a === 'pass') - Number(b === 'pass')).map((word) => [
      `${STOPS[stop].name}: ${word}`, `${here.filter((c) => c.open.some((x) => wordOf(x) === word)).length}`, `${here.filter((c) => saidAt(c) === word).length}`,
      ...fared(vs.filter((v) => v.calls.some((c) => c.stop === stop && saidAt(c) === word)))]);
  });
  const woken = vs.flatMap((v) => v.dream ?? []);
  const derelicts = vs.flatMap((v) => v.stays.flatMap((s) => s.nights.flatMap((w) => w.derelict ?? [])));
  return [
    '  answers, how often each was offered and given, and the runs that gave it:', ...aligned([['', 'offered', 'given', 'finish', 'lost'], ...rows]),
    ...(woken.length > 0 ? [`    ${woken.length} woke from a bad night, on coast 2 to ${LEGS}: ${
      Array.from({ length: LEGS - 1 }, (_, i) => woken.filter((d) => d.leg === i + 1).length).join(' ')}; ${pct(share(woken, (d) => d.kept))} then kept that coast`] : []),
    ...(derelicts.length > 0 ? [`    ${derelicts.length} met the derelict on the last night: ${
      (['home', 'scraped', 'lost'] as const).map((f) => `${f} ${derelicts.filter((d) => d === f).length}`).join(', ')}`] : []),
  ];
}

export function report(keeper: Keeper, vs: readonly Voyage[]): string[] {
  const out = [`${keeper}: ${pct(share(vs, (v) => v.won))} of ${vs.length} finish; the rest end on coast 1 to ${LEGS}: ${
    RUN_LEGS.map((_, i) => vs.filter((v) => !v.won && v.stays.length === i + 1).length).join(' ')}`];
  out.push(...RUN_LEGS.flatMap((_, leg) => reportLeg(vs, leg)));
  out.push(`  lanterns lost a coast: ${RUN_LEGS.map((_, leg) => mean(vs.flatMap((v) => (v.stays[leg] ? [lostOn(v.stays[leg]!)] : []))).toFixed(2)).join(' ')}; a run: ${
    mean(vs.map(lostIn)).toFixed(2)}`);
  out.push(bellsBy(vs), ...reportTwists(vs), ...reportLast(vs), ...reportWay(vs), ...reportStops(vs));
  const trades = TRADE_IDS.map((id) => ({ id, by: vs.filter((v) => v.crew.includes(id)) })).filter((t) => t.by.length > 0);
  if (trades.length > 0) {
    out.push('  trades, how many runs learnt them, how many of those finished, and lanterns those lost:');
    out.push(...aligned(trades.map(({ id, by }) => [TRADES[id].name, `${by.length}`, ...fared(by)])));
  }
  const taken = GIFT_IDS.map((id) => ({ id, by: vs.filter((v) => v.gifts.includes(id)) })).filter((g) => g.by.length > 0);
  if (taken.length > 0) {
    out.push('  gifts, how many runs took them, how many of those finished, and lanterns those lost:');
    out.push(...aligned(taken.sort((a, b) => b.by.length - a.by.length).map(({ id, by }) => [GIFTS[id].name, `${by.length}`, ...fared(by)])));
  }
  const planted = vs.filter((v) => v.sown > 0);
  if (planted.length > 0) out.push(`  fields cost ${mean(planted.map((v) => v.sown)).toFixed(0)} a run and brought ${mean(planted.map((v) => v.grown)).toFixed(0)}`);
  return out;
}

/** How far one coast may part from the others of its leg: in coasts kept out of all, and in lanterns lost. */
const FORK = { kept: 0.15, lost: 0.75 };
/** The most often that good keepers may agree on one answer, of all the times it is open and there is a choice. */
const AGREED = 0.7;
/** Fewer stays or calls than this say nothing. */
const FEW = 10;
/** Beside fair water of the same leg, how often hard water is still kept at the least; and how much more oil the runs that saw more of it bring to the last coast. */
const HARD = { kept: 0.8, purse: 10 };

export function judgeRuns(by: ReadonlyMap<Keeper, readonly Voyage[]>, looks: readonly (readonly (readonly Look[])[])[]): Verdict[] {
  const of = (k: Keeper): readonly Voyage[] => by.get(k)!;
  const good = GOOD.flatMap(of);
  const rates = GOOD.map((k) => share(of(k), (v) => v.won));
  // A handful of runs says little: allow one standard error either side.
  const slack = 0.5 / Math.sqrt(of('builder').length);
  const beaten = good.filter((v) => !v.won);
  /** Coast by coast on every leg: in any water, and in each kind by itself. */
  const coasts = RUN_LEGS.flatMap((cs, leg) => cs.map((c, k) => ({
    leg, k, id: c.chart.id, name: `${c.chart.name} ${leg + 1}`, looks: looks.flatMap((l) => l[leg]!.filter((x) => x.coast === c.chart.id)), stays: staysOn(good, leg, c.chart.id),
  })));
  const cells = coasts.flatMap(({ leg, id, name }) => WATERS.map((water) => ({ leg, id, water, name: `${name} ${water}`, stays: staysOn(good, leg, id, water) })));
  const woke = [...coasts, ...cells].filter((c) => c.stays.length >= FEW).map(({ name, stays }) => ({ name, nights: nightsOf(stays).map((ws) => ws.map((w) => w.woke)) }));
  const lost = RUN_LEGS.flatMap((_, leg) => nightsOf(good.flatMap((v) => v.stays[leg] ?? []))).map((ws) => mean(ws.map((w) => w.lost)));
  const long = coasts.map((c) => ({ name: c.name, seconds: c.stays.filter(kept).flatMap((s) => s.nights.filter((w) => !w.derelict).map((w) => w.seconds)) })).filter((c) => c.seconds.length > 0);
  const purse = good.flatMap((v) => v.stays[LEGS - 1]?.arrived ?? []);
  const pairs = good.flatMap((v) => v.stays.slice(1).map((next, i) => ({ before: v.stays[i]!, next })));
  const poor = pairs.filter((p) => p.before.books.lanterns <= 2);
  const fine = pairs.filter((p) => p.before.books.lanterns >= RUN.lanterns);
  const onward = (ps: typeof pairs): number => share(ps, (p) => kept(p.next));
  const arrive = (ps: typeof pairs): number => mean(ps.map((p) => p.next.arrived));
  const table = harvestTable();
  const alone = coasts.map((c) => share(c.looks, (l) => l.alone.length > 0));
  const same = coasts.map((c) => {
    const cells = c.looks.map((l) => l.first.cell);
    return Math.max(0, ...cells.map((a) => share(cells, (b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)) <= 2)));
  });
  const varied = same.filter((x, i) => x <= 0.5 + 0.5 / Math.sqrt(Math.max(1, coasts[i]!.looks.length))).length;
  /**
   * How far the first of each pair parts from the second, where both have been sailed. Pairs are of one keeper and one kind of
   * water, for each keeper has a liking for some, and some lose more than others.
   */
  const compare = (pairs: readonly (readonly [readonly Stay[], readonly Stay[]])[]): { enough: boolean; slack: number; of: (figure: (s: Stay) => number) => number; base: (figure: (s: Stay) => number) => number } => {
    const sides = pairs.filter((s) => s.every((x) => x.length > 0));
    const weights = sides.map((s) => 1 / sum(s.map((x) => 1 / x.length)));
    const least = sum(weights);
    const over = (of: (a: readonly Stay[], b: readonly Stay[]) => number): number => sum(sides.map(([a, b], i) => of(a, b) * weights[i]!)) / (least || 1);
    return {
      enough: least >= FEW, slack: least > 0 ? 0.4 / Math.sqrt(least) : 1,
      of: (figure) => over((a, b) => mean(a.map(figure)) - mean(b.map(figure))), base: (figure) => over((_, b) => mean(b.map(figure))),
    };
  };
  const keeps = (s: Stay): number => (kept(s) ? 1 : 0);
  const against = [...coasts.map((c) => ({ ...c, waters: WATERS })), ...cells.map((c) => ({ ...c, waters: [c.water] }))].map(({ leg, id, name, waters }) => {
    const { enough, slack, of: apart } = compare(GOOD.flatMap((k) => waters.map((water) =>
      [staysOn(of(k), leg, id, water), of(k).flatMap((v) => (v.stays[leg]?.water === water && v.stays[leg]!.coast !== id ? [v.stays[leg]!] : []))] as const)));
    return { name, enough, slack, kept: apart(keeps), lost: apart(lostOn) };
  }).filter((f) => f.enough);
  // No coast of the last leg lies in fair water.
  const waters = RUN_LEGS.slice(0, -1).flatMap((_, leg) => (['rough', 'uncharted'] as const).map((water) => {
    const on = (k: Keeper, x: WaterId): Stay[] => of(k).flatMap((v) => (v.stays[leg]?.water === x ? [v.stays[leg]!] : []));
    const { enough, slack, of: apart, base } = compare(GOOD.map((k) => [on(k, water), on(k, 'fair')] as const));
    return { name: `${water} ${leg + 1}`, enough, slack, lost: apart(lostOn), kept: base(keeps) > 0 ? 1 + apart(keeps) / base(keeps) : 1 };
  }));
  const way = byWay(good);
  const sailed = (hard: (n: number) => boolean): number[] => way.filter((x) => hard(x.hard)).flatMap((x) => x.there.map((v) => v.stays[LEGS - 1]!.arrived));
  const [softer, harder] = [sailed((x) => x < 2), sailed((x) => x >= 2)];
  const calls = good.flatMap((v) => v.calls).filter((c) => c.open.length > 1);
  const agreed = STOP_IDS.map((stop) => {
    const here = calls.filter((c) => c.stop === stop);
    const said = [...new Set(here.flatMap((c) => c.open.map(wordOf)))].map((word) => {
      const open = here.filter((c) => c.open.some((x) => wordOf(x) === word));
      return { word, open: open.length, part: share(open, (c) => saidAt(c) === word) };
    });
    return { stop, calls: here.length, said: said.sort((a, b) => b.part - a.part) };
  });
  const past2 = share(of('careless'), (v) => v.stays.length > 2);
  return [
    { gate: 'every good keeper finishes 50 to 80 runs in 100', pass: rates.every((x) => x >= 0.5 - slack && x <= 0.8 + slack), detail: `${GOOD.map((k, i) => `${k} ${pct(rates[i]!)}`).join(', ')}, give or take ${pct(slack)}` },
    { gate: 'no style is far ahead', pass: Math.max(...rates) - Math.min(...rates) <= 0.25 + slack, detail: `${pct(Math.max(...rates) - Math.min(...rates))} between best and worst` },
    { gate: 'careless rarely gets past coast 2', pass: past2 <= 0.1, detail: pct(past2) },
    { gate: 'nobody never leaves coast 1', pass: of('nobody').every((v) => v.stays.length === 1), detail: `${of('nobody').length} runs` },
    { gate: 'runs end mostly on coasts 3 and 4', pass: beaten.length === 0 || share(beaten, (v) => v.stays.length > 2) >= 0.65, detail: `${pct(share(beaten, (v) => v.stays.length > 2))} of ${beaten.length}` },
    { gate: 'the last coast opens with three to five lighthouses in hand', pass: rank(purse, 0.1) >= 78 && rank(purse, 1) <= 5 * ONE_LAMP, detail: `${spread(purse)} oil` },
    { gate: 'a poor stay costs something, and can be survived', pass: poor.length < 5 || (arrive(fine) - arrive(poor) >= 10 && onward(poor) >= 0.5), detail: `${arrive(poor).toFixed(0)} oil against ${arrive(fine).toFixed(0)}; the next coast kept ${pct(onward(poor))} against ${pct(onward(fine))}, after ${poor.length} poor stays` },
    { gate: 'every night of every coast has something at stake', pass: woke.every((c) => c.nights.every((xs) => xs.length === 0 || mean(xs) >= 1)), detail: `in trouble on waking: ${woke.map((c) => `${c.name} ${nightly(c.nights, 1)}`).join(', ') || 'too few runs to say'}` },
    { gate: 'the last night is the hardest', pass: Math.max(...lost) === lost.at(-1), detail: `lost a night: ${lost.map((x) => x.toFixed(2)).join(' ')}` },
    { gate: 'nights last 50 to 110 seconds on every coast, but for the one a derelict sails on', pass: long.every(({ seconds }) => rank(seconds, 0.05) >= 50 && rank(seconds, 0.95) <= 110), detail: `nine in ten: ${long.map(({ name, seconds }) => `${name} ${rank(seconds, 0.05).toFixed(0)}-${rank(seconds, 0.95).toFixed(0)}`).join(', ')}` },
    { gate: 'fields pay up to the first day of coast 3', pass: table.every((leg, i) => leg.every((days) => (i < 3 ? days[0]! > 0 : days[0]! < 0) && (i !== 2 || days[1]! < 0))), detail: coasts.map((c) => `${c.name} ${table[c.leg]![c.k]!.join('/')}`).join(', ') },
    { gate: 'no one light keeps a coast for all three nights', pass: alone.every((x) => x <= 0.1), detail: `of ${looks.length} years: ${coasts.map((c, i) => `${c.name} ${pct(alone[i]!)}`).join(', ')}` },
    // The strait has one bend and one place that sees round it, so a coast in four is let off.
    { gate: 'on three coasts of four, the first lighthouse stands somewhere else most years', pass: varied >= Math.ceil(coasts.length * 0.75), detail: `the commonest spot and two squares round it, of ${looks.length} years: ${coasts.map((c, i) => `${c.name} ${pct(same[i]!)}`).join(', ')}` },
    { gate: 'no coast is far harder or easier than the others that may stand on its leg, nor in any one kind of water', pass: against.every((f) => Math.abs(f.kept) <= FORK.kept + f.slack && Math.abs(f.lost) <= FORK.lost + f.slack), detail: against.map((f) => `${f.name} kept ${f.kept < 0 ? '' : '+'}${pct(f.kept)}, lanterns lost ${f.lost < 0 ? '' : '+'}${f.lost.toFixed(2)}`).join('; ') || 'too few runs to say' },
    { gate: 'rough and uncharted water cost more lanterns than fair', pass: waters.every((x) => !x.enough || x.lost > 0), detail: waters.map((x) => `${x.name} ${x.lost < 0 ? '' : '+'}${x.lost.toFixed(2)}${x.enough ? '' : ' (few stays)'}`).join(', ') },
    { gate: `and are kept at least ${pct(HARD.kept)} as often`, pass: waters.every((x) => !x.enough || x.kept >= HARD.kept - x.slack), detail: waters.map((x) => `${x.name} ${pct(x.kept)}${x.enough ? '' : ' (few stays)'}`).join(', ') },
    { gate: 'the runs that saw more of it bring more oil to the last coast', pass: Math.min(softer.length, harder.length) < FEW || mean(harder) - mean(softer) >= HARD.purse, detail: way.map((x) => (x.there.length > 0 ? `${x.hard} hard coasts ${x.purse.toFixed(0)} oil, ${x.lost.toFixed(2)} lanterns lost by then, ${x.there.length} runs` : `${x.hard} hard coasts, no runs`)).join('; ') },
    { gate: `no answer is what good keepers give more than ${pct(AGREED)} of the times it is open`, pass: agreed.every((a) => a.said.every((x) => x.open < FEW || x.part <= AGREED)), detail: agreed.map((a) => `${STOPS[a.stop].name}, ${a.calls} calls: ${a.said.map((x) => `${x.word} ${pct(x.part)}`).join(' ')}`).join('; ') },
  ];
}

export const runSeed = (seedSet: number, i: number): number => (hash('run') + (seedSet * 1000 + i) * 101) >>> 0;

const ENOUGH = 50;
/** Years looked at for what the seed alone decides; each takes some seconds. */
const YEARS = 30;

/** The same years for each of these: whoever keeps them, and however. */
async function voyages(all: readonly { readonly keeper: Keeper; readonly opts: Options }[], runs: number, seedSet: number): Promise<Voyage[][]> {
  const jobs = all.flatMap(({ keeper, opts }) => Array.from({ length: runs }, (_, i) => ({ keeper, seed: runSeed(seedSet, i), opts: { thrift: THRIFT[i % 3]!, ...opts } })));
  const done = await shared(VOYAGE, jobs);
  return all.map((_, k) => done.slice(k * runs, (k + 1) * runs));
}

export async function solveRuns(runs: number, seedSet: number, only?: string, way?: string): Promise<readonly Verdict[]> {
  const keepers = only ? KEEPERS.filter((k) => k === only) : KEEPERS;
  const road = ROADS.find((x) => x === way);
  if (keepers.length === 0) throw new Error(`No keeper called ${only}`);
  if (way && !road) throw new Error(`No road called ${way}. There are ${ROADS.join(', ')}`);
  const by = new Map<Keeper, readonly Voyage[]>();
  for (const k of keepers) {
    const [vs] = await voyages([{ keeper: k, opts: road ? { road } : {} }], runs, seedSet);
    by.set(k, vs!);
    console.log(report(k, vs!).join('\n'));
  }
  if (only) return [];
  if (runs < ENOUGH) console.log(`The gates are meant for ${ENOUGH} runs or more. After ${runs}, much of this is luck.`);
  return judgeRuns(by, await shared(LOOK, Array.from({ length: Math.min(YEARS, runs) }, (_, i) => runSeed(seedSet, i))));
}

// ── What each gift is worth by itself ────────────────────────────────────────
const HEADS = ['gift alone', 'finish', 'lost a run', 'at dusk', 'oil at 4', 'unspent', 'built', 'lamps', 'mirrors', 'buoys', 'fields', 'held s'];

/**
 * One gift's line. Trouble left at dusk and seconds held are for a night; oil unspent, oil that went into
 * what stands, and how many of each stand, are for the end of a coast.
 */
function worth(name: string, vs: readonly Voyage[]): string[] {
  const stays = vs.flatMap((v) => v.stays);
  const nights = stays.flatMap((s) => s.nights);
  const purse = vs.flatMap((v) => v.stays[LEGS - 1]?.arrived ?? []);
  return [
    name, ...fared(vs), mean(nights.map((n) => n.dusk)).toFixed(2),
    purse.length > 0 ? mean(purse).toFixed(0) : '-', mean(stays.map((s) => s.books.unspent)).toFixed(0),
    mean(stays.map((s) => sum(s.buildings.map((b) => b.paid)))).toFixed(0),
    stood(stays, 'lamp'), stood(stays, 'mirror'), stood(stays, 'buoy'), stood(stays, 'field'), mean(nights.map((n) => n.held)).toFixed(1),
  ];
}

/** Play the same years, by the same roads and past every stop, with each gift alone and with none. Name one, or `none`, to play only that. */
export async function weighGifts(runs: number, seedSet: number, keeper?: string, only?: string): Promise<void> {
  const keepers = GOOD.filter((k) => !keeper || k === keeper);
  const fates: readonly Fate[] = (['none', ...GIFT_IDS] as const).filter((f) => !only || f === only);
  if (keepers.length === 0 || fates.length === 0) throw new Error(`No ${keepers.length === 0 ? `good keeper called ${keeper}` : `gift called ${only}`}`);
  for (const k of keepers) {
    const all = await voyages(fates.map((fate) => ({ keeper: k, opts: { fate, road: 'chance', say: 'none' } })), runs, seedSet);
    const lines = fates.map((fate, i) => worth(fate, all[i]!));
    console.log([`${k}, ${runs} runs of set ${seedSet}`, ...aligned([HEADS, ...lines])].join('\n'));
  }
}

// ── What each answer is worth ────────────────────────────────────────────────
/** Oil in hand on the first morning after the answer was given, or nothing if it never was. */
const after = (v: Voyage, stop: StopId): number[] => {
  const i = v.calls.findIndex((c) => c.stop === stop);
  return v.stays[i + 1] && i >= 0 ? [v.stays[i + 1]!.arrived] : [];
};

/**
 * Play the same years twice: once giving this answer wherever it is open, and once giving none. Both
 * sail for its stop, and let every other go by. Name one answer, or `none`, to play only that.
 * The pilot's talk is left out: it only helps to choose the way, and here both go the same.
 */
export async function weighStops(runs: number, seedSet: number, keeper?: string, only?: string): Promise<void> {
  const keepers = GOOD.filter((k) => !keeper || k === keeper);
  const stops = STOP_IDS.map((stop) => ({ stop, answers: ANSWERS[stop].filter((id) => id !== 'ask' && (!only || id === only)) })).filter((x) => only === 'none' || x.answers.length > 0);
  if (keepers.length === 0 || stops.length === 0) throw new Error(`No ${keepers.length === 0 ? `good keeper called ${keeper}` : `answer to weigh called ${only}`}`);
  for (const k of keepers) {
    const plain = await voyages(stops.map(({ stop }) => ({ keeper: k, opts: { road: 'chance', bound: stop, say: 'none' } })), runs, seedSet);
    const tried = stops.flatMap(({ stop, answers }, at) => (['none', ...answers] as const).map((say) => ({ stop, say, without: plain[at]! })));
    // Where an answer was never open the run would only be the same again.
    const given = ({ stop, say, without }: (typeof tried)[number]): number[] =>
      without.flatMap((v, i) => (say !== 'none' && v.calls.some((c) => c.stop === stop && wasOpen(c, say)) ? [i] : []));
    const played = await shared(VOYAGE, tried.flatMap((t) => given(t).map((i) =>
      ({ keeper: k, seed: runSeed(seedSet, i), opts: { thrift: THRIFT[i % 3]!, road: 'chance' as const, bound: t.stop, say: t.say } }))));
    const rows = tried.map((t) => {
      const { stop, say, without } = t;
      const where = given(t);
      const mine = played.splice(0, where.length);
      const vs = without.map((v, i) => (where.includes(i) ? mine[where.indexOf(i)]! : v));
      const more = vs.map((v, i) => Number(v.won) - Number(without[i]!.won));
      const legs = vs.map((v, i) => v.stays.filter(kept).length - without[i]!.stays.filter(kept).length);
      return [
        `${STOPS[stop].name}: ${say}`, `${where.length}`, ...fared(vs),
        `${more.filter((x) => x > 0).length}/${more.filter((x) => x < 0).length}`,
        mean(legs).toFixed(2), mean(vs.flatMap((v) => after(v, stop))).toFixed(0), mean(vs.flatMap((v) => v.stays[LEGS - 1]?.arrived ?? [])).toFixed(0),
      ];
    });
    console.log([`${k}, ${runs} runs of set ${seedSet}`, ...aligned([['answer', 'given', 'finish', 'lost a run', 'won/lost by it', 'coasts more', 'oil next', `oil at ${LEGS}`], ...rows])].join('\n'));
  }
}
