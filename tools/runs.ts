// The gate for The Long Watch: bots sail whole runs, coast after coast, through the real run layer.
//   npx vite-node tools/solve.ts run [runs] [seedSet] [keeper]
//   npx vite-node tools/solve.ts gifts [runs] [seedSet] [keeper] [gift]   what each gift is worth by itself
// Name one keeper to play only that one; with none, all of them play and the gates are checked.
import type { Building, Cell, LensKind } from '../src/game/types';
import { harvest } from '../src/game/build';
import type { Rules } from '../src/game/rules';
import { COLS, DT, LENS, RUN, TAU } from '../src/game/tuning';
import { hash, rng } from '../src/game/rng';
import { GIFT_IDS, GIFTS, type GiftId } from '../src/game/gifts';
import { beginDay, lightLamps, newSession, quoteAt, takeBoon, type Session } from '../src/game/session';
import { chartOf, giftsOf, leaveCoast, newRun, nextCoast, sentBy, stepRun, summaryOf, type Account, type Run } from '../src/game/run';
import { Hand, plant, work, type Bot } from './bots';
import { Chart, expected, outlook, sites } from './planner';
import type { Verdict } from './solve';

export type Keeper = 'builder' | 'hands' | 'grower' | 'careless' | 'nobody';
/**
 * How each of them builds. By night the builder trusts the clockwork and only goes to ships already
 * aground; the grower builds like one and holds like the other, round the fields.
 */
const PLAYS: Readonly<Record<Keeper, Bot>> = { builder: 'builder', hands: 'hands', grower: 'both', careless: 'careless', nobody: 'nobody' };
const KEEPERS = Object.keys(PLAYS) as Keeper[];
const GOOD: readonly Keeper[] = ['builder', 'hands', 'grower'];

interface Watch {
  /** Ships in trouble as the keeper wakes, before a finger is lifted; and at dusk. */
  readonly woke: number;
  readonly dusk: number;
  readonly ships: number;
  readonly lost: number;
  readonly held: number;
  readonly seconds: number;
}
interface Stay {
  readonly arrived: number;
  readonly nights: readonly Watch[];
  readonly buildings: readonly Building[];
  readonly books: Account;
}
export interface Voyage {
  readonly seed: number;
  readonly won: boolean;
  readonly stays: readonly Stay[];
  /** What fields brought in, and what they cost. */
  readonly grown: number;
  readonly sown: number;
  /** In the order they were taken. */
  readonly gifts: readonly GiftId[];
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const mean = (xs: readonly number[]): number => (xs.length > 0 ? sum(xs) / xs.length : 0);
/** The value a share `p` of the way up. */
const rank = (xs: readonly number[], p: number): number =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
const share = <T>(xs: readonly T[], of: (x: T) => boolean): number => (xs.length > 0 ? xs.filter(of).length / xs.length : 0);
const fieldsOf = (bs: readonly Building[]): readonly Building[] => bs.filter((b) => b.kind === 'field');

// ── Fields ───────────────────────────────────────────────────────────────────
/** What the nth field on a coast (from 0) brings in by the end, planted on this day. The run's last dawn is too late to count. */
function brings(route: Run['route'], leg: number, rules: Rules, day: number, nth: number): number {
  // Set well apart, so that none is anyone's neighbour.
  const row = Array.from({ length: nth + 1 }, (_, i) => ({ kind: 'field', cell: { col: i * 2, row: 0 } }) as Building);
  const now = harvest(row, rules) - harvest(row.slice(1), rules);
  const after = sentBy(nth + 1) - sentBy(nth);
  const later = sum(route.slice(leg + 1).map((l) => l.nights.length));
  const stay = route[leg]!.nights.length - day;
  return later > 0 ? now * stay + after * (later - 1) : now * (stay - 1);
}
const cheapestField = (s: Session): number =>
  Math.min(...[...s.world.meadowCells].map((k) => quoteAt(s, 'field', { col: k % COLS, row: Math.floor(k / COLS) }))
    .filter((q) => q.refusal === null || q.refusal === 'oil').map((q) => q.cost));

/** Plant while it pays, up to `most` on this coast, and never below `keep` oil. */
function sow(run: Run, keep: number, most: number): void {
  const s = run.session;
  for (;;) {
    const n = fieldsOf(s.buildings).length;
    const cost = cheapestField(s);
    if (n >= most || brings(run.route, run.leg, s.rules, s.nightIndex, n) <= cost || s.oil - cost < keep) return;
    plant(s, n + 1);
    if (fieldsOf(s.buildings).length === n) return;
  }
}

/** For each coast and day: what the first field there earns over its cost, on the track it would really need. */
export function harvestTable(seed: number): number[][] {
  const { route } = newRun(seed);
  return route.map((leg, i) => {
    const s = newSession(chartOf({ route, leg: i, accounts: [] }));
    return leg.nights.map((_, day) => brings(route, i, s.rules, day, 0) - cheapestField(s));
  });
}

// ── Gifts ────────────────────────────────────────────────────────────────────
/**
 * What each keeper would rather have, best first. All are glad of further reach, which the solver's
 * table of gifts bears out; after that the builder wants what helps the clockwork, the hands what makes
 * a touch go further, and the grower a little of both. Few build mirrors, so few want theirs.
 * The careless take whatever comes, and nobody takes the first.
 */
const TASTE: Readonly<Record<'builder' | 'hands' | 'grower', readonly GiftId[]>> = {
  builder: ['pair', 'great', 'blind', 'bells', 'bearings', 'counter', 'free', 'lash', 'afterglow', 'hall', 'luck', 'glass'],
  hands: ['glass', 'free', 'pair', 'great', 'lash', 'blind', 'counter', 'bearings', 'luck', 'bells', 'afterglow', 'hall'],
  grower: ['pair', 'great', 'free', 'blind', 'glass', 'bells', 'lash', 'bearings', 'counter', 'luck', 'afterglow', 'hall'],
};
/** Two that do more together than apart. */
const MATCHES: readonly (readonly [GiftId, GiftId])[] = [
  ['hall', 'afterglow'], ['hall', 'bells'], ['great', 'hall'], ['great', 'bells'],
  ['counter', 'bearings'], ['pair', 'bearings'], ['pair', 'blind'], ['luck', 'lash'], ['luck', 'free'], ['glass', 'lash'],
];
/** Places in the order of taste that a match with a gift already held is worth. */
const MATCHED = 3;

export function choose(keeper: Keeper, offers: readonly GiftId[], held: readonly GiftId[], r: () => number): GiftId {
  if (keeper === 'nobody') return offers[0]!;
  if (keeper === 'careless') return offers[Math.floor(r() * offers.length)]!;
  const matches = (id: GiftId): number => MATCHES.filter(([a, b]) => (a === id && held.includes(b)) || (b === id && held.includes(a))).length;
  const place = (id: GiftId): number => TASTE[keeper].indexOf(id) - MATCHED * matches(id);
  return [...offers].sort((a, b) => place(a) - place(b))[0]!;
}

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
/** What one oil is worth in trouble. Ships pay less here than in the campaign, so a keeper thinks longer before spending. */
const THRIFT = [0.015, 0.01, 0.022] as const;
/** One lighthouse with its track and its oil. */
const ONE_LAMP = 34;

export function voyage(keeper: Keeper, seed: number, opts: { thrift?: number; fields?: number; fate?: Fate } = {}): Voyage {
  const run = newRun(seed);
  const bot = PLAYS[keeper];
  const good = GOOD.includes(keeper);
  const r = rng(seed ^ hash(keeper));
  const thrift = opts.thrift ?? THRIFT[0];
  const most = keeper === 'grower' ? opts.fields ?? RUN.field.full : 0;
  const stays: Stay[] = [];
  let arrived = run.session.oil;
  let nights: Watch[] = [];
  let sown = 0;
  for (;;) {
    const s = run.session;
    accept(run, keeper, opts.fate, r);
    const woke = outlook(s).trouble;
    // The first rows go in before anything else, while there is still a lighthouse's price left.
    if (s.nightIndex === 0) sow(run, ONE_LAMP, Math.min(most, run.leg === 0 ? 1 : 2));
    work(s, bot, r, thrift);
    if (good && expected(s) >= 1) work(s, bot, r, thrift, true);
    if (most > 0 && expected(s) < 1) sow(run, 12, most);
    lightLamps(s);
    const { trouble: dusk, ships } = outlook(s);
    const hand = good ? new Hand(r, keeper === 'builder') : null;
    while (s.phase === 'dusk' || s.phase === 'night') {
      hand?.act(s);
      stepRun(run, DT);
    }
    const report = s.reports.at(-1)!;
    nights.push({ woke, dusk, ships, lost: report.lost, held: report.held, seconds: s.night!.t });
    if (s.phase === 'dawn') {
      accept(run, keeper, opts.fate, r);
      beginDay(s);
      continue;
    }
    leaveCoast(run);
    sown += sum(fieldsOf(s.buildings).map((b) => b.paid));
    stays.push({ arrived, nights, buildings: s.buildings, books: run.accounts.at(-1)! });
    if (!nextCoast(run)) break;
    arrived = run.session.oil;
    nights = [];
  }
  const { won, income } = summaryOf(run);
  return { seed, won, stays, grown: income.fields + income.sent, sown, gifts: giftsOf(run) };
}

// ── What the year alone makes of a coast ─────────────────────────────────────
export interface Look {
  /** The best place for a first lighthouse, plain lens, and what it leaves in trouble that night. */
  readonly first: { readonly cell: Cell; readonly trouble: number };
  /** Lights that could keep the coast alone on all three nights, aimed afresh each day: site and lens. */
  readonly alone: readonly string[];
}
const AIMS = Array.from({ length: 12 }, (_, k) => (k / 12) * TAU);
/** Trouble below which nobody would build another. */
const SOLVED = 0.4;

export function look(seed: number): Look[] {
  const { route } = newRun(seed);
  return route.map((leg, i) => {
    const map = chartOf({ route, leg: i, accounts: [] });
    let left: { cell: Cell; lens: LensKind }[] | null = null;
    let first: Look['first'] | null = null;
    leg.nights.forEach((def, n) => {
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
    return { first: first!, alone: left!.map((l) => `${l.lens}@${l.cell.col},${l.cell.row}`) };
  });
}

// ── Report ───────────────────────────────────────────────────────────────────
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const spread = (xs: readonly number[]): string => [0, 0.5, 1].map((p) => rank(xs, p).toFixed(0)).join('-');

const lostOn = (s: Stay): number => sum(s.nights.map((w) => w.lost));
const lostIn = (v: Voyage): number => sum(v.stays.map(lostOn));
/** Rows set out in columns, the first to the left and the rest to the right. */
function aligned(rows: readonly (readonly string[])[]): string[] {
  const wide = rows[0]!.map((_, i) => Math.max(...rows.map((row) => row[i]!.length)));
  return rows.map((row) => `    ${row.map((x, i) => (i === 0 ? x.padEnd(wide[i]!) : x.padStart(wide[i]! + 2))).join('')}`);
}

export function report(keeper: Keeper, vs: readonly Voyage[]): string[] {
  const out = [`${keeper}: ${pct(share(vs, (v) => v.won))} of ${vs.length} finish; the rest end on coast 1 to 4: ${
    [1, 2, 3, 4].map((n) => vs.filter((v) => !v.won && v.stays.length === n).length).join(' ')}`];
  for (let leg = 0; leg < 4; leg++) {
    const stays = vs.flatMap((v) => v.stays[leg] ?? []);
    if (stays.length === 0) break;
    const last = stays.filter((s) => s.nights.length === 3);
    const stand = (kind: Building['kind']): string => mean(last.map((s) => s.buildings.filter((b) => b.kind === kind).length)).toFixed(1);
    const kept = stays.filter((s) => s.books.income.commission > 0).map((s) => s.books.income.commission);
    out.push(`  coast ${leg + 1}, ${stays.length} runs. Oil on arrival ${spread(stays.map((s) => s.arrived))}. Last night: ${
      stand('lamp')} lamps, ${stand('mirror')} mirrors, ${stand('buoy')} buoys, ${stand('field')} fields, ${
      mean(stays.map((s) => s.books.lanterns)).toFixed(1)} lanterns.${kept.length > 0 ? ` Commission ${spread(kept)}.` : ''}`);
    for (let n = 0; n < 3; n++) {
      const ws = stays.flatMap((s) => s.nights[n] ?? []);
      if (ws.length === 0) continue;
      out.push(`    night ${n + 1}: ${ws[0]!.ships} ships, in trouble ${mean(ws.map((w) => w.woke)).toFixed(1)} on waking, ${
        mean(ws.map((w) => w.dusk)).toFixed(1)} at dusk; lost ${mean(ws.map((w) => w.lost)).toFixed(2)}, held ${
        mean(ws.map((w) => w.held)).toFixed(0)} s, ${spread(ws.map((w) => w.seconds))} s long`);
    }
  }
  out.push(`  lanterns lost a coast: ${[0, 1, 2, 3].map((leg) => mean(vs.flatMap((v) => (v.stays[leg] ? [lostOn(v.stays[leg]!)] : []))).toFixed(2)).join(' ')}; a run: ${
    mean(vs.map(lostIn)).toFixed(2)}`);
  const taken = GIFT_IDS.map((id) => ({ id, by: vs.filter((v) => v.gifts.includes(id)) })).filter((g) => g.by.length > 0);
  if (taken.length > 0) {
    out.push('  gifts, how many runs took them, how many of those finished, and lanterns those lost:');
    out.push(...aligned(taken.sort((a, b) => b.by.length - a.by.length).map(({ id, by }) =>
      [GIFTS[id].name, `${by.length}`, pct(share(by, (v) => v.won)), mean(by.map(lostIn)).toFixed(2)])));
  }
  const planted = vs.filter((v) => v.sown > 0);
  if (planted.length > 0) out.push(`  fields cost ${mean(planted.map((v) => v.sown)).toFixed(0)} a run and brought ${mean(planted.map((v) => v.grown)).toFixed(0)}`);
  return out;
}

export function judgeRuns(by: ReadonlyMap<Keeper, readonly Voyage[]>, looks: readonly (readonly Look[])[]): Verdict[] {
  const of = (k: Keeper): readonly Voyage[] => by.get(k)!;
  const good = GOOD.flatMap(of);
  const rates = GOOD.map((k) => share(of(k), (v) => v.won));
  // A handful of runs says little: allow one standard error either side.
  const slack = 0.5 / Math.sqrt(of('builder').length);
  const beaten = good.filter((v) => !v.won);
  const nights = good.flatMap((v) => v.stays.flatMap((s, leg) => s.nights.map((w, n) => ({ ...w, at: leg * 3 + n, kept: s.books.lanterns > 0 }))));
  const byNight = Array.from({ length: 12 }, (_, at) => nights.filter((w) => w.at === at));
  const woke = byNight.map((ws) => mean(ws.map((w) => w.woke)));
  const lost = byNight.map((ws) => mean(ws.map((w) => w.lost)));
  const long = nights.filter((w) => w.kept).map((w) => w.seconds);
  const purse = good.flatMap((v) => v.stays[3]?.arrived ?? []);
  const pairs = good.flatMap((v) => v.stays.slice(1).map((next, i) => ({ before: v.stays[i]!, next })));
  const poor = pairs.filter((p) => p.before.books.lanterns <= 2);
  const fine = pairs.filter((p) => p.before.books.lanterns === 5);
  const onward = (ps: typeof pairs): number => share(ps, (p) => p.next.books.lanterns > 0);
  const arrive = (ps: typeof pairs): number => mean(ps.map((p) => p.next.arrived));
  const table = harvestTable(1);
  const alone = [0, 1, 2, 3].map((i) => share(looks, (l) => l[i]!.alone.length > 0));
  const same = [0, 1, 2, 3].map((i) => {
    const cells = looks.map((l) => l[i]!.first.cell);
    return Math.max(...cells.map((a) => share(cells, (b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)) <= 2)));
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
    { gate: 'every night has something at stake', pass: woke.every((x) => x >= 1), detail: `in trouble on waking: ${woke.map((x) => x.toFixed(1)).join(' ')}` },
    { gate: 'the last night is the hardest', pass: Math.max(...lost) === lost[11], detail: `lost a night: ${lost.map((x) => x.toFixed(2)).join(' ')}` },
    { gate: 'nights last 50 to 110 seconds', pass: rank(long, 0.05) >= 50 && rank(long, 0.95) <= 110, detail: `${spread(long)}, nine in ten between ${rank(long, 0.05).toFixed(0)} and ${rank(long, 0.95).toFixed(0)}` },
    { gate: 'fields pay up to the first day of coast 3', pass: [0, 1, 2].every((c) => table[c]![0]! > 0) && [table[2]![1]!, table[3]![0]!].every((x) => x < 0), detail: table.map((days) => days.join('/')).join('  ') },
    { gate: 'no one light keeps a coast for all three nights', pass: alone.every((x) => x <= 0.1), detail: `in ${alone.map(pct).join(' ')} of years` },
    // The strait has one bend and one place that sees round it; the other three coasts must vary.
    { gate: 'on three coasts of four, the first lighthouse stands somewhere else most years', pass: same.filter((x) => x <= 0.5 + 0.5 / Math.sqrt(looks.length)).length >= 3, detail: `the commonest spot and two squares round it, coast by coast: ${same.map(pct).join(' ')} of ${looks.length} years` },
  ];
}

export const runSeed = (seedSet: number, i: number): number => (hash('run') + (seedSet * 1000 + i) * 101) >>> 0;

const ENOUGH = 50;
/** Years looked at for what the seed alone decides; each takes some seconds. */
const YEARS = 30;

export function solveRuns(runs: number, seedSet: number, only?: string): readonly Verdict[] {
  const keepers = only ? KEEPERS.filter((k) => k === only) : KEEPERS;
  if (keepers.length === 0) throw new Error(`No keeper called ${only}`);
  const by = new Map<Keeper, Voyage[]>();
  for (const k of keepers) {
    by.set(k, Array.from({ length: runs }, (_, i) => voyage(k, runSeed(seedSet, i), { thrift: THRIFT[i % 3]! })));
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
  const stood = (kind: Building['kind']): string => mean(stays.map((s) => s.buildings.filter((b) => b.kind === kind).length)).toFixed(1);
  const purse = vs.flatMap((v) => v.stays[3]?.arrived ?? []);
  return [
    name, pct(share(vs, (v) => v.won)), mean(vs.map(lostIn)).toFixed(2), mean(nights.map((n) => n.dusk)).toFixed(2),
    purse.length > 0 ? mean(purse).toFixed(0) : '-', mean(stays.map((s) => s.books.unspent)).toFixed(0),
    mean(stays.map((s) => sum(s.buildings.map((b) => b.paid)))).toFixed(0),
    stood('lamp'), stood('mirror'), stood('buoy'), stood('field'), mean(nights.map((n) => n.held)).toFixed(1),
  ];
}

/** Play the same years with each gift alone and with none. Name one, or `none`, to spread the work over processes. */
export function weighGifts(runs: number, seedSet: number, keeper?: string, only?: string): void {
  const keepers = GOOD.filter((k) => !keeper || k === keeper);
  const fates: readonly Fate[] = (['none', ...GIFT_IDS] as const).filter((f) => !only || f === only);
  if (keepers.length === 0 || fates.length === 0) throw new Error(`No ${keepers.length === 0 ? `good keeper called ${keeper}` : `gift called ${only}`}`);
  for (const k of keepers) {
    const lines = fates.map((fate) => worth(fate, Array.from({ length: runs }, (_, i) =>
      voyage(k, runSeed(seedSet, i), { thrift: THRIFT[i % 3]!, fate }))));
    console.log([`${k}, ${runs} runs of set ${seedSet}`, ...aligned([HEADS, ...lines])].join('\n'));
  }
}
