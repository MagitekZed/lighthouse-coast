// One night: lamps turning, ships sailing, and the keeper's one pair of hands.
import type { Bell, Building, Emitter, NightDef, Ship, ShipKind, SimEvent, Vec2 } from './types';
import { GALE_CURRENT, OMEGA, SHIP, SLEW, TAU } from './tuning';
import { angleDiff, lineOfSight } from './geometry';
import { clockBearing, makeEmitters } from './light';
import { makeShip, stepShip, type Sea } from './ships';
import type { World } from './world';
import { rng } from './rng';
import { RULES, type Rules } from './rules';
import { bellsOf, signalsNow, tell } from './signals';

export interface Arrival {
  readonly t: number;
  readonly lane: number;
  readonly kind: ShipKind;
}

export interface Night {
  readonly def: NightDef;
  readonly sea: Sea;
  readonly emitters: Emitter[];
  readonly bells: readonly Bell[];
  readonly arrivals: readonly Arrival[];
  /** How many of `arrivals` have entered. */
  entered: number;
  ships: Ship[];
  t: number;
  /** Oil in hand; only spent while holding a lamp. */
  oil: number;
  readonly rules: Rules;
  hold: { readonly emitter: number; target: Vec2 } | null;
  /** The lamp tied in place, and the point it was left on. */
  lashed: { readonly emitter: number; readonly target: Vec2 } | null;
  held: number;
  home: number;
  scraped: number;
  lost: number;
  earned: number;
  wrecks: Vec2[];
  events: SimEvent[];
  nextShip: number;
  /** Ship and emitter pairs in contact, so each lamp that finds a ship sounds its own note. */
  readonly contact: Set<number>;
}

export function seaOf(def: NightDef, rules: Rules = RULES): Sea {
  const v = def.currentSpeed * (def.weather === 'gale' ? GALE_CURRENT : 1);
  return { currentX: Math.cos(def.currentDir) * v, currentY: Math.sin(def.currentDir) * v, fixTime: rules.fixTime, crossFix: rules.crossFix };
}

/**
 * Arrivals spread over the night in shuffled order. The jitter spans the whole gap, so
 * they fall evenly round the lamps' turn: the forecast assumes exactly that.
 */
export function schedule(def: NightDef, seed: number): Arrival[] {
  const r = rng(seed);
  const all: { lane: number; kind: ShipKind }[] = [];
  for (const c of def.ships) for (let i = 0; i < c.count; i++) all.push({ lane: c.lane, kind: c.kind });
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  const gap = Math.max(5.2, 9.4 - all.length * 0.28);
  return all.map((a, i) => ({ ...a, t: 1.5 + (i + r()) * gap }));
}

export function makeNight(
  buildings: readonly Building[],
  def: NightDef,
  opts: { seed: number; oil: number; rules?: Rules },
): Night {
  const rules = opts.rules ?? RULES;
  return {
    def,
    sea: seaOf(def, rules),
    emitters: makeEmitters(buildings, def, rules),
    bells: bellsOf(buildings),
    arrivals: schedule(def, opts.seed),
    entered: 0, ships: [], t: 0, oil: opts.oil, rules, hold: null, lashed: null, held: 0,
    home: 0, scraped: 0, lost: 0, earned: 0, wrecks: [], events: [], nextShip: 1, contact: new Set(),
  };
}

/** A night as it stands, as plain JSON. What the day already settles is left out. */
export type SavedNight = Omit<Night, 'def' | 'sea' | 'rules' | 'contact'> & { readonly contact: readonly number[] };

export function saveNight(n: Night): SavedNight {
  const { def: _def, sea: _sea, rules: _rules, contact, ...rest } = n;
  return structuredClone({ ...rest, contact: [...contact] });
}

/** Take a night up again at the very step it was saved. */
export function resumeNight(saved: SavedNight, def: NightDef, rules: Rules): Night {
  const { contact, ...rest } = structuredClone(saved);
  return { ...rest, def, sea: seaOf(def, rules), rules, contact: new Set(contact) };
}

/** Shortest signed turn from `bearing` that puts any one of the emitter's beams on `want`. */
function nearestTurn(e: Emitter, want: number, bearing: number): number {
  const step = TAU / e.beams;
  const d = angleDiff(want, bearing);
  return d - Math.round(d / step) * step;
}
const turnTo = (e: Emitter, p: Vec2): number => nearestTurn(e, Math.atan2(p.y - e.y, p.x - e.x), e.bearing);

export interface Reach {
  readonly emitter: Emitter;
  /** False when the lamp is out of range of the point or the view is blocked. */
  readonly clear: boolean;
}

/**
 * The lamp that would answer a press at `p`: in reach, then quickest to swing round. One that is tied
 * in place is left to its work while any other can answer.
 */
export function pickLamp(w: World, { emitters, lashed }: Pick<Night, 'emitters' | 'lashed'>, p: Vec2): Reach | null {
  let best: Reach | null = null;
  let bestScore = Infinity;
  for (const e of emitters) {
    if (e.kind !== 'lamp' || !e.on) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const clear = d <= e.grasp && lineOfSight(e.x, e.y, p.x, p.y, w.occluders);
    const score = (clear ? 0 : 1e6 + d) + (e.id === lashed?.emitter ? 1e5 : 0) + Math.abs(turnTo(e, p)) + d * 0.0004;
    if (score < bestScore) {
      bestScore = score;
      best = { emitter: e, clear };
    }
  }
  return best;
}

/** Press or drag on the water. The chosen lamp keeps answering until release. */
export function holdLight(w: World, n: Night, { x, y }: Vec2, force?: number): void {
  if (!Number.isFinite(x + y)) return;
  // A copy: a lamp tied on a ship must not go on following it.
  const target = { x, y };
  if (n.hold) {
    n.hold.target = target;
    return;
  }
  const id = force ?? pickLamp(w, n, target)?.emitter.id;
  const e = n.emitters.find((l) => l.id === id && l.kind === 'lamp' && l.on);
  if (!e || (n.oil <= 0 && e.free <= 0)) return;
  e.held = true;
  e.range = e.grasp;
  if (n.lashed?.emitter === e.id) n.lashed = null;
  n.hold = { emitter: e.id, target };
  n.events.push({ type: 'hold', emitter: e.id });
}

export function releaseLight(n: Night): void {
  if (!n.hold) return;
  const id = n.hold.emitter;
  const e = n.emitters.find((x) => x.id === id);
  if (e) {
    e.held = false;
    e.range = e.reach;
  }
  n.hold = null;
  n.events.push({ type: 'release', emitter: id });
}

/** Let go of the lamp in hand, but tie it where it was being pointed. Any other that was tied is let loose. */
export function lashLight(n: Night): boolean {
  if (!n.rules.lash || !n.hold) return false;
  const { emitter, target } = n.hold;
  releaseLight(n);
  n.lashed = { emitter, target };
  n.events.push({ type: 'lash', emitter });
  return true;
}
/** Give the tied lamp back to the clockwork. */
export function looseLight(n: Night): void {
  n.lashed = null;
}

/** Turn a lamp for one step: to where the hand or the rope points it, or on with the clockwork. */
export function turnLamp(n: Pick<Night, 't' | 'hold' | 'lashed' | 'rules'>, e: Emitter, facing: number, dt: number): void {
  const most = SLEW * dt;
  const swing = (by: number): number => Math.max(-most, Math.min(most, by));
  const target = e.held ? n.hold?.target : n.lashed?.emitter === e.id ? n.lashed.target : undefined;
  e.prevBearing = e.bearing;
  if (target) {
    e.bearing += swing(turnTo(e, target));
    return;
  }
  // Clockwork. After a hold the lamp hurries until it is back in its place in
  // the bar, so taking a lamp never spoils the timing that was built by day.
  const step = e.spin * OMEGA * dt;
  const lag = nearestTurn(e, clockBearing(facing, n.t, e.spin), e.bearing + step);
  e.bearing += step + swing(lag);
  if (Math.abs(lag) <= most) e.free = n.rules.freeHold;
}

export const nightOver = (n: Night): boolean => n.entered >= n.arrivals.length && n.ships.length === 0;

export function stepNight(w: World, n: Night, buildings: readonly Building[], dt: number): void {
  n.t += dt;

  while (n.entered < n.arrivals.length && n.arrivals[n.entered]!.t <= n.t) {
    const a = n.arrivals[n.entered++]!;
    const ship = makeShip(w, n.nextShip++, a.kind, a.lane);
    n.ships.push(ship);
    n.events.push({ type: 'spawn', ship: ship.id, x: ship.x, y: ship.y });
  }

  if (n.hold) {
    const e = n.emitters.find((x) => x.held);
    const free = Math.min(e?.free ?? 0, dt);
    if (e) e.free -= free;
    n.oil = Math.max(0, n.oil - n.rules.handOil * (dt - free));
    n.held += dt;
    if (n.oil === 0 && !(e && e.free > 0)) {
      releaseLight(n);
      n.events.push({ type: 'dry' });
    }
  }

  for (const e of n.emitters) {
    if (e.kind === 'lamp') turnLamp(n, e, buildings.find((b) => b.id === e.id)?.facing ?? 0, dt);
  }
  const asleep = n.bells.filter((b) => b.awake === 0);
  const now = signalsNow(w, n.emitters, n.bells, dt, n.rules);
  for (const b of asleep) if (b.awake > 0) n.events.push({ type: 'woken', x: b.x, y: b.y });

  for (const ship of n.ships) {
    if (ship.state === 'home' || ship.state === 'foundered') {
      ship.goneFor += dt;
      ship.px = ship.x;
      ship.py = ship.y;
      ship.pHeading = ship.heading;
      continue;
    }
    const wasLost = ship.lostFor > 0;
    const wasCrossed = ship.crossed;
    const by: number[] = [];
    tell(now, ship, by);
    n.emitters.forEach((e, i) => {
      const pair = ship.id * 1024 + i;
      if (!by.includes(i)) {
        n.contact.delete(pair);
        return;
      }
      if (n.contact.has(pair)) return;
      n.contact.add(pair);
      n.events.push({ type: 'flash', emitter: e.id, ship: ship.id, x: ship.x, y: ship.y });
    });

    if (ship.crossed && !wasCrossed && ship.state === 'sailing') n.events.push({ type: 'crossed', ship: ship.id, x: ship.x, y: ship.y });

    const before = ship.state;
    stepShip(w, n.sea, ship, dt);
    const at = { ship: ship.id, x: ship.x, y: ship.y };

    if (!wasLost && ship.lostFor > 0) n.events.push({ type: 'lost', ...at });
    if (before === ship.state) continue;
    if (ship.state === 'aground') {
      n.events.push({ type: 'aground', ...at });
    } else if (ship.state === 'sailing') {
      n.events.push({ type: 'refloat', ...at });
    } else if (ship.state === 'home') {
      const clean = Math.ceil(SHIP[ship.kind].pay * n.rules.pay) + n.rules.bonus;
      const pay = ship.scraped ? Math.ceil(clean * n.rules.scraped) : clean;
      n.home++;
      if (ship.scraped) n.scraped++;
      n.earned += pay;
      n.events.push({ type: 'home', ...at, pay });
    } else {
      n.lost++;
      n.wrecks.push({ x: ship.x, y: ship.y });
      n.events.push({ type: 'foundered', ...at });
    }
  }
  n.ships = n.ships.filter((s) => s.goneFor < 1.8);
}
