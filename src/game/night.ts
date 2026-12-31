// One night: lamps turning, ships sailing, and the keeper's one pair of hands.
import type { Bell, Building, Emitter, NightDef, Ship, ShipKind, SimEvent, Vec2 } from './types';
import { FLAT, GIFT, LAST, OMEGA, PERIOD, SLEW, TAU } from './tuning';
import { angleDiff, lineOfSight } from './geometry';
import { clockBearing, makeEmitters } from './light';
import { makeShip, stepShip, type Sea } from './ships';
import { liesAt, moveFlat, type Flat, type Pull } from './flat';
import type { World } from './world';
import { rng } from './rng';
import { payOf, RULES, type Rules } from './rules';
import { bellsOf, signalsNow, tell } from './signals';
import { entries, gapOf, hoursOf, seaOf, setHour, type Hour } from './hours';

export interface Arrival {
  readonly t: number;
  readonly lane: number;
  readonly kind: ShipKind;
}

/** What became of a derelict, or of the Great Ship. */
export type Fate = 'home' | 'scraped' | 'lost';

export interface Night {
  readonly def: NightDef;
  sea: Sea;
  /** What changes tonight, and when; null until the coast it is kept on is known: see `keepHours`. And which of them it is now. */
  hours: readonly Hour[] | null;
  hour: number;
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
  /** Flat water where it is now, and where it lies while no light calls it; null where there is none, and `berth` until the coast is known. */
  flat: Flat | null;
  berth: Flat | null;
  /** The ship that the hand last showed her course, and for how many seconds more flat water goes after her. */
  lure: { readonly ship: number; left: number } | null;
  hold: { readonly emitter: number; target: Vec2 } | null;
  /** The lamp tied in place, and the point it was left on. */
  lashed: { readonly emitter: number; readonly target: Vec2 } | null;
  /** The lamp that stays on a ship though nobody holds it: where she is, and for how many seconds more. */
  minding: { readonly emitter: number; readonly ship: number; target: Vec2; left: number } | null;
  held: number;
  home: number;
  scraped: number;
  lost: number;
  earned: number;
  /** Set once a derelict is in, or gone. */
  derelict?: Fate;
  /** The same of the Great Ship. */
  liner?: Fate;
  wrecks: Vec2[];
  events: SimEvent[];
  nextShip: number;
  /** Ship and emitter pairs in contact, so each lamp that finds a ship sounds its own note. */
  readonly contact: Set<number>;
}

/** Lanterns put out by the ships lost: one for each, but for the Great Ship. */
export const tollOf = ({ lost, liner }: Pick<Night, 'lost' | 'liner'>): number => lost + (liner === 'lost' ? LAST.ship.lanterns - 1 : 0);

/**
 * Arrivals spread over the night in shuffled order. The jitter spans the whole gap, so
 * they fall evenly round the lamps' turn: the forecast assumes exactly that. The Great Ship comes in the
 * middle of them, within one turn, so that by day her hour is known and by how the lamps then stand is not.
 */
export function schedule(def: NightDef, seed: number): Arrival[] {
  const r = rng(seed);
  const all: { lane: number; kind: ShipKind }[] = [];
  for (const c of def.ships) for (let i = 0; i < c.count && c.kind !== 'liner'; i++) all.push({ lane: c.lane, kind: c.kind });
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  const gap = gapOf(def);
  const { from, to } = entries(def);
  const out = all.map((a, i) => ({ ...a, t: from + (i + r()) * gap }));
  for (const c of def.ships) if (c.kind === 'liner') out.push({ lane: c.lane, kind: c.kind, t: (from + to) / 2 + (r() - 0.5) * PERIOD });
  return out.sort((a, b) => a.t - b.t);
}

export function makeNight(
  buildings: readonly Building[],
  def: NightDef,
  opts: { seed: number; oil: number; rules?: Rules },
): Night {
  const rules = opts.rules ?? RULES;
  return {
    def,
    sea: seaOf(def, rules), hours: null, hour: 0,
    emitters: makeEmitters(buildings, def, rules),
    bells: bellsOf(buildings),
    arrivals: schedule(def, opts.seed),
    entered: 0, ships: [], t: 0, oil: opts.oil, rules, flat: null, berth: null, lure: null, hold: null, lashed: null, minding: null, held: 0,
    home: 0, scraped: 0, lost: 0, earned: 0, wrecks: [], events: [], nextShip: 1, contact: new Set(),
  };
}

/** A night as it stands, as plain JSON. What the day already settles is left out. */
export type SavedNight = Omit<Night, 'def' | 'sea' | 'hours' | 'hour' | 'rules' | 'contact' | 'berth' | Flats> & Partial<Pick<Night, Flats>> & { readonly contact: readonly number[] };
/** Written only where there is flat water. */
type Flats = 'flat' | 'lure';

export function saveNight(n: Night): SavedNight {
  const { def: _def, sea: _sea, hours: _hours, hour: _hour, rules, contact, berth: _berth, flat, lure, ...rest } = n;
  return structuredClone({ ...rest, ...(rules.flat !== 'none' && { flat, lure }), contact: [...contact] });
}

/** Take a night up again at the very step it was saved. */
export function resumeNight(saved: SavedNight, def: NightDef, rules: Rules): Night {
  const { contact, ...rest } = structuredClone(saved);
  return { flat: null, lure: null, ...rest, berth: null, def, sea: seaOf(def, rules), hours: null, hour: 0, rules, contact: new Set(contact) };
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

/** Could this lamp light a point `far` off or nearer? */
const sees = (w: World, e: Emitter, p: Vec2, far: number): boolean =>
  Math.hypot(p.x - e.x, p.y - e.y) <= far && lineOfSight(e.x, e.y, p.x, p.y, w.occluders);

/** Is this lamp at some work of its own that a press at `p` would take it from? */
const busy = ({ lashed, minding }: Pick<Night, 'lashed' | 'minding'>, e: Emitter, p: Vec2): boolean =>
  e.id === lashed?.emitter || (e.id === minding?.emitter && Math.abs(turnTo(e, p)) > e.halfArc);
/** There is no oil to hold it with. */
const spent = (oil: number, e: Emitter): boolean => oil <= 0 && e.free <= 0 && !e.fed;

/**
 * The lamp that would answer a press at `p`: in reach, then quickest to swing round. One that is tied
 * in place, or still on a ship, is left to its work while any other can answer.
 */
export function pickLamp(w: World, n: Pick<Night, 'emitters' | 'lashed' | 'minding' | 'oil'>, p: Vec2): Reach | null {
  let best: Reach | null = null;
  let bestScore = Infinity;
  for (const e of n.emitters) {
    if (e.kind !== 'lamp' || !e.on) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const clear = sees(w, e, p, e.grasp);
    const score = (clear ? 0 : 1e6 + d) + (spent(n.oil, e) ? 2e5 : 0) + (busy(n, e, p) ? 1e5 : 0) - (e.fed ? GIFT.thrifty : 0) + Math.abs(turnTo(e, p)) + d * 0.0004;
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
  if (!e || spent(n.oil, e)) return;
  e.held = true;
  e.range = e.grasp;
  if (n.lashed?.emitter === e.id) n.lashed = null;
  if (n.minding?.emitter === e.id) n.minding = null;
  n.hold = { emitter: e.id, target };
  n.events.push({ type: 'hold', emitter: e.id });
}

/** The hand comes off the lamp, and nothing more. */
function letGo(n: Night): void {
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

/** Of the ships that the lamp in hand is lighting, the one nearest to where it is pointed. */
export function shipInHand({ hold, emitters, ships, contact }: Pick<Night, 'hold' | 'emitters' | 'ships' | 'contact'>): Ship | undefined {
  if (!hold) return undefined;
  const i = emitters.findIndex((e) => e.id === hold.emitter);
  const off = (s: Ship): number => Math.hypot(s.x - hold.target.x, s.y - hold.target.y);
  return ships.filter((s) => (s.state === 'sailing' || s.state === 'aground') && contact.has(pairOf(s, i))).sort((a, b) => off(a) - off(b))[0];
}

/** Let go of the lamp in hand. Where the rules have it so it stays for a while on the ship it was lighting. */
export function releaseLight(n: Night): void {
  const ship = n.rules.linger > 0 ? shipInHand(n) : undefined;
  const e = n.emitters.find((x) => x.id === n.hold?.emitter);
  if (e && ship) {
    // Whichever ship was looked after before gives way, but nothing stays on one that only the hand could reach.
    const stays = Math.hypot(ship.x - e.x, ship.y - e.y) <= e.reach;
    n.minding = stays ? { emitter: e.id, ship: ship.id, target: { x: ship.x, y: ship.y }, left: n.rules.linger } : null;
    if (stays) n.events.push({ type: 'mind', emitter: e.id, ship: ship.id });
  }
  letGo(n);
}

/** Keep the lamp that nobody holds on its ship, until its time is up or there is no ship for it to light. */
function mind(w: World, n: Night, dt: number): void {
  const m = n.minding;
  if (!m) return;
  m.left -= dt;
  const e = n.emitters.find((x) => x.id === m.emitter);
  const ship = n.ships.find((s) => s.id === m.ship && (s.state === 'sailing' || s.state === 'aground'));
  if (m.left <= 0 || !e || !ship || !sees(w, e, ship, e.reach)) n.minding = null;
  else m.target = { x: ship.x, y: ship.y };
}

/** Let go of the lamp in hand, but tie it where it was being pointed. Any other that was tied is let loose. */
export function lashLight(n: Night): boolean {
  if (!n.rules.lash || !n.hold) return false;
  const { emitter, target } = n.hold;
  letGo(n);
  n.lashed = { emitter, target };
  n.events.push({ type: 'lash', emitter });
  return true;
}
/** Give the tied lamp back to the clockwork. */
export function looseLight(n: Night): void {
  n.lashed = null;
}

/** Turn a lamp for one step: to where the hand, the rope or its ship has it point, or on with the clockwork. */
export function turnLamp(n: Pick<Night, 't' | 'hold' | 'lashed' | 'minding' | 'rules'>, e: Emitter, facing: number, dt: number): void {
  const most = SLEW * dt;
  const swing = (by: number): number => Math.max(-most, Math.min(most, by));
  const target = e.held ? n.hold?.target : [n.lashed, n.minding].find((x) => x?.emitter === e.id)?.target;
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

/** Work out the hours of a night just begun or taken up again, which of them it is, and where flat water has its place. That follows from the time and the lamps, so nothing of it is saved. */
export function knowHours(w: World, n: Night, buildings: readonly Building[]): void {
  n.hours = hoursOf(w, buildings, n.def, n.rules);
  n.hour = n.hours.filter((h) => h.from <= n.t).length - 1;
  n.sea = n.hours[n.hour]!.sea;
  n.berth = liesAt(w, buildings, n.rules.flat);
  n.flat ??= n.berth;
}
/** See that the night plays by the hour it is, and say what has changed. */
function keepHours(w: World, n: Night, buildings: readonly Building[]): void {
  if (!n.hours) knowHours(w, n, buildings);
  if (!n.hours) return;
  while (n.hours[n.hour + 1] && n.hours[n.hour + 1]!.from <= n.t) {
    const [was, now] = [n.hours[n.hour]!, n.hours[++n.hour]!];
    setHour(n.emitters, buildings, n.def, n.rules, now);
    n.sea = now.sea;
    if (was.sea.currentX * now.sea.currentX + was.sea.currentY * now.sea.currentY < 0) n.events.push({ type: 'turned' });
    for (const e of n.emitters) {
      const [before, after] = [was.failing.get(e.id), now.failing.get(e.id)];
      if (before === after) continue;
      n.events.push({ type: after ?? 'relit', emitter: e.id });
      if (after !== 'out') continue;
      if (n.hold?.emitter === e.id) letGo(n);
      if (n.lashed?.emitter === e.id) n.lashed = null;
      if (n.minding?.emitter === e.id) n.minding = null;
    }
  }
}

/** Where the light in hand falls on the water, or will once its beam has swung there. */
export function pullOf(w: World, n: Pick<Night, 'hold' | 'emitters'>): Vec2 | null {
  const e = n.hold && n.emitters.find((x) => x.id === n.hold!.emitter);
  if (!e) return null;
  const { x, y } = n.hold!.target;
  const k = Math.min(1, e.range / Math.hypot(x - e.x, y - e.y));
  const p = { x: e.x + (x - e.x) * k, y: e.y + (y - e.y) * k };
  return lineOfSight(e.x, e.y, p.x, p.y, w.occluders) ? p : null;
}
/** Is the beam in hand where it is being pointed? */
export function settled({ hold, emitters }: Pick<Night, 'hold' | 'emitters'>): boolean {
  const e = emitters.find((x) => x.id === hold?.emitter);
  return e !== undefined && Math.abs(turnTo(e, hold!.target)) <= 0.1;
}
/**
 * Where the hand calls flat water to, and how fast it comes. It starts as soon as a lamp is taken up; and once the light has
 * shown a ship her course it goes after her for a while, held or not.
 */
function calls(w: World, n: Night, dt: number): Pull | null {
  const p = pullOf(w, n);
  if (n.lure && (n.lure.left -= dt) <= 0) n.lure = null;
  // Whoever the beam only passes on its way there does not count.
  const shown = p && settled(n) ? shipInHand(n) : undefined;
  if (shown?.state === 'sailing') n.lure = { ship: shown.id, left: FLAT.lure };
  const after = n.lure && n.ships.find((s) => s.id === n.lure!.ship && s.state === 'sailing');
  if (after && (!p || after === shown)) return { x: after.x, y: after.y, v: FLAT.after };
  return p && { ...p, v: FLAT.follow };
}

/** A ship and one of the emitters, as they are written in `contact`. */
const pairOf = (ship: Ship, emitter: number): number => ship.id * 1024 + emitter;

export const nightOver = (n: Night): boolean => n.entered >= n.arrivals.length && n.ships.length === 0;

/** Aground with flat water all round her. It stays with her, whatever calls it, until the boats have been out. */
const isKept = (s: Ship): boolean => s.state === 'aground' && s.flat;

/** A ship is in: count her, and what she pays. */
function comeIn(n: Night, ship: Ship): void {
  const clean = payOf(ship.kind, n.rules);
  const pay = ship.scraped ? Math.ceil(clean * n.rules.scraped) : clean;
  n.home++;
  if (ship.scraped) n.scraped++;
  if (ship.kind === 'derelict' || ship.kind === 'liner') n[ship.kind] = ship.scraped ? 'scraped' : 'home';
  n.earned += pay;
  n.events.push({ type: 'home', ship: ship.id, x: ship.x, y: ship.y, pay });
}

export function stepNight(w: World, n: Night, buildings: readonly Building[], dt: number): void {
  n.t += dt;
  keepHours(w, n, buildings);

  while (n.entered < n.arrivals.length && n.arrivals[n.entered]!.t <= n.t) {
    const a = n.arrivals[n.entered++]!;
    const ship = makeShip(w, n.nextShip++, a.kind, a.lane);
    n.ships.push(ship);
    n.events.push({ type: 'spawn', ship: ship.id, x: ship.x, y: ship.y });
  }

  if (n.hold) {
    const e = n.emitters.find((x) => x.held);
    const free = e?.fed ? dt : Math.min(e?.free ?? 0, dt);
    if (e && !e.fed) e.free -= free;
    n.oil = Math.max(0, n.oil - n.rules.handOil * (dt - free));
    n.held += dt;
    if (n.oil === 0 && !(e && (e.fed || e.free > 0))) {
      releaseLight(n);
      n.events.push({ type: 'dry' });
    }
  }

  mind(w, n, dt);
  for (const e of n.emitters) {
    if (e.kind === 'lamp') turnLamp(n, e, buildings.find((b) => b.id === e.id)?.facing ?? 0, dt);
  }
  if (n.flat && n.berth) {
    const to = calls(w, n, dt);
    if (!n.ships.some(isKept)) n.flat = moveFlat(w, n.flat, n.berth, to, dt);
  }
  const asleep = n.bells.filter((b) => b.awake === 0);
  const now = signalsNow(w, n.emitters, n.bells, dt, n.rules, undefined, n.t, n.flat);
  if (now.horn) n.events.push({ type: 'horn' });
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
      const pair = pairOf(ship, i);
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
    // No light can bring her off, and nothing will break her up: the boats go out.
    if (isKept(ship) && (ship.keptFor ?? 0) >= FLAT.boats) ship.state = 'home';
    const at = { ship: ship.id, x: ship.x, y: ship.y };

    if (!wasLost && ship.lostFor > 0) n.events.push({ type: 'lost', ...at });
    if (before === ship.state) continue;
    if (ship.state === 'aground') {
      n.events.push({ type: 'aground', ...at });
    } else if (ship.state === 'sailing') {
      n.events.push({ type: 'refloat', ...at });
    } else if (ship.state === 'home') {
      comeIn(n, ship);
    } else {
      n.lost++;
      if (ship.kind === 'derelict' || ship.kind === 'liner') n[ship.kind] = 'lost';
      n.wrecks.push({ x: ship.x, y: ship.y });
      n.events.push({ type: 'foundered', ...at });
    }
  }
  n.ships = n.ships.filter((s) => s.goneFor < 1.8);
}
