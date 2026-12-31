// Night: ships, what they know, what the sea is doing to them, and the keeper's hand.
import type { Night } from '../../game/night';
import { BUOY_RADIUS, GIFT, LAST, TAU, WORLD_H, WORLD_W } from '../../game/tuning';
import { LASTS } from '../../game/twists';
import type { Vec2 } from '../../game/types';
import type { Pen } from '../../render/Pen';
import type { Marks } from '../../render/print';
import { plight, trimStart, type Afloat, type Effect, type EffectLives, type EffectWords, type HandPose, type Rescue, type Wake } from '../../render/sailing';
import { chevrons } from './day';
import { INK } from './palette';
import { hull, HULL_LENGTH, lanternMark, wreck } from './symbols';

/** Never quite gone, even with the whole forecast printed over them. */
export const lanes: Marks['lanes'] = (pen, all, alpha) => {
  for (const { lane, path, used } of all) {
    const a = Math.max(0.4, alpha) * (used ? 1 : 0.4);
    pen.path(path, 1.5, INK.quiet, a * 0.75);
    if (used) chevrons(pen, lane, a * 0.5);
  }
};

export function wake(pen: Pen, { points: pts, age }: Wake, length: number, alpha: number): void {
  const n = pts.length / 2;
  const beam = length * 0.13;
  for (const side of [-1, 1]) {
    const p: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(n - 1, i + 1) * 2;
      const dx = pts[b]! - pts[a]!;
      const dy = pts[b + 1]! - pts[a + 1]!;
      const l = Math.hypot(dx, dy) || 1;
      const spread = side * (beam + age(i) * 1.6);
      p.push(pts[i * 2]! - (dy / l) * spread, pts[i * 2 + 1]! + (dx / l) * spread);
    }
    pen.path(p, 1.3, INK.main, 0, 0.6 * alpha);
  }
}

/** Barred where knowledge runs out. */
export function course(pen: Pen, path: readonly number[], length: number, short: boolean): void {
  const tone = short ? INK.danger : INK.main;
  const p = trimStart(path, length / 2 + 4);
  if (p.length < 4) return;
  pen.path(p, 2.8 * pen.stature, tone);
  const e = p.length - 2;
  const dx = p[e]! - p[e - 2]!;
  const dy = p[e + 1]! - p[e - 1]!;
  const k = (5.2 * pen.stature) / (Math.hypot(dx, dy) || 1);
  pen.line(p[e]! - dy * k, p[e + 1]! + dx * k, p[e]! + dy * k, p[e + 1]! - dx * k, 2.4 * pen.stature, tone);
}

export const drift = (pen: Pen, path: readonly number[], length: number): void =>
  pen.dash(trimStart(path, length / 2 + 5), 1.9 * pen.stature, INK.danger, 2.4, 5.5, 0.85);

export function ship(pen: Pen, { ship, x, y, heading }: Afloat, n: Night, moving: boolean): void {
  const length = HULL_LENGTH[ship.kind];
  if (ship.state === 'home') {
    pen.alpha(Math.max(0, 1 - ship.goneFor / 1.2));
    hull(pen, ship.kind, x, y, heading, 0, 1);
    pen.alpha(1);
    return;
  }
  const aground = ship.state === 'aground';
  const lost = Math.min(1, ship.lostFor / 0.8);
  const yaw = moving && lost > 0 && !aground && !ship.flat ? Math.sin(n.t * 2.1 + ship.id * 2) * 0.2 * lost : 0;
  const h = heading + yaw + (aground ? 0.22 : 0);
  hull(pen, ship.kind, x, y, h, aground ? 0.7 : 0, aground ? 0.75 : 1 - lost * 0.9);

  const bright = aground ? (ship.lit && !ship.faint ? 0.9 : 0.25) : Math.min(1, ship.fix / n.sea.fixTime);
  const bx = x + Math.cos(h) * (length / 2 - 1) * pen.stature;
  const by = y + Math.sin(h) * (length / 2 - 1) * pen.stature;
  // Nobody lit a lamp at the bow of a derelict.
  if (ship.kind !== 'derelict') {
    pen.glow(bx, by, (9 + 12 * bright) * pen.stature, INK.lantern, 0.12 + 0.5 * bright);
    pen.disc(bx, by, (1.6 + 1.1 * bright) * pen.stature, INK.lantern, 0.35 + 0.65 * bright);
  }

  if (aground) {
    const r = length / 2 + 11;
    const { left, saved } = plight(ship);
    // On flat water nothing works on her, and the ring counts how long the boats need. See `boats`.
    const tint = ship.flat ? INK.quiet : INK.danger;
    pen.stand(x, y);
    pen.disc(0, 0, r + 5, tint, 0.09);
    pen.ring(0, 0, r, 1.1, tint, 0.45);
    if (left > 0 && !ship.flat) pen.arc(0, 0, r, 3.8, -Math.PI / 2, -Math.PI / 2 + TAU * left, tint);
    if (saved > 0 && !ship.flat) pen.arc(0, 0, r - 6, 4.2, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.lantern);
    pen.home();
  }
}

/** Each is a small open hull with its oars out, seen from above, and the ring round her shortens as they come. */
export function boats(pen: Pen, { ship, x, y }: Afloat, { boats: all, left }: Rescue, clock: number): void {
  pen.stand(x, y);
  pen.arc(0, 0, HULL_LENGTH[ship.kind] / 2 + 11, 3.8, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.lantern);
  for (const [i, b] of all.entries()) {
    const pull = Math.sin(clock * 4 + i * 1.3) * 2.6;
    pen.stand(b.x, b.y, b.heading, 1.2);
    for (const m of [-2.5, 3]) pen.path([m + pull, -8.5, m, 0, m + pull, 8.5], 1.4, INK.lantern);
    pen.shape([9.5, 0, 4, -3.6, -6, -3.2, -8, 0, -6, 3.2, 4, 3.6], INK.shade, INK.lantern, 1.6);
  }
  pen.home();
}

/** Rain in fine slanted rules, each stroke somewhere else every time it falls. It keeps inside the neat line. */
export const rain: Marks['rain'] = (pen, strength, clock, lean) => {
  const some = (n: number): number => {
    const v = Math.sin(n * 78.233 + 1.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const k = pen.stature;
  const [dx, dy] = [0.34 * lean, 0.94];
  for (let i = 0; i < 150; i++) {
    const at = clock / 0.5 + some(i);
    const n = i * 31.7 + Math.floor(at) * 7.3;
    const t = at % 1;
    const x = some(n) * (WORLD_W + 200) - 100 + dx * 140 * t;
    const y = some(n + 0.5) * (WORLD_H + 200) - 200 + dy * 140 * t;
    const l = (26 + 26 * some(n + 0.9)) * k;
    if (x < 12 || x > WORLD_W - 12 || x + dx * l < 12 || x + dx * l > WORLD_W - 12 || y < 12 || y + dy * l > WORLD_H - 12) continue;
    pen.line(x, y, x + dx * l, y + dy * l, 1.1 * k, INK.quiet, strength * 0.75 * Math.min(1, 4 * t, 4 * (1 - t)));
  }
};

/** A dotted bearing from the light, and a ring round the ship that shortens as the time runs out. */
export function minding(pen: Pen, e: Vec2, { x, y }: Vec2, length: number, left: number): void {
  const k = pen.stature;
  const r = length / 2 + 19 * k;
  const a = Math.atan2(y - e.y, x - e.x);
  const far = Math.hypot(x - e.x, y - e.y) - r;
  if (far > 20) pen.dash([e.x + Math.cos(a) * 15, e.y + Math.sin(a) * 15, e.x + Math.cos(a) * far, e.y + Math.sin(a) * far], 1.6 * k, INK.magenta, 2.2 * k, 5 * k, 0.9);
  pen.ring(x, y, r, 1.1 * k, INK.magenta, 0.5);
  pen.arc(x, y, r, 3.2 * k, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.magenta);
}

export function hand(pen: Pen, { x, y, holding, lamp: e }: HandPose, clock: number): void {
  if (e) {
    const { cos: c, sin: s, far, line } = e;
    if (e.clear) pen.path(line, holding ? 2 : 1.3, INK.magenta, holding ? 0.95 : 0.7);
    else {
      pen.dash(line, holding ? 2 : 1.6, INK.magenta, 2.2, 5.5, 0.8);
      // The stop: a small bar across the line where the light ends.
      pen.line(e.x + c * far - s * 6, e.y + s * far + c * 6, e.x + c * far + s * 6, e.y + s * far - c * 6, 2.2, INK.magenta);
    }
    pen.ring(e.x, e.y, 14.5, holding ? 2.2 : 1.4, INK.magenta, 0.9);
    pen.at(x, y);
    const r = holding ? 9 + Math.sin(clock * 6) * 0.7 : 10;
    pen.ring(0, 0, r, holding ? 2.4 : 1.6, INK.magenta, e.clear ? 1 : 0.6);
    if (holding) pen.disc(0, 0, 2.2, INK.magenta);
  } else pen.at(x, y);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const [from, to] = holding ? [11.5, 15.5] : [14, 19];
    pen.line(Math.cos(a) * from, Math.sin(a) * from, Math.cos(a) * to, Math.sin(a) * to, holding ? 2 : 1.4, INK.magenta, e ? 0.95 : 0.5);
  }
  pen.home();
}

export const LIFE = {
  flash: 0.7, home: 1.8, refloat: 1.1, foundered: 1.4, aground: 0.9, lost: 0.8, crossed: 1, woken: 0.8, out: 1.8, low: 1.4, relit: 1.2,
  greatHome: 4.4, greatLost: 4.4,
} as const satisfies EffectLives;
/** A chart keeps to its signs, but she is written in by name. */
export const WORDS = { greatHome: `${LASTS.ship.name} is home`, greatLost: `${LASTS.ship.name} is lost` } as const satisfies EffectWords;

/** How far out from her each mark for what became of the Great Ship reaches, in world units, for its words to keep clear of. */
export const GREAT = { greatHome: 102, greatLost: 68 } as const;
/** The rose is wide enough as it is: a small chart has no room for one twice the size. */
export const roseSize = (stature: number): number => Math.min(1.4, stature);
/** A compass rose struck round her, point by point, and two rings that run out from it. */
function greatHome(pen: Pen, e: Effect, t: number): void {
  const k = roseSize(pen.stature);
  const drawn = e.still ? 1 : 1 - (1 - Math.min(1, t * 3)) ** 3;
  const a = Math.min(1, 2.4 * (1 - t));
  const r = 58 * k;
  for (let i = 0; i < 32; i++) {
    if (i / 32 > drawn) break;
    const q = (i / 32) * TAU - Math.PI / 2;
    const far = (i % 8 === 0 ? 44 : i % 4 === 0 ? 32 : i % 2 === 0 ? 20 : 10) * k;
    const [c, s] = [Math.cos(q), Math.sin(q)];
    if (i % 4 === 0) {
      const w = 6 * k;
      pen.fill([e.x + c * (r + far), e.y + s * (r + far), e.x + c * r - s * w, e.y + s * r + c * w, e.x + c * r + s * w, e.y + s * r - c * w], INK.lantern, a);
    } else pen.line(e.x + c * r, e.y + s * r, e.x + c * (r + far), e.y + s * (r + far), 1.8 * k, INK.main, a);
  }
  pen.arc(e.x, e.y, r, 2.6 * k, -Math.PI / 2, -Math.PI / 2 + TAU * drawn, INK.main, a);
  pen.arc(e.x, e.y, r - 7 * k, 1.1 * k, -Math.PI / 2, -Math.PI / 2 + TAU * drawn, INK.main, a);
  if (!e.still) for (const from of [0.05, 0.2]) {
    const u = Math.min(1, Math.max(0, (t - from) / 0.7));
    if (u > 0 && u < 1) pen.ring(e.x, e.y, r + 150 * (1 - (1 - u) ** 3), 2 * k, INK.lantern, (1 - u) * 0.8);
  }
}

/** The stamp comes down twice as wide as for any other ship. In it is the sign for a wreck, and under that the lights she puts out are struck off. */
function greatLost(pen: Pen, e: Effect, t: number): void {
  const k = pen.stature;
  const a = Math.min(1, 3 * (1 - t));
  const r = (e.still ? 66 : 66 + 60 * (1 - Math.min(1, t * 7)) ** 2) * k;
  pen.alpha(a);
  pen.disc(e.x, e.y, r, INK.paper, 0.82);
  pen.ring(e.x, e.y, r, 3.6 * k, INK.danger);
  pen.ring(e.x, e.y, r - 7 * k, 1.2 * k, INK.danger);
  wreck(pen, e.x, e.y - 17 * k, 2.1, a);
  const n = LAST.ship.lanterns;
  for (let i = 0; i < n; i++) lanternMark(pen, e.x + (i - (n - 1) / 2) * 25 * k, e.y + 28 * k, 1.1, t < 0.22 + (0.4 * i) / n);
  pen.alpha(1);
}

export function effect(pen: Pen, e: Effect, t: number, out: number): void {
  const a = 1 - t;
  if (e.type === 'greatHome') greatHome(pen, e, t);
  else if (e.type === 'greatLost') greatLost(pen, e, t);
  else if (e.type === 'flash') pen.ring(e.x, e.y, 13 + 15 * out, 1.8, INK.lantern, a * 0.9);
  else if (e.type === 'lost') pen.ring(e.x, e.y, 24 - 8 * out, 1.5, INK.danger, a * 0.8);
  else if (e.type === 'crossed') {
    // The two bearings laid down from the lamps, crossing where the ship is.
    for (const q of e.toward) {
      const c = Math.cos(q);
      const s = Math.sin(q);
      const [back, far] = [36 + 14 * out, 66 + 54 * out];
      for (const [r0, r1] of [[24, far], [-24, -back]] as const) pen.line(e.x + c * r0, e.y + s * r0, e.x + c * r1, e.y + s * r1, 3, INK.lantern, Math.min(1, a * 1.6));
    }
    pen.ring(e.x, e.y, 24, 2, INK.lantern, a);
  } else if (e.type === 'woken') pen.ring(e.x, e.y, BUOY_RADIUS * (1 + (GIFT.wokenReach - 1) * out), 2.2, INK.lantern, a);
  else if (e.type === 'home') {
    for (const k of [0, 0.22]) if (t > k) pen.ring(e.x, e.y, 12 + 34 * (1 - (1 - (t - k)) ** 3), 1.6, INK.main, (1 - t) * 0.8);
  } else if (e.type === 'refloat') {
    pen.ring(e.x, e.y, 18 + 24 * out, 2.6, INK.lantern, a);
    for (let i = 0; i < 12; i++) {
      const q = (i / 12) * TAU;
      const r = 24 + 22 * out;
      pen.line(e.x + Math.cos(q) * r, e.y + Math.sin(q) * r, e.x + Math.cos(q) * (r + 7 * a), e.y + Math.sin(q) * (r + 7 * a), 1.6, INK.lantern, a);
    }
  } else if (e.type === 'out' || e.type === 'low') {
    // The light closes on its lantern: to nothing, or to half of what it was.
    const k = pen.stature;
    pen.ring(e.x, e.y, ((e.type === 'out' ? 11 : 24) + (e.type === 'out' ? 43 : 30) * (1 - out)) * k, 2.4 * k, INK.lantern, Math.min(1, a * 1.8));
    if (e.type === 'out') for (const s of [-1, 1]) pen.line(e.x - 17 * k, e.y - 17 * s * k, e.x + 17 * k, e.y + 17 * s * k, 2.6 * k, INK.danger, Math.min(1, a * 1.8) * Math.min(1, t * 4));
  } else if (e.type === 'relit') {
    const k = pen.stature;
    pen.ring(e.x, e.y, (11 + 34 * out) * k, 2.4 * k, INK.lantern, a);
    for (let i = 0; i < 8; i++) {
      const q = (i / 8) * TAU;
      pen.line(e.x + Math.cos(q) * 16 * k, e.y + Math.sin(q) * 16 * k, e.x + Math.cos(q) * (16 + 20 * out) * k, e.y + Math.sin(q) * (16 + 20 * out) * k, 2 * k, INK.lantern, a);
    }
  } else if (e.type === 'aground') {
    for (const k of [0, 1]) pen.ring(e.x, e.y, 14 + (30 + k * 16) * out, 2.4 - k, INK.danger, a);
  } else {
    // The stamp coming down.
    pen.ring(e.x, e.y, 52 - 32 * out, 2.4, INK.danger, a);
  }
}
