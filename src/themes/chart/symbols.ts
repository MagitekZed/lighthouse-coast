// Chart symbols for everything the keeper builds, and for what the sea keeps.
import { BUOY_RADIUS, CELL, TAU } from '../../game/tuning';
import type { LensKind, ShipKind, Vec2 } from '../../game/types';
import type { World } from '../../game/world';
import type { Due, DueSize } from '../../render/due';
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

/** Ground each symbol covers, for names to keep off. */
export const STANDS: Lettering['stands'] = { lamp: [15, 15, 21], mirror: [15, 15, 15], buoy: [11, 20, 13], field: [21, 21, 21] };
export const TALLEST = 2;

/** The magenta flare that marks a light on a real chart. */
function flare(pen: Pen, length: number, width: number, tint: Ink, alpha: number): void {
  const p: number[] = [8, 0];
  const r = width / 2;
  const cx = length - r;
  const tilt = Math.acos(Math.min(1, r / (cx - 8)));
  p.push(...arcPoints(cx, 0, r, tilt - Math.PI, Math.PI - tilt));
  pen.fill(p, tint, alpha);
}

const FLARE: Readonly<Record<LensKind, readonly [number, number]>> = {
  standard: [33, 11], twin: [28, 10], long: [47, 8.5],
};

/** How far below the middle of its cell a tower stands, in world units. */
const FOOTING = 9;
/** The landmark sign for a tower: upright on its ground line, and as tall as its light is far from its foot. */
function tower(pen: Pen, x: number, y: number, foot: number, line: Ink, alpha: number): void {
  const sides = [-3, 8, 3, 8, 5.6, foot, -5.6, foot];
  pen.stand(x, y);
  pen.path(sides, 5, INK.paper, alpha, alpha, true);
  pen.path([-10, foot, 10, foot], 5, INK.paper, alpha);
  pen.fill(sides, INK.paper, alpha);
  // Shaded with fine upright rules, as an engraver would.
  for (const [a, b, w] of [[2.2, 4.1, 1.3], [0.7, 1.5, 0.8]] as const) pen.line(a, 9, b, foot, w, line, alpha * 0.85);
  pen.path(sides, 1.5, line, alpha, alpha, true);
  pen.path([-10, foot, 10, foot], 1.8, line, alpha);
}

export function lighthouse(pen: Pen, { x, y, drop, bearing, lens, live, alpha }: Tower): void {
  const beams = lens === 'twin' ? 2 : 1;
  const [length, width] = FLARE[lens];
  // At night a tower without its light sinks back into the dark.
  const line = live ? INK.main : INK.unlit;
  tower(pen, x, y, (drop + FOOTING) / pen.stature, line, alpha);
  if (live) {
    for (let k = 0; k < beams; k++) {
      pen.stand(x, y, bearing + (k * TAU) / beams);
      flare(pen, length, width, INK.magenta, alpha * 0.92);
    }
  }
  pen.stand(x, y);
  pen.disc(0, 0, 9.6, INK.paper, alpha);
  pen.ring(0, 0, 8.4, 2.3, line, alpha);
  if (lens !== 'standard') pen.ring(0, 0, 5.1, 0.9, line, alpha * 0.8);
  if (live) pen.disc(0, 0, 3.1, INK.main, alpha);
  else pen.line(-4.5, 4.5, 4.5, -4.5, 1.6, line, alpha);
  pen.home();
}

/** Rope wound round the tower, and a line from the light made fast to a peg. */
export function lashing(pen: Pen, { x, y, drop, bearing }: Pick<Tower, 'x' | 'y' | 'drop' | 'bearing'>): void {
  const foot = (drop + FOOTING) / pen.stature;
  pen.stand(x, y);
  pen.ring(0, 0, 13.6, 2, INK.magenta);
  for (const k of [0.4, 0.58, 0.76]) {
    const v = foot * k;
    pen.path([-6.4, v + 1, 6.4, v - 1], 4.6, INK.paper);
    pen.path([-6.4, v + 1, 6.4, v - 1], 2.2, INK.magenta);
  }
  pen.stand(x, y, bearing);
  pen.path([14, 0, 50, 0], 2, INK.magenta);
  // A reef knot: two loops through each other, and the ends.
  for (const c of [54, 60]) pen.ring(c, 0, 4.6, 2, INK.magenta);
  for (const s of [-1, 1]) pen.path([64, s * 1.5, 72, s * 7], 2, INK.magenta);
  pen.home();
}

export const CLOCK = 12;
/** A small dial, its dark hours inked in: solid where the lamp is out, and ruled where it burns low. */
export function clock(pen: Pen, x: number, y: number, { how, from, to }: Spell, now: number | null): void {
  const r = CLOCK - 1.6;
  const at = (t: number): number => t * TAU - Math.PI / 2;
  pen.stand(x, y);
  pen.disc(0, 0, CLOCK + 1.4, INK.paper);
  if (how === 'out') pen.fill([0, 0, ...arcPoints(0, 0, r, at(from), at(to))], INK.dial);
  else {
    const n = Math.max(3, Math.round((to - from) * 18));
    for (let i = 0; i <= n; i++) {
      const a = at(from + ((to - from) * i) / n);
      pen.line(0, 0, Math.cos(a) * r, Math.sin(a) * r, i % n === 0 ? 1.4 : 0.9, INK.dial);
    }
  }
  pen.ring(0, 0, r, 1.5, INK.dial);
  for (const t of [0, 0.25, 0.5, 0.75]) pen.line(Math.cos(at(t)) * (r - 2.6), Math.sin(at(t)) * (r - 2.6), Math.cos(at(t)) * r, Math.sin(at(t)) * r, t === 0 ? 2 : 1, how === 'out' && t > from && t < to ? INK.paper : INK.dial);
  if (now !== null) {
    const [c, s] = [Math.cos(at(now)), Math.sin(at(now))];
    pen.line(0, 0, c * (r - 1), s * (r - 1), 3, INK.paper);
    pen.line(0, 0, c * (r - 1), s * (r - 1), 1.5, INK.magenta);
  }
  pen.home();
}

export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha: number): void {
  pen.stand(x, y, facing);
  if (glow !== null) {
    pen.fill([9, -5, 26, 0, 9, 5], INK.magenta, alpha * (0.25 + 0.75 * glow));
    pen.path([9, -5, 26, 0, 9, 5], 1, INK.magenta, alpha, alpha, true);
  }
  pen.shape([-9, 0, 0, -9, 9, 0, 0, 9], INK.paper, INK.main, 1.7, alpha);
  pen.line(0, -12.5, 0, 12.5, 4.2, INK.main, alpha);
  pen.line(1, -10.8, 1, 10.8, 1.5, INK.pale, alpha);
  pen.home();
}

/** Bell buoy: chart diamond on its mooring, with earshot rippling out, strongest while light has it awake. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha: number, earshot: number, awake: boolean): void {
  const [tint, width, strong] = awake ? [INK.lantern, 2.2, 1] : [INK.quiet, 1.1, 0.8];
  const dashes = Math.round((56 * earshot) / BUOY_RADIUS);
  for (let i = 0; i < dashes; i++) {
    const a = (i / dashes) * TAU;
    pen.path(arcPoints(x, y, earshot, a, a + TAU / (dashes * 2)), width, tint, alpha * strong);
  }
  if (moving && earshot > 0) {
    for (const o of awake ? [0, 0.33, 0.67] : [0]) {
      const t = (time / 4 + o) % 1;
      pen.ring(x, y, 12 + (earshot - 12) * t, awake ? 1.6 : 1.1, tint, alpha * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (awake ? 0.7 : 0.5));
    }
  }
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.14 : 0;
  pen.stand(x, y + 7, lean);
  pen.shape([0, -25, 5.6, -14.5, 0, -4, -5.6, -14.5], INK.magenta, INK.main, 1.4, alpha);
  pen.disc(0, 0, 3.4, INK.paper, alpha);
  pen.ring(0, 0, 3, 1.5, INK.main, alpha);
  pen.line(3.4, 0, 8.5, 0, 1.4, INK.main, alpha);
  pen.line(-3.4, 0, -8.5, 0, 1.4, INK.main, alpha);
  pen.home();
}

export function colza(pen: Pen, x: number, y: number, alpha: number): void {
  const h = CELL / 2 - 1.5;
  pen.at(x, y);
  pen.fill([-h, -h, h, -h, h, h, -h, h], INK.soil, alpha);
  // Rows run on from one field into the next.
  for (let i = -3; i <= 3; i++) {
    const t = i * 5.35;
    pen.path([t, -h + 1.5, t, h - 1.5], 3.3, INK.colza, alpha);
  }
  pen.path([-h, -h, h, -h, h, h, -h, h], 1.2, INK.main, alpha * 0.75, alpha * 0.75, true);
  pen.home();
}

/** A pipe laid from the field to the tower's foot, stopped at both ends. */
export function feed(pen: Pen, f: Vec2, foot: Vec2, alpha: number): void {
  const a = Math.atan2(foot.y - f.y, foot.x - f.x);
  const l = Math.hypot(foot.x - f.x, foot.y - f.y);
  pen.at(f.x, f.y, a);
  pen.path([0, 0, l - 4, 0], 6.4, INK.main, alpha);
  pen.path([0, 0, l - 4, 0], 3.6, INK.colza, alpha);
  pen.disc(0, 0, 5, INK.main, alpha);
  pen.disc(0, 0, 3.4, INK.colza, alpha);
  pen.home();
}

/** Chart railway: a line with cross ties. */
const GAUGE = { bed: 5.5, rail: 1.5, tie: 2.6, tieWidth: 1.2 };
export const track = (pen: Pen, cells: TrackMap, fresh: boolean): void => (fresh
  ? layTrack(pen, cells, GAUGE, INK.paper, INK.magenta, 0.95) : layTrack(pen, cells, GAUGE, INK.trackBed, INK.track));

export function jetty(pen: Pen, f: Field, x: number, y: number, alpha: number): void {
  const { angle, reach } = seaward(f, x, y);
  const end = reach + 16;
  pen.at(x, y, angle);
  pen.path([8, 0, end, 0], 6, INK.main, alpha);
  pen.path([8, 0, end - 1, 0], 3.4, INK.paper, alpha);
  for (let t = 13; t < end; t += 5) pen.line(t, -1.8, t, 1.8, 0.9, INK.main, alpha);
  pen.path([end, -8, end, 8], 5.5, INK.main, alpha);
  pen.path([end, -6.7, end, 6.7], 2.9, INK.paper, alpha);
  pen.home();
}

/** Offset inland from the quay, along it, and size. */
const ROOFS = [
  [12, -25, 10, 14], [12, -9, 11, 13], [13, 8, 12, 15], [12, 25, 10, 13],
  [28, -34, 11, 12], [29, -18, 13, 11], [29, 19, 12, 12], [28, 35, 13, 10],
  [44, -27, 10, 11], [45, 28, 12, 10],
] as const;

export function harbour(pen: Pen, w: World, f: Field, time: number, night: boolean): void {
  const { x, y } = w.harbour;
  const { angle, reach } = seaward(f, x, y);
  // Two moles reaching out to hold the water still, with a lantern on each head.
  pen.at(x, y, angle);
  for (const side of [-1, 1]) {
    const arm = [reach - 7, side * 33, reach + 17, side * 31, reach + 33, side * 13];
    pen.path(arm, 7.5, INK.main);
    pen.path(arm, 4.8, INK.paper);
    pen.disc(reach + 33, side * 13, 4.4, INK.main);
    pen.disc(reach + 33, side * 13, 2.3, INK.magenta);
  }
  pen.path([reach - 5, -34, reach - 5, 34], 2.2, INK.main);
  // Roofs, drawn as pairs of slopes; a few windows are awake at night.
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  for (const [i, [back, ry, rw, rh]] of ROOFS.entries()) {
    const rx = reach - 5 - back;
    pen.at(x + c * rx - n * ry, y + n * rx + c * ry, angle + (((i * 37) % 7) - 3) * 0.04);
    const a = rw / 2;
    const b = rh / 2;
    pen.fill([-a, -b, a, -b, a, b, -a, b], INK.roof);
    if (rw > rh) pen.fill([-a, -b, a, -b, a, 0, -a, 0], INK.roofLit);
    else pen.fill([-a, -b, 0, -b, 0, b, -a, b], INK.roofLit);
    pen.path([-a, -b, a, -b, a, b, -a, b], 1.2, INK.main, 0.9, 0.9, true);
    if (rw > rh) pen.line(-a, 0, a, 0, 0.8, INK.main, 0.6);
    else pen.line(0, -b, 0, b, 0.8, INK.main, 0.6);
    if (night && i % 2 === 0) pen.disc(a * 0.45, b * 0.45, 1.5 + 0.15 * Math.sin(time * 2 + i), INK.lantern);
  }
  pen.home();
}

/** Dangerous wreck: hull line, three masts, dotted limit. */
export function wreck(pen: Pen, x: number, y: number, scale: number, alpha: number): void {
  pen.stand(x, y, 0, scale);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    pen.disc(Math.cos(a) * 17, Math.sin(a) * 10.5, 1.15, INK.main, alpha);
  }
  pen.line(-11, 0, 11, 0, 1.8, INK.main, alpha);
  pen.line(-5.5, -3.6, -5.5, 3.6, 1.6, INK.main, alpha);
  pen.line(0, -5.6, 0, 5.6, 1.6, INK.main, alpha);
  pen.line(5.5, -3.6, 5.5, 3.6, 1.6, INK.main, alpha);
  pen.home();
}

const curve = (l: number, w: number, bow: number, stern: number): number[] => {
  const p: number[] = [];
  const top: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const body = Math.min(1, ((1 - t) / bow) ** 0.62, stern + (1 - stern) * Math.min(1, t / 0.28) ** 0.6);
    top.push(-l / 2 + l * t, (w / 2) * Math.max(0, body));
  }
  for (let i = 0; i < top.length; i += 2) p.push(top[i]!, -top[i + 1]!);
  for (let i = top.length - 4; i >= 0; i -= 2) p.push(top[i]!, top[i + 1]!);
  return p;
};
export const HULL_LENGTH: HullLengths = { sloop: 28, packet: 37, freighter: 45, derelict: 45, liner: 78 };
const HULL_SCALE = 1.2;
const HULLS: Readonly<Record<ShipKind, number[]>> = {
  sloop: curve(23, 9.5, 0.62, 0.55),
  packet: curve(31, 8.8, 0.55, 0.5),
  freighter: curve(38, 13.5, 0.24, 0.82),
  derelict: curve(38, 11.5, 0.5, 0.7),
  liner: curve(65, 17, 0.34, 0.6),
};

/** Hull seen from above. Pale by night, inked by day; the deck tells the kinds apart. */
export function hull(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, heel: number, body: number, size = HULL_SCALE): void {
  const p = HULLS[kind];
  pen.stand(x, y, heading, size, size * (1 - heel * 0.45));
  pen.fill(p, INK.main, body);
  pen.fill(p, INK.shade, 1 - body);
  pen.path(p, 1.6, INK.main, 1, 1, true);
  const deck = INK.paper;
  if (kind === 'sloop') {
    // Fore-and-aft sail swung out from the mast.
    pen.path([3, 0, -9, 2.4], 1.6, deck, body);
    pen.disc(3, 0, 1.7, deck, body);
  } else if (kind === 'packet') {
    for (const m of [-6, 4]) pen.path([m - 1.4, -7.6, m + 0.8, 0, m - 1.4, 7.6], 1.7, INK.main);
    pen.path([-10, 0, 9, 0], 1.2, deck, body);
  } else if (kind === 'derelict') {
    // Her ribs show, and what yards she has left lie across her anyhow.
    for (const m of [-13, -8.5, -4, 0.5, 5, 9.5]) pen.path([m, -3.2, m, 3.2], 1.3, deck, body);
    pen.path([-12, -10, -3, 8.5], 1.7, INK.main);
    pen.path([9, -9, 4.4, 0.6], 1.7, INK.main);
  } else if (kind === 'liner') {
    // Her decks one inside the other, four funnels in a row, and lights all along her rails.
    pen.path([-23, -5, 14, -5, 19, 0, 14, 5, -23, 5], 1.2, deck, body, body, true);
    for (const m of [-17, -8.5, 0, 8.5]) {
      pen.disc(m, 0, 2.9, deck, body);
      pen.disc(m, 0, 1.5, INK.main, body);
    }
    // The first half of an outline runs from stern to bow along one side of her.
    for (let i = 0; i + 1 < p.length / 4 - 1; i++) {
      for (const t of [0.25, 0.75]) {
        const [a, b] = [0, 1].map((k) => p[i * 2 + k]! + (p[i * 2 + 2 + k]! - p[i * 2 + k]!) * t) as [number, number];
        for (const side of [-1, 1]) pen.disc(a, side * (b - 2), 1.2, INK.lantern, body);
      }
    }
    pen.path([22, 0, 28, 0], 1.2, deck, body);
  } else {
    for (const m of [-2.5, 6.5]) pen.path([m, -4, m + 6, -4, m + 6, 4, m, 4], 1.3, deck, body, body, true);
    pen.fill([-15, -4, -8, -4, -8, 4, -15, 4], deck, body);
    pen.disc(-11.5, 0, 1.9, INK.main, body);
  }
  pen.home();
}

/** Her mark lies along the channel: half its length, and half its width. */
const DUE = [45, 18] as const;
export const dueSize: DueSize = (heading) => {
  const [c, s] = [Math.abs(Math.cos(heading)), Math.abs(Math.sin(heading))];
  return [DUE[0] * c + DUE[1] * s, DUE[0] * s + DUE[1] * c];
};
/** The Great Ship, ringed by hand as a correction to the chart, with a leader to the track she will follow. */
export function due(pen: Pen, { x, y, at, heading }: Due, alpha: number): void {
  const k = pen.stature;
  const [a, b] = DUE;
  const ring = Array.from({ length: 48 }, (_, i) => (i / 48) * TAU).flatMap((t) => [a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.6, b * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.8]);
  pen.alpha(alpha).stand(x, y, heading);
  pen.fill([0, 0, ...ring, ring[0]!, ring[1]!], INK.paper, 0.86);
  pen.path(ring, 1.8, INK.magenta, 1, 1, true);
  const way = Math.atan2(at.y - y, at.x - x);
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const far = Math.hypot(at.x - x, at.y - y);
  pen.home();
  pen.line(x + c * b * k, y + s * b * k, at.x - c * 3 * k, at.y - s * 3 * k, 1.8 * k, INK.magenta);
  if (far > b * k) pen.disc(at.x, at.y, 4 * k, INK.magenta);
  hull(pen, 'liner', x, y, heading, 0, 1, 1.12);
  pen.alpha(1);
}

/** One of the coast's lights, as it is listed: burning, or struck out. */
export function lanternMark(pen: Pen, x: number, y: number, size: number, burns: boolean): void {
  pen.stand(x, y, 0, size);
  pen.disc(0, 0, 8.4, INK.paper);
  if (burns) pen.disc(0, 0, 5, INK.lantern);
  pen.ring(0, 0, 7.4, 1.6, burns ? INK.lantern : INK.quiet);
  if (!burns) pen.line(-8.5, 8.5, 8.5, -8.5, 2.2, INK.danger);
  pen.home();
}
