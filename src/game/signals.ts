// What a ship can steer by at one moment: the light that falls on it and the bells it can hear.
// The night, the forecast and the bots looking ahead all ask here, and what a ship makes of the
// answer is `nextFix` in ships.ts, so none of them can disagree with the others.
import type { Bell, Building, Edge, Emitter, Ship, Vec2 } from './types';
import { BUOY_RADIUS, GIFT, PERIOD } from './tuning';
import { isFaint, isLive, litBy, packBeams, updateMirrors, type Beams } from './light';
import { RULES, type Rules } from './rules';
import { takeBearings } from './ships';
import { hushed, inFlat, type Flat } from './flat';
import type { World } from './world';

export interface Signals {
  readonly beams: Beams;
  /** The afterglow of mirrors, when there is any. */
  readonly faint: Beams | null;
  readonly bells: readonly Bell[];
  readonly dt: number;
  /** Flat water, if there is any and wherever it lies now. */
  readonly flat: Flat | null;
  /** Where cross bearings count: by place in the list of emitters, the id of each lamp and 0 for a mirror. */
  readonly lamps: readonly number[] | null;
  /** The harbour, and how far its horn carries, in the one step of a turn at which it sounds. */
  readonly horn: (Vec2 & { readonly far: number }) | null;
}

export const bellsOf = (buildings: readonly Building[]): Bell[] =>
  buildings.filter((b) => b.kind === 'buoy').map((b) => ({ x: b.x, y: b.y, awake: 0 }));

/** How far off a bell is heard now. */
export const earshotOf = (bell: Pick<Bell, 'awake'>): number => (bell.awake > 0 ? BUOY_RADIUS * GIFT.wokenReach : BUOY_RADIUS);

/** Does the harbour's horn sound in this step? Once every turn, as the lamps come round to where they faced at nightfall. */
export function hornSounds(t: number, dt: number): boolean {
  // Half a step either side, for `t` is a long sum and seldom exact.
  const off = t - PERIOD * Math.round(t / PERIOD);
  return off >= -dt / 2 && off < dt / 2;
}

/**
 * Every signal on the coast, once the lamps point where they should. `near` may leave out the
 * ridges that could never come between an emitter and a ship within its reach. `t` is the time of night.
 */
export function signalsNow(
  w: World, emitters: readonly Emitter[], bells: readonly Bell[], dt: number, rules: Rules = RULES,
  near: (e: Emitter) => readonly Edge[] = () => w.occluders, t = NaN, flat: Flat | null = null,
): Signals {
  updateMirrors(emitters, w.occluders, dt, rules);
  const beams = packBeams(emitters, near, isLive);
  if (rules.wakes > 0) for (const b of bells) b.awake = litBy(beams, b.x, b.y) ? rules.wakes : Math.max(0, b.awake - dt);
  return {
    beams, dt, flat,
    faint: emitters.some(isFaint) ? packBeams(emitters, near, isFaint) : null,
    // The forecast keeps a whole turn of these side by side.
    bells: rules.wakes > 0 ? bells.map((b) => ({ ...b })) : bells,
    lamps: rules.crossFix > 1 ? emitters.map((e) => (e.kind === 'lamp' ? e.id : 0)) : null,
    horn: rules.horn > 0 && hornSounds(t, dt) ? { ...w.harbour, far: rules.horn } : null,
  };
}

/** Tell a ship what reaches it now. `by` collects the places in the list of the emitters that light it. */
export function tell(now: Signals, ship: Ship, by?: number[]): void {
  // Neither light nor bell nor horn reaches a ship on flat water.
  ship.flat = inFlat(now.flat, ship);
  if (ship.flat) {
    ship.lit = ship.faint = ship.heard = ship.called = false;
    if (now.lamps) takeBearings(ship, [], now.dt);
    return;
  }
  const { lamps } = now;
  const lit = lamps ? by ?? [] : by;
  const live = litBy(now.beams, ship.x, ship.y, lit);
  if (lamps) takeBearings(ship, lit!.map((i) => lamps[i]!).filter((id) => id > 0), now.dt);
  ship.lit = (now.faint !== null && litBy(now.faint, ship.x, ship.y, by)) || live;
  ship.faint = ship.lit && !live;
  ship.heard = now.bells.some((b) => !hushed(now.flat, b) && (b.x - ship.x) ** 2 + (b.y - ship.y) ** 2 <= earshotOf(b) ** 2);
  ship.called = now.horn !== null && Math.hypot(now.horn.x - ship.x, now.horn.y - ship.y) <= now.horn.far;
}
