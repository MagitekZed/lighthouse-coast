// The shipping gate: bots play each coast start to finish through the real session.
//   npx vite-node tools/solve.ts <mapId> [runs] [seedSet]
// Seed sets are other years at sea: a number tuned on one set has to hold on the next.
import type { BuildKind, Building, Cell, MapDef, Ship, Vec2 } from '../src/game/types';
import { BUOY_RADIUS, COLS, COST, DT, FOUNDER, LENS, OMEGA, SHIP, TAU } from '../src/game/tuning';
import { lights } from '../src/game/light';
import { pickLamp, type Night } from '../src/game/night';
import { stepShip } from '../src/game/ships';
import { hash, rng } from '../src/game/rng';
import { CAMPAIGN, LONG_WATCH, mapById } from '../src/game/maps';
import {
  beginDay, canUse, hold, lightLamps, newSession, nightUpkeep, place, quoteAt, reachedByLamp, release, step, takeBoon, type Session,
} from '../src/game/session';
import type { BoonId } from '../src/game/endless';
import type { World } from '../src/game/world';
import { build, sites, type Style } from './planner';

export type Bot = 'builder' | 'hands' | 'both' | 'careless' | 'nobody';
export interface Outcome {
  readonly won: boolean;
  readonly nights: number;
  readonly lives: number;
  readonly lost: number;
  readonly days: readonly { readonly oil: number; readonly dusk: number; readonly woke: number; readonly trouble: number; readonly ships: number; readonly lost: number; readonly held: number }[];
  readonly built: string;
}

// ── By day ───────────────────────────────────────────────────────────────────
const ALL: readonly BuildKind[] = ['lamp', 'mirror', 'buoy'];
const style = (bot: Bot, s: Session, thrift: number): Style => {
  const tries = s.map.endless ? 600 : 1100;
  const ships = s.def.ships.reduce((n, c) => n + c.count, 0);
  if (bot === 'builder') return { kinds: ALL, maxLamps: 10, reserve: 0, thrift, clockwork: 1, tries };
  if (bot === 'both') return { kinds: ALL, maxLamps: 10, reserve: 6 + ships, thrift, clockwork: 0.8, tries };
  return { kinds: ['lamp'], maxLamps: s.map.steadyLamps, reserve: 4 + ships, thrift, clockwork: 0.3, tries };
};

/** Bring the fields up to `count`: beside what is planted, nearest the harbour first. */
function plant(s: Session, count: number): void {
  while (s.buildings.filter((b) => b.kind === 'field').length < count) {
    const fields = s.buildings.filter((b) => b.kind === 'field').map((b) => b.cell);
    const options = [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) }))
      .map((cell) => ({ cell, q: quoteAt(s, 'field', cell) })).filter((o) => !o.q.refusal && o.q.cost + nightUpkeep(s) <= s.oil);
    const worth = (o: { cell: Cell; q: { cost: number } }): number =>
      o.q.cost - 3 * fields.filter((f) => Math.abs(f.col - o.cell.col) + Math.abs(f.row - o.cell.row) === 1).length;
    options.sort((a, b) => worth(a) - worth(b));
    if (!options[0] || !place(s, 'field', options[0].cell)) return;
  }
}

/** Anything legal, near the ships, pointing anywhere. */
function scatter(s: Session, r: () => number): void {
  const near = { lamp: sites(s, 'lamp', 320), mirror: sites(s, 'mirror', 320), buoy: sites(s, 'buoy', 160) };
  for (let n = 0; n < 12 && r() < 0.85; n++) {
    const kinds = (['lamp', 'lamp', 'mirror', 'buoy', 'field'] as const).filter((k) => canUse(s, k) && s.oil >= COST[k]);
    if (kinds.length === 0) return;
    const kind = kinds[Math.floor(r() * kinds.length)]!;
    const pool = kind === 'field'
      ? [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) })) : near[kind];
    const cell = pool[Math.floor(r() * pool.length)];
    if (cell && quoteAt(s, kind, cell).cost + nightUpkeep(s) + LENS.standard.upkeep <= s.oil) place(s, kind, cell, r() * TAU);
  }
}

// ── By night ─────────────────────────────────────────────────────────────────
/** Seconds until this ship touches rock if the clockwork is left to itself. */
export function timeToRock(w: World, n: Night, ship: Ship, horizon: number): number {
  const c: Ship = { ...ship };
  const lamps = n.emitters.filter((e) => e.on && !e.held).map((e) => ({ ...e }));
  const dt = 0.1;
  for (let t = 0; t < horizon; t += dt) {
    for (const e of lamps) if (e.kind === 'lamp') e.bearing += OMEGA * dt;
    c.lit = lamps.some((e) => e.kind === 'lamp' && lights(e, c.x, c.y, w.occluders));
    c.heard = n.buoys.some((b) => Math.hypot(b.x - c.x, b.y - c.y) <= BUOY_RADIUS);
    stepShip(w, n.sea, c, dt);
    if (c.state === 'aground') return t;
    if (c.state !== 'sailing') return Infinity;
  }
  return Infinity;
}

const REACTION = 0.5;
const LOOK = 0.25;
const SLIP = 0.15;

/** One pointer: sees trouble a few seconds out, reacts late, sometimes picks the wrong ship. */
class Hand {
  private next = 0;
  private want: { at: number; ship: number | null }[] = [];
  private on: number | null = null;
  constructor(private readonly r: () => number) {}

  act(s: Session): void {
    const n = s.night;
    if (!n || s.phase !== 'night') return;
    if (n.t >= this.next) {
      this.next = n.t + LOOK;
      this.want.push({ at: n.t + REACTION, ship: this.choose(s.world, n) });
    }
    while (this.want.length > 0 && this.want[0]!.at <= n.t) {
      const { ship } = this.want.shift()!;
      if (ship !== this.on) release(s);
      this.on = ship;
    }
    const ship = n.ships.find((x) => x.id === this.on && (x.state === 'sailing' || x.state === 'aground'));
    if (!ship) return release(s);
    const p: Vec2 = { x: ship.x, y: ship.y };
    if (n.hold || pickLamp(s.world, n.emitters, p)?.clear) hold(s, p);
  }

  private choose(w: World, n: Night): number | null {
    const risks: { id: number; due: number }[] = [];
    for (const ship of n.ships) {
      if (ship.state !== 'sailing' && ship.state !== 'aground') continue;
      const due = ship.state === 'aground'
        ? FOUNDER - ship.groundT - (SHIP[ship.kind].refloat - ship.refloatT) - 2
        : timeToRock(w, n, ship, 5);
      if (due > 9 || !pickLamp(w, n.emitters, ship)?.clear) continue;
      risks.push({ id: ship.id, due: due - (ship.id === this.on ? 0.6 : 0) });
    }
    risks.sort((a, b) => a.due - b.due);
    if (risks.length > 1 && this.r() < SLIP) return risks[1]!.id;
    return risks[0]?.id ?? null;
  }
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
      if (bot === 'careless') scatter(s, r);
      else if (bot !== 'nobody') {
        const plan = style(bot, s, opts.thrift ?? 0.006);
        build(s, plan, r);
        // Few lamps is a wish: a keeper adds one rather than leave ships where no hand can reach.
        if (s.forecast.lanes.some((l) => l.marks.some((m) => !reachedByLamp(s, m.x, m.y)))) {
          build(s, { ...plan, maxLamps: plan.maxLamps + 1 }, r);
        }
        if (s.forecast.trouble < 1) plant(s, opts.fields ?? 0);
      }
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
    if (s.boons.length > 0) takeBoon(s, [...s.boons].sort((a, b) => GIFTS.indexOf(a) - GIFTS.indexOf(b))[0]!);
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
  const runs = Number(process.argv[3] ?? 6);
  const seedSet = Number(process.argv[4] ?? 0);
  const maps = id ? [mapById(id)] : [...CAMPAIGN, LONG_WATCH];
  for (const map of maps) {
    if (!map) throw new Error(`No coast called ${id}`);
    const t = performance.now();
    console.log(map.name);
    const verdicts = judge(map, runs, console.log, seedSet);
    for (const v of verdicts) console.log(`${v.pass ? ' ok ' : 'FAIL'} ${v.gate}: ${v.detail}`);
    console.log(`${((performance.now() - t) / 1000).toFixed(0)} s`);
    if (verdicts.some((v) => !v.pass)) process.exitCode = 1;
  }
}

if (!process.env['VITEST']) main();
