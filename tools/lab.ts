// One coast of a run by itself, for tuning it quickly: the same years kept on it and on the other coast
// of its leg, with oil and gifts such as a run would bring.
//   npx vite-node tools/solve.ts coast-of-run <mapId> [years] [seedSet]
// Each year is six stays (three where there is no fork): two coasts, by three sets of gifts.
import type { GiftId } from '../src/game/gifts';
import { runCoast, RUN_LEGS } from '../src/game/maps/run';
import { newRun, totalOf } from '../src/game/run';
import { rng } from '../src/game/rng';
import { beginDay, newSession, step, takeBoon, type Session } from '../src/game/session';
import { DT, RUN } from '../src/game/tuning';
import { aligned, mean, nightly, pct, share, spread, sum } from './figures';
import { GOOD, keepNight, THRIFT, type Good, type Watch } from './keepers';
import { runSeed } from './runs';

/** Oil a run usually has as it wakes on each leg's first morning: the middle of what `solve run` reports. */
const PURSE = [RUN.startOil, 105, 135, 150] as const;
/** What the usual run holds by its last coast, in the order taken: one for each keeper of clockwork and of the hand, and none. */
const SETS: Readonly<Record<string, readonly GiftId[]>> = {
  none: [],
  clockwork: ['pair', 'bells', 'counter', 'bearings', 'free'],
  hand: ['free', 'glass', 'lash', 'counter', 'luck'],
};

interface Trial {
  readonly kept: boolean;
  readonly nights: readonly Watch[];
  readonly commission: number;
  /** Ships that came home, and what they paid. */
  readonly home: number;
  readonly pay: number;
}

function give(s: Session, gift: GiftId | undefined): void {
  s.boons = gift ? [gift] : [];
  if (gift) takeBoon(s, gift);
}

function stay(leg: number, side: number, seed: number, gifts: readonly GiftId[], keeper: Good, thrift: number): Trial {
  const { ways } = newRun(seed);
  const at = ways[leg]![side]!;
  // One is taken before setting out and one at the first dawn of each coast.
  const held = leg === 0 ? 0 : leg + 1;
  const s = newSession(runCoast(at, leg, PURSE[leg]!, at.nights.map(() => 0), {
    seed: ways[0]![0]!.seed, gifts: gifts.slice(0, held), crew: [], pledge: null,
  }), at.seed);
  const r = rng(seed);
  const nights: Watch[] = [];
  if (leg === 0) give(s, gifts[0]);
  for (;;) {
    nights.push(keepNight(s, keeper, r, { thrift, fields: keeper === 'grower' ? RUN.field.full : 0 }, () => step(s, DT)));
    if (s.phase !== 'dawn') break;
    give(s, s.nightIndex === 0 ? gifts[leg + 1] : undefined);
    beginDay(s);
  }
  const { kept, clean, lantern } = RUN.commission;
  const won = s.phase === 'won';
  return {
    kept: won, nights, home: sum(s.reports.map((x) => x.home)), pay: sum(s.reports.map((x) => x.earned)),
    commission: won ? totalOf({ kept, clean: clean * sum(s.reports.map((x) => x.home - x.scraped)), lanterns: lantern * s.lives }) : 0,
  };
}

const HEADS = ['coast, gifts', 'kept', 'lost', 'woke to', 'at dusk', 'lost a night', 'seconds', 'commission', 'ships home', 'they paid'];

function row(name: string, ts: readonly Trial[]): string[] {
  const by = (figure: (w: Watch) => number): number[][] => [0, 1, 2].map((n) => ts.flatMap((t) => (t.nights[n] ? [figure(t.nights[n])] : [])));
  const paid = ts.filter((t) => t.kept).map((t) => t.commission);
  return [
    name, pct(share(ts, (t) => t.kept)), mean(ts.map((t) => sum(t.nights.map((w) => w.lost)))).toFixed(2),
    nightly(by((w) => w.woke), 1), nightly(by((w) => w.dusk), 1), nightly(by((w) => w.lost), 2), nightly(by((w) => w.seconds), 0),
    paid.length > 0 ? spread(paid) : '-', mean(ts.map((t) => t.home)).toFixed(1), mean(ts.map((t) => t.pay)).toFixed(0),
  ];
}

export function tryCoast(coast: string, years: number, seedSet: number): void {
  const t = performance.now();
  const leg = RUN_LEGS.findIndex((cs) => cs.some((c) => c.chart.id === coast));
  if (leg < 0) throw new Error(`No run calls at ${coast}. Those that it may: ${RUN_LEGS.flat().map((c) => c.chart.id).join(', ')}`);
  const sides = RUN_LEGS[leg]!.map((c, side) => ({ side, name: c.chart.name, id: c.chart.id })).sort((a, b) => Number(b.id === coast) - Number(a.id === coast));
  const rows = sides.flatMap(({ side, name }) => {
    const sets = Object.entries(SETS).map(([set, gifts]) => ({
      set, trials: Array.from({ length: years }, (_, i) => stay(leg, side, runSeed(seedSet, i), gifts, GOOD[i % GOOD.length]!, THRIFT[i % THRIFT.length]!)),
    }));
    return [...sets.map(({ set, trials }) => row(`${name}, ${set}`, trials)), row(`${name}, all`, sets.flatMap((x) => x.trials))];
  });
  console.log([`coast ${leg + 1} of a run, ${years} years of set ${seedSet}, arriving with ${PURSE[leg]} oil; the good keepers take turns`, ...aligned([HEADS, ...rows])].join('\n'));
  console.log(`${((performance.now() - t) / 1000).toFixed(0)} s`);
}
