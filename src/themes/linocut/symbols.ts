// Stamps for everything the keeper builds, and for what the sea keeps. Towers, houses and
// ships stand upright, as on an old picture map: a lamp's light leaves from its lantern.
import { CELL, TAU } from '../../game/tuning';
import type { LensKind, ShipKind, Vec2 } from '../../game/types';
import type { World } from '../../game/world';
import type { Due } from '../../render/due';
import type { Field } from '../../render/field';
import type { Spell } from '../../render/failing';
import type { Ink } from '../../render/ink';
import { seaward } from '../../render/lay';
import type { Lettering } from '../../render/names';
import { arcPoints, type Pen } from '../../render/Pen';
import type { Tower } from '../../render/print';
import type { HullLengths } from '../../render/sailing';
import { layTrack, type TrackMap } from '../../render/track';
import { INK } from './palette';

/** Repeatable scatter for cuts that should not look ruled. */
const chance = (i: number): number => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Cuts redrawn a few times a second, the way a print shivers when it is animated. */
export const boil = (time: number): number => Math.floor(time * 6);

const TALL = 1.22;
/** Ground each symbol covers, for names to keep off. */
export const STANDS: Lettering['stands'] = { lamp: [26, 38, 22], mirror: [21, 21, 21], buoy: [19, 37, 20], field: [21, 21, 21] };
export const TALLEST = 1.5;
/** How far below the middle of its cell a tower's foot is set, in world units: the rock under it ends with the cell. */
const FOOTING = 17.4;
/** An enlarged tower grows upward from its foot, but no further than keeps the light inside the lantern. */
const RISE = 13;
const ROCK = [-19.5, 3, -18, -1.6, -15.4, -4.6, -10, -6, 11, -6, 15.6, -3.2, 17, -3.4, 19.5, 2.6, 10, 2.2, -7, 2.8];
const ROOM = [-7, -7, 7, -7, 7, 7, -7, 7];
const DOME = [-9.5, -6, -5, -13.5, 0, -17, 5, -13.5, 9.5, -6];
/** How far a ray that would be lost behind its own tower shows beyond the foot, in world units. */
const PAST = 34;
const RAYS: Readonly<Record<LensKind, readonly [number, number]>> = { standard: [60, 8], twin: [50, 7], long: [84, 6.5] };

/** How far an enlarged tower lifts its lantern, in world units. */
const lifted = (pen: Pen, base: number): number => Math.min(RISE, base * (pen.stature - 1));

/** Hot cuts bursting from the lantern. */
export function glow(pen: Pen, { x, y, drop, alpha, lit, time }: Tower): void {
  if (lit <= 0.02) return;
  const b = boil(time);
  pen.stand(x, y - lifted(pen, drop + FOOTING), 0, TALL).alpha(alpha);
  pen.burst(0, 0, 13, 48, 26, 5.4, INK.yellow, (i) => lit * (0.25 + 0.75 * chance(i * 3 + b)), 1, 0.1);
  pen.alpha(1).home();
}

/** By day the hot cuts show where it will point. */
export function lighthouse(pen: Pen, { x, y, drop, bearing, lens, live, alpha, lit }: Tower): void {
  const beams = lens === 'twin' ? 2 : 1;
  const k = TALL * pen.stature;
  const base = drop + FOOTING;
  const rise = lifted(pen, base);
  const top = y - rise;
  const foot = (base + rise) / k;
  const tower = [-8, 11, 8, 11, 12.5, foot, -12.5, foot];
  pen.stand(x, top, 0, TALL).alpha(alpha);
  if (live && lit <= 0.02) {
    const [length, width] = RAYS[lens];
    for (let i = 0; i < beams; i++) {
      const facing = bearing + (i * TAU) / beams;
      pen.stand(x, y, facing, TALL);
      // 1 where it points straight down its own tower, which would hide it: the rays then begin at the foot.
      const down = Math.max(0, Math.min(1, (Math.sin(facing) - 0.88) / 0.08));
      const past = Math.max(0, base + PAST - length * k) / k;
      for (const [turn, reach, w] of [[0, length, width], [-0.24, length * 0.68, width * 0.8], [0.24, length * 0.68, width * 0.8]] as const) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const l = reach + down * (past + (length - reach) * 0.6);
        const from = 17 + down * (base / k - 17);
        pen.gouge(c * l + 2, s * l, c * (from - 3), s * (from - 3), w + 5.5, INK.key);
        pen.gouge(c * l, s * l, c * from, s * from, w, INK.yellow);
      }
    }
    pen.stand(x, top, 0, TALL);
  }

  // At night a tower without its light sinks back into the dark.
  const [stone, paint] = live ? [INK.paper, INK.red] : [INK.wall, INK.roof];
  const narrow = pen.stature ** -0.6;
  const rock = ROCK.map((v, i) => (i % 2 ? foot + v : v * narrow));
  pen.path(rock, 4, INK.clear, 1, 1, true);
  pen.fill(rock, INK.key);

  // Cut round the whole tower first, so it stands clear of whatever is behind it.
  pen.path(tower, 9, INK.key, 1, 1, true);
  pen.path(DOME, 6, INK.key, 1, 1, true);
  pen.path(ROOM, 6, INK.key, 1, 1, true);
  pen.fill(tower, stone);
  const band = (t0: number, t1: number, tint: Ink): void => {
    const h = (t: number): number => 8 + 4.5 * t;
    const v = (t: number): number => 11 + (foot - 11) * t;
    pen.fill([-h(t0) + 1.2, v(t0) + 1.4, h(t0) + 1.2, v(t0) - 1.4, h(t1) + 1.2, v(t1) - 1.4, -h(t1) + 1.2, v(t1) + 1.4], tint);
  };
  if (lens === 'twin') {
    band(0.1, 0.28, paint);
    band(0.42, 0.6, paint);
    band(0.74, 0.92, paint);
  } else if (lens === 'long') band(0.3, 0.98, paint);
  else {
    band(0.12, 0.38, paint);
    band(0.64, 0.92, paint);
  }
  // The shaded side, in three slips of the knife.
  for (const [a, b, c, d, w] of [[7, 13, 11, 3, 3.4], [4.6, 20, 7.4, 2, 2.2], [2.4, 30, 3.6, 1, 1.6]] as const) pen.gouge(c, foot - d, a, b, w, INK.key);
  pen.fill([-12, 7, 12, 7, 11, 12, -11, 12], INK.key);
  pen.fill([-10, 8.2, 10, 8.2, 9.4, 9.8, -9.4, 9.8], stone);
  pen.fill(ROOM, live ? INK.yellow : INK.key);
  if (live) pen.fill([-3, -6, 3, -6, 3, 6, -3, 6], INK.paper);
  for (const m of [-4.6, 0, 4.6]) pen.path([m, -7, m, 7], 1.5, INK.key);
  pen.fill(DOME, paint);
  pen.gouge(-6.5, -7.6, -1, -14, 2.2, stone);
  pen.path([0, -16, 0, -23], 2.6, INK.key);
  if (!live) {
    pen.path([-14, foot - 7, 14, -10], 8, INK.key);
    pen.path([-13, foot - 9, 13, -8], 3.6, INK.red);
  }
  pen.alpha(1).home();
}

/** Rope wound round the tower, and from its lantern a taut line, knotted, that keeps the light from turning. */
export function lashing(pen: Pen, { x, y, drop, bearing }: Pick<Tower, 'x' | 'y' | 'drop' | 'bearing'>): void {
  const base = drop + FOOTING;
  const rise = lifted(pen, base);
  const foot = (base + rise) / (TALL * pen.stature);
  pen.stand(x, y - rise, 0, TALL);
  const rope = (p: readonly number[]): void => {
    pen.path(p, 8.4, INK.key);
    pen.path(p, 4.6, INK.spark);
    pen.dash(p, 4.6, INK.key, 1.2, 4.2);
  };
  for (const k of [0.3, 0.52, 0.74]) {
    const v = 11 + (foot - 11) * k;
    const h = 11.6 + 4 * k;
    rope([-h, v + 2, h, v - 2]);
  }
  pen.stand(x, y, bearing, TALL);
  rope([17, 0, 54, 0]);
  rope([60, 0, 74, -10]);
  rope([60, 0, 74, 10]);
  pen.disc(58, 0, 9.4, INK.key);
  pen.ring(58, 0, 5.4, 4, INK.spark);
  pen.home();
}

export const CLOCK = 20;
/** A clock face with the dark hours cut out of it: whole where the lamp is out, and in slivers where it burns low. */
export function clock(pen: Pen, x: number, y: number, { how, from, to }: Spell, now: number | null): void {
  const r = CLOCK - 5.6;
  const at = (t: number): number => t * TAU - Math.PI / 2;
  pen.stand(x, y);
  pen.disc(0, 0, CLOCK, INK.key);
  pen.disc(0, 0, r + 2.8, INK.dial);
  if (how === 'out') pen.fill([0, 0, ...arcPoints(0, 0, r + 0.6, at(from), at(to))], INK.key);
  else {
    const n = Math.max(3, Math.round((to - from) * 15));
    for (let i = 0; i < n; i++) {
      const [a, b] = [i + 0.2, i + 0.8].map((k) => at(from + ((to - from) * k) / n));
      pen.fill([0, 0, Math.cos(a!) * (r + 0.6), Math.sin(a!) * (r + 0.6), Math.cos(b!) * (r + 0.6), Math.sin(b!) * (r + 0.6)], INK.key);
    }
  }
  // Midnight and the ends of the night, and by night a hand.
  for (const t of [0, 0.25, 0.5, 0.75]) {
    const [c, s] = [Math.cos(at(t)), Math.sin(at(t))];
    pen.line(c * (r - (t === 0 ? 5 : 3)), s * (r - (t === 0 ? 5 : 3)), c * r, s * r, t === 0 ? 3 : 2, t > from && t < to && how === 'out' ? INK.dial : INK.key);
  }
  if (now !== null) {
    const [c, s] = [Math.cos(at(now)), Math.sin(at(now))];
    pen.line(0, 0, c * (r - 2), s * (r - 2), 5.4, INK.key);
    pen.line(0, 0, c * (r - 2), s * (r - 2), 2.6, INK.main);
  }
  pen.home();
}

export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha: number): void {
  pen.alpha(alpha).stand(x, y, facing);
  if (glow !== null) {
    for (const t of [-0.3, 0, 0.3]) {
      const c = Math.cos(t);
      const s = Math.sin(t);
      const l = (t === 0 ? 44 : 34) * (0.7 + 0.3 * glow);
      pen.gouge(c * l + 2, s * l, c * 10, s * 10, 11, INK.key);
      pen.gouge(c * l, s * l, c * 13, s * 13, 6, INK.yellow);
    }
  }
  const back = [-15, 0, -6, -9, 4, -15, 8, -17, 8, 17, 4, 15, -6, 9];
  pen.path(back, 5, INK.key, 1, 1, true);
  pen.fill(back, INK.red);
  pen.gouge(-11, -1, 2, -11, 2.6, INK.paper);
  pen.path([10, -20, 6, -7, 6, 7, 10, 20], 9, INK.key);
  pen.path([10, -18, 6.4, -7, 6.4, 7, 10, 18], 4.4, INK.paper);
  pen.alpha(1).home();
}

/** Bell buoy on its mooring, with earshot rippling out: hot, and from every side, while light has it awake. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha: number, earshot: number, awake: boolean): void {
  pen.alpha(alpha);
  const tint = awake ? INK.spark : INK.main;
  const cuts = Math.round(earshot * 0.344);
  for (let i = 0; i < cuts; i++) {
    const a = (i / cuts) * TAU;
    pen.brush(arcPoints(x, y, earshot, a, a + (TAU / cuts) * 0.55), awake ? 2.4 : 1.4, awake ? 6 : 3.6, tint);
  }
  if (moving && earshot > 0) {
    for (const o of awake ? [0, 0.25, 0.5, 0.75] : [0, 0.5]) {
      const t = (time / 4 + o) % 1;
      const r = 22 + (earshot - 24) * t;
      for (const s of awake ? [-0.5, 1.07, 2.64, 4.21] : [-0.5, Math.PI - 0.5]) pen.brush(arcPoints(x, y, r, s, s + 1), 0.6, 4.6 * (1 - t), tint);
    }
  }
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.16 : earshot > 0 ? 0.08 : 0;
  pen.stand(x, y + 9 * pen.stature, lean, 1.25);
  const body = [-12, 0, -9, -7, -5, -8, -3, -25, 3, -25, 5, -8, 9, -7, 12, 0, 7, 6, -7, 6];
  pen.path(body, 5, INK.clear, 1, 1, true);
  pen.path(body, 2.6, INK.key, 1, 1, true);
  pen.fill([-12, 0, -9, -7, 9, -7, 12, 0, 7, 6, -7, 6], INK.red);
  pen.fill([-5, -7, -3, -25, 3, -25, 5, -7], INK.paper);
  pen.path([-4, -16, 4, -16], 2.4, INK.key);
  pen.fill([0, -15, 3, -9, -3, -9], INK.key);
  pen.fill([-5, -25, 0, -35, 5, -25], INK.red);
  pen.path([-5, -25, 0, -35, 5, -25], 2, INK.key, 1, 1, true);
  pen.gouge(-8, -2, 5, -4, 2.2, INK.paper);
  pen.alpha(1).home();
}

export function colza(pen: Pen, x: number, y: number, alpha: number): void {
  const h = CELL / 2 - 1;
  pen.at(x, y).alpha(alpha);
  pen.fill([-h, -h + 0.8, h - 0.6, -h, h, h - 0.7, -h + 0.9, h], INK.crop);
  // Furrows run on from one field into the next; the crop stands in heads between them.
  for (let i = 0; i < 4; i++) {
    const t = -14.2 + i * 9.6;
    pen.brush([t, -h, t + 0.7, -5, t - 0.6, 7, t, h], 2.8, 3.8, INK.key);
    for (let k = 0; k < 4; k++) pen.gouge(t + 1, -14 + k * 9.6, t + 6.4, -17.5 + k * 9.6, 2.5, INK.key);
  }
  pen.path([-h, -h + 0.8, h - 0.6, -h, h, h - 0.7, -h + 0.9, h], 2.6, INK.key, 1, 1, true);
  pen.alpha(1).home();
}

/** A furrow carried on from the field to the tower's foot, with an ear of the crop at the end of it. */
export function feed(pen: Pen, f: Vec2, foot: Vec2, alpha: number): void {
  const a = Math.atan2(foot.y - f.y, foot.x - f.x);
  const l = Math.hypot(foot.x - f.x, foot.y - f.y);
  pen.at(f.x, f.y, a).alpha(alpha);
  pen.path([2, 0, l - 6, 0], 15, INK.key);
  pen.path([2, 0, l - 6, 0], 8, INK.yellow);
  for (let t = 5; t < l - 8; t += 9) for (const s of [-1, 1]) pen.gouge(t, 0, t + 7, s * 4.4, 2.6, INK.key);
  pen.alpha(1).home();
}

/** The line that feeds a lamp: rails and heavy ties. */
const GAUGE = { bed: 9, rail: 2, tie: 4.2, tieWidth: 2.6 };
export const track = (pen: Pen, cells: TrackMap, fresh: boolean): void =>
  layTrack(pen, cells, GAUGE, INK.key, fresh ? INK.yellow : INK.track);

export function jetty(pen: Pen, f: Field, x: number, y: number, alpha: number): void {
  const { angle, reach } = seaward(f, x, y);
  const end = reach + 18;
  pen.at(x, y, angle).alpha(alpha);
  pen.path([8, 0, end, 0], 11, INK.key);
  pen.path([end, -11, end, 11], 11, INK.key);
  pen.path([8, 0, end, 0], 6, INK.track);
  pen.path([end, -9, end, 9], 5.6, INK.track);
  for (let t = 14; t < end - 3; t += 7) pen.path([t, -3.4, t, 3.4], 1.8, INK.key);
  pen.alpha(1).home();
}

/** Offset inland from the quay, along it, width, height, and whether the gable faces us. */
const HOUSES = [
  [38, -34, 17, 13, 1], [40, 26, 18, 13, 0], [24, -14, 18, 14, 0], [44, -4, 13, 27, 2],
  [22, 12, 16, 13, 1], [14, -36, 15, 11, 0], [18, 38, 17, 12, 1],
] as const;

export function harbour(pen: Pen, w: World, f: Field, time: number, night: boolean): void {
  const { x, y } = w.harbour;
  const { angle, reach } = seaward(f, x, y);
  // Two moles reaching out to hold the water still, with a lantern on each head.
  pen.at(x, y, angle);
  for (const side of [-1, 1]) {
    const arm = [reach - 8, side * 36, reach + 18, side * 34, reach + 36, side * 17];
    pen.path(arm, 13, INK.key);
    pen.path(arm, 6.4, INK.track);
  }
  pen.path([reach - 6, -38, reach - 6, 38], 8, INK.key);
  pen.path([reach - 6, -34, reach - 6, 34], 3, INK.track);
  for (const side of [-1, 1]) {
    if (night) pen.burst(reach + 36, side * 17, 6, 19, 10, 3, INK.yellow, (i) => 0.4 + 0.6 * chance(i + boil(time) + side));
    pen.disc(reach + 36, side * 17, 7, INK.key);
    pen.disc(reach + 36, side * 17, 4.2, INK.spark);
  }
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const town = HOUSES.map(([back, along, hw, hh, kind], i) => {
    const r = reach - 5 - back;
    return { px: x + c * r - n * along, py: y + n * r + c * along, a: hw / 2, hh, kind, i };
  }).sort((p, q) => p.py - q.py);
  for (const { px, py, a, hh, kind, i } of town) {
    pen.at(px, py + 6, (chance(i) - 0.5) * 0.09);
    const lit = night && i % 3 !== 1;
    const window = (wx: number, wy: number): void => pen.fill([wx - 1.9, wy - 2.4, wx + 1.9, wy - 2.4, wx + 1.9, wy + 2.4, wx - 1.9, wy + 2.4], lit ? INK.window : INK.key);
    const wall = [-a, -hh, a, -hh, a, 0, -a, 0];
    const roof = kind === 2 ? [-a - 1, -hh, 0, -hh - 22, a + 1, -hh]
      : kind === 1 ? [-a - 2, -hh, 0, -hh - 11, a + 2, -hh] : [-a - 2, -hh, -a + 3, -hh - 9, a - 3, -hh - 9, a + 2, -hh];
    pen.path(wall, 5.5, INK.key, 1, 1, true);
    pen.path(roof, 5.5, INK.key, 1, 1, true);
    pen.fill(wall, INK.wall);
    pen.fill([a - 4, -hh, a, -hh, a, 0, a - 1.5, 0], INK.key);
    pen.fill(roof, INK.roof);
    pen.gouge(-a + 1, -hh - 1.8, a * 0.3, -hh - 4.6, 2.2, INK.key);
    window(kind === 1 || kind === 2 ? -1 : -a + 4.5, -hh * 0.52);
    if (kind === 0) window(1.6, -hh * 0.52);
  }
  pen.home();
}

/** What a lost ship leaves: a bow and a broken mast in a ring of torn water. */
export function wreck(pen: Pen, x: number, y: number, scale: number, alpha: number): void {
  pen.stand(x, y, 0, scale).alpha(alpha);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU;
    const r = 27 + 5 * chance(i);
    pen.gouge(Math.cos(a) * r, Math.sin(a) * r * 0.72 + 5, Math.cos(a) * 21, Math.sin(a) * 15 + 5, 5, INK.red);
  }
  const bow = [-15, 9, -10, -3, 14, -19, 11, 9];
  pen.path(bow, 6, INK.clear, 1, 1, true);
  pen.path([-3, -2, -13, -25], 9, INK.clear);
  pen.path([-3, -2, -13, -25], 4, INK.main);
  pen.path([-16, -12, -3, -18], 3, INK.main);
  pen.fill(bow, INK.main);
  pen.gouge(-8, 1, 10, -11, 3, INK.clear);
  pen.gouge(-9, 6, 9, -2, 2.4, INK.clear);
  for (const s of [-1, 1]) pen.gouge(s * 19, 12, s * 2, 10, 4, INK.main);
  pen.alpha(1).home();
}

export const HULL_LENGTH: HullLengths = { sloop: 52, packet: 64, freighter: 74, derelict: 74, liner: 114 };
const SIZE = 1.3;

interface Rig {
  readonly hull: number[];
  readonly sails: readonly number[][];
  readonly masts: readonly (readonly [number, number, number])[];
  /** Those under steam: the middle of each funnel's foot, how high that is, and how tall and wide the funnel. */
  readonly funnels?: readonly (readonly [number, number, number, number])[];
}
/** Drawn heading right, with the waterline a little below the ship's true position. */
const RIGS: Readonly<Record<ShipKind, Rig>> = {
  sloop: {
    hull: [-19, 1, -8, 3.4, 8, 3, 22, -1, 15, 11, -14, 11],
    sails: [[1, -31, -3, -20, -17, -3, 1, -1.5], [5, -28, 11, -14, 19, -4, 5, -1.5]],
    masts: [[2.6, 2, -33]],
  },
  packet: {
    hull: [-25, -2, -12, 3.4, 12, 3, 29, -3, 20, 10, -19, 10],
    sails: [[-9, -30, -12, -20, -23, -4, -9, -2], [7, -34, 3, -20, -5, -3, 7, -2], [11, -31, 17, -17, 26, -6, 11, -2]],
    masts: [[-7, 2, -32], [9, 2, -36]],
  },
  freighter: {
    hull: [-30, -4, -21, 2, 14, 2, 32, -5, 26, 12, -25, 12],
    sails: [[-20, -17, -4, -17, -4, 0, -20, 0], [14, -9, 22, -9, 22, 0, 14, 0]],
    masts: [[9, 1, -24]],
    funnels: [[-11.5, -17, 12, 8]],
  },
  // Bare masts, one of them snapped, and a rag of sail left on a yard that hangs askew.
  derelict: {
    hull: [-25, 12, -32, -10, -24, -9, -21, 1, 13, 2.4, 31, -3, 24, 12],
    sails: [[-19, -26, -6, -23, -8, -13, -10, -16, -13, -7, -16, -16]],
    masts: [[-10, 1, -36], [9, 2, -20]],
  },
  // Deck upon deck, and four funnels in a row.
  liner: {
    hull: [-44, -7, -37, -1, 31, -1, 46, -9, 39, 14, -37, 14],
    sails: [[-33, -9, 27, -9, 30, 0, -33, 0], [-27, -17, 18, -17, 21, -9, -27, -9]],
    masts: [[-37, -1, -31], [33, -2, -38]],
    funnels: [[-21, -17, 17, 7], [-10, -17, 17, 7], [1, -17, 17, 7], [12, -17, 17, 7]],
  },
};
/** Rows of windows, each from one end to the other: how high it is, and how many. */
const PORTS = [[-29, 24, -4.6, 9], [-23, 15, -13, 7], [-33, 35, 6, 11]] as const;

export type Fate = 'sailing' | 'lost' | 'aground' | 'kept';

/** Solid and pale while it knows its course; hollow and red once it does not; hollow and dim where flat water has it. Without a `time` no smoke is up. */
export function vessel(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, tilt: number, fate: Fate, time: number | null = 0, size = SIZE): void {
  const rig = RIGS[kind];
  const flip = Math.cos(heading) < 0 ? -1 : 1;
  const rise = Math.asin(Math.sin(heading)) * 0.16;
  pen.stand(x, y, flip * rise + tilt, flip * size, size);
  const lost = fate !== 'sailing';
  const tint = fate === 'kept' ? INK.quiet : INK.red;
  const all = [rig.hull, ...rig.sails];
  for (const p of all) pen.path(p, 8, INK.clear, 1, 1, true);
  for (const p of all) pen.path(p, 4.4, lost ? tint : INK.key, 1, 1, true);
  for (const [n, [fx, fy, tall, wide]] of (rig.funnels ?? []).entries()) {
    const funnel = [fx - wide / 2, fy - tall, fx + wide / 2 - 1, fy - tall, fx + wide / 2, fy, fx - wide / 2 - 0.5, fy];
    pen.path(funnel, 7, INK.clear, 1, 1, true);
    pen.fill(funnel, lost ? INK.key : INK.red);
    pen.path(funnel, 2.2, lost ? tint : INK.key, 1, 1, true);
    // Where there are several the smoke of every other one is enough.
    if (!lost && time !== null && n % 2 === 0) for (let i = 0; i < 3; i++) {
      const t = (time * 0.35 + i / 3 + n * 0.21) % 1;
      pen.disc(fx - 1.5 - t * 22, fy - tall - 4 - t * 15 - i, 2.4 + 4.2 * Math.sin(t * Math.PI), INK.main);
    }
  }
  if (kind === 'derelict') for (const spar of [[-23, -28, 3, -22], [9, -20, 20, -6]]) {
    pen.path(spar, 7, INK.clear);
    pen.path(spar, 2.8, lost ? tint : INK.main);
  }
  for (const [mx, a, b] of rig.masts) pen.path([mx, a, mx, b], 2.8, lost ? tint : INK.main);
  pen.fill(rig.hull, lost ? tint : INK.main);
  for (const p of rig.sails) pen.fill(p, lost ? INK.key : INK.sail);
  if (lost) {
    for (const p of rig.sails) pen.path(p, 2.8, tint, 1, 1, true);
    return void pen.home();
  }
  if (kind === 'liner') {
    // Every window is lit, along the decks and in a dark band down the length of her.
    for (const p of rig.sails) pen.path(p, 1.8, INK.key, 1, 1, true);
    pen.path([-38, 6, 40, 6], 7, INK.key);
    for (const [from, to, high, count] of PORTS) {
      for (let i = 0; i < count; i++) pen.disc(from + ((to - from) * i) / (count - 1), high, 2, INK.port);
    }
    return void pen.home();
  }
  // Two cuts along the planking and one down each sail.
  const l = HULL_LENGTH[kind] / 2 / SIZE;
  pen.gouge(-l + 6, 6, l * 0.62, 4.6, 2.6, INK.clear);
  for (const p of rig.sails) {
    const bx = (p[4]! + p[6]!) / 2;
    if (kind !== 'freighter') pen.gouge(bx * 0.7 + p[0]! * 0.3, -5, p[0]! * 0.9 + bx * 0.1, p[1]! * 0.62, 2.2, INK.key);
  }
  if (kind === 'derelict') for (const rib of [-15, -8, -1, 6, 13]) pen.gouge(rib, 10.5, rib + 1, 2.6, 3.4, INK.key);
  if (kind === 'freighter') for (const wx of [-17, -12, -7]) pen.fill([wx - 1.4, -13, wx + 1.4, -13, wx + 1.4, -9, wx - 1.4, -9], INK.key);
  pen.home();
}

/** Half the width and height of her card. */
export const DUE = [47, 31] as const;
const SMALL = 0.8;
/** The Great Ship on a card of her own, with a corner of it pointing to the channel she comes in by. */
export function due(pen: Pen, { x, y, at, heading }: Due, alpha: number): void {
  const k = pen.stature;
  const [w, h] = DUE;
  const toward = Math.atan2(at.y - y, at.x - x);
  // To the edge of the lane, no further, in the card's own measure.
  const far = Math.hypot(at.x - x, at.y - y) / k - 9;
  const [c, s] = [Math.cos(toward), Math.sin(toward)];
  const tip = [-s * 11, c * 11, c * far, s * far, s * 11, -c * 11];
  const card = [-w, -h + 3, w - 2, -h, w, h - 2, -w + 3, h];
  pen.alpha(alpha).stand(x, y);
  for (const p of [tip, card]) pen.path(p, 6, INK.key, 1, 1, true);
  for (const p of [tip, card]) pen.fill(p, INK.paper);
  pen.path([-w + 6, h - 8, w - 6, h - 9], 2.4, INK.key);
  vessel(pen, 'liner', x, y + 11 * k, heading, 0, 'sailing', null, SMALL);
  pen.alpha(1).home();
}

/** One of the coast's lanterns, burning or out. */
export function lanternMark(pen: Pen, x: number, y: number, size: number, burns: boolean): void {
  pen.stand(x, y, 0, size);
  if (burns) pen.burst(0, 0, 9, 21, 12, 4, INK.yellow, (i) => 0.55 + 0.45 * chance(i));
  const glass = [-6, -6, 6, -6, 5, 9, -5, 9];
  pen.path(glass, 5, INK.key, 1, 1, true);
  pen.fill(glass, burns ? INK.yellow : INK.key);
  pen.path(glass, 2.4, burns ? INK.main : INK.quiet, 1, 1, true);
  const cap = [-8, -6, 0, -13, 8, -6];
  pen.fill(cap, burns ? INK.main : INK.quiet);
  pen.path([-8, 10, 8, 10], 3.4, burns ? INK.main : INK.quiet);
  pen.home();
}
