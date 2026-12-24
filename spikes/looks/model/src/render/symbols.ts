// The little things standing on the model: towers, ships, houses and what the sea keeps.
// Everything is seen the way the land is: the ground lies flat to the eye and height goes
// straight up the page, so a tower's lantern hangs exactly over the point that casts its beam.
import { BUOY_RADIUS, CELL, TAU } from '../game/tuning';
import type { Cell, LensKind, ShipKind } from '../game/types';
import type { World } from '../game/world';
import { gradient, sample, type Field } from './field';
import { INK, ink, paint, tones, type Ink } from './palette';
import { arcPoints, type Pen } from './Pen';

const oval = (x: number, y: number, rx: number, ry: number, from = 0, to = TAU): number[] => {
  const out: number[] = [];
  const n = Math.max(6, Math.ceil(((to - from) / TAU) * 18));
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    out.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
  }
  return out;
};

/** A tapering round section between two heights, shaded in strips; both rims curve toward the eye. */
function drum(pen: Pen, x: number, yTop: number, rTop: number, yBottom: number, rBottom: number, tone: readonly Ink[], alpha: number): void {
  const n = tone.length;
  const at = (i: number): number => -Math.cos((i / n) * Math.PI);
  const sag = (u: number, r: number): number => Math.sqrt(Math.max(0, 1 - u * u)) * r * 0.34;
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = Math.min(1, at(i + 1) + 0.03);
    pen.fill([
      x + a * rTop, yTop + sag(a, rTop), x + b * rTop, yTop + sag(b, rTop),
      x + b * rBottom, yBottom + sag(b, rBottom), x + a * rBottom, yBottom + sag(a, rBottom),
    ], tone[i]!, alpha);
  }
}

const WHITE = tones(0xfff5e2, 1.15);
const RED = tones(0xd8402a, 1.25);
const NAVY = tones(0x2b5c86, 1.35);
const BLACK = tones(0x3d3f47, 1.3);
const STONE = tones(0xa79a86);
const COPPER = tones(0x4d9486, 1.2);
const BRASS = tones(0xd9a441, 1.25);
const IRON = paint(0x2c2a2e);
const GLASS = ink(0xffe9a8, 1, 0xfff0c0, 1);
const GLASS_DARK = ink(0x7a8a8e, 1, 0x1b2a38, 1);
const RAY = ink(0xffe48a, 0.36, 0xffd98a, 0);
const RAY_EDGE = ink(0x6b4308, 0.75, 0xffd98a, 0);

interface Tower { foot: number; r0: number; r1: number; bands: readonly (readonly Ink[])[] }
const TOWERS: Readonly<Record<LensKind, Tower>> = {
  standard: { foot: 33, r0: 9.6, r1: 5.8, bands: [WHITE, RED, WHITE, RED, WHITE] },
  twin: { foot: 32, r0: 11, r1: 7.4, bands: [WHITE, NAVY, WHITE, NAVY] },
  long: { foot: 42, r0: 9, r1: 4.8, bands: [BLACK, WHITE, BLACK, WHITE, BLACK, WHITE, BLACK] },
};

/** A cone of light that thins as it goes: which way a lamp or mirror is set. */
function ray_(pen: Pen, length: number, half: number, alpha: number): void {
  const a = Math.cos(half) * length;
  const b = Math.sin(half) * length;
  for (const s of [-1, 1]) pen.path([4, 0, a, s * b], 3.6, RAY_EDGE, alpha * 0.6, 0);
  for (const k of [1, 0.8, 0.6, 0.4]) pen.fill([0, 0, ...arcPoints(0, 0, length * k, -half, half)], RAY, alpha);
  for (const s of [-1, 1]) pen.path([4, 0, a, s * b], 1.5, INK.aim, alpha, 0.15);
}

export const TOWER_SCALE = 1.42;
export function lighthouse(pen: Pen, x: number, y: number, bearing: number, lens: LensKind, live: boolean, alpha = 1, k = TOWER_SCALE, time = 0, ray = true): void {
  const { foot, r0, r1, bands } = TOWERS[lens];
  const base = y + foot * k;
  // Day's long shadow, and the rock it is founded on.
  pen.soft(x + 6 * k, base, x + 42 * k, base + 21 * k, 9.5 * k, INK.shadow, alpha);
  drum(pen, x, base - 1 * k, (r0 + 5.4) * k, base + 5 * k, (r0 + 6.4) * k, STONE, alpha);
  pen.fill(oval(x, base - 1 * k, (r0 + 5.4) * k, (r0 + 5.4) * k * 0.36), STONE[1]!, alpha);
  pen.soft(x - 2 * k, base + 1 * k, x + 7 * k, base + 2 * k, (r0 + 2) * k, INK.shadow, alpha * 0.8);
  // A lit wedge by day says which way it will point at nightfall.
  if (live && ray) {
    const beams = lens === 'twin' ? 2 : 1;
    const l = lens === 'long' ? 80 : lens === 'twin' ? 50 : 60;
    const half = lens === 'long' ? 0.17 : 0.27;
    for (let i = 0; i < beams; i++) {
      pen.at(x, y, bearing + (i * TAU) / beams);
      ray_(pen, l, half, alpha);
    }
    pen.home();
  }
  const top = y + 7 * k;
  const n = bands.length;
  const H = base - top;
  const R = (t: number): number => (r1 + (r0 - r1) * t ** 1.35) * k;
  for (let i = n - 1; i >= 0; i--) drum(pen, x, top + (H * i) / n, R(i / n), top + (H * (i + 1)) / n, R((i + 1) / n), bands[i]!, alpha);
  // Door and a window up the stair.
  pen.line(x - 1.5 * k, base - 0.5 * k, x - 1.5 * k, base - 4 * k, 3.6 * k, IRON, alpha);
  pen.disc(x + 1.5 * k, top + H * 0.42, 1.15 * k, live ? INK.window : IRON, alpha);
  // Gallery, lantern room, dome.
  drum(pen, x, top - 1.6 * k, (r1 + 3.4) * k, top + 0.8 * k, (r1 + 2.6) * k, BLACK, alpha);
  pen.fill(oval(x, top - 1.6 * k, (r1 + 3.4) * k, (r1 + 3.4) * k * 0.34), BLACK[1]!, alpha);
  const g = (r1 - 0.7) * k;
  drum(pen, x, y - 6.4 * k, g, top - 1.8 * k, g, [live ? GLASS : GLASS_DARK], alpha);
  for (const u of [-0.96, -0.36, 0.36, 0.96]) pen.line(x + u * g, y - 6.4 * k + Math.sqrt(1 - u * u) * g * 0.34, x + u * g, top - 1.8 * k + Math.sqrt(1 - u * u) * g * 0.34, 0.95 * k, IRON, alpha);
  const d = g + 1.7 * k;
  const roof = lens === 'twin' ? COPPER : lens === 'long' ? BRASS : RED;
  drum(pen, x, y - 11.6 * k, d * 0.5, y - 6.2 * k, d, roof, alpha);
  drum(pen, x, y - 14 * k, d * 0.12, y - 11.4 * k, d * 0.52, roof, alpha);
  pen.line(x, y - 14 * k, x, y - 18 * k, 1.1 * k, IRON, alpha);
  pen.disc(x, y - 18.4 * k, 1.4 * k, BRASS[1]!, alpha);
  if (live) {
    const flick = 1 + 0.05 * Math.sin(time * 5.3 + x) + 0.03 * Math.sin(time * 12.7 + y);
    pen.shine(x, y, 78 * k * flick, INK.lamp, 0.55 * alpha);
    pen.shine(x, y, 24 * k, INK.lamp, 0.95 * alpha);
    pen.disc(x, y, 3 * k, INK.white, alpha);
  } else {
    pen.line(x - 8 * k, y + 8 * k, x + 8 * k, y - 8 * k, 4.4 * k, INK.casing, alpha);
    pen.line(x - 8 * k, y + 8 * k, x + 8 * k, y - 8 * k, 2.2 * k, INK.danger, alpha);
  }
}

/** `glow` 0..1: how strongly it is throwing light right now; null where no lamp can ever strike it. */
export function mirror(pen: Pen, x: number, y: number, facing: number, glow: number | null, alpha = 1): void {
  pen.soft(x + 3, y + 16, x + 20, y + 25, 7, INK.shadow, alpha);
  for (const u of [-7, 0, 7]) pen.line(x, y + 4, x + u, y + 17 + (u === 0 ? 3 : 0), 2, BRASS[4]!, alpha);
  if (glow !== null) {
    pen.at(x, y, facing);
    ray_(pen, 46, 0.34, alpha * (0.45 + 0.55 * glow));
    pen.home();
  }
  // A brass-framed disc on its stand, leaning back from what it faces.
  const c = Math.cos(facing);
  const s = Math.sin(facing);
  const disc = (r: number, shift: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      out.push(x - s * u - c * v * 0.55 + c * shift, y + c * u - s * v * 0.55 - v * 0.8 + s * shift);
    }
    return out;
  };
  pen.fill(disc(12.6, -2), BRASS[5]!, alpha);
  pen.fill(disc(12.6, 0), BRASS[1]!, alpha);
  pen.fill(disc(9.8, 0.6), ink(0xcfe8ee, 1, 0x4a6b84, 1), alpha);
  pen.line(x + s * 4 - 2, y - c * 4 - 3, x - s * 2 - 2, y + c * 2 - 4, 2.2, INK.white, alpha * 0.8);
  if (glow !== null && glow > 0) pen.shine(x, y, 44, INK.lamp, glow * alpha);
}

/** Bell buoy: a caged bell on a float, with earshot marked round it. */
export function buoy(pen: Pen, x: number, y: number, time: number, moving: boolean, alpha = 1): void {
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    pen.path(arcPoints(x, y, BUOY_RADIUS, a, a + TAU / 80), 1.9, INK.thread, alpha * 0.8);
  }
  if (moving) {
    const t = (time / 4) % 1;
    pen.ring(x, y, 12 + (BUOY_RADIUS - 12) * t, 1.6, INK.thread, alpha * Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.7);
  }
  const lean = moving ? Math.sin(time * 1.7 + x) * 0.13 : 0;
  pen.soft(x + 3, y + 9, x + 18, y + 15, 8, INK.shadowSea, alpha);
  pen.ring(x, y + 8, 13, 1.4, INK.foam, alpha * 0.6);
  pen.at(x, y + 8, lean);
  const red = RED;
  drum(pen, 0, -4, 8.6, 2, 9.4, red, alpha);
  pen.fill(oval(0, -4, 8.6, 3), red[1]!, alpha);
  for (const u of [-5.4, -1.8, 1.8, 5.4]) pen.line(u, -4, u * 0.42, -20, 1.4, red[3]!, alpha);
  pen.fill([-3.4, -7, -2, -13, 2, -13, 3.4, -7], BRASS[1]!, alpha);
  pen.disc(0, -6.4, 1.3, IRON, alpha);
  pen.fill([0, -27, 4.6, -20, -4.6, -20], red[1]!, alpha);
  pen.disc(0, -27, 1.7, INK.white, alpha);
  pen.shine(0, -27, 20, INK.lamp, alpha * 0.7);
  pen.home();
}

const SOIL = paint(0x8a6a38);
const LEAF = paint(0x6f8f3a);
const BLOOM = [ink(0xf2bd12, 1, 0x5f5a30, 1), ink(0xffdc3c, 1, 0x827a42, 1)] as const;
const FENCE = paint(0xcaa873);
export function colza(pen: Pen, x: number, y: number, alpha = 1): void {
  const h = CELL / 2 - 0.4;
  pen.at(x, y);
  pen.fill([-h, h, h, h, h, h + 4, -h, h + 4], paint(0x7a5528), alpha);
  pen.fill([-h, -h, h, -h, h, h, -h, h], SOIL, alpha);
  for (let i = -2; i <= 2; i++) {
    const t = i * 7.6;
    pen.line(t, -h + 4, t, h - 3, 6.4, LEAF, alpha);
    for (let j = 0; j < 7; j++) {
      const v = -h + 3.4 + j * 5.3;
      const w = ((i * 7 + j * 13 + 40) % 5) * 0.35 - 0.7;
      pen.disc(t + w, v, 2.9, BLOOM[0], alpha);
      pen.disc(t + w - 0.6, v - 1, 1.7, BLOOM[1], alpha);
    }
  }
  pen.line(-h, h, h, h, 1, FENCE, alpha);
  pen.home();
}

/** Narrow gauge: ballast, sleepers and a pair of bright rails, turning corners properly. */
export function track(pen: Pen, cells: ReadonlyMap<number, readonly (readonly [number, number])[]>, centre: (k: number) => Cell, bed: Ink, line: Ink, alpha = 1): void {
  for (const pass of [0, 1, 2]) {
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
        else if (pass === 1) {
          for (let i = 0; i < 5; i++) {
            const a = from + ((to - from) * (i + 0.5)) / 5;
            pen.line(x + cx + Math.cos(a) * (h - 3.4), y + cy + Math.sin(a) * (h - 3.4), x + cx + Math.cos(a) * (h + 3.4), y + cy + Math.sin(a) * (h + 3.4), 2, SLEEPER, alpha);
          }
        } else for (const o of [-1.9, 1.9]) pen.arc(x + cx, y + cy, h + o, 1, from, to, line, alpha);
        continue;
      }
      for (const [dx, dy] of dirs) {
        if (pass === 0) pen.path([x, y, x + dx * h, y + dy * h], 9, bed, alpha);
        else if (pass === 1) {
          for (const t of [3.3, 10, 16.7]) pen.line(x + dx * t - dy * 3.4, y + dy * t - dx * 3.4, x + dx * t + dy * 3.4, y + dy * t + dx * 3.4, 2, SLEEPER, alpha);
        } else for (const o of [-1.9, 1.9]) pen.path([x - dy * o, y - dx * o, x + dx * h - dy * o, y + dy * h - dx * o], 1, line, alpha);
      }
    }
  }
}
const SLEEPER = paint(0x5c3d24);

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

const PLANK = paint(0xc79a63);
const PLANK_LIT = paint(0xe6c08a);
const PILE = paint(0x5b3d26);
export function jetty(pen: Pen, f: Field, x: number, y: number, alpha = 1): void {
  const { angle, reach } = seaward(f, x, y + 14);
  const end = reach + 20;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const X = (a: number, b: number): number => x + c * a - s * b;
  const Y = (a: number, b: number): number => y + 14 + s * a + c * b;
  pen.soft(X(10, 0) + 5, Y(10, 0) + 6, X(end, 0) + 5, Y(end, 0) + 6, 7, INK.shadowSea, alpha);
  for (let t = reach - 4; t <= end; t += 9) for (const b of [-4, 4]) pen.line(X(t, b), Y(t, b), X(t, b), Y(t, b) + 6, 2, PILE, alpha);
  pen.path([X(6, 0), Y(6, 0), X(end, 0), Y(end, 0)], 9.5, PILE, alpha);
  pen.path([X(6, 0), Y(6, 0) - 1.4, X(end, 0), Y(end, 0) - 1.4], 8, PLANK, alpha);
  for (let t = 8; t < end; t += 4) pen.line(X(t, -3.6), Y(t, -3.6) - 1.4, X(t, 3.6), Y(t, 3.6) - 1.4, 1.7, PLANK_LIT, alpha);
}

// ── Houses ───────────────────────────────────────────────────────────────────
const WALLS = [paint(0xfaf0dc), paint(0xf0d9b0), paint(0xe9b99a), paint(0xbcd3d2), paint(0xf6e3bd)];
const SIDES = [paint(0xfaf0dc, 0.72), paint(0xf0d9b0, 0.72), paint(0xe9b99a, 0.72), paint(0xbcd3d2, 0.72), paint(0xf6e3bd, 0.72)];
const ROOF_FRONT = [paint(0xb8492f), paint(0x9d3f2c), paint(0xc8633c), paint(0x5d6f78)];
const ROOF_BACK = [paint(0xdf6f4c), paint(0xc65c40), paint(0xe88a5a), paint(0x82959c)];

/** (x, y) is the middle of the front wall's foot. */
export function cottage(pen: Pen, x: number, y: number, w: number, h: number, seed: number): void {
  const a = w / 2;
  const deep = 10;
  const wall = seed % WALLS.length;
  const roof = (seed * 7 + 3) % ROOF_FRONT.length;
  pen.soft(x + 4, y - 1, x + a + 9, y + 5, 7.5, INK.shadow, 1);
  pen.fill([x - a, y - h, x + a, y - h, x + a, y, x - a, y], WALLS[wall]!);
  pen.fill([x + a * 0.45, y - h, x + a, y - h, x + a, y, x + a * 0.45, y], SIDES[wall]!, 0.45);
  const eave = y - h + 1.2;
  const ridge = y - h - deep * 0.5 - 4.6;
  pen.fill([x - a - 1.4, eave, x - a + 0.8, ridge, x + a - 0.8, ridge, x + a + 1.4, eave], ROOF_FRONT[roof]!);
  pen.fill([x - a + 0.8, ridge, x - a - 0.6, y - h - deep * 0.72, x + a + 0.6, y - h - deep * 0.72, x + a - 0.8, ridge], ROOF_BACK[roof]!);
  pen.line(x - a + 0.8, ridge, x + a - 0.8, ridge, 1.5, ROOF_BACK[roof]!);
  pen.line(x - a - 1.2, eave, x + a + 1.2, eave, 0.9, SIDES[wall]!);
  if (seed % 3 !== 0) {
    pen.line(x + a * 0.5, ridge + 1, x + a * 0.5, ridge - 4, 2.8, ROOF_FRONT[1]!);
    pen.line(x + a * 0.5 - 1.4, ridge - 4.2, x + a * 0.5 + 1.4, ridge - 4.2, 1, SIDES[0]!);
  }
  const lit = seed % 4 !== 1;
  for (const u of w > 13 ? [-0.55, 0.05, 0.6] : [-0.4, 0.4]) {
    if (u === 0.05) pen.line(x + u * a, y - 0.6, x + u * a, y - 4, 2.6, PILE);
    else pen.line(x + u * a, y - h * 0.42, x + u * a, y - h * 0.62, 2.3, lit ? INK.window : IRON);
  }
  if (lit) pen.shine(x, y - 1, 24, INK.windowGlow, 0.62);
}

/** Offset inland from the quay, along it, and width. */
const TOWN = [
  [17, -46, 15], [16, -28, 17], [15, -9, 14], [15, 9, 16], [16, 28, 15], [17, 46, 16],
  [35, -55, 14], [36, -36, 16], [38, -17, 15], [37, 20, 17], [35, 39, 14], [55, -44, 15], [57, -24, 16], [56, 31, 16], [52, 52, 13],
] as const;

export function harbour(pen: Pen, w: World, f: Field, time: number, night: boolean): void {
  const { x, y } = w.harbour;
  const { angle, reach } = seaward(f, x, y);
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const X = (a: number, b: number): number => x + c * a - n * b;
  const Y = (a: number, b: number): number => y + n * a + c * b;
  // Two stone arms holding the water still, a coloured light on each head.
  for (const side of [-1, 1]) {
    const arm = [reach - 9, side * 36, reach + 19, side * 34, reach + 37, side * 15];
    const p: number[] = [];
    for (let i = 0; i < arm.length; i += 2) p.push(X(arm[i]!, arm[i + 1]!), Y(arm[i]!, arm[i + 1]!));
    const up = (d: number): number[] => p.map((v, i) => (i % 2 ? v + d : v));
    pen.path(up(7), 13, INK.shadowSea, 0.7);
    pen.path(up(3), 10.5, STONE[4]!);
    pen.path(up(0), 10.5, STONE[3]!);
    pen.path(up(-3), 9.6, STONE[0]!);
    pen.path(up(-3.6), 5.4, STONE[1]!);
    const hx = X(reach + 37, side * 15);
    const hy = Y(reach + 37, side * 15) - 3;
    const lamp = side < 0 ? INK.green : INK.ember;
    pen.fill(oval(hx, hy, 6.4, 5), STONE[1]!);
    drum(pen, hx, hy - 13, 2.4, hy, 3.4, WHITE, 1);
    pen.disc(hx, hy - 15, 2.6, lamp);
    if (night) {
      pen.shine(hx, hy - 15, 34 + 2 * Math.sin(time * 3 + side), lamp, 0.5);
    }
  }
  const quay = [X(reach - 6, -38), Y(reach - 6, -38), X(reach - 6, 38), Y(reach - 6, 38)];
  pen.path(quay.map((v, i) => (i % 2 ? v + 3 : v)), 9, STONE[4]!);
  pen.path(quay, 8, STONE[1]!);
  if (night) pen.shine(X(reach - 24, 0), Y(reach - 24, 0), 150, INK.windowGlow, 0.5);
  const town = TOWN.map(([back, along, width], i) => ({ x: X(reach - 5 - back, along * 0.98), y: Y(reach - 5 - back, along * 0.98) + 6, width, i }));
  town.sort((a, b) => a.y - b.y);
  for (const t of town) {
    if (t.i === 8) chapel(pen, t.x, t.y);
    else cottage(pen, t.x, t.y, t.width, 8.5 + (t.i % 3), t.i * 5 + 2);
  }
}

function chapel(pen: Pen, x: number, y: number): void {
  cottage(pen, x + 6, y, 17, 11, 6);
  pen.fill([x - 9, y - 24, x - 1, y - 24, x - 1, y, x - 9, y], WALLS[0]!);
  pen.fill([x - 4, y - 24, x - 1, y - 24, x - 1, y, x - 4, y], SIDES[0]!);
  pen.fill([x - 10, y - 23, x - 5, y - 41, x, y - 23], ROOF_FRONT[3]!);
  pen.fill([x - 10, y - 23, x - 5, y - 41, x - 5, y - 23], ROOF_BACK[3]!);
  pen.disc(x - 5, y - 17, 1.9, INK.window);
  pen.line(x - 5, y - 41, x - 5, y - 45, 1.1, BRASS[1]!);
}

const WRECK_WOOD = [paint(0x3a2a22), paint(0x6d5140), paint(0x92735a)] as const;
/** What is left of a ship: her bow standing out of the water and a mast gone over. */
export function wreck(pen: Pen, x: number, y: number, scale = 1, alpha = 1): void {
  pen.at(x, y, 0, scale);
  pen.fill(oval(0, 4, 23, 11), INK.shadowSea, alpha * 0.9);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    pen.disc(Math.cos(a) * 24, 3 + Math.sin(a) * 13, i % 2 ? 1.5 : 2.1, INK.foam, alpha * 0.8);
  }
  // Bow, reared up.
  pen.fill([-16, 7, -19, -11, -9, -7, 1, 7], WRECK_WOOD[0], alpha);
  pen.fill([-16, 7, -19, -11, -13, -3, -5, 7], WRECK_WOOD[1], alpha);
  for (const t of [0, 1, 2]) pen.line(-9 + t * 4.6, 7, -9.5 + t * 4.6, -2 + t * 2, 1.6, WRECK_WOOD[2], alpha);
  pen.line(-19, -11, -9, -7, 1.6, WRECK_WOOD[2], alpha);
  // Stern, down.
  pen.fill([8, 8, 9, 0, 17, -2, 20, 7], WRECK_WOOD[0], alpha);
  pen.line(9, 0, 17, -2, 1.6, WRECK_WOOD[2], alpha);
  // Mast and a rag of sail.
  pen.line(3, 7, 12, -19, 2.2, WRECK_WOOD[2], alpha);
  pen.line(4.5, -9, 14, -7, 1.5, WRECK_WOOD[2], alpha);
  pen.fill([5, -8.6, 13, -7, 10, 1, 6.6, -2], paint(0xcfc3ab), alpha * 0.85);
  pen.soft(-18, 9, 20, 10, 5, INK.foam, alpha * 0.8);
  pen.home();
}

// ── Ships ────────────────────────────────────────────────────────────────────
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
export const HULL_LENGTH: Readonly<Record<ShipKind, number>> = { sloop: 47, packet: 58, freighter: 68 };
interface Build { hull: number[]; high: number; side: Ink; boot: Ink; rail: Ink; deck: Ink }
/** Ships carry their own light, so by night they keep their colour. */
const lit = (day: number, night: number): Ink => ink(day, 1, night, 1);
const DECK = lit(0xd8ab6c, 0x9a6c3c);
const BUILDS: Readonly<Record<ShipKind, Build>> = {
  sloop: { hull: curve(38, 14, 0.62, 0.55), high: 5, side: lit(0xdccfb6, 0x9f9484), boot: lit(0xc23b26, 0x6e261c), rail: lit(0xfffaf0, 0xfbe6bd), deck: DECK },
  packet: { hull: curve(47, 13.5, 0.55, 0.5), high: 6, side: lit(0x2e6d72, 0x23525c), boot: lit(0x163f45, 0x10252d), rail: lit(0xffe7b0, 0xf5d391), deck: DECK },
  freighter: { hull: curve(56, 20, 0.26, 0.8), high: 8, side: lit(0x3a3f4a, 0x343c4b), boot: lit(0xb5381f, 0x7a2a1c), rail: lit(0xf4e4c4, 0xe9cf9d), deck: lit(0xa65a3c, 0x6e3f2d) },
};
const SAIL = lit(0xfff6e2, 0xf4dfb4);
const SAIL_SHADE = lit(0xe6d3ae, 0xb99a72);
const TAN = lit(0xd1623a, 0xc96a41);
const TAN_SHADE = lit(0xa9472a, 0x86402a);
const SPAR = lit(0x6b4526, 0x4a3222);
const HOUSE = lit(0xfff4de, 0xe2cda2);
const HOUSE_SIDE = lit(0xd9c6a2, 0x9d8763);
const HATCH = lit(0x5b7f86, 0x486570);
const HATCH_SIDE = lit(0x3f5c63, 0x2a3f49);

/**
 * A model ship on any heading, built up in layers. `heel` tips her over, `life` dims her
 * lights as she loses her way, `fade` lets her go.
 */
export function hull(pen: Pen, kind: ShipKind, x: number, y: number, heading: number, heel: number, life: number, time: number, fade = 1): void {
  const b = BUILDS[kind];
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const roll = heel * 0.8;
  /** Along, athwart, up -> chart. Heeling slides whatever is high toward the low side. */
  const X = (a: number, w: number, h: number): number => x + (c * a - s * (w + h * roll)) * SHIP_SCALE;
  const Y = (a: number, w: number, h: number): number => y + (s * a + c * (w + h * roll) - h * (1 - heel * 0.35)) * SHIP_SCALE;
  const ring = (h: number, k = 1): number[] => {
    const out: number[] = [];
    for (let i = 0; i < b.hull.length; i += 2) out.push(X(b.hull[i]! * k, b.hull[i + 1]! * k, h), Y(b.hull[i]! * k, b.hull[i + 1]! * k, h));
    return out;
  };
  const poly = (...v: readonly (readonly [number, number, number])[]): number[] => v.flatMap(([a, w, h]) => [X(a, w, h), Y(a, w, h)]);
  const L = HULL_LENGTH[kind];
  pen.soft(x - c * L * 0.3 + 5, y - s * L * 0.3 + 6, x + c * L * 0.3 + 7, y + s * L * 0.3 + 7, kind === 'freighter' ? 13 : 9.5, INK.shadowSea, fade);
  // Water piled along the hull.
  pen.path(ring(0, 1.1), 2, INK.foam, 0.55 * fade, 0.55 * fade, true);
  for (let h = 0; h < b.high; h += 1) pen.fill(ring(h, 0.92 + 0.08 * (h / b.high)), h < 1.5 ? b.boot : b.side, fade);
  const deck = ring(b.high);
  pen.fill(deck, b.deck, fade);
  pen.path(deck, 1.7, b.rail, fade, fade, true);

  const H = b.high;
  // Sails swing to whichever side shows them best.
  const swing = (a: number): number => (Math.abs(Math.cos(heading + Math.PI + a)) >= Math.abs(Math.cos(heading + Math.PI - a)) ? 1 : -1);
  const sail = (mast: number, foot: number, top: number, boom: number, side: Ink, shade: Ink): void => {
    const k = swing(0.5);
    const ex = mast - Math.cos(0.5) * boom;
    const ew = -k * Math.sin(0.5) * boom * -1;
    pen.line(X(mast, 0, H), Y(mast, 0, H), X(mast, 0, top + 2), Y(mast, 0, top + 2), 1.5, SPAR, fade);
    const mid: readonly [number, number, number] = [(mast + ex) / 2 - 1, ew * 0.72, (foot + top) * 0.5];
    pen.fill(poly([mast, 0, foot], [mast, 0, top], mid, [ex, ew, foot + 1]), side, fade);
    pen.fill(poly([mast, 0, foot], [(mast + ex) / 2, ew * 0.5, foot + 0.4], [mast, 0, top * 0.72]), shade, fade * 0.75);
    pen.line(X(mast, 0, foot), Y(mast, 0, foot), X(ex, ew, foot + 1), Y(ex, ew, foot + 1), 1.2, SPAR, fade);
  };
  const jib = (mast: number, top: number, bow: number, side: Ink): void => {
    const k = swing(0.5);
    pen.fill(poly([bow, 0, H + 1], [mast + 1.5, 0, top], [mast + 3, k * 3.4, H + 3]), side, fade);
  };
  const box = (a0: number, a1: number, half: number, h0: number, h1: number, top: Ink, side: Ink): void => {
    for (let h = h0; h < h1; h += 1.2) pen.fill(poly([a0, -half, h], [a1, -half, h], [a1, half, h], [a0, half, h]), side, fade);
    pen.fill(poly([a0, -half, h1], [a1, -half, h1], [a1, half, h1], [a0, half, h1]), top, fade);
  };
  const port = (a: number, w: number, h: number, r = 1.4): void => {
    pen.disc(X(a, w, h), Y(a, w, h), r, INK.window, fade * (0.25 + 0.75 * life));
  };
  // Aft first when she sails toward us, bow first when she sails away.
  const away = s < 0;
  if (kind === 'sloop') {
    box(-12, -4, 3.6, H, H + 4, HOUSE, HOUSE_SIDE);
    port(-10, s > 0 ? -3.4 : 3.4, H + 2);
    port(-6, s > 0 ? -3.4 : 3.4, H + 2);
    if (away) jib(4, 27, 18, SAIL_SHADE);
    sail(4, H + 6, 32, 19, SAIL, SAIL_SHADE);
    if (!away) jib(4, 27, 18, SAIL_SHADE);
  } else if (kind === 'packet') {
    box(-19, -12, 3.6, H, H + 4, HOUSE, HOUSE_SIDE);
    port(-17, s > 0 ? -3.4 : 3.4, H + 2);
    port(-13.5, s > 0 ? -3.4 : 3.4, H + 2);
    const main = (): void => sail(-5, H + 5, 33, 15, TAN, TAN_SHADE);
    const fore = (): void => sail(9, H + 5, 35, 13, TAN, TAN_SHADE);
    const front = (): void => jib(9, 29, 23, SAIL);
    for (const draw of away ? [front, fore, main] : [main, fore, front]) draw();
  } else {
    const holds = (): void => {
      for (const a of [2, 12]) box(a, a + 7, 6, H, H + 2.5, HATCH, HATCH_SIDE);
      pen.line(X(10.4, 0, H), Y(10.4, 0, H), X(10.4, 0, 27), Y(10.4, 0, 27), 1.6, SPAR, fade);
      pen.line(X(10.4, 0, 14), Y(10.4, 0, 14), X(18, 3, 22), Y(18, 3, 22), 1.1, SPAR, fade);
    };
    const bridge = (): void => {
      box(-23, -8, 7, H, H + 7, HOUSE, HOUSE_SIDE);
      for (const a of [-20.5, -16.5, -12.5]) port(a, s > 0 ? -6.8 : 6.8, H + 4, 1.5);
      for (const w of [-4, 0, 4]) port(-8, w, H + 4.6, 1.4);
      const fx = X(-15, 0, H + 7);
      const fy = Y(-15, 0, H + 7);
      drum(pen, fx, fy - 14, 4, fy, 4.2, RED, fade);
      drum(pen, fx, fy - 17, 4, fy - 13, 4, BLACK, fade);
      for (let i = 0; i < 5; i++) {
        const t = (time * 0.35 + i / 5) % 1;
        pen.soft(fx - c * t * 34 + Math.sin(i * 9 + time) * 2, fy - 16 - t * 22, fx - c * t * 34, fy - 16 - t * 22, 4 + t * 10, SMOKE, fade * (1 - t) * 0.7);
      }
    };
    for (const draw of away ? [holds, bridge] : [bridge, holds]) draw();
  }
  // Her lights: a warm pool on the water and a lantern at the masthead.
  const glow = 0.2 + 0.8 * life;
  pen.shine(X(-L * 0.2, 0, H), Y(-L * 0.2, 0, H), 42, INK.windowGlow, glow * fade * 0.95);
  const mast = kind === 'sloop' ? [4, 35] : kind === 'packet' ? [9, 38] : [10.4, 28];
  const mx = X(mast[0]!, 0, mast[1]!);
  const my = Y(mast[0]!, 0, mast[1]!);
  pen.shine(mx, my, 15 + 27 * life, INK.lamp, (0.25 + 0.75 * life) * fade);
  pen.disc(mx, my, 1.8, life > 0.2 ? INK.white : INK.danger, fade);
}
const SHIP_SCALE = 1.22;
const SMOKE = ink(0xf4f0e6, 0.55, 0x3a4654, 0.6);
