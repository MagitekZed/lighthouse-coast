// The parts of the block that never move: gouges in the land, rocks, the compass, the
// lettering. Gouges go into a texture as a height, so the shader can cut them shallow
// by night, properly by day, and wide open under a lamp.
import { TAU, WORLD_H, WORLD_W } from '../../game/tuning';
import { hash, rng } from '../../game/rng';
import type { MapLabel, Vec2 } from '../../game/types';
import type { World } from '../../game/world';
import { gradient, sample, type Field } from '../../render/field';
import { roseSpot } from '../../render/lay';
import { clearOfNames, measurer, type Lettering, type Name } from '../../render/names';
import type { Pen } from '../../render/Pen';
import type { Page } from '../../render/print';
import { GOUGE } from './gouge';
import { INK } from './palette';
import { drawRelief } from './relief';
import { STANDS, TALLEST } from './symbols';

const FACE = `${GOUGE}, "Arial Black", Impact, sans-serif`;

/** Letters as they are cut: `size` high, water leaning the way it runs, as on any chart. */
function face(ctx: CanvasRenderingContext2D, l: MapLabel, size: number): string {
  const water = l.kind === 'water';
  ctx.font = `${size}px ${FACE}`;
  ctx.letterSpacing = `${size * (water ? 0.03 : 0.1)}px`;
  return water ? l.text.toUpperCase() : l.text;
}
const LEAN = 0.24;
export function lettering(): Lettering {
  const wide = measurer(face);
  return {
    size: (l, scale) => Math.max((l.size ?? (l.kind === 'water' ? 24 : 19)) * (l.kind === 'water' ? 0.82 : 1.18), 11.5 / scale),
    measure: (l, size) => ({ hw: (wide(l) * size) / 2 + (l.kind === 'water' ? LEAN * 0.36 * size : 0) + 4, hh: size * 0.36 + 4 }),
    stands: STANDS, tallest: TALLEST,
  };
}

/** Returns the compass's place, for names to keep off. */
export function drawFurniture(pen: Pen, w: World, f: Field, names: readonly Name[]): { x: number; y: number; r: number } | null {
  pen.begin();
  for (const r of w.reefs) reef(pen, r.x, r.y, r.r);
  // The build tray and tonight's ticket sit along the bottom edge.
  const rose = roseSpot(w, f, names, ROSE, 24, (x, y) => y + ROSE <= 820 || (x >= 520 && x <= 660));
  if (rose) compass(pen, rose);
  pen.end();
  return rose && { ...rose, r: ROSE + 8 };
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
      if (sample(f.meadow, x, y) > -6) continue;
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
      if (taken.hit(x, y) || sample(f.ridge, x, y) < 10 || sample(f.meadow, x, y) < 5 || sample(f.land, x, y) > -7 || Math.hypot(x - h.x, y - h.y) < 40) {
        ok = k >= 2;
        break;
      }
      p.push(x, y);
      seen.push(x, y);
    }
    if (!ok || p.length < 6) continue;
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

/** What is left of the cuts once the ground under every name has been kept solid. */
const around = (cuts: readonly Stroke[], names: readonly Name[]): Stroke[] => cuts.flatMap((s) => {
  const clear = (i: number): boolean => clearOfNames(names, s.p[i]!, s.p[i + 1]!, 1);
  let from = 0;
  while (from < s.p.length && !clear(from)) from += 2;
  let to = from;
  while (to < s.p.length && clear(to)) to += 2;
  return to - from === s.p.length ? [s] : to - from >= 6 ? [{ p: s.p.slice(from, to), w: s.w }] : [];
});

/** Ranges, for the shader to light: see relief.ts. */
export function drawPeaks(canvas: HTMLCanvasElement, w: World, f: Field, { fit, dpr }: Page): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const k = fit.s * dpr;
  ctx.setTransform(k, 0, 0, k, fit.x * dpr, fit.y * dpr);
  drawRelief(ctx, w, f);
}

/** Red is lettering, green the ground cleared around it, blue how deep the land is cut. */
export function drawLettering(canvas: HTMLCanvasElement, w: World, f: Field, { fit, dpr }: Page, names: readonly Name[]): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = fit.s * dpr;
  ctx.setTransform(k, 0, 0, k, fit.x * dpr, fit.y * dpr);
  let all = strokes.get(w.map.id);
  if (!all) {
    if (strokes.size > 7) strokes.delete(strokes.keys().next().value!);
    strokes.set(w.map.id, (all = gouges(w, f)));
  }
  const cuts = around(all, names);
  ctx.globalCompositeOperation = 'lighten';
  // Widest and shallowest first: each light opens the cut a step further.
  for (const [grow, value] of [[4, 80], [0, 165], [-2.2, 255]] as const) for (const s of cuts) engrave(ctx, s, grow, value);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const n of names) {
    if (n.hidden) continue;
    const water = n.label.kind === 'water';
    ctx.save();
    ctx.translate(n.x, n.y);
    if (n.angle) ctx.rotate(n.angle);
    if (water) ctx.transform(1, 0, -LEAN, 1, 0, 0);
    const text = face(ctx, n.label, n.size);
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = water ? 9 : 11;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = '#ff0000';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}
