// The bots' day and night: how each style of keeper builds, plants and holds a lamp.
// solve.ts plays them on one coast, runs.ts up a whole run.
import type { BuildKind, Cell, Ship, Vec2 } from '../src/game/types';
import { COLS, FLAT, FOUNDER, LENS, OMEGA, SHIP, STOP, TAU } from '../src/game/tuning';
import { basePrice } from '../src/game/build';
import { pickLamp, shipInHand, turnLamp, type Night } from '../src/game/night';
import type { Rules } from '../src/game/rules';
import { sail } from '../src/game/ships';
import { moveFlat, type Pull } from '../src/game/flat';
import { signalsNow, tell } from '../src/game/signals';
import { canUse, hold, lash, loose, nightUpkeep, place, quoteAt, release, type Session } from '../src/game/session';
import { forfeit } from '../src/game/stops';
import type { World } from '../src/game/world';
import { bestTie, build, keepCompany, outOfReach, sites, type Style, type Tie } from './planner';

export type Bot = 'builder' | 'hands' | 'both' | 'careless' | 'nobody';

// ── By day ───────────────────────────────────────────────────────────────────
const ALL: readonly BuildKind[] = ['lamp', 'mirror', 'buoy'];
/** What a keeper who otherwise builds only lamps takes up for the sake of a gift. */
const besides = ({ chain, afterglow, wakes, greatLight }: Rules): BuildKind[] =>
  [...(chain || afterglow > 0 || greatLight ? ['mirror' as const] : []), ...(wakes > 0 || greatLight ? ['buoy' as const] : [])];
const style = (bot: Bot, s: Session, thrift: number): Style => {
  const tries = s.map.endless ? 600 : 1100;
  const ships = s.def.ships.reduce((n, c) => n + c.count, 0);
  // On a run something is put by for tomorrow, when the tide will have moved.
  if (bot === 'builder') return { kinds: ALL, maxLamps: 10, reserve: s.map.run ? 6 + ships : 0, thrift, clockwork: 1, tries };
  if (bot === 'both') return { kinds: ALL, maxLamps: 10, reserve: 6 + ships, thrift, clockwork: 0.8, tries };
  // Where the work of a hand burns next to nothing, more of it may be left to the night.
  const light = s.rules.freeHold > 0 || s.rules.lash;
  return { kinds: ['lamp', ...besides(s.rules)], maxLamps: s.map.steadyLamps, reserve: light ? 4 + ships / 2 : 4 + ships, thrift, clockwork: light ? 0.15 : 0.3, tries };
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
    const kinds = (['lamp', 'lamp', 'mirror', 'buoy', 'field'] as const).filter((k) => canUse(s, k) && s.oil >= basePrice(s.buildings, k, s.rules));
    if (kinds.length === 0) return;
    const kind = kinds[Math.floor(r() * kinds.length)]!;
    const pool = kind === 'field'
      ? [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) })) : near[kind];
    const cell = pool[Math.floor(r() * pool.length)];
    if (cell && quoteAt(s, kind, cell).cost + nightUpkeep(s) + LENS.standard.upkeep <= s.oil) place(s, kind, cell, r() * TAU);
  }
}

/** A day's building. `thrift` is how much trouble one oil is worth; `all` spends what is usually kept back; `crops` is what fields would bring. */
export function work(s: Session, bot: Bot, r: () => number, thrift: number, all = false, crops: readonly number[] = []): void {
  if (bot === 'nobody') return;
  if (bot === 'careless') return scatter(s, r);
  const plan = { ...style(bot, s, thrift), crops, ...(all ? { reserve: 0 } : {}) };
  build(s, plan, r);
  // Few lamps is a wish: a keeper adds one rather than leave ships where no hand can reach.
  if (outOfReach(s)) build(s, { ...plan, maxLamps: plan.maxLamps + 1 }, r);
  keepCompany(s, plan);
}

// ── By night ─────────────────────────────────────────────────────────────────
/** When this ship touches rock if the clockwork, and the rope, are left to themselves; and where. `led`: with flat water drawn somewhere first, for some seconds. */
export function strike(w: World, n: Night, ship: Ship, horizon: number, led: { readonly to: Vec2; readonly time: number } | null = null): { due: number; at: Vec2 } | null {
  const c: Ship = { ...ship, lamps: [...ship.lamps], since: [...ship.since] };
  const { chain, afterglow, wakes } = n.rules;
  // Nobody reckons with a mirror's one flash in time to act on it, unless a gift has made more of it.
  const mirrors = chain || afterglow > 0 || wakes > 0;
  const lights = n.emitters.filter((e) => (e.kind === 'lamp' ? e.on && !e.held : mirrors)).map((e) => ({ ...e }));
  const bells = n.bells.map((b) => ({ ...b }));
  const tied = { t: n.t, hold: null, lashed: n.lashed, minding: n.minding && { ...n.minding }, rules: n.rules };
  const dt = 0.1;
  let flat = n.flat;
  // What it goes after is where she is now, and a little ahead: near enough for a keeper.
  const prey = n.lure && n.ships.find((x) => x.id === n.lure!.ship && x.state === 'sailing');
  const pulled = (t: number): Pull | null => (led && t < led.time ? { ...led.to, v: FLAT.follow }
    : prey && t < n.lure!.left ? { x: prey === ship ? c.x : prey.x + Math.cos(prey.heading) * SHIP[prey.kind].speed * t, y: prey === ship ? c.y : prey.y, v: FLAT.after } : null);
  for (let t = 0; t < horizon; t += dt) {
    for (const e of lights) {
      const minds = tied.minding?.emitter === e.id && tied.minding.left > t;
      // It follows its own ship. Wherever that is for the others, it is near where it was.
      if (minds && tied.minding!.ship === ship.id) tied.minding!.target = { x: c.x, y: c.y };
      if (e.id === n.lashed?.emitter || minds) turnLamp(tied, e, 0, dt);
      else if (e.kind === 'lamp') e.bearing += e.spin * OMEGA * dt;
    }
    if (flat && n.berth) flat = moveFlat(w, flat, n.berth, pulled(t), dt);
    tell(signalsNow(w, lights, bells, dt, n.rules, undefined, n.t + t + dt, flat), c);
    sail(w, n.sea, c, dt);
    if (c.state === 'aground') return { due: t, at: { x: c.x, y: c.y } };
    if (c.state !== 'sailing') return null;
  }
  return null;
}

/** Seconds by which the Great Ship goes before any other: she is worth three of them. */
const HERS = 3;
const REACTION = 0.5;
const LOOK = 0.25;
const SLIP = 0.15;
/** Seconds ahead that a keeper sees what flat water will do. */
const AHEAD = 13;
/** How far off a light is held to draw it aside: further than it will come. */
const DRAWN = 200;
/** Seconds it takes to lay hold of a lamp and make it fast. */
const KNOT = 0.4;
/** With less free time than this left on a lamp, a short touch is over. */
const SPENT = 0.3;
/** Oil below which the builder no longer touches a lamp for a ship under way, where it is a short touch that burns. */
const SAVED = 6;
/** Oil and lanterns a keeper wants in hand before letting a ship strike for the pay. */
const WAGER = { oil: 12, lanterns: 3 };

/** Has the man on the quay still something to pay, or to take, for a ship that touches bottom tonight? */
export function staked({ map, nightIndex, reports }: Session): boolean {
  const pledge = map.run?.pledge;
  if (!pledge || nightIndex >= STOP.nights) return false;
  const { takes, most } = STOP.advance;
  return pledge === 'back' ? !forfeit(reports) : reports.reduce((n, r) => n + r.scraped + r.lost, 0) * takes < most;
}

/** One pointer: sees trouble a few seconds out, reacts late, sometimes picks the wrong ship. */
export class Hand {
  private next = 0;
  private want: { at: number; ship: number | null }[] = [];
  private on: number | null = null;
  /** The lamp that does more good tied than turning tonight; and the ship aground that one is tied on now. */
  private post: Tie | null | undefined;
  private saving: number | null = null;
  /** When the hand last closed on a lamp. */
  private grip = 0;
  /** Where flat water is being led, and until when; and when to look again whether it should be. */
  private leading: { readonly to: Vec2; readonly until: number } | null = null;
  private look = 0;
  /** `rescues`: leaves sailing ships to the clockwork, and only takes a lamp to one already aground. */
  constructor(private readonly r: () => number, private readonly rescues = false) {}

  act(s: Session): void {
    const n = s.night;
    if (!n || s.phase !== 'night') return;
    if (!n.hold) this.grip = n.t;
    if (n.rules.lash) this.untie(s, n);
    if (n.t >= this.next) {
      this.next = n.t + LOOK;
      this.want.push({ at: n.t + REACTION, ship: this.choose(s, n) });
    }
    while (this.want.length > 0 && this.want[0]!.at <= n.t) {
      const { ship } = this.want.shift()!;
      if (ship !== this.on) this.letGo(s, n);
      this.on = ship;
    }
    if (this.lead(s, n)) return;
    const ship = n.ships.find((x) => x.id === this.on && (x.state === 'sailing' || x.state === 'aground'));
    // Made fast on her already: the hand is free for another.
    if (!ship || (ship.id === this.saving && ship.state === 'aground')) return n.rules.lash ? this.stand(s, n) : release(s);
    if (this.stays(n, ship)) {
      this.on = null;
      this.want = [];
      return release(s);
    }
    if (this.touched(n, ship)) {
      this.on = null;
      return release(s);
    }
    const p: Vec2 = { x: ship.x, y: ship.y };
    if (n.hold || pickLamp(s.world, n, p)?.clear) hold(s, p);
    if (n.rules.lash && ship.state === 'aground' && this.gripped(n) && lash(s)) this.saving = ship.id;
  }

  /** Draw flat water aside for a ship that would come off it lost and strike. Is the hand busy with that? */
  private lead(s: Session, n: Night): boolean {
    if (!n.flat || this.rescues || this.on !== null) {
      this.leading = null;
      return false;
    }
    if (this.leading) {
      if (n.t >= this.leading.until) this.leading = null;
      else hold(s, this.leading.to);
      return this.leading !== null;
    }
    if (n.t < this.look) return false;
    this.look = n.t + REACTION;
    const risks = n.ships.filter((x) => x.state === 'sailing' && strike(s.world, n, x, AHEAD));
    if (risks.length === 0) return false;
    for (const time of [1.5, 3, 4.5]) for (let k = 0; k < 8; k++) {
      const to = { x: n.flat.x + Math.cos((k * TAU) / 8) * DRAWN, y: n.flat.y + Math.sin((k * TAU) / 8) * DRAWN };
      if (!pickLamp(s.world, n, to)?.clear || risks.some((x) => strike(s.world, n, x, AHEAD, { to, time }))) continue;
      // The lamp has to swing there first.
      this.leading = { to, until: n.t + time + 0.6 };
      return true;
    }
    return false;
  }

  /** Will the lamp in hand stay on this ship by itself, with no other in more need of the one that does? */
  private stays(n: Night, ship: Ship): boolean {
    const e = n.emitters.find((x) => x.held);
    if (n.rules.linger === 0 || !e || shipInHand(n)?.id !== ship.id || Math.hypot(e.x - ship.x, e.y - ship.y) > e.reach) return false;
    const other = n.ships.find((x) => x.id === n.minding?.ship);
    return !other || other.id === ship.id || other.state !== 'aground';
  }

  /** Has this ship had all the light that costs nothing? */
  private touched(n: Night, ship: Ship): boolean {
    if (n.rules.freeHold === 0 || ship.state === 'aground' || !n.hold) return false;
    const free = n.emitters.find((e) => e.held)?.free ?? 0;
    return free < SPENT && (ship.lit || this.rescues);
  }

  private gripped(n: Night): boolean {
    return n.hold !== null && n.t - this.grip >= KNOT;
  }

  private letGo(s: Session, n: Night): void {
    release(s);
    this.grip = n.t;
  }

  /** Let the rope go once the ship it was for is off the rocks, or past saving. */
  private untie(s: Session, n: Night): void {
    if (this.saving === null || n.ships.some((x) => x.id === this.saving && x.state === 'aground')) return;
    this.saving = null;
    loose(s);
  }

  /** With nothing nearer to do, see that the lamp that is best tied is tied. */
  private stand(s: Session, n: Night): void {
    if (this.post === undefined) this.post = bestTie(s);
    const { post } = this;
    const e = n.emitters.find((x) => x.id === post?.lamp);
    if (!post || !e || this.saving !== null || n.lashed?.emitter === e.id) return release(s);
    if (n.hold && n.hold.emitter !== e.id) this.letGo(s, n);
    hold(s, { x: e.x + Math.cos(post.facing) * e.reach, y: e.y + Math.sin(post.facing) * e.reach }, e.id);
    if (this.gripped(n)) lash(s);
  }

  private choose(s: Session, n: Night): number | null {
    const { world: w } = s;
    const { freeHold, linger } = n.rules;
    const free = freeHold > 0 || linger > 0 || n.emitters.some((e) => e.fed);
    const risks: { id: number; due: number; at: Vec2 | null; wager: boolean }[] = [];
    for (const ship of n.ships) {
      if (ship.state !== 'sailing' && ship.state !== 'aground') continue;
      if (this.rescues && !free && ship.state === 'sailing') continue;
      // No light reaches her on flat water: that is for `lead` to see to, or for later. One aground there is safe.
      if (ship.flat) continue;
      if (ship.id === this.saving && ship.state === 'aground') continue;
      const need = SHIP[ship.kind].refloat - ship.refloatT;
      if (ship.state === 'aground' && n.minding?.ship === ship.id && n.minding.left > need) continue;
      const hit = ship.state === 'aground' ? null : strike(w, n, ship, free ? 6 : 5);
      const due = ship.state === 'aground'
        ? FOUNDER - ship.groundT - need - 2
        : hit?.due ?? Infinity;
      if (due > 9) continue;
      const lamp = pickLamp(w, n, ship);
      if (!lamp?.clear) continue;
      // The builder touches a lamp for a ship under way only while that costs nothing, or next to it.
      const cheap = lamp.emitter.fed || lamp.emitter.free >= SPENT || (linger > 0 && n.oil >= SAVED);
      if (this.rescues && ship.state === 'sailing' && !cheap && ship.id !== this.on) continue;
      risks.push({ id: ship.id, due: due - (ship.id === this.on ? 0.6 : 0) - (ship.kind === 'liner' ? HERS : 0), at: hit?.at ?? null, wager: hit !== null && ship.id !== this.on && SHIP[ship.kind].pay > 0 && ship.kind !== 'liner' });
    }
    risks.sort((a, b) => a.due - b.due);
    if (this.wagers(s, n, risks)) return null;
    if (risks.length > 1 && this.r() < SLIP) return risks[1]!.id;
    return risks[0]?.id ?? null;
  }

  /** Where a ship pulled off the rocks pays double: leave one to strike, if she is alone in it and a lamp can surely reach her. */
  private wagers(s: Session, n: Night, risks: readonly { at: Vec2 | null; wager: boolean }[]): boolean {
    if (n.rules.scraped <= 1 || staked(s) || risks.length !== 1 || n.oil < WAGER.oil || s.lives < WAGER.lanterns) return false;
    const { at, wager } = risks[0]!;
    return wager && at !== null && pickLamp(s.world, n, at)?.clear === true;
  }
}
