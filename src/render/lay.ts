// The lie of the coast: where things stand in relation to water and lanes.
import type { World } from '../game/world';
import { TAU, WORLD_H, WORLD_W } from '../game/tuning';
import type { Vec2 } from '../game/types';
import { gradient, sample, type Field } from './field';
import { clearOfNames, type Name } from './names';
import { arcPoints } from './Pen';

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

/** Points along the jetty that starts from here, for other marks to keep off. */
export function alongJetty(f: Field, { x, y }: Vec2): Vec2[] {
  const { angle, reach } = seaward(f, x, y);
  return [0, 0.5, 1].map((t) => ({ x: x + Math.cos(angle) * (reach + 18) * t, y: y + Math.sin(angle) * (reach + 18) * t }));
}

/** The parts of a circle that lie on the chart, each from one angle to another. */
export function onSheet(x: number, y: number, r: number): (readonly [number, number])[] {
  const steps = 180;
  const on = (k: number): boolean => {
    const px = x + Math.cos((k / steps) * TAU) * r;
    const py = y + Math.sin((k / steps) * TAU) * r;
    return px >= 0 && px <= WORLD_W && py >= 0 && py <= WORLD_H;
  };
  // Begin where it is off the chart, so that no part is cut in two.
  const start = Array.from({ length: steps }, (_, k) => k).find((k) => !on(k));
  if (start === undefined) return [[0, TAU]];
  const out: [number, number][] = [];
  for (let k = start; k <= start + steps; k++) {
    if (!on(k)) continue;
    const at = (k / steps) * TAU;
    if (on(k - 1)) out.at(-1)![1] = at;
    else out.push([at, at]);
  }
  return out.filter(([a, b]) => b > a);
}
/** The same parts, as lines to draw. */
export const ringOnSheet = (x: number, y: number, r: number): number[][] => onSheet(x, y, r).map(([a, b]) => arcPoints(x, y, r, a, b));

/** The harbour's horn at one moment. */
export interface Call {
  /** How far out it has got, as a share of its earshot; null before it sounds and once it is there. */
  readonly out: number | null;
  /** How strongly the edge of its earshot rings with it, 0 to 1. */
  readonly loud: number;
}
/** Seconds for the call to reach the edge, and for the edge to go on ringing. */
const CALL = { out: 1.1, rings: 1.9 };
/** `since` it last sounded, in seconds. Where nothing moves the edge rings at once. */
export function callAt(since: number, moving: boolean): Call {
  if (moving && since < CALL.out) return { out: 1 - (1 - since / CALL.out) ** 2, loud: 0 };
  return { out: null, loud: Math.max(0, 1 - (moving ? since - CALL.out : since) / CALL.rings) };
}

export function laneDistance(w: World, x: number, y: number): number {
  let d = Infinity;
  for (const l of w.lanes) {
    for (let i = 0; i < l.points.length; i += 5) d = Math.min(d, Math.hypot(l.points[i]!.x - x, l.points[i]!.y - y));
  }
  return d;
}

/** The openest water for a compass `r` across the middle, off the sandbanks, or none if the coast is too crowded for one. */
export function roseSpot(w: World, f: Field, names: readonly Name[], r: number, gap: number, clear: (x: number, y: number) => boolean = () => true): Vec2 | null {
  let best: Vec2 | null = null;
  let score = 0;
  for (let y = 110; y <= WORLD_H - 110; y += 20) {
    for (let x = 110; x <= WORLD_W - 110; x += 20) {
      const room = Math.min(sample(f.land, x, y), sample(f.reef, x, y), laneDistance(w, x, y));
      // Its rim may touch one, but no more.
      if ((w.map.banks ?? []).some((b) => Math.hypot(b.x - x, b.y - y) < b.r + r * 0.8)) continue;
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
