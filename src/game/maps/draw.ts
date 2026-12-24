// Shorthand for writing charts as data.
import type { Convoy, NightDef, ShipKind, Vec2, Weather } from '../types';

/** x0, y0, x1, y1, ... */
export function pts(...xy: readonly number[]): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < xy.length; i += 2) out.push({ x: xy[i]!, y: xy[i + 1]! });
  return out;
}

export const sail = (lane: number, kind: ShipKind, count: number): Convoy => ({ lane, kind, count });

/** `toward` is the compass bearing the water moves to: 0 north, 90 east. */
export const night = (toward: number, currentSpeed: number, weather: Weather, ...ships: Convoy[]): NightDef => ({
  ships, currentDir: ((toward - 90) * Math.PI) / 180, currentSpeed, weather,
});
