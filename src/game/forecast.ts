// The chart's verdict: run the real ship rule against the clockwork alone, over a
// spread of arrival moments, and record where ships lose their course or ground.
// It is a forecast, not an oracle: real arrivals fall between the sampled moments.
import type { Building, NightDef, ShipKind, Vec2 } from './types';
import { PERIOD, SHIP } from './tuning';
import { segmentDistance } from './geometry';
import { clockBearing, makeEmitters } from './light';
import { RULES, type Rules } from './rules';
import { makeShip, sail } from './ships';
import { seaOf } from './night';
import { bellsOf, signalsNow, tell, type Signals } from './signals';
import type { World } from './world';

export const BUCKET = 20;
const RUNS = 16;
const FORECAST_DT = 1 / 20;

export interface Bucket {
  /** Share of ships that know their course here, 0..1. */
  readonly known: number;
  /** Share of ships that ground here, 0..1. */
  readonly ground: number;
}
export interface Mark extends Vec2 {
  /** Share of the lane's ships that ground at this spot, 0..1. */
  readonly share: number;
  readonly kind: ShipKind;
}
export interface LaneForecast {
  readonly lane: number;
  /** One per BUCKET units of lane. */
  readonly buckets: readonly Bucket[];
  readonly marks: readonly Mark[];
  /** Drifted path of the worst ship, for drawing. */
  readonly track: readonly Vec2[];
}
export interface Forecast {
  readonly lanes: readonly LaneForecast[];
  /** Expected groundings tonight if the keeper never lifts a hand. */
  readonly trouble: number;
  readonly ships: number;
  /** The chart is blind: nothing above says anything about tonight. */
  readonly blind?: true;
}

/** All a blind chart has to say. */
export const unseen = (def: NightDef): Forecast =>
  ({ lanes: [], trouble: 0, ships: def.ships.reduce((n, c) => n + c.count, 0), blind: true });

export function forecastNight(
  w: World, buildings: readonly Building[], def: NightDef, rules: Rules = RULES, runs = RUNS,
): Forecast {
  const sea = seaOf(def, rules);
  const bells = bellsOf(buildings);
  const lanes: LaneForecast[] = [];
  let trouble = 0;
  let total = 0;

  // One turn of the clockwork, precomputed: every run and lane shares it.
  const steps = Math.round(PERIOD / FORECAST_DT);
  const emitters = makeEmitters(buildings, def, rules);
  const facing = emitters.map((e) => e.bearing);
  // A ridge beyond an emitter's range can never come between it and a ship it reaches.
  const near = new Map(emitters.map((e) => [e.id, w.occluders.filter((o) =>
    segmentDistance(e.x, e.y, { x: o.ax, y: o.ay }, { x: o.bx, y: o.by }) <= e.range)]));
  const moment = (k: number): Signals => {
    emitters.forEach((e, i) => { if (e.kind === 'lamp') e.bearing = clockBearing(facing[i]!, k * FORECAST_DT, e.spin); });
    return signalsNow(w, emitters, bells, FORECAST_DT, rules, (e) => near.get(e.id)!, k * FORECAST_DT);
  };
  // What glows or rings on after the light has gone has to be found glowing: a turn goes by first.
  if (rules.afterglow > 0 || rules.wakes > 0) for (let k = -steps; k < 0; k++) moment(k);
  const clock = Array.from({ length: steps }, (_, k) => moment(k));

  for (let li = 0; li < w.lanes.length; li++) {
    const convoys = def.ships.filter((c) => c.lane === li && c.count > 0);
    if (convoys.length === 0) continue;
    const n = Math.ceil(w.lanes[li]!.length / BUCKET);
    const seen = new Float32Array(n);
    const known = new Float32Array(n);
    const ground = new Float32Array(n);
    const marks: { x: number; y: number; w: number; kind: ShipKind }[] = [];
    let worst: Vec2[] = [];
    let worstOff = 12;
    const count = convoys.reduce((a, c) => a + c.count, 0);
    total += count;

    for (const c of convoys) {
      const weight = c.count / count / runs;
      for (let r = 0; r < runs; r++) {
        const ship = makeShip(w, 0, c.kind, li);
        const offset = Math.round((r / runs) * steps);
        const track: Vec2[] = [];
        let maxOff = 0;
        let grounded = false;
        const limit = (w.lanes[li]!.length / SHIP[c.kind].speed) * 3 * (1 / FORECAST_DT);
        for (let k = 0; k < limit && ship.state === 'sailing'; k++) {
          const from = ship.s;
          tell(clock[(offset + k) % steps]!, ship);
          sail(w, sea, ship, FORECAST_DT);
          const b = Math.min(n - 1, Math.floor(ship.s / BUCKET));
          // Weighed by distance, not time: a slow lost ship is still one ship.
          const made = (ship.s - from) * weight;
          seen[b]! += made;
          if (ship.fix > 0) known[b]! += made;
          if (k % 5 === 0) track.push({ x: ship.x, y: ship.y });
          maxOff = Math.max(maxOff, Math.sqrt(ship.offX * ship.offX + ship.offY * ship.offY));
          if ((ship.state as string) === 'aground') {
            ground[b]! += weight;
            if (!grounded) trouble += c.count / runs;
            grounded = true;
            const near = marks.find((m) => Math.hypot(m.x / m.w - ship.x, m.y / m.w - ship.y) < 46);
            if (near) {
              near.x += ship.x * weight;
              near.y += ship.y * weight;
              near.w += weight;
            } else {
              marks.push({ x: ship.x * weight, y: ship.y * weight, w: weight, kind: c.kind });
            }
            // Carry on as if refloated, so later dangers on the lane still show.
            ship.state = 'sailing';
            ship.returning = true;
            ship.fix = sea.fixTime * SHIP[c.kind].keeps;
          }
        }
        if (maxOff + (grounded ? 1000 : 0) > worstOff) {
          worstOff = maxOff + (grounded ? 1000 : 0);
          worst = track;
        }
      }
    }
    lanes.push({
      lane: li,
      buckets: Array.from({ length: n }, (_, b) => ({
        known: seen[b]! > 0 ? known[b]! / seen[b]! : 1,
        ground: ground[b]!,
      })),
      marks: marks.map((m) => ({ x: m.x / m.w, y: m.y / m.w, share: m.w, kind: m.kind })),
      track: worst,
    });
  }
  return { lanes, trouble, ships: total };
}
