// The chart's raw material: signed distances to land, ridge, reef and meadow,
// baked once per coast, with the reefs stamped again whenever the sea adds one. Lines, tints and shading are all derived from it.
import { segmentDistance } from '../game/geometry';
import { CELL, SHELF, WORLD_H, WORLD_W } from '../game/tuning';
import { rng } from '../game/rng';
import type { Polygon, Reef } from '../game/types';
import { shoalness, type World } from '../game/world';

const STEP = 2;
export const FIELD_W = WORLD_W / STEP;
export const FIELD_H = WORLD_H / STEP;
const FAR = 400;

export interface Field {
  readonly land: Float32Array;
  readonly ridge: Float32Array;
  readonly reef: Float32Array;
  readonly meadow: Float32Array;
  /** To the edge of the shallows, by the same measure as the rule; only the sea has any. */
  readonly shoal: Float32Array;
}

const off = (x: number, y: number): boolean => x <= 0 || y <= 0 || x >= WORLD_W || y >= WORLD_H;

/** Exact near the outline, and closest-edge propagation (two sweeps) everywhere else. */
function polygonField(polys: readonly Polygon[]): Float32Array {
  const edges: number[] = [];
  for (const p of polys) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[j]!;
      const b = p[i]!;
      // Where land runs off the chart there is no coast to draw.
      if (!(off(a.x, a.y) && off(b.x, b.y))) edges.push(a.x, a.y, b.x, b.y);
    }
  }
  const out = new Float32Array(FIELD_W * FIELD_H).fill(FAR);
  const near = new Int32Array(FIELD_W * FIELD_H).fill(-1);
  const test = (k: number, x: number, y: number, e: number): void => {
    const ax = edges[e]!;
    const ay = edges[e + 1]!;
    const dx = edges[e + 2]! - ax;
    const dy = edges[e + 3]! - ay;
    const l = dx * dx + dy * dy;
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < out[k]!) {
      out[k] = d;
      near[k] = e;
    }
  };
  for (let e = 0; e < edges.length; e += 4) {
    const x0 = Math.max(0, Math.floor(Math.min(edges[e]!, edges[e + 2]!) / STEP) - 2);
    const x1 = Math.min(FIELD_W - 1, Math.ceil(Math.max(edges[e]!, edges[e + 2]!) / STEP) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(edges[e + 1]!, edges[e + 3]!) / STEP) - 2);
    const y1 = Math.min(FIELD_H - 1, Math.ceil(Math.max(edges[e + 1]!, edges[e + 3]!) / STEP) + 1);
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) test(j * FIELD_W + i, (i + 0.5) * STEP, (j + 0.5) * STEP, e);
    }
  }
  for (const dir of [1, -1]) {
    for (let n = 0; n < FIELD_H; n++) {
      const j = dir > 0 ? n : FIELD_H - 1 - n;
      for (const flow of [1, -1]) {
        for (let m = 0; m < FIELD_W; m++) {
          const i = flow > 0 ? m : FIELD_W - 1 - m;
          const k = j * FIELD_W + i;
          for (let s = -1; s <= 1; s++) {
            const pj = j - dir;
            const pi = i + s;
            if (pj < 0 || pj >= FIELD_H || pi < 0 || pi >= FIELD_W) continue;
            const e = near[pj * FIELD_W + pi]!;
            if (e >= 0 && e !== near[k]) test(k, (i + 0.5) * STEP, (j + 0.5) * STEP, e);
          }
          const pi = i - flow;
          if (pi < 0 || pi >= FIELD_W) continue;
          const e = near[j * FIELD_W + pi]!;
          if (e >= 0 && e !== near[k]) test(k, (i + 0.5) * STEP, (j + 0.5) * STEP, e);
        }
      }
    }
  }
  // Sign by scanline.
  const inside = new Uint8Array(FIELD_W * FIELD_H);
  const xs: number[] = [];
  for (const p of polys) {
    for (let j = 0; j < FIELD_H; j++) {
      const y = (j + 0.5) * STEP;
      xs.length = 0;
      for (let i = 0, q = p.length - 1; i < p.length; q = i++) {
        const a = p[i]!;
        const b = p[q]!;
        if (a.y > y !== b.y > y) xs.push(((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x);
      }
      xs.sort((a, b) => a - b);
      for (let c = 0; c + 1 < xs.length; c += 2) {
        const from = Math.max(0, Math.ceil(xs[c]! / STEP - 0.5));
        const to = Math.min(FIELD_W - 1, Math.floor(xs[c + 1]! / STEP - 0.5));
        for (let i = from; i <= to; i++) inside[j * FIELD_W + i] = 1;
      }
    }
  }
  for (let k = 0; k < out.length; k++) if (inside[k]) out[k] = -out[k]!;
  return out;
}

function reefField(reefs: readonly Reef[]): Float32Array {
  const out = new Float32Array(FIELD_W * FIELD_H).fill(FAR);
  for (const r of reefs) {
    // Beyond FAR a reef changes nothing.
    const far = r.r + FAR;
    const x0 = Math.max(0, Math.floor((r.x - far) / STEP));
    const x1 = Math.min(FIELD_W - 1, Math.ceil((r.x + far) / STEP));
    const y0 = Math.max(0, Math.floor((r.y - far) / STEP));
    const y1 = Math.min(FIELD_H - 1, Math.ceil((r.y + far) / STEP));
    for (let j = y0; j <= y1; j++) {
      const dy = (j + 0.5) * STEP - r.y;
      for (let i = x0, k = j * FIELD_W + x0; i <= x1; i++, k++) {
        const dx = (i + 0.5) * STEP - r.x;
        const d = Math.sqrt(dx * dx + dy * dy) - r.r;
        if (d < out[k]!) out[k] = d;
      }
    }
  }
  return out;
}

/** How far off the shore is for the rule, which also counts what of an outline has left the chart but lies close to it. */
function shoreField({ land: polys, map: { shelf = SHELF } }: World, land: Float32Array): Float32Array {
  const out = land.slice();
  for (const p of polys) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[j]!;
      const b = p[i]!;
      if (!(off(a.x, a.y) && off(b.x, b.y))) continue;
      const cell = (v: number, n: number): number => Math.max(0, Math.min(n, Math.round(v / STEP)));
      const x1 = cell(Math.max(a.x, b.x) + shelf + CELL, FIELD_W);
      const y1 = cell(Math.max(a.y, b.y) + shelf + CELL, FIELD_H);
      for (let row = cell(Math.min(a.y, b.y) - shelf - CELL, FIELD_H); row < y1; row++) {
        for (let col = cell(Math.min(a.x, b.x) - shelf - CELL, FIELD_W); col < x1; col++) {
          const k = row * FIELD_W + col;
          if (land[k]! > 0) out[k] = Math.min(out[k]!, segmentDistance((col + 0.5) * STEP, (row + 0.5) * STEP, a, b));
        }
      }
    }
  }
  return out;
}

/** The slow part, and the part no night can change. */
const coasts = new Map<string, Omit<Field, 'reef'>>();

export function bakeField(w: World): Field {
  let coast = coasts.get(w.map.id);
  if (!coast) {
    // Some megabytes each, and a run may turn a coast over in many ways: only the last few are worth keeping.
    if (coasts.size > 7) coasts.delete(coasts.keys().next().value!);
    const land = polygonField(w.land);
    const shoal = shoreField(w, land).map((d, k) => Math.max(-FAR, Math.min(FAR, shoalness(w.map, d, (k % FIELD_W + 0.5) * STEP, (Math.floor(k / FIELD_W) + 0.5) * STEP))));
    coast = { land, ridge: polygonField(w.ridges), meadow: polygonField(w.meadows), shoal };
    coasts.set(w.map.id, coast);
  }
  return { ...coast, reef: reefField(w.reefs) };
}

export function sample(f: Float32Array, x: number, y: number): number {
  const fx = Math.max(0, Math.min(FIELD_W - 1.001, x / STEP - 0.5));
  const fy = Math.max(0, Math.min(FIELD_H - 1.001, y / STEP - 0.5));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const k = j * FIELD_W + i;
  return (f[k]! * (1 - u) + f[k + 1]! * u) * (1 - v) + (f[k + FIELD_W]! * (1 - u) + f[k + FIELD_W + 1]! * u) * v;
}

/** Unit vector pointing away from the shape. */
export function gradient(f: Float32Array, x: number, y: number, h = 4): { x: number; y: number } {
  const gx = sample(f, x + h, y) - sample(f, x - h, y);
  const gy = sample(f, x, y + h) - sample(f, x, y - h);
  const l = Math.hypot(gx, gy) || 1;
  return { x: gx / l, y: gy / l };
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** Values here are within +-400, so no half-float overflow or denormal care is needed. */
function half(v: number): number {
  if (Math.abs(v) < 1e-3) return 0;
  f32[0] = v;
  const b = u32[0]!;
  return ((b >> 16) & 0x8000) | ((((b >> 23) & 0xff) - 112) << 10) | ((b >> 13) & 0x3ff);
}

/** There are four places to a point: meadow lies only on land and shallows only at sea, so those two share the last. */
export function packField(f: Field): Uint16Array {
  const out = new Uint16Array(FIELD_W * FIELD_H * 4);
  for (let k = 0, o = 0; k < f.land.length; k++) {
    out[o++] = half(f.land[k]!);
    out[o++] = half(f.ridge[k]!);
    out[o++] = half(f.reef[k]!);
    out[o++] = half(f.land[k]! < 0 ? f.meadow[k]! : f.shoal[k]!);
  }
  return out;
}

export const NOISE = 256;
/** Tiling noise: three smooth channels and one of plain grain. */
export function bakeNoise(): Uint8Array {
  const r = rng(1851);
  const out = new Uint8Array(NOISE * NOISE * 4);
  for (let c = 0; c < 3; c++) {
    const sum = new Float32Array(NOISE * NOISE);
    for (let oct = 0, cells = 8, amp = 1; oct < 4; oct++, cells *= 2, amp *= 0.5) {
      const lattice = Float32Array.from({ length: cells * cells }, () => r());
      const size = NOISE / cells;
      for (let j = 0; j < NOISE; j++) {
        for (let i = 0; i < NOISE; i++) {
          const x = Math.floor(i / size);
          const y = Math.floor(j / size);
          let u = i / size - x;
          let v = j / size - y;
          u = u * u * (3 - 2 * u);
          v = v * v * (3 - 2 * v);
          const x1 = (x + 1) % cells;
          const y1 = (y + 1) % cells;
          const a = lattice[y * cells + x]! * (1 - u) + lattice[y * cells + x1]! * u;
          const b = lattice[y1 * cells + x]! * (1 - u) + lattice[y1 * cells + x1]! * u;
          const k = j * NOISE + i;
          sum[k] = sum[k]! + (a * (1 - v) + b * v) * amp;
        }
      }
    }
    for (let k = 0; k < sum.length; k++) {
      out[k * 4 + c] = Math.max(0, Math.min(255, (sum[k]! / 1.875 - 0.5) * 1.5 * 255 + 127.5));
    }
  }
  for (let k = 0; k < NOISE * NOISE; k++) out[k * 4 + 3] = r() * 255;
  return out;
}
