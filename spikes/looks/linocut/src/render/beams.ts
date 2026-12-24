// What a lamp can see. Same occluders and same wedge as src/game/light.ts, so the
// drawn shadow is the rule's shadow.
import type { Edge } from '../game/types';
import { TAU } from '../game/tuning';

const EPS = 1e-4;

/**
 * Outline of the region visible from (x, y) within `half` of `bearing`, clipped to
 * `range`. Flat x,y pairs, in order of angle; the origin itself is not included.
 */
export function visibility(
  x: number, y: number, bearing: number, half: number, range: number, occluders: readonly Edge[],
): number[] {
  const full = half >= Math.PI;
  const near: Edge[] = [];
  const angles: number[] = [];
  const steps = Math.max(2, Math.ceil((half * 2) / 0.05));
  for (let i = 0; i <= steps; i++) angles.push(-half + (half * 2 * i) / steps);

  const cb = Math.cos(bearing);
  const sb = Math.sin(bearing);
  /** Angle from the beam's axis. */
  const rel = (px: number, py: number): number => {
    const dx = px - x;
    const dy = py - y;
    return Math.atan2(dy * cb - dx * sb, dx * cb + dy * sb);
  };
  for (const e of occluders) {
    const ex = e.bx - e.ax;
    const ey = e.by - e.ay;
    const t = Math.max(0, Math.min(1, ((x - e.ax) * ex + (y - e.ay) * ey) / (ex * ex + ey * ey)));
    if (Math.hypot(e.ax + t * ex - x, e.ay + t * ey - y) > range) continue;
    const a = rel(e.ax, e.ay);
    const b = rel(e.bx, e.by);
    // An edge spanning the wedge without either end inside it still counts.
    if (!full && Math.abs(a) > half && Math.abs(b) > half && a > 0 === b > 0) continue;
    near.push(e);
    for (const c of [a, b]) if (Math.abs(c) <= half) angles.push(c - EPS, c, c + EPS);
  }
  angles.sort((p, q) => p - q);

  const out: number[] = [];
  for (const a of angles) {
    if (a < -half || a > half) continue;
    const dx = Math.cos(bearing + a);
    const dy = Math.sin(bearing + a);
    let d = range;
    for (const e of near) {
      const ex = e.bx - e.ax;
      const ey = e.by - e.ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = e.ax - x;
      const wy = e.ay - y;
      const u = (wx * dy - wy * dx) / den;
      if (u < 0 || u > 1) continue;
      const t = (wx * ey - wy * ex) / den;
      if (t > 0 && t < d) d = t;
    }
    out.push(x + dx * d, y + dy * d);
  }
  return out;
}

/** How far a ray gets before a ridge stops it. */
export function rayLength(x: number, y: number, angle: number, range: number, occluders: readonly Edge[]): number {
  const p = visibility(x, y, angle, 1e-3, range, occluders);
  return Math.hypot(p[2]! - x, p[3]! - y);
}

export const beamAngles = (bearing: number, beams: number): number[] =>
  Array.from({ length: beams }, (_, k) => bearing + (k * TAU) / beams);
