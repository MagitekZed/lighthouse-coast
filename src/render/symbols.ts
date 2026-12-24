// Chart symbols for everything the keeper builds, and for what the sea keeps.
import { BUOY_RADIUS, CELL, TAU } from '../game/tuning';
import type { Cell, LensKind, ShipKind } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK, type Ink } from './palette';
import { arcPoints, type Pen } from './Pen';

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

export function lighthouse(pen: Pen, x: number, y: number, bearing: number, lens: LensKind, live: boolean, alpha = 1): void {
  const beams = lens === 'twin' ? 2 : 1;
  const [length, width] = FLARE[lens];
  if (live) {
    for (let k = 0; k < beams; k++) {
      pen.at(x, y, bearing + (k * TAU) / beams);
      flare(pen, length, width, INK.magenta, alpha * 0.92);
    }
  }
  pen.at(x, y);
  pen.disc(0, 0, 9.6, INK.paper, alpha);
  pen.ring(0, 0, 8.4, 2.3, INK.main, alpha);
  if (lens !== 'standard') pen.ring(0, 0, 5.1, 0.9, INK.main, alpha * 0.8);
  if (live) pen.disc(0, 0, 3.1, INK.main, alpha);
  else pen.line(-4.5, 4.5, 4.5, -4.5, 1.6, INK.main, alpha);
  pen.home();
}

/** `glow` 0..1: how strongly it is throwing light right now; null where no lamp can ever strike it. */
export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha = 1): void {
  pen.at(x, y, facing);
  if (glow !== null) {
    pen.fill([9, -5, 26, 0, 9, 5], INK.magenta, alpha * (0.25 + 0.75 * glow));
    pen.path([9, -5, 26, 0, 9, 5], 1, INK.magenta, alpha, alpha, true);
  }
  pen.shape([-9, 0, 0, -9, 9, 0, 0, 9], INK.paper, INK.main, 1.7, alpha);
  pen.line(0, -12.5, 0, 12.5, 4.2, INK.main, alpha);
  pen.line(1, -10.8, 1, 10.8, 1.5, INK.pale, alpha);
  pen.home();
}

/** Bell buoy: chart diamond on its mooring, with earshot rippling out. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha = 1): void {
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * TAU;
    pen.path(arcPoints(x, y, BUOY_RADIUS, a, a + TAU / 112), 1.1, INK.quiet, alpha * 0.8);
  }
  if (moving) {
    const t = (time / 4) % 1;
    pen.ring(x, y, 12 + (BUOY_RADIUS - 12) * t, 1.1, INK.quiet, alpha * Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.5);
  }
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.14 : 0;
  pen.at(x, y + 7, lean);
  pen.shape([0, -25, 5.6, -14.5, 0, -4, -5.6, -14.5], INK.magenta, INK.main, 1.4, alpha);
  pen.disc(0, 0, 3.4, INK.paper, alpha);
  pen.ring(0, 0, 3, 1.5, INK.main, alpha);
  pen.line(3.4, 0, 8.5, 0, 1.4, INK.main, alpha);
  pen.line(-3.4, 0, -8.5, 0, 1.4, INK.main, alpha);
  pen.home();
}

export function colza(pen: Pen, x: number, y: number, alpha = 1): void {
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

/** Chart railway: a line with cross ties, turning corners properly. */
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
        if (pass === 0) pen.arc(x + cx, y + cy, h, 5.5, from, to, bed, alpha);
        else {
          pen.arc(x + cx, y + cy, h, 1.5, from, to, line, alpha);
          for (let i = 0; i < 3; i++) {
            const a = from + ((to - from) * (i + 0.5)) / 3;
            const ux = Math.cos(a);
            const uy = Math.sin(a);
            pen.line(x + cx + ux * (h - 2.6), y + cy + uy * (h - 2.6), x + cx + ux * (h + 2.6), y + cy + uy * (h + 2.6), 1.2, line, alpha);
          }
        }
        continue;
      }
      for (const [dx, dy] of dirs) {
        if (pass === 0) pen.path([x, y, x + dx * h, y + dy * h], 5.5, bed, alpha);
        else {
          pen.path([x, y, x + dx * h, y + dy * h], 1.5, line, alpha);
          for (const t of [5, 15]) {
            const tx = x + dx * t;
            const ty = y + dy * t;
            pen.line(tx - dy * 2.6, ty - dx * 2.6, tx + dy * 2.6, ty + dx * 2.6, 1.2, line, alpha);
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
export function wreck(pen: Pen, x: number, y: number, scale = 1, alpha = 1): void {
  pen.at(x, y, 0, scale);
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
export const HULL_LENGTH: Readonly<Record<ShipKind, number>> = { sloop: 28, packet: 37, freighter: 45 };
const HULL_SCALE = 1.2;
const HULLS: Readonly<Record<ShipKind, number[]>> = {
  sloop: curve(23, 9.5, 0.62, 0.55),
  packet: curve(31, 8.8, 0.55, 0.5),
  freighter: curve(38, 13.5, 0.24, 0.82),
};

/** Hull seen from above. Pale by night, inked by day; the deck tells the kinds apart. */
export function hull(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, heel: number, body: number): void {
  const p = HULLS[kind];
  pen.at(x, y, heading, HULL_SCALE, HULL_SCALE * (1 - heel * 0.45));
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
  } else {
    for (const m of [-2.5, 6.5]) pen.path([m, -4, m + 6, -4, m + 6, 4, m, 4], 1.3, deck, body, body, true);
    pen.fill([-15, -4, -8, -4, -8, 4, -15, 4], deck, body);
    pen.disc(-11.5, 0, 1.9, INK.main, body);
  }
  pen.home();
}
