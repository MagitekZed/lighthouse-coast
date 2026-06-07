// Sweep system: advance every lighthouse's bearing at the shared sweepSpeed.
// All lighthouses sweep at the IDENTICAL speed (locked design rule); the stable
// offset between any two comes only from their differing initial bearings.

import type { Lighthouse } from '../types';

const TAU = Math.PI * 2;

/** Advance one lighthouse's bearing by sweepSpeed * dt, wrapping at 2π. */
export function stepLighthouse(lh: Lighthouse, dt: number): void {
  lh.prevBearing = lh.bearing;
  let next = lh.bearing + lh.lamp.sweepSpeed * dt;
  next %= TAU;
  if (next < 0) next += TAU;
  lh.bearing = next;
}

/** Advance every lighthouse one fixed step. */
export function stepSweep(lighthouses: readonly Lighthouse[], dt: number): void {
  for (const lh of lighthouses) stepLighthouse(lh, dt);
}
