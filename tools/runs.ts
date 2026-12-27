// The gate for The Long Watch: bots sail whole runs, coast after coast, through the real run layer.
//   npx vite-node tools/solve.ts run [runs] [seedSet] [keeper] [road]
//   npx vite-node tools/solve.ts gifts [runs] [seedSet] [keeper] [gift]   what each gift is worth by itself
//   npx vite-node tools/solve.ts stops [runs] [seedSet] [keeper] [answer]   and each answer at a stop
// One coast of a run by itself is in lab.ts.
// Name one keeper to play only that one; with none, all of them play and the gates are checked. A road
// is `first` or `second`, to take that side of every fork, or `chance`.
import type { Building, Cell, Flip, LensKind } from '../src/game/types';
import { DT, LENS, RUN, TAU } from '../src/game/tuning';
import { hash, rng } from '../src/game/rng';
import { TRADE_IDS, TRADES, type TradeId } from '../src/game/crew';
import { GIFT_IDS, GIFTS, type GiftId } from '../src/game/gifts';
import { drawLeg, RUN_LEGS, runCoast } from '../src/game/maps/run';
import { STOP_IDS, STOPS, type ChoiceId, type StopId } from '../src/game/stops';
import { beginDay, newSession, quoteAt, takeBoon, type Session } from '../src/game/session';
import {
  aheadOf, answerStop, canWake, chartOf, chooseCoast, choicesOf, crewOf, giftsOf, giveIn, leaveCoast, legOf, newRun, stepRun, stopOf, summaryOf, wake,
  type Account, type Run,
} from '../src/game/run';
import { aligned, mean, nightly, pct, rank, share, spread, sum } from './figures';
import {
  answer, brings, cheapestField, choose, fieldsOf, GOOD, keepNight, KEEPERS, ONE_LAMP, pickRoad, ROADS, THRIFT, wouldWake,
  type Keeper, type Road, type Say, type Watch,
} from './keepers';
import { Chart, sites } from './planner';
import type { Verdict } from './solve';

const LEGS = RUN_LEGS.length;
const NIGHTS = 3;

interface Stay {
  readonly coast: string;
  readonly flip: Flip;
  readonly arrived: number;
  /** Nights as they were kept in the end; one that turned out to be a dream is left out. */
  readonly nights: readonly Watch[];
  readonly buildings: readonly Building[];
  readonly books: Account;
}
interface Call {
  readonly stop: StopId;
  /** What could be answered there, and what was. */
  readonly open: readonly ChoiceId[];
  readonly said: ChoiceId;
}
export interface Voyage {
  readonly seed: number;
  readonly won: boolean;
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
export const everyStand = (flip: Flip = 'plain'): ReturnType<typeof runCoast>[][] => RUN_LEGS.map((coasts, leg) => coasts.map((c) =>
  runCoast(drawLeg(c, leg, null, rng(1), flip), RUN.startOil, [], { seed: 1, gifts: [], crew: [], pledge: null })));
/** For each coast that may stand on a leg and each day: what the first field there earns over its cost, on the track it would really need. */
export function harvestTable(): number[][][] {
  return everyStand().map((charts) => charts.map((map) => {
    const s = newSession(map);
    return map.nights.map((_, day) => brings(s, 0, day) - cheapestField(s));
  }));
}
/** Every coast that a year holds, chosen or not, as it stands for a run that brings nothing to it. */
export const everyChart = (seed: number): ReturnType<typeof chartOf>[][] => {
  const { ways } = newRun(seed);
  return ways.map((coasts, leg) => coasts.map((_, side) => chartOf({ ways, path: ways.map(() => side), leg, accounts: [], answers: [] })));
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
  /** Sail for this stop wherever a road leads to it. */
  readonly bound?: StopId;
}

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
    const to = aheadOf(run).findIndex((l) => l.stop !== null && l.stop === opts.bound);
    chooseCoast(run, to < 0 ? drawn : to);
    const stop = stopOf(run);
    if (!stop) return;
    const said = answer(run, keeper, opts.say, r);
    calls.push({ stop, open: choicesOf(run).filter((c) => c.refusal === null).map((c) => c.choice), said });
    answerStop(run, said);
    if (opts.say === undefined || opts.say === said || said !== 'guide') return;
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
    stays.push({ coast: books.coast, flip: legOf(run, run.leg).flip, arrived, nights, buildings, books });
  }
  const { won, income } = summaryOf(run);
  return {
    seed, won, stays, calls, dream: woke === null ? null : { leg: woke, kept: stays[woke]!.books.lanterns > 0 },
    crew: crewOf(run), grown: income.fields + income.sent, sown, gifts: giftsOf(run),
  };
}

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

/** Coast by coast on each leg of that year. */
export const look = (seed: number): Look[][] => everyChart(seed).map((charts) => charts.map(lookAt));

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
const stood = (stays: readonly Stay[], kind: Building['kind']): string =>
  mean(stays.map((s) => s.buildings.filter((b) => b.kind === kind).length)).toFixed(1);
const staysOn = (vs: readonly Voyage[], leg: number, coast: string): Stay[] => vs.flatMap((v) => (v.stays[leg]?.coast === coast ? [v.stays[leg]!] : []));

function reportCoast(vs: readonly Voyage[], leg: number, { id: coast, name }: Session['map']): string[] {
  const by = vs.filter((v) => v.stays[leg]?.coast === coast);
  const stays = by.map((v) => v.stays[leg]!);
  if (stays.length === 0) return [];
  const last = stays.filter((s) => s.nights.length === NIGHTS);
  const paid = stays.filter((s) => s.books.income.commission > 0).map((s) => s.books.income.commission);
  return [
    `  coast ${leg + 1}, ${name}, ${stays.length} runs: ${pct(share(stays, kept))} keep it and ${pct(share(by, (v) => v.won))} finish; ${
      mean(stays.map(lostOn)).toFixed(2)} lanterns lost. Oil on arrival ${spread(stays.map((s) => s.arrived))}. Last night: ${
      stood(last, 'lamp')} lamps, ${stood(last, 'mirror')} mirrors, ${stood(last, 'buoy')} buoys, ${stood(last, 'field')} fields, ${
      mean(stays.map((s) => s.books.lanterns)).toFixed(1)} lanterns.${paid.length > 0 ? ` Commission ${spread(paid)}.` : ''}`,
    ...Array.from({ length: NIGHTS }, (_, n) => stays.flatMap((s) => s.nights[n] ?? [])).flatMap((ws, n) => (ws.length === 0 ? [] : [
      `    night ${n + 1}: ${ws[0]!.ships} ships, in trouble ${mean(ws.map((w) => w.woke)).toFixed(1)} on waking, ${
        mean(ws.map((w) => w.dusk)).toFixed(1)} at dusk; lost ${mean(ws.map((w) => w.lost)).toFixed(2)}, held ${
        mean(ws.map((w) => w.held)).toFixed(0)} s, ${spread(ws.map((w) => w.seconds))} s long`])),
  ];
}

/** What may be answered at each stop, besides nothing. */
const ANSWERS: Readonly<Record<StopId, readonly ChoiceId[]>> = { slack: ['sleep', 'watch'], quay: ['back', 'advance'], seed: ['dress', 'sell', 'row'], rich: ['guide', 'still'] };

/** Every answer: at how many calls it was open, at how many it was given, and how the runs that gave it fared. */
function reportStops(vs: readonly Voyage[]): string[] {
  const calls = vs.flatMap((v) => v.calls);
  if (calls.length === 0) return [];
  const rows = STOP_IDS.flatMap((stop) => {
    const here = calls.filter((c) => c.stop === stop);
    return [...ANSWERS[stop], 'pass' as const].filter((id) => here.some((c) => c.open.includes(id))).map((id) => [
      `${STOPS[stop].name}: ${id}`, `${here.filter((c) => c.open.includes(id)).length}`, `${here.filter((c) => c.said === id).length}`,
      ...fared(vs.filter((v) => v.calls.some((c) => c.stop === stop && c.said === id)))]);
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
  out.push(...RUN_LEGS.flatMap((coasts, leg) => coasts.flatMap((c) => reportCoast(vs, leg, c.chart))));
  out.push(`  lanterns lost a coast: ${RUN_LEGS.map((_, leg) => mean(vs.flatMap((v) => (v.stays[leg] ? [lostOn(v.stays[leg]!)] : []))).toFixed(2)).join(' ')}; a run: ${
    mean(vs.map(lostIn)).toFixed(2)}`);
  out.push(...reportStops(vs));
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
/** The most often that good keepers may agree on one answer where there is a choice. */
const AGREED = 0.7;
/** Fewer stays or calls than this say nothing. */
const FEW = 10;

export function judgeRuns(by: ReadonlyMap<Keeper, readonly Voyage[]>, looks: readonly (readonly (readonly Look[])[])[]): Verdict[] {
  const of = (k: Keeper): readonly Voyage[] => by.get(k)!;
  const good = GOOD.flatMap(of);
  const rates = GOOD.map((k) => share(of(k), (v) => v.won));
  // A handful of runs says little: allow one standard error either side.
  const slack = 0.5 / Math.sqrt(of('builder').length);
  const beaten = good.filter((v) => !v.won);
  /** One figure for every night of a leg, coast by coast. */
  const nightsOf = (ss: readonly Stay[]): Watch[][] => Array.from({ length: NIGHTS }, (_, n) => ss.flatMap((s) => s.nights[n] ?? []));
  const coasts = RUN_LEGS.flatMap((cs, leg) => cs.map((c, k) => {
    const here = staysOn(good, leg, c.chart.id);
    return { leg, k, id: c.chart.id, name: `${c.chart.name} ${leg + 1}`, looks: looks.flatMap((l) => l[leg]!.filter((x) => x.coast === c.chart.id)), stays: here, woke: nightsOf(here).map((ws) => ws.map((w) => w.woke)) };
  }));
  const lost = RUN_LEGS.flatMap((_, leg) => nightsOf(good.flatMap((v) => v.stays[leg] ?? []))).map((ws) => mean(ws.map((w) => w.lost)));
  const long = coasts.map((c) => ({ name: c.name, seconds: c.stays.filter(kept).flatMap((s) => s.nights.filter((w) => !w.derelict).map((w) => w.seconds)) })).filter((c) => c.seconds.length > 0);
  const purse = good.flatMap((v) => v.stays[LEGS - 1]?.arrived ?? []);
  const pairs = good.flatMap((v) => v.stays.slice(1).map((next, i) => ({ before: v.stays[i]!, next })));
  const poor = pairs.filter((p) => p.before.books.lanterns <= 2);
  const fine = pairs.filter((p) => p.before.books.lanterns === RUN.lanterns);
  const onward = (ps: typeof pairs): number => share(ps, (p) => kept(p.next));
  const arrive = (ps: typeof pairs): number => mean(ps.map((p) => p.next.arrived));
  const table = harvestTable();
  const alone = coasts.map((c) => share(c.looks, (l) => l.alone.length > 0));
  const same = coasts.map((c) => {
    const cells = c.looks.map((l) => l.first.cell);
    return Math.max(0, ...cells.map((a) => share(cells, (b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)) <= 2)));
  });
  const varied = same.filter((x, i) => x <= 0.5 + 0.5 / Math.sqrt(Math.max(1, coasts[i]!.looks.length))).length;
  // Keeper by keeper, for each has a liking for some coasts, and some keepers lose more than others.
  const against = coasts.map(({ leg, id, name }) => {
    const sides = GOOD.map((k) => [staysOn(of(k), leg, id), of(k).flatMap((v) => (v.stays[leg] && v.stays[leg]!.coast !== id ? [v.stays[leg]!] : []))] as const)
      .filter((s) => s.every((x) => x.length > 0));
    const weights = sides.map((s) => 1 / sum(s.map((x) => 1 / x.length)));
    const least = sum(weights);
    const apart = (figure: (s: Stay) => number): number =>
      sum(sides.map(([a, b], i) => (mean(a.map(figure)) - mean(b.map(figure))) * weights[i]!)) / (least || 1);
    return { name, enough: least >= FEW, kept: apart((s) => (kept(s) ? 1 : 0)), lost: apart(lostOn), slack: least > 0 ? 0.4 / Math.sqrt(least) : 1 };
  });
  const calls = good.flatMap((v) => v.calls).filter((c) => c.open.length > 1);
  const agreed = STOP_IDS.map((stop) => {
    const here = calls.filter((c) => c.stop === stop);
    const said = [...new Set(here.map((c) => c.said))].map((id) => ({ id, part: share(here, (c) => c.said === id) })).sort((a, b) => b.part - a.part);
    return { stop, calls: here.length, first: said[0], said };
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
    { gate: 'every night of every coast has something at stake', pass: coasts.every((c) => c.stays.length < FEW || c.woke.every((xs) => xs.length === 0 || mean(xs) >= 1)), detail: `in trouble on waking: ${coasts.map((c) => `${c.name} ${nightly(c.woke, 1)}`).join(', ')}` },
    { gate: 'the last night is the hardest', pass: Math.max(...lost) === lost.at(-1), detail: `lost a night: ${lost.map((x) => x.toFixed(2)).join(' ')}` },
    { gate: 'nights last 50 to 110 seconds on every coast, but for the one a derelict sails on', pass: long.every(({ seconds }) => rank(seconds, 0.05) >= 50 && rank(seconds, 0.95) <= 110), detail: `nine in ten: ${long.map(({ name, seconds }) => `${name} ${rank(seconds, 0.05).toFixed(0)}-${rank(seconds, 0.95).toFixed(0)}`).join(', ')}` },
    { gate: 'fields pay up to the first day of coast 3', pass: table.every((leg, i) => leg.every((days) => (i < 3 ? days[0]! > 0 : days[0]! < 0) && (i !== 2 || days[1]! < 0))), detail: coasts.map((c) => `${c.name} ${table[c.leg]![c.k]!.join('/')}`).join(', ') },
    { gate: 'no one light keeps a coast for all three nights', pass: alone.every((x) => x <= 0.1), detail: `of ${looks.length} years: ${coasts.map((c, i) => `${c.name} ${pct(alone[i]!)}`).join(', ')}` },
    // The strait has one bend and one place that sees round it, so a coast in four is let off.
    { gate: 'on three coasts of four, the first lighthouse stands somewhere else most years', pass: varied >= Math.ceil(coasts.length * 0.75), detail: `the commonest spot and two squares round it, of ${looks.length} years: ${coasts.map((c, i) => `${c.name} ${pct(same[i]!)}`).join(', ')}` },
    { gate: 'no coast is far harder or easier than the others that may stand on its leg', pass: against.every((f) => !f.enough || (Math.abs(f.kept) <= FORK.kept + f.slack && Math.abs(f.lost) <= FORK.lost + f.slack)), detail: against.map((f) => `${f.name} kept ${f.kept < 0 ? '' : '+'}${pct(f.kept)}, lanterns lost ${f.lost < 0 ? '' : '+'}${f.lost.toFixed(2)}`).join('; ') },
    { gate: `no answer is what good keepers give more than ${pct(AGREED)} of the time`, pass: agreed.every((a) => a.calls < FEW || a.first!.part <= AGREED), detail: agreed.map((a) => `${STOPS[a.stop].name}, ${a.calls} calls: ${a.said.map((x) => `${x.id} ${pct(x.part)}`).join(' ')}`).join('; ') },
  ];
}

export const runSeed = (seedSet: number, i: number): number => (hash('run') + (seedSet * 1000 + i) * 101) >>> 0;

const ENOUGH = 50;
/** Years looked at for what the seed alone decides; each takes some seconds. */
const YEARS = 30;

export function solveRuns(runs: number, seedSet: number, only?: string, way?: string): readonly Verdict[] {
  const keepers = only ? KEEPERS.filter((k) => k === only) : KEEPERS;
  const road = ROADS.find((x) => x === way);
  if (keepers.length === 0) throw new Error(`No keeper called ${only}`);
  if (way && !road) throw new Error(`No road called ${way}`);
  const by = new Map<Keeper, Voyage[]>();
  for (const k of keepers) {
    by.set(k, Array.from({ length: runs }, (_, i) => voyage(k, runSeed(seedSet, i), { thrift: THRIFT[i % 3]!, ...(road ? { road } : {}) })));
    console.log(report(k, by.get(k)!).join('\n'));
  }
  if (only) return [];
  if (runs < ENOUGH) console.log(`The gates are meant for ${ENOUGH} runs or more. After ${runs}, much of this is luck.`);
  return judgeRuns(by, Array.from({ length: Math.min(YEARS, runs) }, (_, i) => look(runSeed(seedSet, i))));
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

/** Play the same years, by the same roads and past every stop, with each gift alone and with none. Name one, or `none`, to spread the work over processes. */
export function weighGifts(runs: number, seedSet: number, keeper?: string, only?: string): void {
  const keepers = GOOD.filter((k) => !keeper || k === keeper);
  const fates: readonly Fate[] = (['none', ...GIFT_IDS] as const).filter((f) => !only || f === only);
  if (keepers.length === 0 || fates.length === 0) throw new Error(`No ${keepers.length === 0 ? `good keeper called ${keeper}` : `gift called ${only}`}`);
  for (const k of keepers) {
    const lines = fates.map((fate) => worth(fate, Array.from({ length: runs }, (_, i) =>
      voyage(k, runSeed(seedSet, i), { thrift: THRIFT[i % 3]!, fate, road: 'chance', say: 'none' }))));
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
 * sail for its stop whenever a road leads there, and let every other stop go by. Name one answer, or
 * `none`, to spread the work over processes.
 */
export function weighStops(runs: number, seedSet: number, keeper?: string, only?: string): void {
  const keepers = GOOD.filter((k) => !keeper || k === keeper);
  const stops = STOP_IDS.map((stop) => ({ stop, answers: ANSWERS[stop].filter((id) => !only || id === only) })).filter((x) => only === 'none' || x.answers.length > 0);
  if (keepers.length === 0 || stops.length === 0) throw new Error(`No ${keepers.length === 0 ? `good keeper called ${keeper}` : `answer called ${only}`}`);
  for (const k of keepers) {
    const rows = stops.flatMap(({ stop, answers }) => {
      const play = (i: number, say: Say): Voyage => voyage(k, runSeed(seedSet, i), { thrift: THRIFT[i % 3]!, road: 'chance', bound: stop, say });
      const without = Array.from({ length: runs }, (_, i) => play(i, 'none'));
      const row = (name: string, vs: readonly Voyage[], given: number): string[] => {
        const more = vs.map((v, i) => Number(v.won) - Number(without[i]!.won));
        const legs = vs.map((v, i) => v.stays.filter(kept).length - without[i]!.stays.filter(kept).length);
        return [
          `${STOPS[stop].name}: ${name}`, `${given}`, ...fared(vs), `${more.filter((x) => x > 0).length}/${more.filter((x) => x < 0).length}`,
          mean(legs).toFixed(2), mean(vs.flatMap((v) => after(v, stop))).toFixed(0), mean(vs.flatMap((v) => v.stays[LEGS - 1]?.arrived ?? [])).toFixed(0),
        ];
      };
      return [row('none', without, 0), ...answers.map((say) => {
        // Where it was never open the run would only be the same again.
        const vs = without.map((v, i) => (v.calls.some((c) => c.open.includes(say)) ? play(i, say) : v));
        return row(say, vs, vs.filter((v, i) => v !== without[i]).length);
      })];
    });
    console.log([`${k}, ${runs} runs of set ${seedSet}`, ...aligned([['answer', 'given', 'finish', 'lost a run', 'won/lost by it', 'coasts more', 'oil next', `oil at ${LEGS}`], ...rows])].join('\n'));
  }
}
