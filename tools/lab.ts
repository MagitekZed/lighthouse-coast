// One coast of a run by itself, for tuning it quickly on a leg it may stand on, with oil and gifts such as
// a run would bring there.
//   npx vite-node tools/solve.ts coast-of-run <mapId> <leg> [years] [seedSet] [flip]
// Name `every` in place of a coast to set all those of the leg side by side. A flip is `plain`, `across`,
// `down` or `round`; with none, the years take them in turn. Each year is three stays, by three sets of gifts.
import type { GiftId } from '../src/game/gifts';
import { drawLeg, runCoast, RUN_LEGS, type RunCoast } from '../src/game/maps/run';
import { totalOf } from '../src/game/run';
import { FLIPS } from '../src/game/flip';
import type { Flip } from '../src/game/types';
import { rng } from '../src/game/rng';
import { beginDay, newSession, step, takeBoon, type Session } from '../src/game/session';
import { DT, RUN } from '../src/game/tuning';
import { aligned, mean, nightly, pct, share, spread, sum } from './figures';
import { GOOD, keepNight, THRIFT, type Good, type Watch } from './keepers';
import { runSeed } from './runs';

/** Oil a run usually has as it wakes on each leg's first morning: the middle of what `solve run` reports. */
const PURSE = [RUN.startOil, 105, 145, 160] as const;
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

function stay(coast: RunCoast, leg: number, flip: Flip, seed: number, gifts: readonly GiftId[], keeper: Good, thrift: number): Trial {
  const at = drawLeg(coast, leg, null, rng(seed), flip);
  // One is taken before setting out and one at the first dawn of each coast.
  const held = leg === 0 ? 0 : leg + 1;
  const s = newSession(runCoast(at, PURSE[leg]!, at.nights.map(() => 0), {
    seed, gifts: gifts.slice(0, held), crew: [], pledge: null,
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

/** Years on one coast of a leg: by each set of gifts, the good keepers and their thrifts taking turns. */
const stays = (coast: RunCoast, leg: number, years: readonly number[], seedSet: number, flip?: Flip): { set: string; trials: Trial[] }[] =>
  Object.entries(SETS).map(([set, gifts]) => ({
    // Four flips against three keepers: every pairing of them comes round.
    set, trials: years.map((i) => stay(coast, leg, flip ?? FLIPS[i % FLIPS.length]!, runSeed(seedSet, i), gifts, GOOD[i % GOOD.length]!, THRIFT[i % THRIFT.length]!)),
  }));

export function tryCoast(name: string, leg: number, years: number, seedSet: number, lie?: string): void {
  const t = performance.now();
  const here = RUN_LEGS[leg] ?? [];
  const coasts = here.filter((c) => name === 'every' || c.chart.id === name);
  if (here.length === 0) throw new Error(`Say which leg, 1 to ${RUN_LEGS.length}: coast-of-run <mapId> <leg> [years] [seedSet] [flip]`);
  if (coasts.length === 0) throw new Error(`No run calls at ${name} on leg ${leg + 1}. Those that may stand there: ${here.map((c) => c.chart.id).join(', ')}`);
  const flip = FLIPS.find((f) => f === lie);
  if (lie && !flip) throw new Error(`No chart lies ${lie}. It may lie ${FLIPS.join(', ')}`);
  const rows = coasts.flatMap((c) => {
    const sets = stays(c, leg, Array.from({ length: years }, (_, i) => i), seedSet, flip);
    return [...sets.map(({ set, trials }) => row(`${c.chart.name}, ${set}`, trials)), row(`${c.chart.name}, all`, sets.flatMap((x) => x.trials))];
  });
  console.log([`coast ${leg + 1} of a run, ${flip ?? 'every way up'}, ${years} years of set ${seedSet}, arriving with ${PURSE[leg]} oil; the good keepers take turns`, ...aligned([HEADS, ...rows])].join('\n'));
  console.log(`${((performance.now() - t) / 1000).toFixed(0)} s`);
}
