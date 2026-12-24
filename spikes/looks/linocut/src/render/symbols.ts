// Stamps for everything the keeper builds, and for what the sea keeps. Towers, houses and
// ships stand upright, as on an old picture map: a lamp's light leaves from its lantern.
import { BUOY_RADIUS, CELL, TAU } from '../game/tuning';
import type { Cell, LensKind, ShipKind } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK, type Ink } from './palette';
import { arcPoints, type Pen } from './Pen';

/** Repeatable scatter for cuts that should not look ruled. */
const chance = (i: number): number => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Cuts redrawn a few times a second, the way a print shivers when it is animated. */
export const boil = (time: number): number => Math.floor(time * 6);

const TALL = 1.22;
const TOWER = [-8, 11, 8, 11, 12.5, 47, -12.5, 47];
const ROCK = [-21, 55, -17, 46, -9, 43, 10, 43, 17, 47, 22, 55, 8, 58, -9, 58];
const ROOM = [-7, -7, 7, -7, 7, 7, -7, 7];
const DOME = [-9.5, -6, -5, -13.5, 0, -17, 5, -13.5, 9.5, -6];
const RAYS: Readonly<Record<LensKind, readonly [number, number]>> = { standard: [60, 8], twin: [50, 7], long: [84, 6.5] };

/** `lit` 0..1: how strongly the lantern burns. By day the hot cuts show where it will point. */
export function lighthouse(pen: Pen, x: number, y: number, bearing: number, lens: LensKind, live: boolean, alpha = 1, lit = 0, time = 0): void {
  const beams = lens === 'twin' ? 2 : 1;
  pen.at(x, y, 0, TALL).alpha(alpha);
  if (lit > 0.02) {
    const b = boil(time);
    pen.burst(0, 0, 13, 48, 26, 5.4, INK.yellow, (i) => lit * (0.25 + 0.75 * chance(i * 3 + b)), 1, 0.1);
  }
  if (live && lit <= 0.02) {
    const [length, width] = RAYS[lens];
    for (let k = 0; k < beams; k++) {
      pen.at(x, y, bearing + (k * TAU) / beams, TALL);
      for (const [turn, l, w] of [[0, length, width], [-0.24, length * 0.68, width * 0.8], [0.24, length * 0.68, width * 0.8]] as const) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const from = 17;
        pen.gouge(c * l + 2, s * l, c * (from - 3), s * (from - 3), w + 5.5, INK.key);
        pen.gouge(c * l, s * l, c * from, s * from, w, INK.yellow);
      }
    }
    pen.at(x, y, 0, TALL);
  }

  pen.path(ROCK, 5, INK.clear, 1, 1, true);
  pen.fill(ROCK, INK.key);
  pen.gouge(-16, 52, -10, 46, 2.6, INK.quiet);
  for (const [a, b, c, d] of [[-17, 53, -11, 47], [13, 47, 18, 53], [-6, 54, 4, 55]] as const) pen.gouge(a, b, c, d, 2.4, INK.track);

  // Cut round the whole tower first, so it stands clear of whatever is behind it.
  pen.path(TOWER, 9, INK.key, 1, 1, true);
  pen.path(DOME, 6, INK.key, 1, 1, true);
  pen.path(ROOM, 6, INK.key, 1, 1, true);
  pen.fill(TOWER, INK.paper);
  const band = (t0: number, t1: number, tint: Ink): void => {
    const h = (t: number): number => 8 + 4.5 * t;
    const v = (t: number): number => 11 + 36 * t;
    pen.fill([-h(t0) + 1.2, v(t0) + 1.4, h(t0) + 1.2, v(t0) - 1.4, h(t1) + 1.2, v(t1) - 1.4, -h(t1) + 1.2, v(t1) + 1.4], tint);
  };
  if (lens === 'twin') {
    band(0.1, 0.28, INK.red);
    band(0.42, 0.6, INK.red);
    band(0.74, 0.92, INK.red);
  } else if (lens === 'long') band(0.3, 0.98, INK.red);
  else {
    band(0.12, 0.38, INK.red);
    band(0.64, 0.92, INK.red);
  }
  // The shaded side, in three slips of the knife.
  for (const [a, b, c, d, k] of [[7, 13, 11, 44, 3.4], [4.6, 20, 7.4, 45, 2.2], [2.4, 30, 3.6, 46, 1.6]] as const) pen.gouge(c, d, a, b, k, INK.key);
  pen.fill([-12, 7, 12, 7, 11, 12, -11, 12], INK.key);
  pen.fill([-10, 8.2, 10, 8.2, 9.4, 9.8, -9.4, 9.8], INK.paper);
  pen.fill(ROOM, live ? INK.yellow : INK.key);
  if (live) pen.fill([-3, -6, 3, -6, 3, 6, -3, 6], INK.paper);
  for (const m of [-4.6, 0, 4.6]) pen.path([m, -7, m, 7], 1.5, INK.key);
  pen.fill(DOME, INK.red);
  pen.gouge(-6.5, -7.6, -1, -14, 2.2, INK.paper);
  pen.path([0, -16, 0, -23], 2.6, INK.key);
  if (!live) {
    pen.path([-14, 40, 14, -10], 8, INK.key);
    pen.path([-13, 38, 13, -8], 3.6, INK.red);
  }
  pen.alpha(1).home();
}

/** `glow` 0..1: how strongly it is throwing light right now; null where no lamp can ever strike it. */
export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha = 1): void {
  pen.alpha(alpha).at(x, y, facing);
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

/** Bell buoy on its mooring, with earshot rippling out. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha = 1): void {
  pen.alpha(alpha);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    pen.brush(arcPoints(x, y, BUOY_RADIUS, a, a + TAU / 40), 1.4, 3.6, INK.main);
  }
  if (moving) {
    for (const o of [0, 0.5]) {
      const t = (time / 4 + o) % 1;
      const r = 22 + (BUOY_RADIUS - 24) * t;
      for (const s of [-0.5, Math.PI - 0.5]) pen.brush(arcPoints(x, y, r, s, s + 1), 0.6, 4.6 * (1 - t), INK.main);
    }
  }
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.16 : 0.08;
  pen.at(x, y + 9, lean, 1.25);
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

export function colza(pen: Pen, x: number, y: number, alpha = 1): void {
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

/** The line that feeds a lamp: rails and heavy ties, turning corners properly. */
export function track(pen: Pen, cells: ReadonlyMap<number, readonly (readonly [number, number])[]>, centre: (k: number) => Cell, bed: Ink, line: Ink, alpha = 1): void {
  for (const pass of [0, 1]) {
    for (const [key, dirs] of cells) {
      const c = centre(key);
      const x = (c.col + 0.5) * CELL;
      const y = (c.row + 0.5) * CELL;
      const h = CELL / 2;
      const [p, q] = dirs;
      const bend = dirs.length === 2 && p![0] * q![0] + p![1] * q![1] === 0;
      if (bend) {
        const cx = (p![0] + q![0]) * h;
        const cy = (p![1] + q![1]) * h;
        const from = Math.atan2(p![1] * h - cy, p![0] * h - cx);
        let to = Math.atan2(q![1] * h - cy, q![0] * h - cx);
        if (to - from > Math.PI) to -= TAU;
        if (from - to > Math.PI) to += TAU;
        if (pass === 0) pen.arc(x + cx, y + cy, h, 9, from, to, bed, alpha);
        else {
          pen.arc(x + cx, y + cy, h, 2, from, to, line, alpha);
          for (let i = 0; i < 3; i++) {
            const a = from + ((to - from) * (i + 0.5)) / 3;
            const ux = Math.cos(a);
            const uy = Math.sin(a);
            pen.line(x + cx + ux * (h - 4.2), y + cy + uy * (h - 4.2), x + cx + ux * (h + 4.2), y + cy + uy * (h + 4.2), 2.6, line, alpha);
          }
        }
        continue;
      }
      for (const [dx, dy] of dirs) {
        if (pass === 0) pen.path([x, y, x + dx * h, y + dy * h], 9, bed, alpha);
        else {
          pen.path([x, y, x + dx * h, y + dy * h], 2, line, alpha);
          for (const t of [5, 15]) {
            const tx = x + dx * t;
            const ty = y + dy * t;
            pen.line(tx - dy * 4.2, ty - dx * 4.2, tx + dy * 4.2, ty + dx * 4.2, 2.6, line, alpha);
          }
        }
      }
    }
  }
}

/** Direction from a point on land to the nearest open water, and how far it is. */
export function seaward(f: Field, x: number, y: number): { angle: number; reach: number } {
  let px = x;
  let py = y;
  for (let i = 0; i < 60 && sample(f.land, px, py) < 3; i++) {
    const g = gradient(f.land, px, py, 5);
    px += g.x * 4;
    py += g.y * 4;
  }
  return { angle: Math.atan2(py - y, px - x), reach: Math.hypot(px - x, py - y) };
}

export function jetty(pen: Pen, f: Field, x: number, y: number, alpha = 1): void {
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
export function wreck(pen: Pen, x: number, y: number, scale = 1, alpha = 1): void {
  pen.at(x, y, 0, scale).alpha(alpha);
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

export const HULL_LENGTH: Readonly<Record<ShipKind, number>> = { sloop: 52, packet: 64, freighter: 74 };
const SIZE = 1.3;

interface Rig { readonly hull: number[]; readonly sails: readonly number[][]; readonly masts: readonly (readonly [number, number, number])[] }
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
  },
};

export type Fate = 'sailing' | 'lost' | 'aground';

/** Solid and pale while it knows its course; hollow and red once it does not. */
export function vessel(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, tilt: number, fate: Fate, time = 0, size = SIZE): void {
  const rig = RIGS[kind];
  const flip = Math.cos(heading) < 0 ? -1 : 1;
  const rise = Math.asin(Math.sin(heading)) * 0.16;
  pen.at(x, y, flip * rise + tilt, flip * size, size);
  const lost = fate !== 'sailing';
  const all = [rig.hull, ...rig.sails];
  for (const p of all) pen.path(p, 8, INK.clear, 1, 1, true);
  for (const p of all) pen.path(p, 4.4, lost ? INK.red : INK.key, 1, 1, true);
  if (kind === 'freighter') {
    // Funnel and its smoke.
    const funnel = [-15, -29, -8, -29, -7, -17, -16, -17];
    pen.path(funnel, 7, INK.clear, 1, 1, true);
    pen.fill(funnel, lost ? INK.key : INK.red);
    pen.path(funnel, 2.2, lost ? INK.red : INK.key, 1, 1, true);
    if (!lost) for (let i = 0; i < 3; i++) {
      const t = (time * 0.35 + i / 3) % 1;
      pen.disc(-13 - t * 22, -33 - t * 15 - i, 2.4 + 4.2 * Math.sin(t * Math.PI), INK.main);
    }
  }
  for (const [mx, a, b] of rig.masts) pen.path([mx, a, mx, b], 2.8, lost ? INK.red : INK.main);
  pen.fill(rig.hull, lost ? INK.red : INK.main);
  for (const p of rig.sails) pen.fill(p, lost ? INK.key : INK.sail);
  if (lost) {
    for (const p of rig.sails) pen.path(p, 2.8, INK.red, 1, 1, true);
    return void pen.home();
  }
  // Two cuts along the planking and one down each sail.
  const l = HULL_LENGTH[kind] / 2 / SIZE;
  pen.gouge(-l + 6, 6, l * 0.62, 4.6, 2.6, INK.clear);
  for (const p of rig.sails) {
    const bx = (p[4]! + p[6]!) / 2;
    if (kind !== 'freighter') pen.gouge(bx * 0.7 + p[0]! * 0.3, -5, p[0]! * 0.9 + bx * 0.1, p[1]! * 0.62, 2.2, INK.key);
  }
  if (kind === 'freighter') for (const wx of [-17, -12, -7]) pen.fill([wx - 1.4, -13, wx + 1.4, -13, wx + 1.4, -9, wx - 1.4, -9], INK.key);
  pen.home();
}
