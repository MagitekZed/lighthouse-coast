// Night: ships, what they know, what the sea is doing to them, and the keeper's hand.
import type { View } from '../app/view';
import { lineOfSight } from '../game/geometry';
import type { Night } from '../game/night';
import type { Session } from '../game/session';
import { FOUNDER, LOST_SPEED, RECOVER, SHIP, TAU } from '../game/tuning';
import type { Ship, SimEvent } from '../game/types';
import { laneAt, type World } from '../game/world';
import { rayLength } from './beams';
import { chevrons, laneSlice } from './day';
import { INK, type Ink } from './palette';
import type { Pen } from './Pen';
import { boil, HULL_LENGTH, vessel, wreck } from './symbols';

/** Lanes are a row of small cuts by night: enough to follow, never enough to compete. */
export function drawLanes(pen: Pen, s: Readonly<Session>, alpha: number): void {
  if (alpha < 0.05) return;
  pen.alpha(alpha);
  s.world.lanes.forEach((lane, i) => {
    if (lane.opens > s.nightIndex) return;
    const used = s.def.ships.some((c) => c.lane === i && c.count > 0);
    const p = laneSlice(lane, 0, lane.length);
    if (used) pen.dash(p, 7, INK.clear, 11, 9);
    pen.dash(p, used ? 2.8 : 2, INK.quiet, 11, 9, used ? 1 : 0.5);
    if (used) chevrons(pen, lane, INK.quiet, 0.95, INK.clear);
  });
  pen.alpha(1);
}

// ── Wakes ────────────────────────────────────────────────────────────────────
interface Trail { points: number[]; times: number[] }
const WAKE_LIFE = 6.5;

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

  draw(pen: Pen, ship: Ship, x: number, y: number, heading: number, now: number, alpha: number): void {
    const t = this.trails.get(ship.id);
    if (!t || t.times.length < 3) return;
    // The wake starts at the stern, not under the hull.
    const stern = HULL_LENGTH[ship.kind] * 0.46;
    let kept = t.times.length;
    while (kept > 0 && Math.hypot(t.points[kept * 2 - 2]! - x, t.points[kept * 2 - 1]! - y) < stern + 3) kept--;
    if (kept < 2) return;
    const pts = t.points.slice(0, kept * 2);
    if (ship.state === 'sailing') pts.push(x - Math.cos(heading) * stern, y - Math.sin(heading) * stern);
    // Cut as short strokes that spread and thin with age, so a drifting ship's wake bends with it.
    const n = pts.length / 2;
    const beam = HULL_LENGTH[ship.kind] * 0.16;
    for (let i = n - 1; i > 0; i -= 2) {
      const age = i < kept ? now - t.times[i]! : 0;
      const k = 1 - age / WAKE_LIFE;
      const x1 = pts[i * 2]!;
      const y1 = pts[i * 2 + 1]!;
      const dx = x1 - pts[i * 2 - 2]!;
      const dy = y1 - pts[i * 2 - 1]!;
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const spread = beam + age * 2.4;
      const len = 7 + 5 * k;
      for (const side of [-1, 1]) {
        const wx = x1 - uy * side * spread;
        const wy = y1 + ux * side * spread;
        pen.gouge(wx - ux * len - uy * side * 3, wy - uy * len + ux * side * 3, wx, wy, 4.4 * k * alpha, INK.main);
      }
    }
  }
}

// ── Ships ────────────────────────────────────────────────────────────────────
/** Exactly the water this ship can still cover knowing its course: stepShip, run ahead. */
function courseLine(w: World, ship: Ship, x: number, y: number): number[] {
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

/** The same path starting clear of the bow. */
function trimStart(p: number[], by: number): number[] {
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

export function drawShips(pen: Pen, w: World, n: Night, wakes: Wakes, alpha: number, moving: boolean): void {
  const at = n.ships.map((ship) => ({
    ship,
    x: ship.px + (ship.x - ship.px) * alpha,
    y: ship.py + (ship.y - ship.py) * alpha,
    heading: ship.pHeading + (ship.heading - ship.pHeading) * alpha,
  }));

  for (const { ship, x, y, heading } of at) {
    const gone = Math.max(0, 1 - ship.goneFor / 1.4);
    wakes.draw(pen, ship, x, y, heading, n.t, gone);
    if (ship.state !== 'sailing') continue;
    if (ship.fix > 0) {
      const tone = ship.fix < 1.4 ? INK.danger : INK.main;
      const p = trimStart(courseLine(w, ship, x, y), HULL_LENGTH[ship.kind] / 2 + 3);
      if (p.length < 4) continue;
      const e = p.length - 2;
      // The point of the arrow is exactly where knowledge runs out.
      const back = trimStart(reversed(p), 15);
      const a = back.length >= 4 ? Math.atan2(p[e + 1]! - back[1]!, p[e]! - back[0]!) : Math.atan2(p[e + 1]! - p[e - 1]!, p[e]! - p[e - 2]!);
      const head = [0, 0, -18, 10.5, -13.5, 0, -18, -10.5];
      if (back.length >= 4) pen.path(back, 11, INK.clear);
      pen.at(p[e]!, p[e + 1]!, a);
      pen.path(head, 5.5, INK.clear, 1, 1, true);
      pen.home();
      if (back.length >= 4) pen.brush(back, 7, 4, tone);
      pen.at(p[e]!, p[e + 1]!, a);
      pen.fill(head, tone);
      pen.home();
    } else {
      // Where the current is taking it, for as far as anyone cares to look.
      const speed = SHIP[ship.kind].speed * LOST_SPEED;
      const p = [x, y];
      for (let t = 0.5; t <= 3.5; t += 0.5) {
        const q = laneAt(w.lanes[ship.lane]!, ship.s + speed * t);
        p.push(q.x + ship.offX + n.sea.currentX * t, q.y + ship.offY + n.sea.currentY * t);
      }
      const q = trimStart(p, HULL_LENGTH[ship.kind] / 2 + 6);
      pen.dash(q, 10, INK.clear, 7, 9);
      pen.dash(q, 5.4, INK.danger, 7, 9);
    }
  }

  for (const { ship, x, y, heading } of at) {
    if (ship.state === 'foundered') continue;
    const length = HULL_LENGTH[ship.kind];
    if (ship.state === 'home') {
      pen.alpha(Math.max(0, 1 - ship.goneFor / 1.2));
      vessel(pen, ship.kind, x, y, heading, 0, 'sailing', n.t);
      pen.alpha(1);
      continue;
    }
    const aground = ship.state === 'aground';
    const lost = ship.fix <= 0;
    if (aground) {
      // An alarm: a ring of torn cuts, and inside it the time the hull has left.
      const r = length / 2 + 21;
      const left = Math.max(0, 1 - ship.groundT / FOUNDER);
      const b = moving ? boil(n.t) : 0;
      const saved = Math.min(1, ship.refloatT / SHIP[ship.kind].refloat);
      pen.burst(x, y, r + 3, r + 40, 34, 9, saved > 0 ? INK.yellow : INK.danger, (i) => 0.3 + 0.7 * (((i * 13 + b * 5) % 11) / 10));
      pen.disc(x, y, r + 7, INK.key);
      pen.ring(x, y, r, 1.6, INK.danger);
      if (left > 0) pen.arc(x, y, r, 7.5, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.danger);
      if (saved > 0) pen.arc(x, y, r - 8, 6, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.yellow);
      vessel(pen, ship.kind, x, y + 3, heading, Math.cos(heading) < 0 ? -0.42 : 0.42, 'aground', 0, 1.6);
      continue;
    }
    const yaw = moving ? Math.sin(n.t * (lost ? 2.6 : 1.7) + ship.id * 2) * (lost ? 0.2 : 0.05) : lost ? 0.12 : 0;
    vessel(pen, ship.kind, x, y, heading, yaw, lost ? 'lost' : 'sailing', n.t);
  }
}

const reversed = (p: readonly number[]): number[] => {
  const out: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(p[i]!, p[i + 1]!);
  return out;
};

// ── The keeper's hand ────────────────────────────────────────────────────────
export function drawHand(pen: Pen, w: World, n: Night, view: Readonly<View>, clock: number): void {
  const holding = n.hold;
  const reach = view.reach;
  const e = holding ? n.emitters.find((x) => x.id === holding.emitter) : reach?.emitter;
  const p = holding ? holding.target : view.pointer;
  if (!p) return;
  if (e) {
    const angle = Math.atan2(p.y - e.y, p.x - e.x);
    const want = Math.hypot(p.x - e.x, p.y - e.y);
    const clear = holding
      ? want <= e.range && lineOfSight(e.x, e.y, p.x, p.y, w.occluders)
      : reach?.clear === true;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const far = clear ? want : Math.min(want, rayLength(e.x, e.y, angle, e.range, w.occluders));
    const line = [e.x + c * 14, e.y + s * 14, e.x + c * Math.max(14, far - (clear ? 13 : 0)), e.y + s * Math.max(14, far - (clear ? 13 : 0))];
    if (clear) {
      if (holding) {
        pen.path(line, 7, INK.key);
        pen.path(line, 3.4, INK.spark);
      } else pen.dash(line, 3, INK.spark, 14, 9);
    } else {
      pen.dash(line, 4, INK.spark, 4, 8);
      // The stop: a small bar across the line where the light ends.
      const bar = [e.x + c * far - s * 11, e.y + s * far + c * 11, e.x + c * far + s * 11, e.y + s * far - c * 11];
      pen.path(bar, 9, INK.key);
      pen.path(bar, 5, INK.spark);
    }
    pen.at(p.x, p.y);
    const r = holding ? 13 + Math.sin(clock * 6) * 1.2 : 13;
    pen.ring(0, 0, r, holding ? 8.5 : 7, INK.key, clear ? 1 : 0.7);
    pen.ring(0, 0, r, holding ? 5 : 3.4, INK.spark, clear ? 1 : 0.7);
    if (holding) pen.disc(0, 0, 4, INK.spark);
  } else pen.at(p.x, p.y);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const [from, to] = holding ? [18, 31] : [18, 28];
    pen.gouge(Math.cos(a) * to, Math.sin(a) * to, Math.cos(a) * from, Math.sin(a) * from, 8, INK.key);
    pen.gouge(Math.cos(a) * to, Math.sin(a) * to, Math.cos(a) * from, Math.sin(a) * from, 5, INK.spark, e ? 1 : 0.6);
  }
  pen.home();
}

// ── Printed effects ──────────────────────────────────────────────────────────
export interface Effect { type: SimEvent['type']; x: number; y: number; age: number; text: string; id: number }
const SHOUT: Partial<Record<SimEvent['type'], string>> = { refloat: 'Afloat!', foundered: 'Lost', aground: 'Aground!' };
let count = 0;
export const LIFE: Partial<Record<SimEvent['type'], number>> = {
  flash: 0.6, home: 2.4, refloat: 1.9, foundered: 2.6, aground: 1.2, lost: 0.8,
};

export class Effects {
  live: Effect[] = [];

  add(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (LIFE[e.type] === undefined || !('x' in e)) continue;
      this.live.push({ type: e.type, x: e.x, y: e.y, age: 0, text: e.type === 'home' ? `+${e.pay}` : SHOUT[e.type] ?? '', id: count++ });
    }
  }

  draw(pen: Pen, dt: number): void {
    for (const e of this.live) e.age += dt;
    this.live = this.live.filter((e) => e.age < LIFE[e.type]!);
    for (const e of this.live) {
      const t = e.age / LIFE[e.type]!;
      const out = 1 - (1 - t) ** 3;
      // Rays fly outward and wear thin: nothing here fades, it is cut away.
      const b = Math.floor(e.age * 9);
      const thin = Math.max(0, 1 - t * 1.1);
      const rays = (from: number, to: number, count: number, width: number, tint: Ink): void => {
        if (thin > 0) pen.burst(e.x, e.y, from, to, count, width * thin, tint, (i) => 0.35 + 0.65 * (((i * 17 + b * 3 + e.id) % 13) / 12), 1, e.id);
      };
      if (e.type === 'flash') rays(28 + 10 * out, 40 + 18 * out, 14, 4.5, INK.spark);
      else if (e.type === 'lost') pen.ring(e.x, e.y, 46 - 14 * out, 5 * thin, INK.danger);
      else if (e.type === 'home') {
        rays(26 + 70 * out, 44 + 110 * out, 28, 11, INK.main);
        rays(20 + 44 * out, 30 + 70 * out, 20, 8, INK.spark);
      } else if (e.type === 'refloat') {
        rays(34 + 60 * out, 70 + 170 * out, 40, 15, INK.yellow);
        rays(26 + 40 * out, 40 + 90 * out, 26, 9, INK.paper);
      } else if (e.type === 'aground') rays(38 + 30 * out, 70 + 90 * out, 30, 12, INK.danger);
      else {
        // The sea closes: a black hole punched in the print, with red torn out round it.
        const hole = 44 * Math.min(1, t * 6) * (1 - Math.max(0, t - 0.7) / 0.3);
        rays(40 + 26 * out, 100 + 130 * out, 36, 17, INK.danger);
        if (hole > 1) pen.disc(e.x, e.y, hole, INK.key);
        wreck(pen, e.x, e.y, 1 + 1.6 * (1 - Math.min(1, t * 5)) ** 2, 1);
      }
    }
  }
}
