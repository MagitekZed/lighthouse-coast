// Night: ships, what they know, what the sea is doing to them, and the keeper's hand.
import type { Night } from '../../game/night';
import { BUOY_RADIUS, GIFT, LAST, TAU, WORLD_H, WORLD_W } from '../../game/tuning';
import type { Vec2 } from '../../game/types';
import type { Ink } from '../../render/ink';
import type { Pen } from '../../render/Pen';
import type { Marks } from '../../render/print';
import { plight, trimStart, WAKE_LIFE, type Afloat, type Effect, type EffectLives, type EffectWords, type HandPose, type Rescue, type Wake } from '../../render/sailing';
import { chevrons } from './day';
import { INK } from './palette';
import { boil, HULL_LENGTH, lanternMark, vessel, wreck } from './symbols';

/** Lanes are a row of small cuts by night: enough to follow, never enough to compete. */
export const lanes: Marks['lanes'] = (pen, all, alpha) => {
  if (alpha < 0.05) return;
  pen.alpha(alpha);
  const k = pen.stature;
  for (const { lane, path, used } of all) {
    if (used) pen.dash(path, 7 * k, INK.clear, 11 * k, 9 * k);
    pen.dash(path, (used ? 2.8 : 2) * k, INK.quiet, 11 * k, 9 * k, used ? 1 : 0.5);
    if (used) chevrons(pen, lane, INK.quiet, 0.95, INK.clear);
  }
  pen.alpha(1);
};

/** Short strokes that spread and thin with age, so a drifting ship's wake bends with it. */
export function wake(pen: Pen, { points: pts, age }: Wake, length: number, alpha: number): void {
  const beam = length * 0.16;
  for (let i = pts.length / 2 - 1; i > 0; i -= 2) {
    const old = age(i);
    const k = 1 - old / WAKE_LIFE;
    const x1 = pts[i * 2]!;
    const y1 = pts[i * 2 + 1]!;
    const dx = x1 - pts[i * 2 - 2]!;
    const dy = y1 - pts[i * 2 - 1]!;
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    const spread = beam + old * 2.4;
    const len = 7 + 5 * k;
    for (const side of [-1, 1]) {
      const wx = x1 - uy * side * spread;
      const wy = y1 + ux * side * spread;
      pen.gouge(wx - ux * len - uy * side * 3, wy - uy * len + ux * side * 3, wx, wy, 4.4 * k * alpha, INK.main);
    }
  }
}

const reversed = (p: readonly number[]): number[] => {
  const out: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(p[i]!, p[i + 1]!);
  return out;
};

/** An arrow whose point is exactly where knowledge runs out. */
export function course(pen: Pen, path: readonly number[], length: number, short: boolean): void {
  const tone = short ? INK.danger : INK.main;
  const p = trimStart(path, length / 2 + 3);
  if (p.length < 4) return;
  const e = p.length - 2;
  const back = trimStart(reversed(p), 15 * pen.stature);
  const a = back.length >= 4 ? Math.atan2(p[e + 1]! - back[1]!, p[e]! - back[0]!) : Math.atan2(p[e + 1]! - p[e - 1]!, p[e]! - p[e - 2]!);
  const head = [0, 0, -18, 10.5, -13.5, 0, -18, -10.5];
  const k = pen.stature;
  if (back.length >= 4) pen.path(back, 11 * k, INK.clear);
  pen.stand(p[e]!, p[e + 1]!, a);
  pen.path(head, 5.5, INK.clear, 1, 1, true);
  pen.home();
  if (back.length >= 4) pen.brush(back, 7 * k, 4 * k, tone);
  pen.stand(p[e]!, p[e + 1]!, a);
  pen.fill(head, tone);
  pen.home();
}

export function drift(pen: Pen, path: readonly number[], length: number): void {
  const p = trimStart(path, length / 2 + 6);
  const k = pen.stature;
  pen.dash(p, 10 * k, INK.clear, 7 * k, 9 * k);
  pen.dash(p, 5.4 * k, INK.danger, 7 * k, 9 * k);
}

export function ship(pen: Pen, { ship, x, y, heading }: Afloat, n: Night, moving: boolean): void {
  if (ship.state === 'home') {
    pen.alpha(Math.max(0, 1 - ship.goneFor / 1.2));
    vessel(pen, ship.kind, x, y, heading, 0, 'sailing', n.t);
    pen.alpha(1);
    return;
  }
  const lost = ship.fix <= 0;
  if (ship.state === 'aground') {
    // An alarm: a ring of torn cuts, and inside it the time the hull has left.
    const r = HULL_LENGTH[ship.kind] / 2 + 21;
    const { left, saved } = plight(ship);
    const b = moving ? boil(n.t) : 0;
    // On flat water nothing works on her: the alarm stops, and the ring counts how long the boats need. See `boats`.
    const tint = ship.flat ? INK.quiet : INK.danger;
    pen.stand(x, y);
    if (!ship.flat) pen.burst(0, 0, r + 3, r + 40, 34, 9, saved > 0 ? INK.yellow : INK.danger, (i) => 0.3 + 0.7 * (((i * 13 + b * 5) % 11) / 10));
    pen.disc(0, 0, r + 7, INK.key);
    pen.ring(0, 0, r, 1.6, tint);
    if (left > 0 && !ship.flat) pen.arc(0, 0, r, 7.5, -Math.PI / 2, -Math.PI / 2 + TAU * left, tint);
    if (saved > 0 && !ship.flat) pen.arc(0, 0, r - 8, 6, -Math.PI / 2, -Math.PI / 2 + TAU * saved, INK.yellow);
    const great = ship.kind === 'liner';
    vessel(pen, ship.kind, x, y + 3, heading, (Math.cos(heading) < 0 ? -1 : 1) * (great ? 0.3 : 0.42), ship.flat ? 'kept' : 'aground', 0, great ? 1.3 : 1.6);
    return;
  }
  // She does not know her course on flat water, but no tide takes her.
  if (lost && ship.flat) return vessel(pen, ship.kind, x, y, heading, 0, 'kept', n.t);
  // A small sea hardly stirs the Great Ship.
  const stirred = ship.kind === 'liner' ? 0.45 : 1;
  const yaw = (moving ? Math.sin(n.t * (lost ? 2.6 : 1.7) * stirred + ship.id * 2) * (lost ? 0.2 : 0.05) : lost ? 0.12 : 0) * stirred;
  vessel(pen, ship.kind, x, y, heading, yaw, lost ? 'lost' : 'sailing', n.t);
}

/** Each is a small hull with somebody at the oars, and the ring round her is cut shorter as they come. */
export function boats(pen: Pen, { ship, x, y }: Afloat, { boats: all, left }: Rescue, clock: number): void {
  pen.stand(x, y);
  pen.arc(0, 0, HULL_LENGTH[ship.kind] / 2 + 21, 7.5, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.yellow);
  const body = [-19, -7, -13, 3, -8, 5, 8, 5, 13, 3, 19, -7, 11, -3, -11, -3];
  for (const [i, b] of all.entries()) {
    const pull = Math.sin(clock * 4 + i * 1.3) * 5;
    pen.stand(b.x, b.y, 0, Math.cos(b.heading) < 0 ? -1.15 : 1.15, 1.15);
    const oar = [3, -6, -9 + pull, 12];
    for (const [tint, grow] of [[INK.key, 5], [INK.yellow, 0]] as const) {
      pen.line(1, -4, -1, -10, 5 + grow, tint);
      pen.disc(-1, -15, 3.2 + grow / 2, tint);
      if (grow) pen.path(body, grow + 1, tint, 1, 1, true);
      pen.fill(body, tint);
    }
    pen.path(oar, 5.4, INK.key);
    pen.path(oar, 2.4, INK.yellow);
  }
  pen.home();
}

/** Seconds a stroke of rain is seen for, and how far it falls in that time. */
const FALL = { lasts: 0.5, by: 150 };
/** Rain driving across the block in long thin cuts, each somewhere else every time. */
export const rain: Marks['rain'] = (pen, strength, clock, lean) => {
  const some = (n: number): number => {
    const v = Math.sin(n * 78.233 + 1.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const k = pen.stature;
  const [dx, dy] = [0.34 * lean, 0.94];
  for (let i = 0; i < 130; i++) {
    const at = clock / FALL.lasts + some(i);
    const n = i * 31.7 + Math.floor(at) * 7.3;
    const t = at % 1;
    const x = some(n) * (WORLD_W + 200) - 100 + dx * FALL.by * t;
    const y = some(n + 0.5) * (WORLD_H + 200) - 200 + dy * FALL.by * t;
    const l = (34 + 34 * some(n + 0.9)) * k;
    pen.gouge(x + dx * l, y + dy * l, x, y, 3.6 * k * strength * Math.min(1, 4 * t, 4 * (1 - t)), INK.quiet);
  }
};

/** A cord of light from the lantern, and a ring round the ship that is cut shorter as the time runs out. */
export function minding(pen: Pen, e: Vec2, { x, y }: Vec2, length: number, left: number): void {
  const k = pen.stature;
  const r = length / 2 + 34 * k;
  const a = Math.atan2(y - e.y, x - e.x);
  const far = Math.hypot(x - e.x, y - e.y) - r;
  if (far > 30) pen.dash([e.x + Math.cos(a) * 20, e.y + Math.sin(a) * 20, e.x + Math.cos(a) * far, e.y + Math.sin(a) * far], 3.4 * k, INK.spark, 5 * k, 11 * k);
  pen.ring(x, y, r, 11 * k, INK.key);
  pen.ring(x, y, r, 1.6 * k, INK.spark);
  pen.arc(x, y, r, 6 * k, -Math.PI / 2, -Math.PI / 2 + TAU * left, INK.spark);
}

export function hand(pen: Pen, { x, y, holding, lamp: e }: HandPose, clock: number): void {
  if (e) {
    const { cos: c, sin: s, far, line, clear } = e;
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
    pen.at(x, y);
    const r = holding ? 13 + Math.sin(clock * 6) * 1.2 : 13;
    pen.ring(0, 0, r, holding ? 8.5 : 7, INK.key, clear ? 1 : 0.7);
    pen.ring(0, 0, r, holding ? 5 : 3.4, INK.spark, clear ? 1 : 0.7);
    if (holding) pen.disc(0, 0, 4, INK.spark);
  } else pen.at(x, y);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const [from, to] = holding ? [18, 31] : [18, 28];
    pen.gouge(Math.cos(a) * to, Math.sin(a) * to, Math.cos(a) * from, Math.sin(a) * from, 8, INK.key);
    pen.gouge(Math.cos(a) * to, Math.sin(a) * to, Math.cos(a) * from, Math.sin(a) * from, 5, INK.spark, e ? 1 : 0.6);
  }
  pen.home();
}

export const LIFE = {
  flash: 0.6, home: 2.4, refloat: 1.9, foundered: 2.6, aground: 1.2, lost: 0.8, crossed: 1, woken: 0.8, out: 2.4, low: 1.8, relit: 1.5,
  greatHome: 4.6, greatLost: 4.4,
} as const satisfies EffectLives;
export const SHOUTS = {
  refloat: 'Afloat!', foundered: 'Lost', aground: 'Aground!', out: 'Out!', low: 'Low', relit: 'Lit!', greatHome: 'Home!', greatLost: 'Lost',
} as const satisfies EffectWords;

/** How far out from her the mark for what became of the Great Ship is solid, in world units, for its word to keep clear of. */
export const GREAT = { greatHome: 56, greatLost: 84 } as const;
/** Flags are out for the Great Ship: rays in two inks, and a second salvo when the first is spent. */
function greatHome(pen: Pen, e: Effect, t: number): void {
  const salvo = (from: number, lasts: number, reach: number): void => {
    const u = (t - from) / lasts;
    if (u < 0 || u >= 1) return;
    const out = e.still ? 1 : 1 - (1 - u) ** 3;
    const b = e.still ? 0 : Math.floor(e.age * 9);
    const cut = (i: number): number => 0.35 + 0.65 * (((i * 17 + b * 3 + e.id) % 13) / 12);
    pen.burst(e.x, e.y, 34 + reach * 0.5 * out, 60 + reach * out, 40, 17 * (1 - u), INK.main, cut, 1, e.id);
    pen.burst(e.x, e.y, 26 + reach * 0.32 * out, 44 + reach * 0.62 * out, 30, 13 * (1 - u), INK.spark, cut, 1, e.id + 0.1);
  };
  if (e.still) return salvo(0, 1, 170);
  salvo(0, 0.6, 170);
  salvo(0.34, 0.66, 230);
}

/** The sea closes over her in a wider hole than any other ship leaves, and in it the lanterns go out one by one. */
function greatLost(pen: Pen, e: Effect, t: number): void {
  const b = e.still ? 0 : Math.floor(e.age * 9);
  const out = e.still ? 1 : 1 - (1 - t) ** 3;
  const thin = Math.max(0, 1 - t * 1.05);
  const k = pen.stature;
  const hole = GREAT.greatLost * k * (e.still ? 1 : Math.min(1, t * 9)) * (1 - Math.max(0, t - 0.86) / 0.14);
  pen.burst(e.x, e.y, hole * 0.9, hole + 60 + 110 * out, 44, 20 * thin, INK.danger, (i) => 0.35 + 0.65 * (((i * 17 + b * 3 + e.id) % 13) / 12), 1, e.id);
  if (hole < 2) return;
  pen.disc(e.x, e.y, hole, INK.key);
  if (hole < 76 * k) return;
  wreck(pen, e.x, e.y - 24 * k, 1.35, 1);
  const n = LAST.ship.lanterns;
  for (let i = 0; i < n; i++) lanternMark(pen, e.x + (i - (n - 1) / 2) * 36 * k, e.y + 42 * k, 1.05, t < 0.2 + (0.4 * i) / n);
}

/** Rays fly outward and wear thin: nothing here fades, it is cut away. */
export function effect(pen: Pen, e: Effect, t: number, out: number): void {
  const b = Math.floor(e.age * 9);
  const thin = Math.max(0, 1 - t * 1.1);
  const rays = (from: number, to: number, count: number, width: number, tint: Ink): void => {
    if (thin > 0) pen.burst(e.x, e.y, from, to, count, width * thin, tint, (i) => 0.35 + 0.65 * (((i * 17 + b * 3 + e.id) % 13) / 12), 1, e.id);
  };
  if (e.type === 'greatHome') greatHome(pen, e, t);
  else if (e.type === 'greatLost') greatLost(pen, e, t);
  else if (e.type === 'flash') rays(28 + 10 * out, 40 + 18 * out, 14, 4.5, INK.spark);
  else if (e.type === 'lost') pen.ring(e.x, e.y, 46 - 14 * out, 5 * thin, INK.danger);
  else if (e.type === 'crossed') {
    // The two bearings laid down from the lamps, crossing where the ship is.
    for (const [tint, grow] of [[INK.key, 5], [INK.spark, 0]] as const) {
      for (const a of e.toward) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const width = 15 * thin + grow * Math.min(1, thin * 3);
        pen.gouge(e.x + c * (100 + 80 * out), e.y + s * (100 + 80 * out), e.x + c * 34, e.y + s * 34, width, tint);
        pen.gouge(e.x - c * (62 + 40 * out), e.y - s * (62 + 40 * out), e.x - c * 34, e.y - s * 34, width, tint);
      }
    }
  } else if (e.type === 'woken') pen.ring(e.x, e.y, BUOY_RADIUS * (1 + (GIFT.wokenReach - 1) * out), 7 * thin, INK.spark);
  else if (e.type === 'home') {
    rays(26 + 70 * out, 44 + 110 * out, 28, 11, INK.main);
    rays(20 + 44 * out, 30 + 70 * out, 20, 8, INK.spark);
  } else if (e.type === 'refloat') {
    rays(34 + 60 * out, 70 + 170 * out, 40, 15, INK.yellow);
    rays(26 + 40 * out, 40 + 90 * out, 26, 9, INK.paper);
  } else if (e.type === 'out' || e.type === 'low') {
    // What light there was draws in to the lantern, and where it goes out altogether smoke comes off the wick.
    const shut = Math.max(0, 1 - t * 2.2);
    if (shut > 0) pen.burst(e.x, e.y, 24, 34 + 74 * shut, 22, 9 * shut, INK.spark, (i) => 0.35 + 0.65 * (((i * 17 + b * 3) % 13) / 12), 1, e.id);
    if (e.type === 'out') for (let i = 0; i < 5; i++) {
      const u = t * 1.5 - i * 0.1;
      if (u > 0 && u < 1) pen.disc(e.x + Math.sin(u * 5 + i) * 9 + u * 12, e.y - (26 + u * 62) * pen.stature, (3 + 8 * Math.sin(u * Math.PI)) * pen.stature, INK.quiet);
    }
  } else if (e.type === 'relit') {
    rays(26 + 20 * out, 40 + 90 * out, 26, 10, INK.spark);
    rays(24 + 10 * out, 30 + 46 * out, 18, 7, INK.paper);
  } else if (e.type === 'aground') rays(38 + 30 * out, 70 + 90 * out, 30, 12, INK.danger);
  else {
    // The sea closes: a black hole punched in the print, with red torn out round it.
    const hole = 44 * Math.min(1, t * 6) * (1 - Math.max(0, t - 0.7) / 0.3);
    rays(40 + 26 * out, 100 + 130 * out, 36, 17, INK.danger);
    if (hole > 1) pen.disc(e.x, e.y, hole, INK.key);
    wreck(pen, e.x, e.y, 1 + 1.6 * (1 - Math.min(1, t * 5)) ** 2, 1);
  }
}
