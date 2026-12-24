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
import { hull, HULL_LENGTH } from './symbols';

export function drawLanes(pen: Pen, s: Readonly<Session>, alpha: number): void {
  s.world.lanes.forEach((lane, i) => {
    if (lane.opens > s.nightIndex) return;
    const used = s.def.ships.some((c) => c.lane === i && c.count > 0);
    const a = alpha * (used ? 1 : 0.4);
    pen.dash(laneSlice(lane, 0, lane.length), 2, INK.thread, 7, 6, a * 0.72);
    if (used) chevrons(pen, lane, a * 0.42);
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
        const spread = side * (beam + age * 2.5);
        p.push(pts[i * 2]! - (dy / l) * spread, pts[i * 2 + 1]! + (dx / l) * spread);
      }
      pen.path(p, 2.1, INK.foam, 0, 0.95 * alpha);
    }
    // Churned water straight astern.
    const mid = pts.slice(Math.max(0, pts.length - 32));
    pen.path(mid, 8, INK.foam, 0, 0.16 * alpha);
    pen.path(mid, 4, INK.foam, 0, 0.4 * alpha);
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
      const tone = short ? INK.danger : INK.cord;
      const p = trimStart(courseLine(w, ship, x, y), HULL_LENGTH[ship.kind] / 2 + 4);
      if (p.length < 4) continue;
      pen.path(p, 7.4, short ? INK.dangerDeep : INK.cordShade, 0.85);
      pen.path(p, 3.8, tone);
      const e = p.length - 2;
      const dx = p[e]! - p[e - 2]!;
      const dy = p[e + 1]! - p[e - 1]!;
      const k = 8 / (Math.hypot(dx, dy) || 1);
      pen.line(p[e]! - dy * k, p[e + 1]! + dx * k, p[e]! + dy * k, p[e + 1]! - dx * k, 7.4, short ? INK.dangerDeep : INK.cordShade, 0.85);
      pen.line(p[e]! - dy * k, p[e + 1]! + dx * k, p[e]! + dy * k, p[e + 1]! - dx * k, 3.8, tone);
    } else {
      // Where the current is taking it, for as far as anyone cares to look.
      const speed = SHIP[ship.kind].speed * LOST_SPEED;
      const p = [x, y];
      for (let t = 0.5; t <= 3.5; t += 0.5) {
        const q = laneAt(w.lanes[ship.lane]!, ship.s + speed * t);
        p.push(q.x + ship.offX + n.sea.currentX * t, q.y + ship.offY + n.sea.currentY * t);
      }
      const path = trimStart(p, HULL_LENGTH[ship.kind] / 2 + 6);
      if (path.length < 4) continue;
      const run = moving ? -n.t * 14 : 0;
      pen.dash(path, 6.4, INK.dangerDeep, 4, 9, 0.85, run);
      pen.dash(path, 3.6, INK.danger, 4, 9, 1, run);
      const e = path.length - 2;
      pen.at(path[e]!, path[e + 1]!, Math.atan2(path[e + 1]! - path[e - 1]!, path[e]! - path[e - 2]!));
      pen.path([-6, -6, 3, 0, -6, 6], 6, INK.dangerDeep, 0.85);
      pen.path([-6, -6, 3, 0, -6, 6], 3.2, INK.danger);
      pen.home();
    }
  }

  for (const { ship, x, y, heading } of at) {
    if (ship.state === 'foundered') continue;
    const length = HULL_LENGTH[ship.kind];
    if (ship.state === 'home') {
      hull(pen, ship.kind, x, y, heading, 0, 1, n.t, Math.max(0, 1 - ship.goneFor / 1.2));
      continue;
    }
    const aground = ship.state === 'aground';
    const lost = Math.min(1, ship.lostFor / 0.8);
    const roll = moving ? Math.sin(n.t * 1.5 + ship.id * 2.3) * 0.05 : 0;
    const yaw = moving && lost > 0 && !aground ? Math.sin(n.t * 2.1 + ship.id * 2) * 0.2 * lost : 0;
    const h = heading + yaw + (aground ? 0.3 : 0);
    const r = length / 2 + 15;

    if (aground) {
      // A red pool on the water, beating like a flare, and surf breaking over her.
      const beat = moving ? 0.5 + 0.5 * Math.sin(n.t * 5.2) : 0.7;
      pen.shine(x, y, 150, INK.ember, 0.5 + 0.35 * beat);
      pen.disc(x, y, r + 4, INK.dangerDeep, 0.5);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + ship.id;
        const surge = moving ? 0.5 + 0.5 * Math.sin(n.t * 2.4 + i * 1.9) : 0.6;
        pen.soft(x + Math.cos(a) * (length * 0.36), y + Math.sin(a) * (length * 0.28) + 3, x + Math.cos(a) * (length * 0.45 + surge * 4), y + Math.sin(a) * (length * 0.36 + surge * 4) + 3, 4 + surge * 4, INK.foam, 0.5 + 0.4 * surge);
      }
    } else if (lost > 0) {
      const beat = moving ? (n.t * 0.9 + ship.id * 0.3) % 1 : 0.4;
      pen.ring(x, y - 4, length / 2 + 4 + beat * 13, 2.4, INK.danger, lost * (1 - beat) * 0.95);
      pen.shine(x, y, 60, INK.ember, 0.34 * lost);
    }
    const bright = aground ? (ship.lit ? 0.9 : 0.15) : Math.min(1, ship.fix / n.sea.fixTime);
    hull(pen, ship.kind, x, y, h, aground ? 0.8 : roll, bright, n.t);

    if (aground) {
      const left = Math.max(0, 1 - ship.groundT / FOUNDER);
      const urgent = left < 0.4 && moving ? 0.6 + 0.4 * Math.sin(n.t * 10) : 1;
      pen.ring(x, y, r, 9, INK.dangerDeep, 0.95);
      pen.ring(x, y, r, 1.2, INK.danger, 0.7);
      if (left > 0) pen.arc(x, y, r, 6, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.danger, urgent);
      const saved = Math.min(1, ship.refloatT / SHIP[ship.kind].refloat);
      if (saved > 0) {
        pen.shine(x, y, 90, INK.lamp, saved);
        pen.ring(x, y, r - 9, 7, INK.cordShade, 0.85);
        pen.arc(x, y, r - 9, 5.4, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.gold);
      }
      // A distress rocket every couple of seconds.
      const f = (n.t * 0.55 + ship.id * 0.37) % 1;
      if (moving && f < 0.8) {
        const t = f / 0.8;
        const rise = 74 * (1 - (1 - t) ** 2);
        const sx = x + 10 * t;
        const sy = y - 22 - rise;
        if (t < 0.6) pen.path([sx - 3, sy + 30, sx, sy], 2, INK.ember, 0, 0.9);
        pen.shine(sx, sy, 16 + 44 * t, INK.ember, 1 - t * 0.6);
        pen.disc(sx, sy, 2.4, INK.white, 1 - t);
      }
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
    if (clear) {
      pen.path(line, holding ? 5.4 : 4, INK.seat, 0.7);
      pen.path(line, holding ? 2.8 : 1.8, INK.aim, holding ? 1 : 0.8);
    }
    else {
      pen.dash(line, 5, INK.seat, 4, 7, 0.7);
      pen.dash(line, holding ? 2.8 : 2.2, INK.aim, 4, 7, 0.9);
      // The stop: a small bar across the line where the light ends.
      pen.line(e.x + c * far - s * 6, e.y + s * far + c * 6, e.x + c * far + s * 6, e.y + s * far - c * 6, 2.2, INK.aim);
    }
    pen.ring(e.x, e.y, 19, 5, INK.seat, 0.7);
    pen.ring(e.x, e.y, 19, holding ? 2.8 : 2, INK.aim, 0.9);
    pen.at(p.x, p.y);
    const r = holding ? 9 + Math.sin(clock * 6) * 0.7 : 10;
    pen.ring(0, 0, r, 5.6, INK.seat, 0.8);
    pen.ring(0, 0, r, holding ? 3 : 2.2, INK.aim, clear ? 1 : 0.6);
    if (holding) pen.disc(0, 0, 2.2, INK.aim);
  } else pen.at(p.x, p.y);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const [from, to] = holding ? [11.5, 15.5] : [14, 19];
    pen.line(Math.cos(a) * from, Math.sin(a) * from, Math.cos(a) * to, Math.sin(a) * to, holding ? 2.8 : 2, INK.aim, e ? 0.95 : 0.5);
  }
  pen.home();
}

// ── Printed effects ──────────────────────────────────────────────────────────
interface Effect { type: SimEvent['type']; x: number; y: number; age: number; text: string }
const LIFE: Partial<Record<SimEvent['type'], number>> = {
  flash: 0.8, home: 2.2, refloat: 1.8, foundered: 2.6, aground: 1.2, lost: 0.9,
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
      if (e.type === 'flash') {
        pen.ring(e.x, e.y, 18 + 20 * out, 2.6, INK.gold, a);
        pen.shine(e.x, e.y, 62, INK.lamp, a * 0.8);
      } else if (e.type === 'lost') {
        pen.ring(e.x, e.y, 46 - 18 * out, 3, INK.danger, a);
        pen.shine(e.x, e.y, 70, INK.ember, a * 0.7);
      } else if (e.type === 'home') {
        // Lamps lifted all along the quay.
        pen.shine(e.x, e.y, 190, INK.lamp, a ** 1.4);
        for (const k of [0, 0.14, 0.28]) if (t > k) pen.ring(e.x, e.y, 14 + 62 * (1 - (1 - (t - k)) ** 3), 2.6, INK.gold, (1 - t) * 0.9);
        sparks(pen, e.x, e.y - 8, t, 34, 125, INK.gold);
      } else if (e.type === 'refloat') {
        pen.shine(e.x, e.y, 260, INK.lamp, a);
        pen.shine(e.x, e.y, 120, INK.lamp, a);
        pen.ring(e.x, e.y, 20 + 58 * out, 2.8, INK.gold, a);
        pen.ring(e.x, e.y, 14 + 40 * out, 7, INK.foam, a * 0.8);
        for (let i = 0; i < 16; i++) {
          const q = (i / 16) * TAU;
          const r = 34 + 40 * out;
          const l = (i % 2 ? 12 : 22) * a;
          pen.line(e.x + Math.cos(q) * r, e.y + Math.sin(q) * r, e.x + Math.cos(q) * (r + l), e.y + Math.sin(q) * (r + l), 3, INK.gold, a);
        }
        sparks(pen, e.x, e.y, t, 26, 120, INK.gold);
      } else if (e.type === 'aground') {
        pen.shine(e.x, e.y, 200, INK.ember, a);
        for (const k of [0, 1]) pen.ring(e.x, e.y, 20 + (46 + k * 26) * out, 4 - k * 1.5, INK.danger, a);
        sparks(pen, e.x, e.y, t, 18, 58, INK.foam);
      } else {
        // The sea closes: rings drawn inward, bubbles, and planks turning over.
        pen.disc(e.x, e.y, 34 * (0.5 + 0.5 * out), INK.dangerDeep, a * 0.8);
        for (const k of [0, 0.2, 0.4]) if (t > k) pen.ring(e.x, e.y, 78 * (1 - (t - k)) , 3.2, INK.danger, a);
        pen.shine(e.x, e.y, 180, INK.ember, a * a);
        for (let i = 0; i < 14; i++) {
          const q = i * 2.4;
          const r = 6 + ((i * 7) % 19);
          const up = ((t * 2.2 + i * 0.13) % 1);
          pen.ring(e.x + Math.cos(q) * r, e.y + Math.sin(q) * r * 0.7 - up * 12, 1.5 + up * 3, 1.2, INK.foam, a * (1 - up));
        }
      }
    }
  }
}

/** Embers thrown up and falling back. */
function sparks(pen: Pen, x: number, y: number, t: number, count: number, reach: number, tint: Ink): void {
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const v = 0.45 + ((i * 37) % 17) / 30;
    const r = reach * v * (1 - (1 - t) ** 2.2);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * 0.7 - 44 * v * Math.sin(Math.PI * Math.min(1, t * 1.1));
    pen.shine(px, py, 9, INK.lamp, 1 - t);
    pen.disc(px, py, 1.9 * (1 - t * 0.6), tint, 1 - t);
  }
}
