// The bots' day and night: how each style of keeper builds, plants and holds a lamp.
// solve.ts plays them on one coast, runs.ts up a whole run.
import type { BuildKind, Cell, Ship, Vec2 } from '../src/game/types';
import { COLS, FOUNDER, LENS, OMEGA, SHIP, TAU } from '../src/game/tuning';
import { pickLamp, type Night } from '../src/game/night';
import { sail } from '../src/game/ships';
import { signalsNow, tell } from '../src/game/signals';
import { canUse, hold, nightUpkeep, place, quoteAt, reachedByLamp, release, type Session } from '../src/game/session';
import type { World } from '../src/game/world';
import { build, sites, type Style } from './planner';

export type Bot = 'builder' | 'hands' | 'both' | 'careless' | 'nobody';

// ── By day ───────────────────────────────────────────────────────────────────
const ALL: readonly BuildKind[] = ['lamp', 'mirror', 'buoy'];
const style = (bot: Bot, s: Session, thrift: number): Style => {
  const tries = s.map.endless ? 600 : 1100;
  const ships = s.def.ships.reduce((n, c) => n + c.count, 0);
  // On a run something is put by for tomorrow, when the tide will have moved.
  if (bot === 'builder') return { kinds: ALL, maxLamps: 10, reserve: s.map.run ? 6 + ships : 0, thrift, clockwork: 1, tries };
  if (bot === 'both') return { kinds: ALL, maxLamps: 10, reserve: 6 + ships, thrift, clockwork: 0.8, tries };
  return { kinds: ['lamp'], maxLamps: s.map.steadyLamps, reserve: 4 + ships, thrift, clockwork: 0.3, tries };
};

/** Bring the fields up to `count`: beside what is planted where that pays, nearest the harbour first. */
export function plant(s: Session, count: number): void {
  while (s.buildings.filter((b) => b.kind === 'field').length < count) {
    const fields = s.buildings.filter((b) => b.kind === 'field').map((b) => b.cell);
    const options = [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) }))
      .map((cell) => ({ cell, q: quoteAt(s, 'field', cell) })).filter((o) => !o.q.refusal && o.q.cost + nightUpkeep(s) <= s.oil);
    const worth = (o: { cell: Cell; q: { cost: number } }): number =>
      o.q.cost - 3 * s.rules.field.neighbour * fields.filter((f) => Math.abs(f.col - o.cell.col) + Math.abs(f.row - o.cell.row) === 1).length;
    options.sort((a, b) => worth(a) - worth(b));
    if (!options[0] || !place(s, 'field', options[0].cell)) return;
  }
}

/** Anything legal, near the ships, pointing anywhere. */
function scatter(s: Session, r: () => number): void {
  const near = { lamp: sites(s, 'lamp', 320), mirror: sites(s, 'mirror', 320), buoy: sites(s, 'buoy', 160) };
  for (let n = 0; n < 12 && r() < 0.85; n++) {
    const kinds = (['lamp', 'lamp', 'mirror', 'buoy', 'field'] as const).filter((k) => canUse(s, k) && s.oil >= s.rules.cost[k]);
    if (kinds.length === 0) return;
    const kind = kinds[Math.floor(r() * kinds.length)]!;
    const pool = kind === 'field'
      ? [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) })) : near[kind];
    const cell = pool[Math.floor(r() * pool.length)];
    if (cell && quoteAt(s, kind, cell).cost + nightUpkeep(s) + LENS.standard.upkeep <= s.oil) place(s, kind, cell, r() * TAU);
  }
}

/** A day's building. `thrift` is how much trouble one oil is worth; `all` spends what is usually kept back. */
export function work(s: Session, bot: Bot, r: () => number, thrift: number, all = false): void {
  if (bot === 'nobody') return;
  if (bot === 'careless') return scatter(s, r);
  const plan = { ...style(bot, s, thrift), ...(all ? { reserve: 0 } : {}) };
  build(s, plan, r);
  // Few lamps is a wish: a keeper adds one rather than leave ships where no hand can reach.
  if (s.forecast.lanes.some((l) => l.marks.some((m) => !reachedByLamp(s, m.x, m.y)))) {
    build(s, { ...plan, maxLamps: plan.maxLamps + 1 }, r);
  }
}

// ── By night ─────────────────────────────────────────────────────────────────
/** Seconds until this ship touches rock if the clockwork is left to itself. */
function timeToRock(w: World, n: Night, ship: Ship, horizon: number): number {
  const c: Ship = { ...ship };
  const lamps = n.emitters.filter((e) => e.kind === 'lamp' && e.on && !e.held).map((e) => ({ ...e }));
  const dt = 0.1;
  for (let t = 0; t < horizon; t += dt) {
    for (const e of lamps) e.bearing += OMEGA * dt;
    tell(signalsNow(w, lamps, n.buoys, dt), c);
    sail(w, n.sea, c, dt);
    if (c.state === 'aground') return t;
    if (c.state !== 'sailing') return Infinity;
  }
  return Infinity;
}

const REACTION = 0.5;
const LOOK = 0.25;
const SLIP = 0.15;

/** One pointer: sees trouble a few seconds out, reacts late, sometimes picks the wrong ship. */
export class Hand {
  private next = 0;
  private want: { at: number; ship: number | null }[] = [];
  private on: number | null = null;
  /** `rescues`: leaves sailing ships to the clockwork, and only takes a lamp to one already aground. */
  constructor(private readonly r: () => number, private readonly rescues = false) {}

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
      if (this.rescues && ship.state === 'sailing') continue;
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
