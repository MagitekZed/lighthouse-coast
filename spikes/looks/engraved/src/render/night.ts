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
import { arcPoints, type Pen } from './Pen';
import { halfLength, HULL_LENGTH, vessel } from './symbols';

export function drawLanes(pen: Pen, s: Readonly<Session>, alpha: number): void {
  s.world.lanes.forEach((lane, i) => {
    if (lane.opens > s.nightIndex) return;
    const used = s.def.ships.some((c) => c.lane === i && c.count > 0);
    const a = alpha * (used ? 1 : 0.4);
    pen.path(laneSlice(lane, 0, lane.length), 1.6, INK.quiet, a * 0.8);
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
    const stern = halfLength(ship.kind, heading) * 0.95;
    let kept = t.times.length;
    while (kept > 0 && Math.hypot(t.points[kept * 2 - 2]! - x, t.points[kept * 2 - 1]! - y) < stern + 3) kept--;
    if (kept < 2) return;
    const pts = t.points.slice(0, kept * 2);
    if (ship.state === 'sailing') pts.push(x - Math.cos(heading) * stern, y - Math.sin(heading) * stern);
    const n = pts.length / 2;
    const beam = 5;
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
      pen.path(p, 1.5, INK.main, 0, 0.7 * alpha);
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
      const p = trimStart(courseLine(w, ship, x, y), halfLength(ship.kind, heading) + 8);
      if (p.length < 4) continue;
      pen.path(p, 8, INK.casing, 0.85);
      pen.path(p, 3.4, tone);
      const e = p.length - 2;
      const dx = p[e]! - p[e - 2]!;
      const dy = p[e + 1]! - p[e - 1]!;
      const k = 7.5 / (Math.hypot(dx, dy) || 1);
      pen.line(p[e]! - dy * k, p[e + 1]! + dx * k, p[e]! + dy * k, p[e + 1]! - dx * k, 3, tone);
    } else {
      // Where the current is taking it, for as far as anyone cares to look.
      const speed = SHIP[ship.kind].speed * LOST_SPEED;
      const p = [x, y];
      for (let t = 0.5; t <= 3.5; t += 0.5) {
        const q = laneAt(w.lanes[ship.lane]!, ship.s + speed * t);
        p.push(q.x + ship.offX + n.sea.currentX * t, q.y + ship.offY + n.sea.currentY * t);
      }
      pen.dash(trimStart(p, halfLength(ship.kind, heading) + 7), 3, INK.danger, 3, 6.5, 0.95);
    }
  }

  for (const { ship, x, y, heading } of [...at].sort((a, b) => a.y - b.y)) {
    if (ship.state === 'foundered') continue;
    const length = HULL_LENGTH[ship.kind];
    const clock = moving ? n.t : 0;
    if (ship.state === 'home') {
      pen.alpha(Math.max(0, 1 - ship.goneFor / 1.2));
      vessel(pen, ship.kind, x, y, heading, 0, 1, 1, clock);
      pen.alpha(1);
      continue;
    }
    const aground = ship.state === 'aground';
    const lost = Math.min(1, ship.lostFor / 0.8);
    const rock = moving && lost > 0 && !aground ? Math.sin(n.t * 2.1 + ship.id * 2) * 0.17 * lost : 0;
    const bright = aground ? (ship.lit ? 0.9 : 0.25) : Math.min(1, ship.fix / n.sea.fixTime);
    if (aground) distress(pen, x, y - 6, length / 2 + 15, n.t);
    vessel(pen, ship.kind, x, y, heading, aground ? 0.42 : rock, aground ? 0.6 : 1 - lost * 0.95, bright, clock);
    if (lost > 0 && !aground) {
      // A red pennant streaming, and a light no one answers.
      pen.glow(x, y - 46, 20, INK.danger, 0.55 * lost);
      pen.shape([x - 1, y - 60, x + 13, y - 55, x - 1, y - 50], INK.danger, INK.main, 0.9, lost);
      pen.line(x - 1, y - 61, x - 1, y - 43, 1.4, INK.main, lost);
    }
    if (aground) {
      const r = length / 2 + 15;
      const cy = y - 6;
      const left = Math.max(0, 1 - ship.groundT / FOUNDER);
      // Twelve strokes, twelve seconds.
      pen.ring(x, cy, r - 5, 1.1, INK.danger, 0.75);
      pen.ring(x, cy, r + 5, 1.1, INK.danger, 0.75);
      if (left > 0) pen.arc(x, cy, r, 7, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.danger);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2;
        pen.line(x + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5), x + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5), 1.7, INK.casing);
      }
      const saved = Math.min(1, ship.refloatT / SHIP[ship.kind].refloat);
      if (saved > 0) pen.arc(x, cy, r + 11, 5.5, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.lantern);
    }
  }
}

/** A grounded crew's signals: strokes of alarm round the wreck, and a rocket every other second. */
function distress(pen: Pen, x: number, y: number, r: number, t: number): void {
  pen.glow(x, y, r * 2.2, INK.danger, 0.3);
  const beat = 0.5 + 0.5 * Math.sin(t * 5);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    const from = r + 9;
    const to = from + (i % 2 === 0 ? 13 : 7) + beat * 5;
    pen.taper(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to, 2.3, 0.2, INK.danger, 0.9);
  }
  const f = (t / 2.2) % 1;
  const up = Math.min(1, f / 0.45);
  const rx = x + 15 * up;
  const ry = y - r - 4 - 44 * (1 - (1 - up) ** 2);
  if (f < 0.45) {
    pen.taper(rx, ry, rx - 9, ry + 30, 2.6, 0.2, INK.danger);
    pen.disc(rx, ry, 2.6, INK.lantern);
    return;
  }
  const b = (f - 0.45) / 0.55;
  const open = 1 - (1 - b) ** 3;
  pen.glow(rx, ry, 46, INK.danger, 0.7 * (1 - b));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    pen.taper(rx + Math.cos(a) * 26 * open, ry + Math.sin(a) * 26 * open + 9 * b * b, rx + Math.cos(a) * 9 * open, ry + Math.sin(a) * 9 * open, 2.6, 0.3, INK.danger, 1 - b);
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
    pen.ring(e.x, e.y, 17, holding ? 2.6 : 1.6, INK.magenta, 0.9);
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
  flash: 0.9, home: 2.4, refloat: 1.7, foundered: 2.2, aground: 1.1, lost: 0.9,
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
      const y = e.y - 8;
      const burst = (n: number, from: number, to: number, width: number, ink: typeof INK.main, strength: number): void => {
        for (let i = 0; i < n; i++) {
          const q = (i / n) * TAU + 0.05;
          const far = to * (i % 2 === 0 ? 1 : 0.72);
          pen.taper(e.x + Math.cos(q) * from, y + Math.sin(q) * from, e.x + Math.cos(q) * far, y + Math.sin(q) * far, width, 0.2, ink, strength);
        }
      };
      if (e.type === 'flash') {
        burst(18, 24 + 14 * out, 36 + 22 * out, 2, INK.lantern, a);
      } else if (e.type === 'lost') {
        pen.ring(e.x, y, 46 - 14 * out, 2.4, INK.danger, a);
      } else if (e.type === 'home') {
        // A glory over the harbour, the way an engraver would draw good news.
        pen.glow(e.x, y, 130, INK.gold, 0.6 * a);
        burst(48, 18 + 22 * out, 46 + 78 * out, 3.2, INK.gold, Math.min(1, 1.8 * a));
        for (const k of [0, 0.12, 0.24]) if (t > k) pen.ring(e.x, y, 14 + 88 * (1 - (1 - (t - k)) ** 3), 1.8, INK.gold, a * 0.8);
      } else if (e.type === 'refloat') {
        pen.glow(e.x, y, 110, INK.lantern, 0.6 * a);
        pen.ring(e.x, y, 34 + 34 * out, 3.6, INK.lantern, a);
        burst(36, 44 + 26 * out, 62 + 52 * out, 3, INK.lantern, Math.min(1, 1.6 * a));
      } else if (e.type === 'aground') {
        for (const k of [0, 1, 2]) pen.ring(e.x, y, 24 + (34 + k * 20) * out, 3.4 - k * 0.9, INK.danger, a);
        burst(28, 40 + 20 * out, 58 + 40 * out, 3, INK.danger, a);
      } else {
        // The stamp coming down, and the sea closing over in widening rings.
        pen.glow(e.x, y, 90, INK.danger, 0.5 * a);
        pen.ring(e.x, y, 78 - 44 * out, 4, INK.danger, Math.min(1, 2 * a));
        for (const k of [0, 0.15, 0.3]) if (t > k) pen.path(arcPoints(e.x, e.y + 4, 1, 0, TAU).map((v, i) => (i % 2 === 0 ? e.x + (v - e.x) * 110 * (t - k) : e.y + 4 + (v - e.y - 4) * 50 * (t - k))), 1.8, INK.main, a * 0.8);
      }
    }
  }
}
