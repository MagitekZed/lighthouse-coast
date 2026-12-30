// One coast of a run by itself, for tuning it quickly on a leg it may stand on, with oil and gifts such as
// a run would bring there.
//   npx vite-node tools/solve.ts coast-of-run <mapId> <leg> [years] [seedSet] [flip] [water] [twist or last night] [-j4]
// Name `every` in place of a coast to set all those of the leg side by side. A flip is `plain`, `across`,
// `down` or `round`; with none, the years take them in turn. A water is `fair`, `rough` or `uncharted`; with none, or
// `all`, each of those the leg may bring has a line, for the same years and the same keepers. One flip and one water
// may be named in any order, and so may a twist (`badOil`, `smoke`, `green`, `quarantine`) or, on the last leg, a last night
// (`storm`, `dark`, `ship`). `twists` tries each of them, and the coast without; on the last leg that is what happens anyway. Each year is three stays, by three sets of gifts.
import type { GiftId } from '../src/game/gifts';
import { asLast, drawLeg, runCoast, RUN_LEGS, type RunCoast } from '../src/game/maps/run';
import { LAST_IDS, TWIST_IDS, TWISTS } from '../src/game/twists';
import { advanceOf, keptPays, totalOf } from '../src/game/run';
import { FLIPS } from '../src/game/flip';
import type { Flip, LastId, TwistId, WaterId } from '../src/game/types';
import { rng } from '../src/game/rng';
import { beginDay, newSession, step, takeBoon, type Session } from '../src/game/session';
import { DT, RUN } from '../src/game/tuning';
import { aligned, mean, nightly, pct, share, spread, sum } from './figures';
import { GOOD, keepNight, THRIFT, type Good, type Watch } from './keepers';
import { runSeed, WATERS } from './runs';
import { bellLine, moorings } from './bells';
import { spread as shared, work } from './spread';

/** Oil a run usually has as it wakes on each leg's first morning: the middle of what `solve run` reports. */
const PURSE = [RUN.startOil, 110, 145, 165] as const;
/** What the usual run holds by its last coast, in the order taken: one for each keeper of clockwork and of the hand, and none. */
const SETS: Readonly<Record<string, readonly GiftId[]>> = {
  none: [],
  clockwork: ['pair', 'bells', 'counter', 'bearings', 'free'],
  hand: ['free', 'glass', 'lash', 'counter', 'luck'],
};

/** One stay to try. The coast goes by its place in RUN_LEGS. */
interface Try {
  readonly leg: number;
  readonly coast: number;
  readonly water: WaterId;
  /** What is odd about it: a twist, or on the last leg the last night. */
  readonly odd: TwistId | LastId | null;
  readonly flip: Flip;
  readonly seed: number;
  readonly set: string;
  readonly keeper: Good;
  readonly thrift: number;
}
interface Trial {
  readonly kept: boolean;
  readonly nights: readonly Watch[];
  readonly commission: number;
  /** Ships that came home, and what they paid. */
  readonly home: number;
  readonly pay: number;
  readonly bells: readonly (number | 'shore')[];
  readonly mirrors: number;
}

function give(s: Session, gift: GiftId | undefined): void {
  s.boons = gift ? [gift] : [];
  if (gift) takeBoon(s, gift);
}

const STAY = work('stay', ({ leg, coast, water, odd, flip, seed, set, keeper, thrift }: Try): Trial => {
  const gifts = SETS[set]!;
  const drawn = drawLeg(RUN_LEGS[leg]![coast]!, leg, water, rng(seed), flip);
  const at = !odd ? drawn : odd in TWISTS ? { ...drawn, twist: odd as TwistId } : asLast(drawn, odd as LastId);
  // One is taken before setting out and one at the first dawn of each coast.
  const held = leg === 0 ? 0 : leg + 1;
  const s = newSession(runCoast(at, PURSE[leg]! + advanceOf(at), at.nights.map(() => 0), {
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
  const { clean, lantern } = RUN.commission;
  const won = s.phase === 'won';
  return {
    kept: won, nights, home: sum(s.reports.map((x) => x.home)), pay: sum(s.reports.map((x) => x.earned)),
    bells: moorings(s.map, s.buildings), mirrors: s.buildings.filter((b) => b.kind === 'mirror').length,
    commission: won ? totalOf({ kept: keptPays(at), clean: clean * sum(s.reports.map((x) => x.home - x.scraped)), lanterns: lantern * s.lives }) : 0,
  };
});

const HEADS = ['kept', 'lost', 'woke to', 'at dusk', 'lost a night', 'seconds', 'commission', 'ships home', 'they paid', 'mirrors', 'bells'];

function row(name: string, ts: readonly Trial[]): string[] {
  const by = (figure: (w: Watch) => number): number[][] => [0, 1, 2].map((n) => ts.flatMap((t) => (t.nights[n] ? [figure(t.nights[n])] : [])));
  const paid = ts.filter((t) => t.kept).map((t) => t.commission);
  return [
    name, pct(share(ts, (t) => t.kept)), mean(ts.map((t) => sum(t.nights.map((w) => w.lost)))).toFixed(2),
    nightly(by((w) => w.woke), 1), nightly(by((w) => w.dusk), 1), nightly(by((w) => w.lost), 2), nightly(by((w) => w.seconds), 0),
    paid.length > 0 ? spread(paid) : '-', mean(ts.map((t) => t.home)).toFixed(1), mean(ts.map((t) => t.pay)).toFixed(0),
    mean(ts.map((t) => t.mirrors)).toFixed(1), mean(ts.map((t) => t.bells.length)).toFixed(1),
  ];
}

/** Years on one coast of a leg: by each set of gifts, the good keepers and their thrifts taking turns. */
const stays = (leg: number, coast: number, water: WaterId, odd: Try['odd'], years: number, seedSet: number, flip?: Flip): Try[] =>
  Array.from({ length: years }, (_, i) => Object.keys(SETS).map((set): Try => ({
    // Four flips against three keepers: every pairing of them comes round.
    leg, coast, water, odd, flip: flip ?? FLIPS[i % FLIPS.length]!, seed: runSeed(seedSet, i), set, keeper: GOOD[i % GOOD.length]!, thrift: THRIFT[i % THRIFT.length]!,
  }))).flat();

/** What kinds of water a leg may bring. The last is never fair. */
const watersOn = (leg: number): readonly WaterId[] => (leg === RUN_LEGS.length - 1 ? WATERS.filter((w) => w !== 'fair') : WATERS);

export async function tryCoast(name: string, leg: number, years: number, seedSet: number, how: readonly string[]): Promise<void> {
  const t = performance.now();
  const here = RUN_LEGS[leg] ?? [];
  const coasts = here.map((c: RunCoast, i) => ({ i, id: c.chart.id, name: c.chart.name })).filter((c) => name === 'every' || c.id === name);
  if (here.length === 0) throw new Error(`Say which leg, 1 to ${RUN_LEGS.length}: coast-of-run <mapId> <leg> [years] [seedSet] [flip] [water]`);
  if (coasts.length === 0) throw new Error(`No run calls at ${name} on leg ${leg + 1}. Those that may stand there: ${here.map((c) => c.chart.id).join(', ')}`);
  const flip = FLIPS.find((f) => how.includes(f));
  const water = WATERS.find((w) => how.includes(w));
  const oddities: readonly Try['odd'][] = leg === RUN_LEGS.length - 1 ? LAST_IDS : [null, ...TWIST_IDS];
  const one = oddities.find((x) => x !== null && how.includes(x));
  const strange = how.find((x) => !['all', 'twists', flip, water, one].includes(x));
  if (strange) throw new Error(`Neither a flip, a water nor what may be odd about this leg: ${strange}. One of each may be named: ${FLIPS.join(', ')}; ${WATERS.join(', ')}, all; ${oddities.filter(Boolean).join(', ')}, twists`);
  const odds = one ? [one] : leg === RUN_LEGS.length - 1 || how.includes('twists') ? oddities : [null];
  const waters = water ? [water] : watersOn(leg);
  const tries = coasts.flatMap((c) => waters.flatMap((w) => odds.flatMap((odd) => stays(leg, c.i, w, odd, years, seedSet, flip))));
  const done = (await shared(STAY, tries)).map((trial, i) => ({ ...tries[i]!, trial }));
  const line = (title: string, of: (x: Try) => boolean): string[] => row(title, done.filter(of).map((x) => x.trial));
  const rows = [
    ...coasts.flatMap((c) => waters.flatMap((w) => [
      line(`${c.name}, ${w}`, (x) => x.coast === c.i && x.water === w),
      // How each set of gifts did is only of use to whoever looks at one coast.
      ...(coasts.length === 1 ? Object.keys(SETS).map((set) => line(`  gifts: ${set}`, (x) => x.coast === c.i && x.water === w && x.set === set)) : []),
    ])),
    ...(coasts.length > 1 ? waters.map((w) => line(`every coast, ${w}`, (x) => x.water === w)) : []),
    ...(odds.length > 1 ? odds.map((odd) => line(odd ?? 'no twist', (x) => x.odd === odd)) : []),
    ...(odds.length > 1 ? GOOD.flatMap((k) => odds.map((odd) => line(`  ${k}: ${odd ?? 'no twist'}`, (x) => x.odd === odd && x.keeper === k))) : []),
  ];
  console.log([
    `coast ${leg + 1} of a run, ${flip ?? 'every way up'}, ${years} years of set ${seedSet}, ${years * Object.keys(SETS).length} stays a line, arriving with ${PURSE[leg]} oil; the good keepers take turns`,
    ...aligned([['coast, water', ...HEADS], ...rows]),
    // Of the keepers who build; one who trusts to the hand lays few. Banks are named by where they lie before the chart is turned.
    ...coasts.map((c) => `${c.name}: ${bellLine(here[c.i]!.chart, done.filter((x) => x.coast === c.i && x.keeper !== 'hands').map((x) => x.trial.bells))}`), `${((performance.now() - t) / 1000).toFixed(0)} s`,
  ].join('\n'));
}
