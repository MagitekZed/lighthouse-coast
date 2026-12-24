// The rest of the sheet. A chart keeps its shape and a window does not, so the block is
// printed into a larger picture: open sky with the sun or the moon over it, and a carved
// sea under it. One scene fills any window; the chart, in its ruled frame, covers the middle.
// Everything here is measured in screen pixels and none of it can be pointed at.
import { WORLD_H, WORLD_W } from '../../game/tuning';
import { rng } from '../../game/rng';
import { ink, type Ink } from '../../render/ink';
import type { Pen } from '../../render/Pen';
import { coverPage, fitChart, PHONE, phoneRest } from '../../render/fit';
import type { Fit, Page } from '../../render/print';

const TAU = Math.PI * 2;
const none = 0;
const INKS = {
  sky: ink(0xf4e9cf, 1, 0x0c1216, 1),
  air: ink(0xe3cd98, 1, 0x1a3038, 1),
  line: ink(0x15130f, 1, 0xd9cfb4, 1),
  gap: ink(0xf4e9cf, 1, 0x0c1216, 1),
  slip: ink(0xcf3019, 1, 0x1f5560, 1),
  scale: ink(0xf4e9cf, 1, 0x3f8088, 1),
  frame: ink(0x15130f, 1, 0x0a0d10, 1),
  sunEdge: ink(0x15130f, 1, 0x15130f, none),
  sun: ink(0xf2ab27, 1, 0xf2ab27, none),
  sunRay: ink(0xcf3019, 1, 0xcf3019, none),
  sunCut: ink(0xf4e9cf, 1, 0xf4e9cf, none),
  moon: ink(0xf1e6ca, none, 0xf1e6ca, 1),
  moonRay: ink(0x5d8f92, none, 0x5d8f92, 1),
  moonDark: ink(0x0c1216, none, 0x16272d, 1),
  star: ink(0xf1e6ca, none, 0xd8cfb2, 1),
  canvas: ink(0xcf3019, 1, 0x1f5560, 1),
  gull: ink(0x15130f, 1, 0x15130f, none),
  crest: ink(0xf4e9cf, 1, 0x5b8f92, 1),
  score: ink(0xf4e9cf, 0.9, 0x24505a, 1),
} as const;
/** Rows of sea, far to near, over and over. */
const ROWS = [
  ink(0x5aa0a0, 1, 0x10272e, 1),
  ink(0x2f6c74, 1, 0x0b1c22, 1),
  ink(0x15130f, 1, 0x060a0c, 1),
] as const;

/** The page flattened: its size, and where the chart lies on it, in css pixels. */
interface Sheet extends Fit { readonly width: number; readonly height: number }
const flatten = ({ width, height, fit }: Omit<Page, 'panels'>): Sheet => ({ width, height, ...fit });

/** Leaves room for the panels where it can: the bottom ones stand taller than the top, and most of all on a small page. */
export const layChart = (width: number, height: number, cover: boolean): Fit => {
  if (cover) return coverPage(width, height);
  const spare = height - (width * WORLD_H) / WORLD_W;
  return fitChart(width, height, phoneRest(width, height, spare < 180 ? 0.3 : 0.44));
};

/** Behind the title the chart runs off every edge. */
const covers = (v: Sheet): boolean => v.x < -1 && v.y < -1;
/** No picture to speak of shows round the chart: only its frame. */
const filled = (v: Sheet): boolean => covers(v) || (v.x < 12 && v.y < 12);

/** Small enough to be a phone, either way up. */
const pocket = (v: Sheet): boolean => v.width <= PHONE || v.height <= 560;
/** The frame's own thickness, in css pixels. */
const FRAME = 11;
const thickness = (v: Sheet): number => (pocket(v) ? 7 : FRAME);
/** Where a side of the chart has no margin to stand in, the frame lies over its rim instead: how far in, in css pixels. */
const inset = (thick: number, margin: number): number => Math.max(0, thick - margin);
/** The part of the chart left showing inside its frame, in world units: x0, y0, x1, y1. */
export function opening(page: Omit<Page, 'panels'>): [number, number, number, number] {
  const v = flatten(page);
  if (covers(v)) return [0, 0, WORLD_W, WORLD_H];
  const thick = thickness(v);
  const x = inset(thick, v.x) / v.s;
  const top = inset(thick, v.y) / v.s;
  const foot = inset(thick, v.height - v.y - WORLD_H * v.s) / v.s;
  return [x, top, WORLD_W - x, WORLD_H - foot];
}
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Draws in css pixels with a pen that thinks in world units. */
class Hand {
  constructor(readonly pen: Pen, private readonly v: Sheet) {}
  private w(p: readonly number[]): number[] {
    return p.map((q, i) => (q - (i % 2 === 0 ? this.v.x : this.v.y)) / this.v.s);
  }
  fill(p: readonly number[], tint: Ink): void { this.pen.fill(this.w(p), tint); }
  gouge(x0: number, y0: number, x1: number, y1: number, width: number, tint: Ink): void {
    const [a, b, c, d] = this.w([x0, y0, x1, y1]) as [number, number, number, number];
    this.pen.gouge(a, b, c, d, width / this.v.s, tint);
  }
  disc(x: number, y: number, r: number, tint: Ink): void {
    // A circle as a knife leaves it.
    const p: number[] = [];
    for (let i = 0; i < 40; i++) {
      const k = r * (1 + 0.018 * Math.sin(i * 12.9));
      p.push(x + Math.cos((i / 40) * TAU) * k, y + Math.sin((i / 40) * TAU) * k);
    }
    this.fill(p, tint);
  }
}

/** Always somewhere behind the chart, so no margin shows it bare. */
const horizon = (v: Sheet): number => Math.max(v.y + 20, Math.min(v.y + WORLD_H * v.s - 20, v.height * 0.58));

/** The light in the sky. By day it may rise from behind the frame; the moon hangs clear of it. */
function orb(v: Sheet): { x: number; y: number; r: number } {
  const w = WORLD_W * v.s;
  // On a phone the panels hide most of the sky, so it goes in the one corner they leave.
  if (v.width <= PHONE && v.y > v.x) return { x: v.width - Math.max(52, v.width * 0.16), y: Math.min(62, v.y * 0.32), r: 25 };
  if (v.height <= 560 && v.x > 70) return { x: v.x + w + v.x / 2 + 5, y: horizon(v) - 6, r: v.x * 0.21 };
  if (v.y > 200) return { x: v.width / 2, y: v.y - 4, r: Math.min(110, (v.y - 104) / 1.75) };
  if (v.y > v.x) {
    // Above the chart, in the gap between the name of the coast and the stores.
    const from = Math.min(250, v.width * 0.3);
    const to = Math.max(from + 60, v.width - 455);
    return { x: (from + to) / 2, y: v.y - 4, r: Math.min(v.y * 0.56, 120) };
  }
  return { x: v.x + w + v.x / 2 + 5, y: v.height * 0.31, r: Math.min(v.x * (v.x > 190 ? 0.2 : 0.25), v.height * 0.1) };
}

export function drawSurround(pen: Pen, page: Page, phase: number): void {
  const v = flatten(page);
  pen.begin();
  if (!filled(v)) {
    const h = new Hand(pen, v);
    const { width: W, height: H } = v;
    const r = rng(77);
    // Only round the chart: pixels under it would be worked out and thrown away.
    const x9 = v.x + WORLD_W * v.s;
    const y9 = v.y + WORLD_H * v.s;
    for (const [a, b, c, d] of [[0, 0, W, v.y], [0, y9, W, H], [0, v.y, v.x, y9], [x9, v.y, W, y9]] as const) if (c > a && d > b) h.fill([a, b, c, b, c, d, a, d], INKS.sky);
    const o = orb(v);
    const roof = v.y > 200 ? 100 : 0;
    const m = v.y > v.x && !pocket(v) ? { x: o.x, y: roof + (v.y - roof) * 0.46, r: Math.min(70, (v.y - roof) * 0.27) } : o;
    const sea = horizon(v);
    const x0 = v.x;
    const y0 = v.y;
    const x1 = v.x + WORLD_W * v.s;
    const y1 = v.y + WORLD_H * v.s;
    const hidden = (x: number, y: number, pad: number): boolean => x > x0 + pad && x < x1 - pad && y > y0 + pad && y < y1 - pad;

    // The sky is cut in rings about its light, as a wood engraver would.
    const step = 15;
    const reach = Math.min(o.r * 3.6, o.r + 190);
    for (let d = o.r * 1.8; d < reach; d += step) {
      const long = 34 + d * 0.05;
      const n = Math.max(6, Math.floor((TAU * d) / (long * 1.5)));
      const turn = r() * TAU;
      for (let i = 0; i < n; i++) {
        const a = turn + ((i + r() * 0.4) / n) * TAU;
        const half = (long * (0.5 + r() * 0.6)) / 2 / d;
        const x = o.x + Math.cos(a) * d;
        const y = o.y + Math.sin(a) * d;
        const wide = 4.6 * (0.6 + r() * 0.6);
        if (x < -40 || x > W + 40 || y < -20 || y > sea + 10 || hidden(x, y, 30)) continue;
        const sag = d * (1 - Math.cos(half));
        const p = (t: number, off: number): [number, number] => [o.x + Math.cos(a + half * t) * (d + off), o.y + Math.sin(a + half * t) * (d + off)];
        if (sag > 0) h.fill([...p(-1, 0), ...p(-0.35, wide / 2), ...p(0.3, wide / 2), ...p(1, 0), ...p(0.3, -wide / 2), ...p(-0.35, -wide / 2)], INKS.air);
      }
    }
    // Beyond the light the sky lies flat, in long strokes that gather into banks of cloud.
    for (let y = 8, row = 0; y < sea - 6; y += 12, row++) {
      for (let x = -30 + (row % 2) * 34; x < W + 30; x += 68) {
        const px = x + (r() - 0.5) * 30;
        const near = smooth(reach * 0.9, reach * 1.15, Math.hypot(px - o.x, y - o.y));
        const bank = 0.5 + 0.5 * Math.sin(px * 0.011 + Math.sin(y * 0.045) * 2.1 + 1.4) * Math.sin(y * 0.031 + 0.6);
        const half = (12 + 40 * bank * (0.6 + 0.8 * r())) * near;
        const wide = (1.6 + 6.5 * bank * bank) * (0.7 + 0.5 * r());
        if (near < 0.3 || hidden(px, y, half + 8)) continue;
        h.gouge(px - half, y + 1, px + half, y - 1, wide, INKS.air);
      }
    }
    for (let i = 0; i < (W * H) / 5200; i++) {
      const x = r() * W;
      const y = r() * sea * 0.98;
      const k = 1.6 + 3.4 * r() ** 3;
      if (hidden(x, y, -14) || Math.hypot(x - m.x, y - m.y) < m.r * 1.9) continue;
      h.gouge(x - k, y, x + k, y, k * 0.55, INKS.star);
      h.gouge(x, y - k * 1.2, x, y + k * 1.2, k * 0.55, INKS.star);
    }

    // Sun by day, moon by night, in the same place: dusk turns one into the other.
    const rays = 30;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * TAU + 0.05;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const far = o.r * (i % 2 === 0 ? 1.62 : 1.4) + r() * o.r * 0.16;
      h.gouge(o.x + c * far, o.y + s * far, o.x + c * o.r * 1.12, o.y + s * o.r * 1.12, o.r * 0.17, i % 2 === 0 ? INKS.sunRay : INKS.sunEdge);
      const mr = m.r * (1.36 + 0.24 * r());
      h.gouge(m.x + c * mr, m.y + s * mr, m.x + c * m.r * 1.14, m.y + s * m.r * 1.14, m.r * 0.09, INKS.moonRay);
    }
    h.disc(o.x + 3, o.y + 3, o.r * 1.02, INKS.sunRay);
    h.disc(o.x, o.y, o.r * 1.03, INKS.sunEdge);
    h.disc(o.x, o.y, o.r * 0.91, INKS.sun);
    for (let i = 0; i < 9; i++) {
      const y = o.y - o.r * 0.72 + i * o.r * 0.17;
      const half = Math.sqrt(Math.max(0, (o.r * 0.84) ** 2 - (y - o.y) ** 2));
      const from = o.x - half * (0.96 - r() * 0.2);
      h.gouge(from, y, from + half * (0.4 + r() * 0.7), y - 1, o.r * 0.06, INKS.sunCut);
    }
    // The moon fills as the coast's nights run out.
    h.disc(m.x, m.y, m.r, INKS.moonDark);
    const face: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI;
      face.push(m.x + Math.cos(a) * m.r * 0.95, m.y + Math.sin(a) * m.r * 0.95);
    }
    const inner = 1 - 2 * phase;
    for (let i = 24; i >= 0; i--) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI;
      face.push(m.x + Math.cos(a) * m.r * 0.95 * inner, m.y + Math.sin(a) * m.r * 0.95);
    }
    for (let i = 0; i < 24; i++) h.fill([face[i * 2]!, face[i * 2 + 1]!, face[i * 2 + 2]!, face[i * 2 + 3]!, face[(48 - i) * 2]!, face[(48 - i) * 2 + 1]!, face[(49 - i) * 2]!, face[(49 - i) * 2 + 1]!], INKS.moon);
    for (const [dx, dy, k] of [[0.44, -0.34, 0.2], [0.62, -0.04, 0.16], [0.38, 0.3, 0.24], [0.3, 0.52, 0.13]] as const) h.gouge(m.x + (dx - k) * m.r, m.y + dy * m.r, m.x + (dx + k) * m.r, m.y + (dy - 0.03) * m.r, m.r * 0.055, INKS.moonDark);

    // Gulls keep to the day.
    const flock = v.y > v.x ? [[0.16, 0.5, 1], [0.21, 0.36, 0.7]] : [[0.42, 0.22, 1], [0.6, 0.18, 0.72], [0.52, 0.27, 0.6]];
    for (const [u, q, k] of flock as [number, number, number][]) {
      const x = v.y > v.x ? o.x + W * u * 0.7 : v.x * u;
      const y = v.y > v.x ? v.y * q : H * q;
      const g = 15 * k;
      if (v.y > v.x && (pocket(v) || (v.y < 200 && x + g * 2 > W - 460))) continue;
      h.fill([x, y, x - g * 0.5, y - g * 0.55, x - g * 1.4, y - g * 0.2, x - g * 0.55, y - g * 0.24], INKS.gull);
      h.fill([x, y, x + g * 0.5, y - g * 0.62, x + g * 1.4, y - g * 0.34, x + g * 0.55, y - g * 0.3], INKS.gull);
    }
    // Where there is sea-room, a tall ship stands along the horizon.
    if (v.x > 170) ship(h, v.x * 0.5, sea + 7, Math.min(1.25, v.x / 300));
  }
  pen.end();
}

/** Three masts, hull down behind the first row of waves. */
function ship(h: Hand, x: number, y: number, k: number): void {
  const at = (p: readonly number[]): number[] => p.map((q, i) => (i % 2 === 0 ? x + q * k : y + q * k));
  for (const m of [-34, 0, 34]) h.fill(at([m - 1.6, 0, m + 1.6, 0, m + 1, -108 + Math.abs(m) * 0.4, m - 1, -108 + Math.abs(m) * 0.4]), INKS.line);
  h.fill(at([-62, -17, -54, -15, 50, -15, 66, -21, 92, -31, 66, -16, 50, 6, -52, 6]), INKS.line);
  h.gouge(...(at([-50, -9, 52, -10]) as [number, number, number, number]), 2.6 * k, INKS.gap);
  for (const m of [-34, 0, 34]) {
    const tall = 1 - Math.abs(m) * 0.004;
    for (const [low, high, half, tip] of [[-22, -52, 19, 16], [-55, -80, 15, 12], [-83, -101, 11, 8]] as const) {
      const sail = [m - half, low * tall, m + half * 0.5, (low + 3) * tall, m + half + 5, low * tall, m + tip + 6, ((low + high) / 2) * tall, m + tip, high * tall, m - tip, high * tall, m - half + 4, ((low + high) / 2) * tall];
      h.fill(at(sail), INKS.line);
      h.fill(at([m - half + 5, (low - 3) * tall, m + half + 1, (low - 3) * tall, m + tip + 3, ((low + high) / 2) * tall, m + tip - 2, (high + 3) * tall, m - tip + 3, (high + 3) * tall, m - half + 8, ((low + high) / 2) * tall]), INKS.canvas);
    }
  }
  h.fill(at([68, -24, 40, -84, 44, -30]), INKS.line);
}

/** The sea along the foot of the sheet, and the frame: drawn afresh because the water runs with tonight's tide. */
export function drawSwell(pen: Pen, page: Page, run: number): void {
  const v = flatten(page);
  pen.begin();
  if (!covers(v)) {
    const h = new Hand(pen, v);
    const { width: W, height: H } = v;
    const x0 = v.x;
    const y0 = v.y;
    const x1 = v.x + WORLD_W * v.s;
    const y1 = v.y + WORLD_H * v.s;
    let y = horizon(v);
    for (let row = 0, k = 0.34; !filled(v) && y - 40 * k < H; row++, k = Math.min(1, k * 1.2)) {
      const long = 128 * k;
      const tall = 30 * k;
      const tint = ROWS[row % 3]!;
      const next = y + 36 * k;
      const under = y > y0 + 4 && next + tall < y1 - 4;
      const spans = under ? [[0, x0], [x1, W]] : [[0, W]];
      const shift = ((run * (0.4 + k) + row * 47 * k) % long + long) % long;
      for (const [from, to] of spans as [number, number][]) {
        if (to - from < 2) continue;
        for (let x = Math.floor((from - shift) / long) * long + shift - long * 0.2; x < to; x += long) {
          const id = Math.round((x - shift) / long) + row * 31;
          const up = tall * (0.78 + 0.3 * Math.abs(Math.sin(id * 2.4)));
          const p = (u: number, q: number): [number, number] => [x + u * long, y - q * up];
          // Body to the foot of the next row, then the breaking head.
          h.fill([...p(-0.02, 0), x - 0.02 * long, next + tall, x + 1.02 * long, next + tall, ...p(1.02, 0)], tint);
          h.fill([...p(0.6, 0), ...p(0, 0), ...p(0.2, 0.1), ...p(0.4, 0.36), ...p(0.53, 0.76), ...p(0.7, 1), ...p(0.86, 0.94), ...p(0.95, 0.68), ...p(0.86, 0.72), ...p(0.78, 0.6), ...p(0.8, 0.32), ...p(0.88, 0.1), ...p(1, 0)], tint);
          h.fill([...p(0.7, 1), ...p(0.86, 0.94), ...p(0.95, 0.68), ...p(0.86, 0.78), ...p(0.74, 0.86), ...p(0.62, 0.74), ...p(0.5, 0.44), ...p(0.3, 0.14), ...p(0.4, 0.36), ...p(0.53, 0.76)], INKS.crest);
          for (let c = 0; c < 3; c++) {
            const q = p(0.16 + c * 0.19, -0.16 - c * 0.12 - 0.1 * Math.abs(Math.sin(id + c)));
            const e = p(0.44 + c * 0.17, 0.2 + c * 0.1 - 0.3);
            h.gouge(q[0], q[1], e[0], e[1], 3.6 * k, INKS.score);
          }
        }
      }
      y = next;
    }
    const [a, b, c, d] = opening(page);
    frame(h, thickness(v) / FRAME, v.x + a * v.s, v.y + b * v.s, v.x + c * v.s, v.y + d * v.s);
  }
  pen.end();
}

/** A chart's own border: a rule, a scale of alternate blocks one plot long, and the second colour slipped behind. */
function frame(h: Hand, k: number, x0: number, y0: number, x1: number, y1: number): void {
  const T = FRAME;
  const box = (a: number, b: number, c: number, d: number, tint: Ink): void => h.fill([a, b, c, b, c, d, a, d], tint);
  const ring = (g: number, t: number, tint: Ink, off = 0): void => {
    g *= k;
    t *= k;
    off *= k;
    const [a, b, c, d] = [x0 - g + off, y0 - g + off, x1 + g + off, y1 + g + off];
    box(a, b, c, b + t, tint);
    box(a, d - t, c, d, tint);
    box(a, b, a + t, d, tint);
    box(c - t, b, c, d, tint);
  };
  ring(T, T + 2, INKS.slip, 5);
  ring(T, T, INKS.line);
  ring(T - 2.5, T - 2.5, INKS.frame);
  const cell = (x1 - x0) / 40;
  for (let i = 0; i < 40; i += 2) {
    for (const y of [y0 - 7.5 * k, y1 + 3 * k]) box(x0 + i * cell, y, x0 + (i + 1) * cell, y + 4.5 * k, INKS.scale);
    if (i < 25) for (const x of [x0 - 7.5 * k, x1 + 3 * k]) box(x, y0 + i * cell, x + 4.5 * k, y0 + (i + 1) * cell, INKS.scale);
  }
}
