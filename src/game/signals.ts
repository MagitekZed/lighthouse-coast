// What a ship can steer by at one moment: the light that falls on it and the bells it can hear.
// The night, the forecast and the bots looking ahead all ask here, and what a ship makes of the
// answer is `nextFix` in ships.ts, so none of them can disagree with the others.
import type { Building, Edge, Emitter, Ship, Vec2 } from './types';
import { BUOY_RADIUS } from './tuning';
import { litBy, packBeams, updateMirrors, type Beams } from './light';
import type { World } from './world';

const EARSHOT = BUOY_RADIUS ** 2;

export interface Signals {
  readonly beams: Beams;
  readonly buoys: readonly Vec2[];
}

export const buoysOf = (buildings: readonly Building[]): Vec2[] =>
  buildings.filter((b) => b.kind === 'buoy').map((b) => ({ x: b.x, y: b.y }));

/**
 * Every signal on the coast, once the lamps point where they should. `near` may leave out the
 * ridges that could never come between an emitter and a ship within its reach.
 */
export function signalsNow(
  w: World, emitters: readonly Emitter[], buoys: readonly Vec2[], dt: number,
  near: (e: Emitter) => readonly Edge[] = () => w.occluders,
): Signals {
  updateMirrors(emitters, w.occluders, dt);
  return { beams: packBeams(emitters, near), buoys };
}

/** Tell a ship what reaches it now. `by` collects the places in the list of the emitters that light it. */
export function tell(now: Signals, ship: Ship, by?: number[]): void {
  ship.lit = litBy(now.beams, ship.x, ship.y, by);
  ship.heard = now.buoys.some((b) => (b.x - ship.x) ** 2 + (b.y - ship.y) ** 2 <= EARSHOT);
}
