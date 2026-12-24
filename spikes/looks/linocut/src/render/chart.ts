// The parts of the block that never move: gouges in the land, rocks, the compass, the
// lettering. Gouges go into a texture as a height, so the shader can cut them shallow
// by night, properly by day, and wide open under a lamp.
import { CELL, TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { hash, rng } from '../game/rng';
import type { Building, MapLabel, Vec2 } from '../game/types';
import type { World } from '../game/world';
import { GOUGE } from '../ui/gouge';
import { gradient, sample, type Field } from './field';
import { INK } from './palette';
import type { Pen } from './Pen';
import { drawRelief } from './relief';

export const FACE = `${GOUGE}, "Arial Black", Impact, sans-serif`;

const laneDistance = (w: World, x: number, y: number): number => {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
};

export const labelSize = (l: MapLabel): number => (l.size ?? (l.kind === 'water' ? 24 : 19)) * (l.kind === 'water' ? 0.82 : 1.18);
const labelBox = (l: MapLabel): { hw: number; hh: number } => {
  const size = labelSize(l);
  return { hw: l.text.length * size * 0.36 + 8, hh: size * 0.5 + 6 };
};
/** Where a name is cut. One that belongs to high ground stands on the low land beside it, not across its face. */
const homes = new WeakMap<MapLabel, Vec2>();
function home(l: MapLabel, w: World, f: Field): Vec2 {
  let at = homes.get(l);
  if (at) return at;
  at = l;
  if (l.kind === 'land' && sample(f.ridge, l.x, l.y) < 0) {
    const { hw, hh } = labelBox(l);
    const level = (x: number, y: number): boolean => x - hw > 16 && x + hw < WORLD_W - 16 && y - hh > 16 && y + hh < WORLD_H - 16
      && [-1, -0.5, 0, 0.5, 1].every((k) => [-1, 1].every((q) => sample(f.ridge, x + k * hw, y + q * hh) > 11 && sample(f.land, x + k * hw, y + q * hh) < -9))
      && w.map.labels.every((o) => o === l || Math.abs(o.x - x) > hw + labelBox(o).hw + 14 || Math.abs(o.y - y) > hh + labelBox(o).hh + 12)
      && Math.hypot(w.harbour.x - x, w.harbour.y - y) > hw + 60;
    let near = 330;
    for (let dy = -240; dy <= 240; dy += 8) {
      for (let dx = -320; dx <= 320; dx += 8) {
        const d = Math.hypot(dx, dy * 1.2);
        if (d < near && level(l.x + dx, l.y + dy)) {
          near = d;
          at = { x: l.x + dx, y: l.y + dy };
        }
      }
    }
  }
  homes.set(l, at);
  return at;
}
export const clearOfLabels = (w: World, f: Field, x: number, y: number, pad: number): boolean =>
  w.map.labels.every((l) => {
    const { hw, hh } = labelBox(l);
    const at = home(l, w, f);
    return Math.abs(x - at.x) > hw + pad || Math.abs(y - at.y) > hh + pad;
  });

export function drawFurniture(pen: Pen, w: World, f: Field): void {
  pen.begin();
  for (const r of w.reefs) reef(pen, r.x, r.y, r.r);
  const rose = roseSpot(w, f);
  if (rose) compass(pen, rose);
  pen.end();
}

/** Teeth in a ring of white water. The ring is exactly where hulls touch. */
function reef(pen: Pen, x: number, y: number, r: number): void {
  const rand = rng(hash(`${x},${y}`));
  const n = Math.max(9, Math.round((TAU * r) / 9));
  for (let i = 0; i < n; i++) {
    const a = ((i + rand() * 0.4) / n) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const out = r + 1 + rand() * 3;
    pen.gouge(x + c * (r - 5), y + s * (r - 5), x + c * out, y + s * out, 4.6, INK.quiet);
  }
  const teeth = Math.max(2, Math.round(r / 7));
  const spots = Array.from({ length: teeth }, (_, i) => {
    const a = (i / teeth) * TAU + rand();
    const d = i === 0 ? 0 : r * 0.46;
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7 + 3, k: (i === 0 ? 1.15 : 0.7 + rand() * 0.25) * Math.min(1.25, r / 17) };
  }).sort((a, b) => a.y - b.y);
  for (const t of spots) {
    pen.at(t.x, t.y, (rand() - 0.5) * 0.3, t.k);
    // Fangs all leaning the one way, worn smooth on the back: nothing like the peaks ashore.
    const fang = [-8.5, 6, -6.8, 0, -2.4, -4.6, 5.2, -11.5, 4.6, -6, 6.8, -1, 8.4, 6];
    pen.path(fang, 4, INK.clear, 1, 1, true);
    pen.fill([-2.4, -4.6, 5.2, -11.5, 4.6, -6, 6.8, -1, 8.4, 6, -8.5, 6, -6.8, 0], INK.rock);
    pen.gouge(-4.6, 3.6, 2.6, -6, 2, INK.clear);
  }
  pen.home();
}

const ROSE = 66;
function roseSpot(w: World, f: Field): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      // The build tray and tonight's ticket sit along the bottom edge.
      if (y + ROSE > 820 && (x < 520 || x > 660)) continue;
      if (room < ROSE + 24 || !clearOfLabels(w, f, x, y, ROSE + 6)) continue;
      const s = Math.min(room, 150) - Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) * 0.02;
      if (s > score) {
        score = s;
        best = { x, y };
      }
    }
  }
  return best;
}

function compass(pen: Pen, at: Vec2): void {
  pen.at(at.x, at.y, -0.06);
  pen.disc(0, 0, ROSE - 13, INK.rose);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const l = i % 4 === 0 ? 12 : 7;
    pen.gouge(Math.cos(a) * (ROSE - 11), Math.sin(a) * (ROSE - 11), Math.cos(a) * (ROSE - 11 + l), Math.sin(a) * (ROSE - 11 + l), 4, INK.rose);
  }
  for (const [main, l, k] of [[false, 34, 7], [true, 51, 9]] as const) {
    for (let i = 0; i < 4; i++) {
      pen.at(at.x, at.y, (i / 4) * TAU - Math.PI / 2 - 0.06 + (main ? 0 : TAU / 8));
      pen.fill([0, 0, k, -k, l, 0], INK.clear);
      pen.fill([0, 0, k, k, l, 0], main && i === 0 ? INK.red : INK.key, main && i === 0 ? 1 : 0.55);
    }
  }
  pen.at(at.x, at.y, -0.06);
  pen.fill([0, -ROSE - 22, 10, -ROSE - 2, 0, -ROSE - 7, -10, -ROSE - 2], INK.rose);
  pen.home();
}

// ── The block ────────────────────────────────────────────────────────────────
interface Stroke { p: number[]; w: number }
const strokes = new Map<string, Stroke[]>();

/** Occupied ground, on a coarse grid, so no two cuts run into each other. */
class Taken {
  private readonly cell = new Uint8Array((WORLD_W / 4) * (WORLD_H / 4));
  private k(x: number, y: number): number {
    return Math.max(0, Math.min(249, Math.floor(y / 4))) * 400 + Math.max(0, Math.min(399, Math.floor(x / 4)));
  }
  hit(x: number, y: number): boolean { return this.cell[this.k(x, y)]! > 0; }
  add(x: number, y: number): void { this.cell[this.k(x, y)] = 1; }
}

function gouges(w: World, f: Field): Stroke[] {
  const r = rng(hash(w.map.id) + 3);
  const out: Stroke[] = [];
  const taken = new Taken();
  const LEVEL = 11;
  const h = w.harbour;

  // Meadow: rows of tufts.
  for (let y = 14, row = 0; y < WORLD_H; y += 20, row++) {
    for (let x = 14 + (row % 2) * 13; x < WORLD_W; x += 26) {
      if (sample(f.meadow, x, y) > -6 || !clearOfLabels(w, f, x, y, 4)) continue;
      const jx = x + (r() - 0.5) * 5;
      const jy = y + (r() - 0.5) * 4;
      for (const s of [-1, 0, 1]) out.push({ p: [jx + s * 2, jy + 5, jx + s * 4, jy, jx + s * 7, jy - (s === 0 ? 8 : 5)], w: 4 });
    }
  }

  // Everything else follows the shape of the coast, thinning out inland into solid ink.
  for (let i = 0; i < 16000; i++) {
    let x = r() * WORLD_W;
    let y = r() * WORLD_H;
    const d = sample(f.land, x, y);
    if (d > -9 || sample(f.ridge, x, y) < 12 || sample(f.meadow, x, y) < 6) continue;
    const want = -(Math.floor(-d / LEVEL) + 0.45) * LEVEL;
    if (want > -9) continue;
    if (r() > (want > -40 ? 1 : want > -90 ? 0.3 : 0.12)) continue;
    const g = gradient(f.land, x, y, 7);
    x -= g.x * (d - want);
    y -= g.y * (d - want);
    const steps = 3 + Math.floor(r() * 6);
    const p: number[] = [x, y];
    const seen: number[] = [];
    let ok = !taken.hit(x, y);
    for (let k = 0; k < steps && ok; k++) {
      const q = gradient(f.land, x, y, 7);
      x += -q.y * 7;
      y += q.x * 7;
      if (taken.hit(x, y) || !clearOfLabels(w, f, x, y, 2) || sample(f.ridge, x, y) < 10 || sample(f.meadow, x, y) < 5 || sample(f.land, x, y) > -7 || Math.hypot(x - h.x, y - h.y) < 40) {
        ok = k >= 2;
        break;
      }
      p.push(x, y);
      seen.push(x, y);
    }
    if (!ok || p.length < 6 || !clearOfLabels(w, f, p[0]!, p[1]!, 2)) continue;
    taken.add(p[0]!, p[1]!);
    for (let k = 0; k < seen.length; k += 2) taken.add(seen[k]!, seen[k + 1]!);
    // One clear cell at each end keeps the cuts from chaining into one long line.
    const e = p.length;
    taken.add(p[e - 2]! + (p[e - 2]! - p[e - 4]!) * 0.7, p[e - 1]! + (p[e - 1]! - p[e - 3]!) * 0.7);
    out.push({ p, w: 4.6 + r() * 3 });
  }
  return out;
}

function engrave(ctx: CanvasRenderingContext2D, s: Stroke, grow: number, value: number): void {
  const n = s.p.length / 2;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2;
    const b = Math.min(n - 1, i + 1) * 2;
    const dx = s.p[b]! - s.p[a]!;
    const dy = s.p[b + 1]! - s.p[a + 1]!;
    const t = i / (n - 1);
    const k = (Math.max(0, s.w * Math.min(1, t * 3.4) * Math.min(1, (1 - t) * 1.7) + grow) / 2) / (Math.hypot(dx, dy) || 1);
    left.push(s.p[i * 2]! - dy * k, s.p[i * 2 + 1]! + dx * k);
    right.unshift(s.p[i * 2]! + dy * k, s.p[i * 2 + 1]! - dx * k);
  }
  ctx.fillStyle = `rgb(0,0,${value})`;
  ctx.beginPath();
  for (let i = 0; i < left.length; i += 2) ctx.lineTo(left[i]!, left[i + 1]!);
  for (let i = 0; i < right.length; i += 2) ctx.lineTo(right[i]!, right[i + 1]!);
  ctx.fill();
}

/** The smallest step that takes a name clear of towers standing on it. */
function dodge(l: MapLabel, w: World, f: Field, buildings: readonly Building[]): { dx: number; dy: number } {
  const { hw, hh } = labelBox(l);
  const from = home(l, w, f);
  const free = (dx: number, dy: number): boolean => {
    const x = from.x + dx;
    const y = from.y + dy;
    return x - hw > 14 && x + hw < WORLD_W - 14 && y - hh > 14 && y + hh < WORLD_H - 14 && buildings.every((b) =>
      Math.abs(b.x - x) > hw + 16 || y + hh < b.y - (b.kind === 'lamp' ? 34 : 26) || y - hh > b.y + (b.kind === 'lamp' ? 74 : 26))
      && buildings.every((b) => b.path.every((c) => Math.abs((c.col + 0.5) * CELL - x) > hw + 10 || Math.abs((c.row + 0.5) * CELL - y) > hh + 20));
  };
  // A name for land stays on its land.
  const ashore = (dx: number, dy: number): boolean => l.kind === 'water' || [-1, 0, 1].every((k) =>
    [-1, 1].every((q) => sample(f.land, from.x + dx + k * hw * 0.9, from.y + dy + q * hh * 0.7) < -3));
  const strict = ashore(0, 0);
  let best = { dx: from.x - l.x, dy: from.y - l.y };
  let near = Infinity;
  for (let dy = -80; dy <= 80; dy += 20) {
    for (let dx = -150; dx <= 150; dx += 30) {
      const d = Math.hypot(dx, dy * 1.4);
      if (d < near && free(dx, dy) && (!strict || ashore(dx, dy))) {
        near = d;
        best = { dx: from.x - l.x + dx, dy: from.y - l.y + dy };
      }
    }
  }
  return best;
}

/** Ranges, for the shader to light: see relief.ts. */
export function drawPeaks(canvas: HTMLCanvasElement, w: World, f: Field, view: { s: number; x: number; y: number }, dpr: number): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const k = view.s * dpr;
  ctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
  drawRelief(ctx, w, f, (x, y, pad) => clearOfLabels(w, f, x, y, pad));
}

/** Red is lettering, green the ground cleared around it, blue how deep the land is cut. */
export function drawLettering(canvas: HTMLCanvasElement, w: World, f: Field, view: { s: number; x: number; y: number }, dpr: number, buildings: readonly Building[], bare: boolean): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = view.s * dpr;
  ctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
  let cuts = strokes.get(w.map.id);
  if (!cuts) strokes.set(w.map.id, (cuts = gouges(w, f)));
  ctx.globalCompositeOperation = 'lighten';
  // Widest and shallowest first: each light opens the cut a step further.
  for (const [grow, value] of [[4, 80], [0, 165], [-2.2, 255]] as const) for (const s of cuts) engrave(ctx, s, grow, value);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const l of bare ? [] : w.map.labels) {
    const size = labelSize(l);
    const water = l.kind === 'water';
    ctx.save();
    const { dx, dy } = dodge(l, w, f, buildings);
    ctx.translate(l.x + dx, l.y + dy);
    if (l.angle) ctx.rotate(l.angle);
    // Water leans the way it runs, as on any chart.
    if (water) ctx.transform(1, 0, -0.24, 1, 0, 0);
    ctx.font = `${size}px ${FACE}`;
    ctx.letterSpacing = `${size * (water ? 0.03 : 0.1)}px`;
    const text = water ? l.text.toUpperCase() : l.text;
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = water ? 9 : 11;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = '#ff0000';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}

