import type { Edge, Polygon, Vec2 } from './types';
import { TAU } from './tuning';
import { hash, rng } from './rng';

/** a-b wrapped to [-pi, pi]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}

export function inPolygon(x: number, y: number, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function inAny(x: number, y: number, polys: readonly Polygon[]): boolean {
  for (const p of polys) if (inPolygon(x, y, p)) return true;
  return false;
}

export function segmentDistance(x: number, y: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
  const ex = x - a.x - t * dx;
  const ey = y - a.y - t * dy;
  return Math.sqrt(ex * ex + ey * ey);
}

/** Distance to the polygon's outline; negative inside. */
export function signedDistance(x: number, y: number, poly: Polygon): number {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    d = Math.min(d, segmentDistance(x, y, poly[j]!, poly[i]!));
  }
  return inPolygon(x, y, poly) ? -d : d;
}

const RUN = 8;

/**
 * signedDistance to one polygon at every point of a grid, kept where it is below
 * what `out` already holds. Neighbouring points cannot differ by more than their
 * spacing, so most of the outline can be ruled out a run of edges at a time.
 */
export function stampDistance(out: Float32Array, cols: number, step: number, poly: Polygon): void {
  const edges = edgesOf([poly]);
  const runs = Array.from({ length: Math.ceil(edges.length / RUN) }, (_, i) => {
    const part = edges.slice(i * RUN, (i + 1) * RUN);
    const xs = part.flatMap((e) => [e.ax, e.bx]);
    const ys = part.flatMap((e) => [e.ay, e.by]);
    return {
      x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
      edges: part.map((e) => ({ a: { x: e.ax, y: e.ay }, b: { x: e.bx, y: e.by } })),
    };
  });
  for (let k = 0, y = 0; k < out.length; y += step) {
    const crossings = edges
      .filter((e) => e.ay > y !== e.by > y)
      .map((e) => ((e.ax - e.bx) * (y - e.by)) / (e.ay - e.by) + e.bx);
    let near = Infinity;
    for (let i = 0; i < cols; i++, k++) {
      const x = i * step;
      near += step + 1e-6;
      for (const r of runs) {
        const dx = Math.max(r.x0 - x, 0, x - r.x1);
        const dy = Math.max(r.y0 - y, 0, y - r.y1);
        if (dx * dx + dy * dy > near * near) continue;
        for (const e of r.edges) near = Math.min(near, segmentDistance(x, y, e.a, e.b));
      }
      let inside = false;
      for (const c of crossings) if (x < c) inside = !inside;
      out[k] = Math.min(out[k]!, inside ? -near : near);
    }
  }
}

export function edgesOf(polys: readonly Polygon[]): Edge[] {
  const out: Edge[] = [];
  for (const p of polys) {
    if (p.length < 3) continue;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      out.push({ ax: p[j]!.x, ay: p[j]!.y, bx: p[i]!.x, by: p[i]!.y });
    }
  }
  return out;
}

/** True when nothing in `edges` crosses the segment a->b. */
export function lineOfSight(ax: number, ay: number, bx: number, by: number, edges: readonly Edge[]): boolean {
  const rx = bx - ax;
  const ry = by - ay;
  for (const e of edges) {
    const d1 = rx * (e.ay - ay) - ry * (e.ax - ax);
    const d2 = rx * (e.by - ay) - ry * (e.bx - ax);
    if (d1 > 0 === d2 > 0) continue;
    const ex = e.bx - e.ax;
    const ey = e.by - e.ay;
    const d3 = ex * (ay - e.ay) - ey * (ax - e.ax);
    const d4 = ex * (by - e.ay) - ey * (bx - e.ax);
    if (d3 > 0 !== d4 > 0) return false;
  }
  return true;
}

function chaikinOpen(pts: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [pts[0]!];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
    out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

export function smoothPath(pts: readonly Vec2[], passes = 3): Vec2[] {
  let p: readonly Vec2[] = pts;
  for (let i = 0; i < passes; i++) p = chaikinOpen(p);
  return [...p];
}

/**
 * Turn a coarse hand-drawn outline into a natural coast: round the corners, then
 * roughen by midpoint displacement. Deterministic, and applied at load so that
 * collision, shadow and drawing all share the same shape. Vertices on or beyond
 * the world edge are left alone so land runs cleanly off the chart.
 */
export function naturalise(poly: Polygon, roughness: number, w: number, h: number): Vec2[] {
  const n = poly.length;
  const offChart = (p: Vec2): boolean => p.x <= 0 || p.y <= 0 || p.x >= w || p.y >= h;
  let pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const prev = poly[(i + n - 1) % n]!;
    const next = poly[(i + 1) % n]!;
    if (offChart(a)) {
      pts.push(a);
      continue;
    }
    for (const t of [0.24, 0.08]) pts.push({ x: a.x + (prev.x - a.x) * t, y: a.y + (prev.y - a.y) * t });
    for (const t of [0.08, 0.24]) pts.push({ x: a.x + (next.x - a.x) * t, y: a.y + (next.y - a.y) * t });
  }
  const first = poly[0]!;
  const r = rng(hash(`${first.x},${first.y},${n}`));
  for (let pass = 0; pass < 4; pass++) {
    const out: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      out.push(a);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const k = (r() - 0.5) * roughness * Math.min(len, 90);
      if (len > 14 && !(offChart(a) && offChart(b))) {
        out.push({ x: (a.x + b.x) / 2 - ((b.y - a.y) / len) * k, y: (a.y + b.y) / 2 + ((b.x - a.x) / len) * k });
      }
    }
    pts = out;
  }
  return pts;
}
