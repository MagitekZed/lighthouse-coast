// Night, before anyone draws it: where each ship is between steps, the wake behind it, the
// water it still knows, and what the keeper's hand is reaching for.
import type { ScreenPoint, View } from '../app/view';
import { lineOfSight } from '../game/geometry';
import { inFlat } from '../game/flat';
import type { Night } from '../game/night';
import { FLAT, FOUNDER, LOST_SPEED, RECOVER, SHIP, TAU } from '../game/tuning';
import type { Ship, ShipKind, SimEvent, Vec2 } from '../game/types';
import { onChart } from '../game/ships';
import { laneAt, type World } from '../game/world';
import { rayLength } from './beams';
import { sample, type Field } from './field';

export type HullLengths = Readonly<Record<ShipKind, number>>;

// ── Wakes ────────────────────────────────────────────────────────────────────
interface Trail { points: number[]; times: number[] }
export const WAKE_LIFE = 6.5;

/** The water a ship has crossed, oldest first, as flat x,y pairs. */
export interface Wake { readonly points: readonly number[]; age(i: number): number }

export class Wakes {
  private trails = new Map<number, Trail>();
  private night: Night | null = null;

  update(night: Night | null): void {
    if (night !== this.night) {
      this.trails.clear();
      this.night = night;
    }
    if (!night) return;
    for (const ship of night.ships) {
      let t = this.trails.get(ship.id);
      if (!t) this.trails.set(ship.id, (t = { points: [], times: [] }));
      const n = t.points.length;
      const moved = n === 0 || Math.hypot(ship.x - t.points[n - 2]!, ship.y - t.points[n - 1]!) > 4;
      if (moved && ship.state === 'sailing') {
        t.points.push(ship.x, ship.y);
        t.times.push(night.t);
      }
      while (t.times.length > 0 && night.t - t.times[0]! > WAKE_LIFE) {
        t.times.shift();
        t.points.splice(0, 2);
      }
    }
    if (this.trails.size > night.ships.length) {
      const live = new Set(night.ships.map((x) => x.id));
      for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
    }
  }

  behind({ ship, x, y, heading }: Afloat, length: number, now: number): Wake | null {
    const t = this.trails.get(ship.id);
    if (!t || t.times.length < 3) return null;
    // The wake starts at the stern, not under the hull.
    const stern = length * 0.46;
    let kept = t.times.length;
    while (kept > 0 && Math.hypot(t.points[kept * 2 - 2]! - x, t.points[kept * 2 - 1]! - y) < stern + 3) kept--;
    if (kept < 2) return null;
    const points = t.points.slice(0, kept * 2);
    if (ship.state === 'sailing') points.push(x - Math.cos(heading) * stern, y - Math.sin(heading) * stern);
    return { points, age: (i) => (i < kept ? now - t.times[i]! : 0) };
  }
}

// ── Ships ────────────────────────────────────────────────────────────────────
/** A ship where it is this frame, between two steps of the simulation. */
export interface Afloat { readonly ship: Ship; readonly x: number; readonly y: number; readonly heading: number }

export const afloat = (n: Night, alpha: number): Afloat[] => n.ships.map((ship) => ({
  ship,
  x: ship.px + (ship.x - ship.px) * alpha,
  y: ship.py + (ship.y - ship.py) * alpha,
  heading: ship.pHeading + (ship.heading - ship.pHeading) * alpha,
}));

/** Exactly the water this ship can still cover knowing its course: stepShip, run ahead. */
export function courseLine(w: World, { ship, x, y }: Afloat): number[] {
  const lane = w.lanes[ship.lane]!;
  const out = [x, y];
  const start = Math.hypot(ship.offX, ship.offY);
  let off = start;
  let s = ship.s;
  let returning = ship.returning;
  for (let left = ship.fix; left > 0 && s < lane.length; left -= 0.1) {
    const dt = Math.min(0.1, left);
    off = Math.max(0, off - RECOVER * (returning ? 1.6 : 1) * dt);
    if (off < 4) returning = false;
    s = Math.min(lane.length, s + SHIP[ship.kind].speed * (returning ? 0.4 : 1) * dt);
    const p = laneAt(lane, s);
    const k = start > 0 ? off / start : 0;
    out.push(p.x + ship.offX * k, p.y + ship.offY * k);
  }
  return out;
}

/** Where the current is taking a lost ship, for as far as anyone cares to look. */
export function driftLine(w: World, n: Night, { ship, x, y }: Afloat): number[] {
  const speed = SHIP[ship.kind].speed * LOST_SPEED;
  const p = [x, y];
  let adrift = 0;
  let at: Vec2 = { x, y };
  for (let t = 0.5; t <= 3.5; t += 0.5) {
    // There is no tide on flat water, so there it does not take her.
    if (!inFlat(n.flat, at)) adrift += 0.5;
    const q = laneAt(w.lanes[ship.lane]!, ship.s + speed * t);
    const to = { x: q.x + ship.offX + n.sea.currentX * adrift, y: q.y + ship.offY + n.sea.currentY * adrift };
    at = n.sea.edged ? onChart(to) : to;
    p.push(at.x, at.y);
  }
  return p;
}

/** The same path starting `by` further on: clear of the bow, say. */
export function trimStart(p: readonly number[], by: number): number[] {
  let left = by;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2]! - p[i]!;
    const dy = p[i + 3]! - p[i + 1]!;
    const l = Math.hypot(dx, dy);
    if (l > left) return [p[i]! + (dx * left) / l, p[i + 1]! + (dy * left) / l, ...p.slice(i + 2)];
    left -= l;
  }
  return [];
}

/** How a hull on the rocks is doing, each 0..1: time it has left, and how near it is to floating. */
export const plight = (ship: Ship): { left: number; saved: number } => ({
  left: Math.max(0, 1 - ship.groundT / FOUNDER),
  saved: Math.min(1, ship.refloatT / SHIP[ship.kind].refloat),
});

/** Boats on their way to a ship that flat water keeps aground: where each is and how it points, and how much of the time they need is left, 0..1. */
export interface Rescue { readonly boats: readonly { readonly x: number; readonly y: number; readonly heading: number }[]; readonly left: number }
/** They row in from the harbour's side, or as near to it as there is water, over the last `far` of the way, and are `near` her when the time is up. */
export function boatsFor(w: World, land: Field['land'], { ship, x, y }: Afloat, near: number, far: number): Rescue | null {
  if (ship.state !== 'aground' || !ship.flat) return null;
  const left = Math.max(0, 1 - (ship.keptFor ?? 0) / FLAT.boats);
  const to = Math.atan2(w.harbour.y - y, w.harbour.x - x);
  const at = (a: number, d: number): Vec2 => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  /** How far out along this bearing there is water without a break. */
  const wet = (a: number): number => {
    let d = near;
    while (d < near + far && sample(land, at(a, d + 6).x, at(a, d + 6).y) > 12) d += 6;
    return d - near;
  };
  // One either side of the way in, and that way turned from the harbour only as far as it has to be.
  const turns = Array.from({ length: 24 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (TAU / 24));
  const room = (a: number): number => Math.min(wet(a - 0.32), wet(a + 0.32));
  let best = to;
  let most = -1;
  for (const t of turns) {
    const r = room(to + t);
    if (r > most + 1) [best, most] = [to + t, r];
    if (most >= far) break;
  }
  return { left, boats: [-0.32, 0.32].map((side) => ({ ...at(best + side, near + most * left), heading: best + side + Math.PI })) };
}

// ── The keeper's hand ────────────────────────────────────────────────────────
export interface HandPose {
  readonly x: number;
  readonly y: number;
  readonly holding: boolean;
  /** The lamp that answers, if any does. */
  readonly lamp: {
    readonly x: number;
    readonly y: number;
    readonly cos: number;
    readonly sin: number;
    /** Nothing stands between it and the pointer. */
    readonly clear: boolean;
    /** How far its light gets. */
    readonly far: number;
    readonly line: readonly number[];
  } | null;
}

export function handPose(w: World, n: Night, view: Readonly<View>): HandPose | null {
  const holding = n.hold;
  const reach = view.reach;
  const e = holding ? n.emitters.find((x) => x.id === holding.emitter) : reach?.emitter;
  const p = holding ? holding.target : view.pointer;
  if (!p) return null;
  if (!e) return { x: p.x, y: p.y, holding: holding !== null, lamp: null };
  const angle = Math.atan2(p.y - e.y, p.x - e.x);
  const want = Math.hypot(p.x - e.x, p.y - e.y);
  const clear = holding
    ? want <= e.grasp && lineOfSight(e.x, e.y, p.x, p.y, w.occluders)
    : reach?.clear === true;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const far = clear ? want : Math.min(want, rayLength(e.x, e.y, angle, e.grasp, w.occluders));
  const end = Math.max(14, far - (clear ? 13 : 0));
  return {
    x: p.x, y: p.y, holding: holding !== null,
    lamp: { x: e.x, y: e.y, cos, sin, clear, far, line: [e.x + cos * 14, e.y + sin * 14, e.x + cos * end, e.y + sin * end] },
  };
}

// ── Things that just happened ────────────────────────────────────────────────
/** What the Great Ship does is told by marks of its own. */
export type EffectKind = SimEvent['type'] | 'greatHome' | 'greatLost';
export const isGreat = (type: EffectKind): type is 'greatHome' | 'greatLost' => type === 'greatHome' || type === 'greatLost';
const GREAT: Readonly<Partial<Record<SimEvent['type'], EffectKind>>> = { home: 'greatHome', foundered: 'greatLost' };
export interface Effect {
  type: EffectKind;
  x: number;
  y: number;
  age: number;
  text: string;
  id: number;
  /** Cross bearings: which way each of the two lamps lies. */
  toward: readonly number[];
  /** Reduced motion was asked for when it happened. */
  still: boolean;
}
export type EffectLives = Readonly<Partial<Record<EffectKind, number>>>;
export type EffectWords = Readonly<Partial<Record<EffectKind, string>>>;
let count = 0;

/** Which way the last two lamps to light a ship lie from it. */
export function bearingsFrom(n: Night | null, id: number): number[] {
  const ship = n?.ships.find((s) => s.id === id);
  if (!n || !ship) return [];
  return n.emitters.filter((e) => ship.lamps.includes(e.id)).map((e) => Math.atan2(e.y - ship.y, e.x - ship.x));
}

/** Panels along the top hide this much of any page, in css pixels. */
const TOP = 60;
/**
 * The height on the page for words about something at `y` on the chart: over a mark that reaches `reach` world units from
 * it, or under it where they would leave the chart. `size` is how high a line of them is, in css pixels.
 */
export function besideMark(at: ScreenPoint, y: number, reach: number, text: string, size: number): number {
  const half = (text.split('\n').length * size * 1.15) / 2;
  const off = reach * at.scale + half + 4;
  return at.y - off - half < Math.max(TOP, at.y - y * at.scale) ? at.y + off : at.y - off;
}

export class Effects {
  live: Effect[] = [];
  still = false;

  /** How long each kind lasts, and what it says if it says anything. */
  constructor(readonly life: EffectLives, private readonly words: EffectWords) {}

  add(events: readonly SimEvent[], night: Night | null): void {
    for (const e of events) {
      const great = GREAT[e.type];
      const ship = 'ship' in e ? night?.ships.find((s) => s.id === e.ship) : undefined;
      // On flat water that is no cause for alarm: the boats that come for her say what has happened.
      if (e.type === 'aground' && ship?.flat) continue;
      const type = great && ship?.kind === 'liner' ? great : e.type;
      if (this.life[type] === undefined) continue;
      // What happens to a lamp happens at its lantern.
      const at = 'x' in e ? e : 'emitter' in e ? night?.emitters.find((l) => l.id === e.emitter) : null;
      if (!at) continue;
      this.live.push({
        type, x: at.x, y: at.y, age: 0, id: count++, still: this.still,
        text: [this.words[type], e.type === 'home' && e.pay > 0 ? `+${e.pay}` : ''].filter(Boolean).join('\n'),
        toward: e.type === 'crossed' ? bearingsFrom(night, e.ship) : [],
      });
    }
  }

  /** 0 when it happens, 1 when it is over. */
  progress(e: Effect): number {
    return e.age / this.life[e.type]!;
  }

  run(dt: number): void {
    for (const e of this.live) e.age += dt;
    this.live = this.live.filter((e) => e.age < this.life[e.type]!);
  }
}
