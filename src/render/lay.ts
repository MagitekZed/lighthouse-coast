// The lie of the coast: where things stand in relation to water and lanes.
import type { World } from '../game/world';
import { WORLD_H, WORLD_W } from '../game/tuning';
import type { Vec2 } from '../game/types';
import { gradient, sample, type Field } from './field';
import { clearOfNames, type Name } from './names';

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

export function laneDistance(w: World, x: number, y: number): number {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
}

/** The openest water for a compass `r` across the middle, or none if the coast is too crowded for one. */
export function roseSpot(w: World, f: Field, names: readonly Name[], r: number, gap: number, clear: (x: number, y: number) => boolean = () => true): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      if (room < r + gap || !clear(x, y) || !clearOfNames(names, x, y, r + 6)) continue;
      const s = Math.min(room, 150) - Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) * 0.02;
      if (s > score) {
        score = s;
        best = { x, y };
      }
    }
  }
  return best;
}
