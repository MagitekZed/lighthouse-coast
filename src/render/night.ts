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
import { INK } from './palette';
import type { Pen } from './Pen';
import { hull, HULL_LENGTH } from './symbols';

export function drawLanes(pen: Pen, s: Readonly<Session>, alpha: number): void {
  s.world.lanes.forEach((lane, i) => {
    if (lane.opens > s.nightIndex) return;
    const used = s.def.ships.some((c) => c.lane === i && c.count > 0);
    const a = alpha * (used ? 1 : 0.4);
    pen.path(laneSlice(lane, 0, lane.length), 1.5, INK.quiet, a * 0.75);
    if (used) chevrons(pen, lane, a * 0.5);
  });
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
    const n = pts.length / 2;
    const beam = HULL_LENGTH[ship.kind] * 0.13;
    for (const side of [-1, 1]) {
      const p: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1) * 2;
        const b = Math.min(n - 1, i + 1) * 2;
        const dx = pts[b]! - pts[a]!;
        const dy = pts[b + 1]! - pts[a + 1]!;
        const l = Math.hypot(dx, dy) || 1;
        const age = i < kept ? now - t.times[i]! : 0;
        const spread = side * (beam + age * 1.6);
        p.push(pts[i * 2]! - (dy / l) * spread, pts[i * 2 + 1]! + (dx / l) * spread);
      }
      pen.path(p, 1.3, INK.main, 0, 0.6 * alpha);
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
      const short = ship.fix < 1.4;
      const tone = short ? INK.danger : INK.main;
      const p = trimStart(courseLine(w, ship, x, y), HULL_LENGTH[ship.kind] / 2 + 4);
      if (p.length < 4) continue;
      pen.path(p, 2.8, tone);
      const e = p.length - 2;
      const dx = p[e]! - p[e - 2]!;
      const dy = p[e + 1]! - p[e - 1]!;
      const k = 5.2 / (Math.hypot(dx, dy) || 1);
      pen.line(p[e]! - dy * k, p[e + 1]! + dx * k, p[e]! + dy * k, p[e + 1]! - dx * k, 2.4, tone);
    } else {
      // Where the current is taking it, for as far as anyone cares to look.
      const speed = SHIP[ship.kind].speed * LOST_SPEED;
      const p = [x, y];
      for (let t = 0.5; t <= 3.5; t += 0.5) {
        const q = laneAt(w.lanes[ship.lane]!, ship.s + speed * t);
        p.push(q.x + ship.offX + n.sea.currentX * t, q.y + ship.offY + n.sea.currentY * t);
      }
      pen.dash(trimStart(p, HULL_LENGTH[ship.kind] / 2 + 5), 1.9, INK.danger, 2.4, 5.5, 0.85);
    }
  }

  for (const { ship, x, y, heading } of at) {
    if (ship.state === 'foundered') continue;
    const length = HULL_LENGTH[ship.kind];
    if (ship.state === 'home') {
      pen.alpha(Math.max(0, 1 - ship.goneFor / 1.2));
      hull(pen, ship.kind, x, y, heading, 0, 1);
      pen.alpha(1);
      continue;
    }
    const aground = ship.state === 'aground';
    const lost = Math.min(1, ship.lostFor / 0.8);
    const yaw = moving && lost > 0 && !aground ? Math.sin(n.t * 2.1 + ship.id * 2) * 0.2 * lost : 0;
    const h = heading + yaw + (aground ? 0.22 : 0);
    hull(pen, ship.kind, x, y, h, aground ? 0.7 : 0, aground ? 0.75 : 1 - lost * 0.9);

    const bright = aground ? (ship.lit ? 0.9 : 0.25) : Math.min(1, ship.fix / n.sea.fixTime);
    const bx = x + Math.cos(h) * (length / 2 - 1);
    const by = y + Math.sin(h) * (length / 2 - 1);
    pen.glow(bx, by, 9 + 12 * bright, INK.lantern, 0.12 + 0.5 * bright);
    pen.disc(bx, by, 1.6 + 1.1 * bright, INK.lantern, 0.35 + 0.65 * bright);

    if (aground) {
      const r = length / 2 + 11;
      const left = Math.max(0, 1 - ship.groundT / FOUNDER);
      pen.disc(x, y, r + 5, INK.danger, 0.09);
      pen.ring(x, y, r, 1.1, INK.danger, 0.45);
      if (left > 0) pen.arc(x, y, r, 3.8, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.danger);
      const saved = Math.min(1, ship.refloatT / SHIP[ship.kind].refloat);
      if (saved > 0) pen.arc(x, y, r - 6, 4.2, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.lantern);
    }
  }
}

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
    if (clear) pen.path(line, holding ? 2 : 1.3, INK.magenta, holding ? 0.95 : 0.7);
    else {
      pen.dash(line, holding ? 2 : 1.6, INK.magenta, 2.2, 5.5, 0.8);
      // The stop: a small bar across the line where the light ends.
      pen.line(e.x + c * far - s * 6, e.y + s * far + c * 6, e.x + c * far + s * 6, e.y + s * far - c * 6, 2.2, INK.magenta);
    }
    pen.ring(e.x, e.y, 14.5, holding ? 2.2 : 1.4, INK.magenta, 0.9);
    pen.at(p.x, p.y);
    const r = holding ? 9 + Math.sin(clock * 6) * 0.7 : 10;
    pen.ring(0, 0, r, holding ? 2.4 : 1.6, INK.magenta, clear ? 1 : 0.6);
    if (holding) pen.disc(0, 0, 2.2, INK.magenta);
  } else pen.at(p.x, p.y);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const [from, to] = holding ? [11.5, 15.5] : [14, 19];
    pen.line(Math.cos(a) * from, Math.sin(a) * from, Math.cos(a) * to, Math.sin(a) * to, holding ? 2 : 1.4, INK.magenta, e ? 0.95 : 0.5);
  }
  pen.home();
}

// ── Printed effects ──────────────────────────────────────────────────────────
interface Effect { type: SimEvent['type']; x: number; y: number; age: number; text: string }
const LIFE: Partial<Record<SimEvent['type'], number>> = {
  flash: 0.7, home: 1.8, refloat: 1.1, foundered: 1.4, aground: 0.9, lost: 0.8,
};

export class Effects {
  live: Effect[] = [];

  add(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (LIFE[e.type] === undefined || !('x' in e)) continue;
      this.live.push({ type: e.type, x: e.x, y: e.y, age: 0, text: e.type === 'home' ? `+${e.pay}` : '' });
    }
  }

  draw(pen: Pen, dt: number): void {
    for (const e of this.live) e.age += dt;
    this.live = this.live.filter((e) => e.age < LIFE[e.type]!);
    for (const e of this.live) {
      const t = e.age / LIFE[e.type]!;
      const out = 1 - (1 - t) ** 3;
      const a = 1 - t;
      if (e.type === 'flash') pen.ring(e.x, e.y, 13 + 15 * out, 1.8, INK.lantern, a * 0.9);
      else if (e.type === 'lost') pen.ring(e.x, e.y, 24 - 8 * out, 1.5, INK.danger, a * 0.8);
      else if (e.type === 'home') {
        for (const k of [0, 0.22]) if (t > k) pen.ring(e.x, e.y, 12 + 34 * (1 - (1 - (t - k)) ** 3), 1.6, INK.main, (1 - t) * 0.8);
      } else if (e.type === 'refloat') {
        pen.ring(e.x, e.y, 18 + 24 * out, 2.6, INK.lantern, a);
        for (let i = 0; i < 12; i++) {
          const q = (i / 12) * TAU;
          const r = 24 + 22 * out;
          pen.line(e.x + Math.cos(q) * r, e.y + Math.sin(q) * r, e.x + Math.cos(q) * (r + 7 * a), e.y + Math.sin(q) * (r + 7 * a), 1.6, INK.lantern, a);
        }
      } else if (e.type === 'aground') {
        for (const k of [0, 1]) pen.ring(e.x, e.y, 14 + (30 + k * 16) * out, 2.4 - k, INK.danger, a);
      } else {
        // The stamp coming down.
        pen.ring(e.x, e.y, 52 - 32 * out, 2.4, INK.danger, a);
      }
    }
  }
}
