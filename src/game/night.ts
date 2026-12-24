// One night: lamps turning, ships sailing, and the keeper's one pair of hands.
import type { Building, Emitter, NightDef, Ship, ShipKind, SimEvent, Vec2 } from './types';
import {
  BUOY_RADIUS, FIX_TIME, GALE_CURRENT, HAND_OIL, OMEGA, SHIP, SLEW, TAU,
} from './tuning';
import { angleDiff, lineOfSight } from './geometry';
import { clockBearing, litBy, makeEmitters, packBeams, updateMirrors } from './light';
import { makeShip, stepShip, type Sea } from './ships';
import type { World } from './world';
import { rng } from './rng';

export interface Arrival {
  readonly t: number;
  readonly lane: number;
  readonly kind: ShipKind;
}

export interface Night {
  readonly def: NightDef;
  readonly sea: Sea;
  readonly emitters: Emitter[];
  readonly buoys: readonly Vec2[];
  readonly arrivals: readonly Arrival[];
  /** How many of `arrivals` have entered. */
  entered: number;
  ships: Ship[];
  t: number;
  /** Oil in hand; only spent while holding a lamp. */
  oil: number;
  readonly handOil: number;
  readonly pay: number;
  hold: { readonly emitter: number; target: Vec2 } | null;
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

export function seaOf(def: NightDef, fixTime = FIX_TIME): Sea {
  const v = def.currentSpeed * (def.weather === 'gale' ? GALE_CURRENT : 1);
  return { currentX: Math.cos(def.currentDir) * v, currentY: Math.sin(def.currentDir) * v, fixTime };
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
  opts: { seed: number; oil: number; fixTime?: number; handOil?: number; pay?: number },
): Night {
  return {
    def,
    sea: seaOf(def, opts.fixTime),
    emitters: makeEmitters(buildings, def),
    buoys: buildings.filter((b) => b.kind === 'buoy').map((b) => ({ x: b.x, y: b.y })),
    arrivals: schedule(def, opts.seed),
    entered: 0, ships: [], t: 0, oil: opts.oil, handOil: opts.handOil ?? HAND_OIL, pay: opts.pay ?? 1, hold: null, held: 0,
    home: 0, scraped: 0, lost: 0, earned: 0, wrecks: [], events: [], nextShip: 1, contact: new Set(),
  };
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

/** The lamp that would answer a press at `p`: in reach, then quickest to swing round. */
export function pickLamp(w: World, emitters: readonly Emitter[], p: Vec2): Reach | null {
  let best: Reach | null = null;
  let bestScore = Infinity;
  for (const e of emitters) {
    if (e.kind !== 'lamp' || !e.on) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const clear = d <= e.range && lineOfSight(e.x, e.y, p.x, p.y, w.occluders);
    const score = (clear ? 0 : 1e6 + d) + Math.abs(turnTo(e, p)) + d * 0.0004;
    if (score < bestScore) {
      bestScore = score;
      best = { emitter: e, clear };
    }
  }
  return best;
}

/** Press or drag on the water. The chosen lamp keeps answering until release. */
export function holdLight(w: World, n: Night, target: Vec2, force?: number): void {
  if (!Number.isFinite(target.x + target.y)) return;
  if (n.hold) {
    n.hold.target = target;
    return;
  }
  if (n.oil <= 0) return;
  const id = force ?? pickLamp(w, n.emitters, target)?.emitter.id;
  const e = n.emitters.find((x) => x.id === id && x.kind === 'lamp' && x.on);
  if (!e) return;
  e.held = true;
  n.hold = { emitter: e.id, target };
  n.events.push({ type: 'hold', emitter: e.id });
}

export function releaseLight(n: Night): void {
  if (!n.hold) return;
  const id = n.hold.emitter;
  const e = n.emitters.find((x) => x.id === id);
  if (e) e.held = false;
  n.hold = null;
  n.events.push({ type: 'release', emitter: id });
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
    n.oil = Math.max(0, n.oil - n.handOil * dt);
    n.held += dt;
    if (n.oil === 0) {
      releaseLight(n);
      n.events.push({ type: 'dry' });
    }
  }

  for (const e of n.emitters) {
    e.prevBearing = e.bearing;
    if (e.kind !== 'lamp') continue;
    if (n.hold && e.held) {
      const turn = turnTo(e, n.hold.target);
      e.bearing += Math.max(-SLEW * dt, Math.min(SLEW * dt, turn));
    } else {
      // Clockwork. After a hold the lamp hurries until it is back in its place in
      // the bar, so taking a lamp never spoils the timing that was built by day.
      const facing = buildings.find((b) => b.id === e.id)?.facing ?? 0;
      const lag = nearestTurn(e, clockBearing(facing, n.t), e.bearing + OMEGA * dt);
      e.bearing += OMEGA * dt + Math.max(-SLEW * dt, Math.min(SLEW * dt, lag));
    }
  }
  updateMirrors(n.emitters, w.occluders, dt);
  const beams = n.emitters.map((e) => packBeams([e], () => w.occluders));

  for (const ship of n.ships) {
    if (ship.state === 'home' || ship.state === 'foundered') {
      ship.goneFor += dt;
      ship.px = ship.x;
      ship.py = ship.y;
      ship.pHeading = ship.heading;
      continue;
    }
    const wasLost = ship.lostFor > 0;
    ship.lit = false;
    beams.forEach((beam, i) => {
      const pair = ship.id * 1024 + i;
      if (!litBy(beam, ship.x, ship.y)) {
        n.contact.delete(pair);
        return;
      }
      ship.lit = true;
      if (n.contact.has(pair)) return;
      n.contact.add(pair);
      n.events.push({ type: 'flash', emitter: n.emitters[i]!.id, ship: ship.id, x: ship.x, y: ship.y });
    });
    ship.heard = n.buoys.some((b) => Math.hypot(b.x - ship.x, b.y - ship.y) <= BUOY_RADIUS);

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
      const pay = Math.ceil(SHIP[ship.kind].pay * n.pay * (ship.scraped ? 0.5 : 1));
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
