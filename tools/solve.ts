// The shipping gate: bots play each coast start to finish through the real session.
//   npx vite-node tools/solve.ts <mapId> [runs] [seedSet]
//   npx vite-node tools/solve.ts run [runs] [seedSet] [keeper] [road]   whole runs of The Long Watch, see runs.ts
//   npx vite-node tools/solve.ts gifts [runs] [seedSet] [keeper] [gift]   what each gift of a run is worth
//   npx vite-node tools/solve.ts stops [runs] [seedSet] [keeper] [answer]   what each answer at a stop is worth
//   npx vite-node tools/solve.ts coast-of-run <mapId> <leg> [years] [seedSet] [flip]   one coast of a run by itself, see lab.ts
// Seed sets are other years at sea: a number tuned on one set has to hold on the next.
import type { Building, MapDef } from '../src/game/types';
import { DT } from '../src/game/tuning';
import { hash, rng } from '../src/game/rng';
import { CAMPAIGN, LONG_WATCH, mapById } from '../src/game/maps';
import { beginDay, lightLamps, newSession, step, takeBoon } from '../src/game/session';
import type { BoonId } from '../src/game/endless';
import { Hand, plant, work, type Bot } from './bots';
import { tryCoast } from './lab';
import { solveRuns, weighGifts, weighStops } from './runs';

export interface Outcome {
  readonly won: boolean;
  readonly nights: number;
  readonly lives: number;
  readonly lost: number;
  readonly days: readonly { readonly oil: number; readonly dusk: number; readonly woke: number; readonly trouble: number; readonly ships: number; readonly lost: number; readonly held: number }[];
  readonly built: string;
}

const GIFTS: readonly BoonId[] = ['patron', 'crews', 'wicks', 'casks', 'lantern', 'arms'];

/** Long enough to tell a watch that ends from one that never does. */
const NIGHTS = 30;

export function play(map: MapDef, bot: Bot, seed: number, opts: { thrift?: number; fields?: number } = {}): Outcome {
  const s = newSession(map, seed);
  const r = rng(seed ^ hash(bot));
  const days: Outcome['days'][number][] = [];
  const handy = bot === 'hands' || bot === 'both';
  for (let n = 0; n < NIGHTS; n++) {
    const oil = s.oil;
    // What yesterday's coast would do tonight, before a finger is lifted.
    const woke = s.forecast.trouble;
    if (s.phase === 'day') {
      work(s, bot, r, opts.thrift ?? 0.006);
      if (bot !== 'careless' && bot !== 'nobody' && s.forecast.trouble < 1) plant(s, opts.fields ?? 0);
      lightLamps(s);
    }
    const day = { oil, dusk: s.oil, woke, trouble: s.forecast.trouble, ships: s.forecast.ships };
    const hand = handy ? new Hand(r) : null;
    while (s.phase === 'dusk' || s.phase === 'night') {
      hand?.act(s);
      step(s, DT);
    }
    const report = s.reports[s.reports.length - 1]!;
    days.push({ ...day, lost: report.lost, held: report.held });
    if (s.phase !== 'dawn') break;
    if (s.boons.length > 0) takeBoon(s, ([...s.boons] as BoonId[]).sort((a, b) => GIFTS.indexOf(a) - GIFTS.indexOf(b))[0]!);
    beginDay(s);
  }
  return {
    won: s.phase === 'won', nights: s.reports.length, lives: s.lives,
    lost: s.reports.reduce((sum, x) => sum + x.lost, 0), days, built: summary(s.buildings),
  };
}

const summary = (bs: readonly Building[]): string =>
  bs.map((b) => `${b.kind === 'lamp' && b.lens !== 'standard' ? b.lens : b.kind}@${b.cell.col},${b.cell.row}`).join(' ');

// ── Report ───────────────────────────────────────────────────────────────────
const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

export interface Verdict { readonly gate: string; readonly pass: boolean; readonly detail: string }

export function judge(map: MapDef, runs: number, log: (line: string) => void = () => {}, seedSet = 0): Verdict[] {
  const seeds = Array.from({ length: runs }, (_, i) => (hash(map.id) + (seedSet * 1000 + i) * 101) >>> 0);
  const first = newSession({ ...map, opensAtNight: false }).forecast;
  const fields = map.unlocks.includes('field');
  const show = (bot: Bot, o: Outcome): void => log(
    `  ${bot.padEnd(8)} ${o.won ? 'kept' : 'LOST'} n${o.nights} lives ${o.lives}  `
    + o.days.map((d) => `[${d.oil.toFixed(0)}>${d.dusk.toFixed(0)} t${d.woke.toFixed(1)}:${d.trouble.toFixed(1)}/${d.ships} -${d.lost}${d.held > 0 ? ` h${d.held.toFixed(0)}` : ''}]`).join(' ')
    + `  ${o.built}`);
  const run = (bot: Bot, n: number, vary: (i: number) => Parameters<typeof play>[3] = () => ({})): Outcome[] =>
    seeds.slice(0, n).map((seed, i) => {
      const o = play(map, bot, seed, vary(i));
      show(bot, o);
      return o;
    });
  const thrifts = [0.006, 0.003, 0.012];
  const vary = (i: number): NonNullable<Parameters<typeof play>[3]> => ({ thrift: thrifts[i % 3]!, fields: fields ? [0, 2, 4][i % 3]! : 0 });
  const builder = run('builder', runs, vary);
  const hands = run('hands', runs, () => ({ thrift: 0.01 }));
  const both = run('both', Math.ceil(runs / 2), vary);
  const careless = run('careless', runs);
  const nobody = run('nobody', Math.ceil(runs / 2));

  const wins = (os: readonly Outcome[]): number => os.filter((o) => o.won).length / os.length;
  const lost = (os: readonly Outcome[]): number => median(os.map((o) => o.lost));
  const nights = (os: readonly Outcome[]): string => `${os.map((o) => o.nights).sort((a, b) => a - b).join(' ')}`;
  if (map.endless) {
    return [
      { gate: 'a good keeper can reach fifteen nights', pass: median(both.map((o) => o.nights)) >= 15, detail: nights(both) },
      { gate: 'the builder lasts', pass: median(builder.map((o) => o.nights)) >= 8, detail: nights(builder) },
      { gate: 'the hand lasts', pass: median(hands.map((o) => o.nights)) >= 6, detail: nights(hands) },
      { gate: 'nobody lasts for ever', pass: [...builder, ...hands, ...both].some((o) => o.nights < NIGHTS), detail: nights([...builder, ...hands, ...both]) },
      { gate: 'care beats chance', pass: median(careless.map((o) => o.nights)) < Math.min(median(builder.map((o) => o.nights)), median(hands.map((o) => o.nights))), detail: `careless ${nights(careless)}, nobody ${nights(nobody)}` },
    ];
  }
  const index = CAMPAIGN.indexOf(map);
  const pct = (x: number): string => `${Math.round(x * 100)}%`;
  const perfect = builder.filter((o) => o.days.every((d) => d.trouble < 0.05)).length / builder.length;
  const last = median(builder.map((o) => o.days.at(-1)!.woke));
  const poor = Math.min(...[...builder, ...hands].flatMap((o) => o.days.slice(1).map((d) => d.oil)));
  return [
    { gate: 'builder finishes', pass: wins(builder) === 1, detail: `${pct(wins(builder))}, lives ${builder.map((o) => o.lives).join(' ')}` },
    { gate: 'hands finish', pass: wins(hands) === 1, detail: `${pct(wins(hands))}, lives ${hands.map((o) => o.lives).join(' ')}` },
    // The first coast opens at night, before anyone can build.
    { gate: 'a builder can lose nobody', pass: builder.some((o) => o.won && o.lost === (map.opensAtNight ? o.days[0]!.lost : 0)), detail: `losses ${builder.map((o) => o.lost).join(' ')}` },
    { gate: 'careless does worse', pass: lost(careless) > Math.max(lost(builder), lost(hands)), detail: `median losses ${lost(careless)} against ${lost(builder)} and ${lost(hands)}` },
    { gate: 'careless usually fails from coast 3', pass: index < 2 || wins(careless) < 0.5, detail: `finishes ${pct(wins(careless))}` },
    { gate: 'nobody fails', pass: index === 0 || wins(nobody) === 0, detail: `finishes ${pct(wins(nobody))}` },
    { gate: 'night one is not free', pass: index === 0 || first.trouble >= 1, detail: `trouble ${first.trouble.toFixed(1)} of ${first.ships}` },
    { gate: 'a perfect chart every night is out of reach', pass: index === 0 || perfect <= 0.34, detail: `${pct(perfect)} of builders had one` },
    { gate: 'the last night asks something new', pass: last >= 1, detail: `median builder wakes to ${last.toFixed(1)} in trouble` },
    { gate: 'always something to buy', pass: poor >= 20, detail: `poorest morning ${poor.toFixed(0)} oil` },
  ];
}

function main(): void {
  const id = process.argv[2];
  const seedSet = Number(process.argv[4] ?? 0);
  const show = (name: string, solve: () => readonly Verdict[]): void => {
    const t = performance.now();
    console.log(name);
    const verdicts = solve();
    for (const v of verdicts) console.log(`${v.pass ? ' ok ' : 'FAIL'} ${v.gate}: ${v.detail}`);
    console.log(`${((performance.now() - t) / 1000).toFixed(0)} s`);
    if (verdicts.some((v) => !v.pass)) process.exitCode = 1;
  };
  if (id === 'gifts') return weighGifts(Number(process.argv[3] ?? 12), seedSet, process.argv[5], process.argv[6]);
  if (id === 'stops') return weighStops(Number(process.argv[3] ?? 12), seedSet, process.argv[5], process.argv[6]);
  if (id === 'coast-of-run') return tryCoast(process.argv[3] ?? '', Number(process.argv[4]) - 1, Number(process.argv[5] ?? 4), Number(process.argv[6] ?? 0), process.argv[7]);
  if (id === 'run') return show('The Long Watch', () => solveRuns(Number(process.argv[3] ?? 12), seedSet, process.argv[5], process.argv[6]));
  for (const map of id ? [mapById(id)] : [...CAMPAIGN, LONG_WATCH]) {
    if (!map) throw new Error(`No coast called ${id}`);
    show(map.name, () => judge(map, Number(process.argv[3] ?? 6), console.log, seedSet));
  }
}

if (!process.env['VITEST']) main();
