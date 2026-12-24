// High ground: the one kind of land that stops a light. Each ridge is carved as a single
// range that fills its footprint: nearer peaks stand in front of farther ones, each with a
// lit flank, a front in the second colour and a black lee. What goes into the texture is
// which way every plane faces and how it is cut, so the shader can light the same carving
// by day, by night, and from wherever a lamp happens to stand.
import { inPolygon } from '../../game/geometry';
import { hash, rng } from '../../game/rng';
import { WORLD_H, WORLD_W } from '../../game/tuning';
import type { Polygon } from '../../game/types';
import type { World } from '../../game/world';
import { gradient, sample, type Field } from '../../render/field';

/** How a plane is printed. Black sits between the other two, so no soft edge ever shows a third ink. */
const OCHRE = 0;
const BLACK = 128;
const PAPER = 255;
type Way = readonly [number, number];
type P = readonly [number, number];

/** `bold`: cut in a few broad planes, for a range with no room for detail. */
interface Peak { x: number; y: number; h: number; w: number; lean: number; seed: number; bold: boolean }
interface Comb { p: readonly P[]; way: Way; tone: number }
interface Range { peaks: Peak[]; combs: Comb[]; scree: { a: P; b: P; k: number }[] }

const ranges = new WeakMap<Field['ridge'], Range>();
const SIZES = [176, 148, 122, 100, 82, 66, 52, 40, 30, 23] as const;

/** A range less deep than this, from its edge to its heart, is cut simply: a few bold peaks and nothing between them. */
const SMALL = 72;
function depthOf(f: Field, poly: Polygon): number {
  let deep = 0;
  for (const p of poly) {
    let { x, y } = p;
    for (let i = 0; i < 30; i++) {
      const g = gradient(f.ridge, x, y, 6);
      x -= g.x * 5;
      y -= g.y * 5;
      deep = Math.max(deep, -sample(f.ridge, x, y));
    }
  }
  return deep;
}

/** Does a mountain this size stand wholly on its own high ground? */
function fits(f: Field, x: number, y: number, h: number, w: number): boolean {
  const at = (dx: number, dy: number): boolean => sample(f.ridge, x + dx * w, y + dy * h) < -5;
  return at(0, -1) && at(-0.36, -0.66) && at(0.36, -0.66) && at(-0.68, -0.32) && at(0.68, -0.32) && at(-0.98, 0) && at(0.98, 0) && at(-0.4, 0.13) && at(0.4, 0.13);
}

function survey(w: World, f: Field): Range {
  const r = rng(hash(w.map.id) + 11);
  const peaks: Peak[] = [];
  const small = new Map(w.ridges.map((poly) => [poly, depthOf(f, poly) < SMALL]));
  for (const poly of w.ridges) {
    const bold = small.get(poly)!;
    const own: Peak[] = [];
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    const x0 = Math.max(0, Math.min(...xs));
    const y0 = Math.max(0, Math.min(...ys));
    const dx = Math.min(WORLD_W, Math.max(...xs)) - x0;
    const dy = Math.min(WORLD_H, Math.max(...ys)) - y0;
    // Some ranges are sharp and crowded, others broad: each keeps its own character.
    const girth = 0.62 + r() * 0.22;
    const lean = (r() - 0.5) * 0.3;
    for (const size of SIZES) {
      // Great peaks shoulder to shoulder, never a crowd of foothills.
      if (bold && own.length > 0 && size < own[0]!.h * 0.44) break;
      for (let i = 0; i < (size > 60 ? 420 : 900); i++) {
        const x = x0 + r() * dx;
        const y = y0 + r() * dy;
        if (sample(f.ridge, x, y) > -5) continue;
        const h = size * (0.86 + r() * 0.28);
        const half = h * (bold ? girth + 0.1 : girth * (size < 50 ? 1.12 : 1));
        if (!fits(f, x, y, h, half)) continue;
        if (peaks.some((s) => Math.abs(s.x - x) < (s.w + half) * (bold ? 0.52 : size > 60 ? 0.54 : 0.46) && Math.abs(s.y - y) < Math.max(Math.min(s.h, h * 2.4), h) * 0.3 + 4)) continue;
        const peak = { x, y, h, w: half, lean: lean + (r() - 0.5) * 0.22, seed: Math.floor(r() * 1e6), bold };
        peaks.push(peak);
        own.push(peak);
      }
    }
  }
  peaks.sort((a, b) => a.y - b.y);

  // The foot of the range: cliffs cut square to the edge the whole way round it.
  const combs: Comb[] = [];
  for (const poly of w.ridges) {
    let left = 0;
    const bold = small.get(poly)!;
    // Shallow ground gets a shallow cliff.
    const depth = Math.min(1, 0.45 + Math.max(...poly.map((p, i) => { const q = poly[(i + (poly.length >> 1)) % poly.length]!; return -sample(f.ridge, (p.x + q.x) / 2, (p.y + q.y) / 2); })) / 140);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      for (; left < l; left += bold ? 13 + r() * 5 : 6.5 + r() * 4.5) {
        const x = a.x + ((b.x - a.x) * left) / l;
        const y = a.y + ((b.y - a.y) * left) / l;
        const g = gradient(f.ridge, x - 0.01, y, 7);
        const deep = bold ? 7 + r() * 4 : (7 + r() * 13) * depth;
        const from = 1.5;
        const to = from + deep;
        const k = bold ? 3.2 + r() : 2.1 + r() * 1.4;
        combs.push({
          p: [[x - g.x * from - g.y * k, y - g.y * from + g.x * k], [x - g.x * from + g.y * k, y - g.y * from - g.x * k], [x - g.x * to, y - g.y * to]],
          way: [g.x, g.y],
          tone: g.x * -0.75 + g.y * -0.55 > 0.1 ? PAPER : OCHRE,
        });
      }
      left -= l;
    }
  }
  // Loose cuts down the ground between them, so the whole footprint is one piece of rock.
  const scree: Range['scree'] = [];
  for (let y = 6; y < WORLD_H; y += 10) {
    for (let x = 6 + ((y / 10) % 2) * 6; x < WORLD_W; x += 12) {
      const px = x + (r() - 0.5) * 6;
      const py = y + (r() - 0.5) * 6;
      const d = sample(f.ridge, px, py);
      if (d > -20 || r() < 0.4 || w.ridges.some((p) => small.get(p) && inPolygon(px, py, p))) continue;
      const g = gradient(f.ridge, px, py, 10);
      const l = 8 + r() * 9;
      scree.push({ a: [px, py], b: [px + g.x * l * 0.6, py + (g.y * 0.5 + 0.7) * l], k: 2 + r() * 1.6 });
    }
  }
  return { peaks, combs, scree };
}

export function drawRelief(ctx: CanvasRenderingContext2D, w: World, f: Field): void {
  let range = ranges.get(f.ridge);
  if (!range) ranges.set(f.ridge, (range = survey(w, f)));
  const ink = (way: Way, tone: number): string => `rgb(${Math.round(128 + way[0] * 127)},${Math.round(128 + way[1] * 127)},${tone})`;
  const shape = (p: readonly P[], way: Way, tone: number): void => {
    ctx.fillStyle = ink(way, tone);
    ctx.beginPath();
    for (const q of p) ctx.lineTo(q[0], q[1]);
    ctx.fill();
  };
  const cut = (a: P, b: P, width: number, way: Way, tone: number): void => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * width * 0.5;
    const ny = (dx / l) * width * 0.5;
    shape([a, [a[0] + dx * 0.35 + nx, a[1] + dy * 0.35 + ny], b, [a[0] + dx * 0.35 - nx, a[1] + dy * 0.35 - ny]], way, tone);
  };
  for (const c of range.combs) shape(c.p, c.way, c.tone);
  for (const s of range.scree) cut(s.a, s.b, s.k, EAST, OCHRE);
  for (const p of range.peaks) mountain(p, shape, cut, ctx, ink);
}

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const FLAT: Way = [0, 0];
const WEST: Way = [-0.9, 0.12];
const FRONT: Way = [-0.12, 0.95];
const EAST: Way = [0.92, 0.2];
const NORTH: Way = [0, -1];

function mountain(
  p: Peak,
  shape: (p: readonly P[], way: Way, tone: number) => void,
  cut: (a: P, b: P, width: number, way: Way, tone: number) => void,
  ctx: CanvasRenderingContext2D, ink: (way: Way, tone: number) => string,
): void {
  const r = rng(p.seed);
  const { x, y, h, w } = p;
  // Small peaks are two or three bold planes; only the great ones have room for the knife.
  const plain = p.bold || h < 46;
  const j = (v: number): number => (r() - 0.5) * 2 * v;
  const top: P = [x + p.lean * h * 0.4, y - h];
  const at = (u: number, v: number): P => [x + u * w, y - v * h];
  // Outline: a long western shoulder, a steeper eastern drop.
  const west: P[] = [top, at(-0.2 + p.lean * 0.3 + j(0.04), 0.74 + j(0.04)), at(-0.33 + j(0.04), 0.66 + j(0.03)), at(-0.6 + j(0.05), 0.33 + j(0.05)), at(-0.76 + j(0.03), 0.24), at(-1, 0)];
  const east: P[] = [top, at(0.17 + p.lean * 0.3 + j(0.04), 0.78 + j(0.04)), at(0.27 + j(0.03), 0.6 + j(0.04)), at(0.55 + j(0.05), 0.36 + j(0.05)), at(0.66 + j(0.03), 0.22), at(1, 0)];
  // Two broken ridgelines come down from the summit and leave the front plane between them.
  const f0 = at(-0.32 + j(0.08), -0.12);
  const f1 = at(0.36 + j(0.08), -0.13);
  const foot0 = at(-0.68, -0.07);
  const foot1 = at(0.72, -0.06);
  const crag: P[] = [top, at(0.05 + p.lean * 0.25 + j(0.03), 0.8), at(-0.05 + j(0.03), 0.66), at(0.06 + j(0.04), 0.5)];
  const fork = crag[3]!;
  const inner: P[] = [fork, at(-0.1 + j(0.04), 0.36), at(-0.07 + j(0.04), 0.24), at(-0.26 + j(0.04), 0.1), f0];
  const outer: P[] = [fork, at(0.17 + j(0.04), 0.33), at(0.13 + j(0.04), 0.22), at(0.3 + j(0.04), 0.08), f1];

  // Gullies: the foot of each plane is bitten into, never ruled off.
  const foot = (from: P, to: P): P[] => {
    const out: P[] = [from];
    const count = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (p.bold ? 11 + h * 0.08 : 7 + h * 0.05)));
    for (let i = 0; i < count; i++) {
      out.push(mix(from, to, (i + 0.5 + j(0.2)) / count).map((q, k) => (k === 1 ? q - h * (0.06 + 0.13 * r()) : q)) as unknown as P);
      if (i < count - 1) out.push(mix(from, to, (i + 1) / count).map((q, k) => (k === 1 ? q + h * 0.035 * r() : q)) as unknown as P);
    }
    return [...out, to];
  };
  const footWest = foot(west[5]!, f0);
  const footFront = foot(f0, f1);
  const whole = [...west, foot0, f0, f1, foot1, ...east.slice(1).reverse()];
  // A channel of solid black keeps each mountain off the one behind it.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink(FLAT, BLACK);
  ctx.lineWidth = Math.min(7, 3 + h * 0.035);
  ctx.beginPath();
  for (const q of whole) ctx.lineTo(q[0], q[1]);
  ctx.closePath();
  ctx.stroke();
  shape(whole, EAST, BLACK);
  shape([...west, ...footWest.slice(1), ...inner.slice(0, -1).reverse(), ...crag.slice(1, -1).reverse()], WEST, PAPER);
  shape([...inner, ...footFront.slice(1), ...outer.slice(1, -1).reverse()], FRONT, OCHRE);

  // The knife follows the fall of the ground on every plane.
  const n = plain ? 1 : Math.round(h / 15);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.35 + r() * 0.4) / n;
    const crest = east[Math.min(4, 1 + Math.floor(t * 4))]!;
    const a = mix(crest, fork, 0.12 + r() * 0.2);
    cut(a, [a[0] + w * (0.05 + 0.1 * r()), a[1] + h * (0.16 + 0.2 * r()) * (1 - t * 0.5)], 1.6 + h * 0.022, EAST, OCHRE);
  }
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n;
    const a = mix(mix(crag[1]!, crag[2]!, r()), mix(inner[1]!, inner[3]!, r()), t);
    cut([a[0] - 1, a[1]], [a[0] - w * (0.1 + 0.16 * r()), a[1] + h * (0.1 + 0.13 * r())], 1.8 + h * 0.03, WEST, BLACK);
  }
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const a = mix(mix(inner[1]!, f0, t), mix(outer[1]!, f1, t), 0.25 + 0.6 * r());
    cut([a[0], a[1] + 2], [a[0] + j(3), a[1] - h * (0.1 + 0.12 * r())], 1.5 + h * 0.022, FRONT, BLACK);
  }
  // Seen only when a lamp stands behind the range: the skyline catches it.
  ctx.strokeStyle = ink(NORTH, BLACK);
  ctx.lineWidth = 1.6 + h * 0.012;
  ctx.beginPath();
  for (const q of [...west.slice(0, 5).reverse(), ...east.slice(1, 5)]) ctx.lineTo(q[0], q[1]);
  ctx.stroke();
}
