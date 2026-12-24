// The parts of the model that never move: danger rings round the reefs, the brass rose,
// trees and cottages, and all the lettering.
import { CELL, TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { hash, rng } from '../game/rng';
import type { Building, MapLabel, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { sample, type Field } from './field';
import { INK, ink, paint } from './palette';
import type { Pen } from './Pen';
import { cottage } from './symbols';

export const FONT = '"Alegreya Sans", "Gill Sans", "Segoe UI", sans-serif';

const laneDistance = (w: World, x: number, y: number): number => {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
};

export const labelSize = (l: MapLabel): number => l.size ?? (l.kind === 'water' ? 27 : 19);
const labelBox = (l: MapLabel): { hw: number; hh: number } => {
  const size = labelSize(l);
  return { hw: l.text.length * size * (l.kind === 'land' ? 0.36 : 0.25) + 10, hh: size * 0.6 + 4 };
};

const clearOfLabels = (w: World, x: number, y: number, pad: number): boolean =>
  w.map.labels.every((l) => {
    const { hw, hh } = labelBox(l);
    return Math.abs(x - l.x) > hw + pad || Math.abs(y - l.y) > hh + pad;
  });

export function drawFurniture(pen: Pen, w: World, f: Field, title: boolean): void {
  pen.begin();
  const rose = title ? null : roseSpot(w, f);
  if (rose) compass(pen, rose);
  for (const r of w.reefs) {
    if (title && underTitle(r.x, r.y)) continue;
    // Floats on a line, exactly where hulls touch.
    const n = Math.max(9, Math.round((TAU * r.r) / 11));
    for (const pass of [0, 1]) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const x = r.x + Math.cos(a) * r.r;
        const y = r.y + Math.sin(a) * r.r;
        if (pass === 0) pen.disc(x + 0.4, y + 0.8, 3.2, FLOAT_SHADE);
        else {
          pen.disc(x, y, 2.3, FLOAT_RED);
          pen.disc(x - 0.5, y - 0.6, 0.9, FLOAT_WHITE);
        }
      }
    }
  }
  pen.end();
}
const FLOAT_SHADE = ink(0x0a2c38, 0.65, 0x01040a, 0.8);
const FLOAT_RED = ink(0xf2502e, 1, 0xf0a58c, 1);
const FLOAT_WHITE = ink(0xffffff, 1, 0xd6e4ec, 0.95);

const ROSE = 58;
function roseSpot(w: World, f: Field): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      if (room < ROSE + 32 || !clearOfLabels(w, x, y, ROSE + 6)) continue;
      const s = Math.min(room, 150) - Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) * 0.02;
      if (s > score) {
        score = s;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Let into the sea bed like inlay, so it never competes with anything afloat. */
function compass(pen: Pen, at: Vec2): void {
  pen.ring(at.x, at.y, ROSE, 1.6, INK.rose);
  pen.ring(at.x, at.y, ROSE - 6, 0.8, INK.rose);
  for (let i = 0; i < 16; i++) {
    const l = i % 4 === 0 ? 50 : i % 2 === 0 ? 34 : 20;
    const k = i % 4 === 0 ? 6 : 4;
    if (i % 2 === 1) continue;
    pen.at(at.x, at.y, (i / 16) * TAU - Math.PI / 2);
    pen.fill([0, 0, k, -k, l, 0], INK.rose, 1);
    pen.fill([0, 0, k, k, l, 0], INK.rose, 0.45);
  }
  pen.home();
}

// ── Scenery ──────────────────────────────────────────────────────────────────
const PINE = [paint(0x34573c, 0.7, 0.9), paint(0x3f6b45), paint(0x5a8850, 1.05)] as const;
const ROUND = [
  [paint(0x5b7a35, 0.72), paint(0x718f3c), paint(0x9bb255, 1.05)],
  [paint(0x8a6a28, 0.8), paint(0xb98a2f), paint(0xdcb14c, 1.05)],
  [paint(0x4b7040, 0.74), paint(0x5f8a4a), paint(0x86ab60, 1.05)],
] as const;
const TRUNK = paint(0x5a3b22);

function pine(pen: Pen, x: number, y: number, s: number): void {
  pen.soft(x + s * 0.2, y, x + s * 0.95, y + s * 0.55, s * 0.62, INK.shadow, 0.9);
  pen.line(x, y, x, y - s * 0.4, 1.6, TRUNK);
  for (const [k, half, base, top] of [[0, 0.56, 0.28, 1.1], [1, 0.46, 0.7, 1.48], [2, 0.32, 1.12, 1.86]] as const) {
    pen.fill([x - s * half, y - s * base, x, y - s * top, x + s * half, y - s * base, x, y - s * (base - 0.12)], PINE[k === 2 ? 1 : 0]);
    pen.fill([x - s * half, y - s * base, x, y - s * top, x + s * half * 0.1, y - s * (base - 0.08)], PINE[k === 0 ? 1 : 2]);
  }
}
function oak(pen: Pen, x: number, y: number, s: number, kind: number): void {
  const t = ROUND[kind % ROUND.length]!;
  pen.soft(x + s * 0.2, y, x + s * 0.9, y + s * 0.5, s * 0.72, INK.shadow, 0.9);
  pen.line(x, y, x, y - s * 0.5, 1.8, TRUNK);
  pen.disc(x, y - s * 0.85, s * 0.6, t[0]);
  pen.disc(x - s * 0.08, y - s * 0.95, s * 0.5, t[1]);
  pen.disc(x - s * 0.2, y - s * 1.1, s * 0.27, t[2]);
}

/** Ground the title's letters stand on. */
const underTitle = (x: number, y: number): boolean => (y < 262 && x < 1420) || (y < 400 && x < 580);

/** Woods, copses and a few farms, kept clear of names, roads and anything built. */
export function drawScenery(pen: Pen, w: World, f: Field, buildings: readonly Building[], title: boolean): void {
  pen.begin();
  const r = rng(hash(w.map.id) + 5);
  const busy: Vec2[] = [];
  for (const b of buildings) {
    busy.push({ x: b.x, y: b.y }, { x: b.x, y: b.y + 24 });
    for (const c of b.path) busy.push({ x: (c.col + 0.5) * CELL, y: (c.row + 0.5) * CELL });
  }
  const free = (x: number, y: number, pad: number): boolean =>
    !(title && underTitle(x, y)) && busy.every((b) => Math.hypot(b.x - x, b.y - y) > pad) && Math.hypot(x - w.harbour.x, y - w.harbour.y) > 92
    && (title || clearOfLabels(w, x, y, 2));
  type Item = { x: number; y: number; draw: () => void };
  const items: Item[] = [];
  const centres = Array.from({ length: 58 }, () => ({ x: r() * WORLD_W, y: r() * WORLD_H, n: 5 + Math.floor(r() * 17), pine: r() < 0.55, kind: Math.floor(r() * 3) }));
  // A belt of pines under every ridge.
  for (const ridge of w.ridges) {
    ridge.forEach((p, i) => {
      if (i % 3 === 0) centres.push({ x: p.x + (r() - 0.5) * 30, y: p.y + (r() - 0.5) * 30, n: 6, pine: true, kind: 0 });
    });
  }
  for (const c of centres) {
    for (let i = 0; i < c.n; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * (14 + c.n * 2.3);
      const x = c.x + Math.cos(a) * d * 1.3;
      const y = c.y + Math.sin(a) * d * 0.8;
      const size = 8.5 + r() * 5;
      const k = r();
      if (x < 18 || y < 26 || x > WORLD_W - 18 || y > WORLD_H - 16) continue;
      if (sample(f.land, x, y) > -15 || sample(f.ridge, x, y) < 9 || sample(f.ridge, x, y - 16) < 4 || sample(f.meadow, x, y) < 7 || !free(x, y, 31)) continue;
      items.push({ x, y, draw: () => (c.pine !== k > 0.85 ? pine(pen, x, y, size) : oak(pen, x, y, size, c.kind + (k > 0.7 ? 1 : 0))) });
    }
  }
  for (let i = 0, n = 0; i < 160 && n < 9; i++) {
    const x = 40 + r() * (WORLD_W - 80);
    const y = 40 + r() * (WORLD_H - 80);
    const seed = r();
    if (sample(f.land, x, y) > -34 || sample(f.ridge, x, y) < 26 || !free(x, y, 40)) continue;
    n++;
    items.push({ x, y, draw: () => cottage(pen, x, y, 15 + seed * 4, 9, Math.floor(seed * 40)) });
    if (seed > 0.5) items.push({ x: x + 17, y: y + 5, draw: () => cottage(pen, x + 17, y + 5, 11, 7, Math.floor(seed * 70)) });
  }
  items.sort((p, q) => p.y - q.y);
  for (const i of items) i.draw();
  pen.end();
}

// ── Lettering ────────────────────────────────────────────────────────────────
type Glyph = (c: CanvasRenderingContext2D) => number;
/** Block capitals for the title, cut from thick board: 100 tall, strokes 27 wide. */
const T = 27;
const slab = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h = 17): void => c.fillRect(x, y, w, h);
const bowl = (c: CanvasRenderingContext2D, from: number, to: number): void => {
  c.lineWidth = T;
  c.beginPath();
  c.ellipse(46, 50, 46 - T / 2, 52 - T / 2 + 1, 0, from, to);
  c.stroke();
};
const GLYPHS: Readonly<Record<string, Glyph>> = {
  L: (c) => (slab(c, 0, 0, 47), slab(c, 10, 0, T, 100), slab(c, 0, 78, 74, 22), slab(c, 57, 58, 17, 40), 74),
  G: (c) => (bowl(c, 0.12 * Math.PI, 1.72 * Math.PI), slab(c, 50, 47, 44, 18), slab(c, 65, 47, T, 50), 94),
  H: (c) => (slab(c, 8, 0, T, 100), slab(c, 59, 0, T, 100), slab(c, 0, 0, 42), slab(c, 0, 83, 42), slab(c, 52, 0, 42), slab(c, 52, 83, 42), slab(c, 20, 40, 50, 20), 94),
  T: (c) => (slab(c, 0, 0, 86, 22), slab(c, 0, 0, 17, 40), slab(c, 69, 0, 17, 40), slab(c, 29.5, 0, T, 100), slab(c, 20, 83, 46), 86),
  O: (c) => (bowl(c, 0, TAU), 92),
  U: (c) => {
    c.lineWidth = T;
    c.beginPath();
    c.moveTo(21.5, 0);
    c.lineTo(21.5, 58);
    c.bezierCurveTo(21.5, 98, 72.5, 98, 72.5, 58);
    c.lineTo(72.5, 0);
    c.stroke();
    slab(c, 0, 0, 43);
    slab(c, 53, 0, 41);
    return 94;
  },
  S: (c) => {
    c.lineWidth = T - 2;
    c.beginPath();
    c.moveTo(68, 30);
    c.bezierCurveTo(62, 6, 14, 6, 14, 31);
    c.bezierCurveTo(14, 56, 67, 44, 67, 70);
    c.bezierCurveTo(67, 96, 14, 94, 11, 68);
    c.stroke();
    return 80;
  },
  E: (c) => (slab(c, 10, 0, T, 100), slab(c, 0, 0, 74, 20), slab(c, 0, 80, 77, 20), slab(c, 20, 40, 40, 19), slab(c, 58, 0, 16, 34), slab(c, 61, 64, 16, 36), slab(c, 50, 33, 12, 33), 77),
  C: (c) => (bowl(c, 0.24 * Math.PI, 1.72 * Math.PI), slab(c, 65, 6, 17, 34), 86),
  A: (c) => {
    c.beginPath();
    c.moveTo(33, 0);
    c.lineTo(63, 0);
    c.lineTo(92, 100);
    c.lineTo(63, 100);
    c.lineTo(58, 80);
    c.lineTo(38, 80);
    c.lineTo(33, 100);
    c.lineTo(4, 100);
    c.closePath();
    c.fill();
    slab(c, 0, 83, 40);
    slab(c, 56, 83, 40);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.moveTo(48, 27);
    c.lineTo(54, 60);
    c.lineTo(42, 60);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = 'source-over';
    return 96;
  },
};

/** Where the title stands on the model, and the gap in it where a real lighthouse serves as the I. */
export const TITLE = { x: 70, y: 96, scale: 1.42, small: 1.0, gap: 9, tower: 62, second: 186, secondX: 78 } as const;
export const TITLE_TOWER = { x: TITLE.x + (74 + TITLE.gap + TITLE.tower / 2) * TITLE.scale, y: TITLE.y } as const;

function letterTitle(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#0000ff';
  ctx.strokeStyle = '#0000ff';
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = 'source-over';
  const word = (text: string, x: number, y: number, k: number): void => {
    let at = 0;
    for (const ch of text) {
      if (ch === 'I') {
        at += TITLE.tower + TITLE.gap;
        continue;
      }
      ctx.save();
      ctx.translate(x + at * k, y);
      ctx.scale(k, k);
      at += GLYPHS[ch]!(ctx) + TITLE.gap;
      ctx.restore();
    }
  };
  word('LIGHTHOUSE', TITLE.x, TITLE.y, TITLE.scale);
  word('COAST', TITLE.secondX, TITLE.y + TITLE.second, TITLE.small);
}

/** Lettering coverage: red is paint, green the wash around it, blue the title's standing letters. */
export function drawLettering(canvas: HTMLCanvasElement, w: World, view: { s: number; x: number; y: number }, dpr: number, title: boolean): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const k = view.s * dpr;
  ctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
  if (title) {
    letterTitle(ctx);
    return;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const l of w.map.labels) {
    const size = labelSize(l);
    const water = l.kind === 'water';
    ctx.save();
    ctx.translate(l.x, l.y);
    if (l.angle) ctx.rotate(l.angle);
    ctx.font = water ? `italic 500 ${size}px ${FONT}` : `800 ${size}px ${FONT}`;
    ctx.letterSpacing = `${water ? size * 0.045 : size * 0.2}px`;
    const text = water ? l.text : l.text.toUpperCase();
    ctx.strokeStyle = 'rgba(0,255,0,0.34)';
    for (const width of [16, 10, 5]) {
      ctx.lineWidth = width;
      ctx.strokeText(text, 0, 0);
    }
    ctx.fillStyle = `rgba(255,0,0,${water ? 0.85 : 0.95})`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}
