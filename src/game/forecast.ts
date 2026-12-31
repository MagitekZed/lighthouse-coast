// The chart's verdict: run the real ship rule against the clockwork alone, over a
// spread of arrival moments, and record where ships lose their course or ground.
// It is a forecast, not an oracle: real arrivals fall between the sampled moments.
//
// Most nights are the same from end to end, and one turn of the clockwork tells all there is to know of
// them. A night whose rules change part-way (hours.ts) is sailed from end to end instead.
import type { Building, Emitter, MapDef, NightDef, ShipKind, Vec2 } from './types';
import { PERIOD, SHIP } from './tuning';
import { segmentDistance } from './geometry';
import { clockBearing, makeEmitters } from './light';
import { RULES, type Rules } from './rules';
import { makeShip, sail, type Sea } from './ships';
import { entries, hoursOf, setHour, type Hour } from './hours';
import { bellsOf, signalsNow, tell, type Signals } from './signals';
import { liesAt } from './flat';
import type { World } from './world';

export const BUCKET = 20;
const RUNS = 16;
/** The same where a night changes part-way, and arrivals have to be spread over all of it: so many for each ship, for one more or less of a large convoy matters less; and the fewest and the most for a convoy. */
const SPREAD = { each: 10, least: 14, most: 60 };
/** What strikes beyond flat water is often a sliver of the arrivals, and few moments would miss it: so many times as many are tried. */
const FLAT_RUNS = 4;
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
/** One part of a night that changes, by itself. */
export interface Part {
  readonly hour: Hour;
  /** When it ends; the last goes on until the last ship is in. */
  readonly to: number;
  /** How ships fare that are at each place in this part of the night. A share is of those that come by the spot in it. */
  readonly lanes: readonly LaneForecast[];
  /** Groundings expected in it. */
  readonly trouble: number;
}
export interface Forecast {
  /** Charted lanes only, and the same goes for `trouble` and `ships`. */
  readonly lanes: readonly LaneForecast[];
  /** Expected groundings tonight if the keeper never lifts a hand. */
  readonly trouble: number;
  readonly ships: number;
  /** Lanes in use of which the chart says nothing, and how many ships sail them. */
  readonly uncharted: readonly number[];
  readonly unknown: number;
  /** The parts of a night that changes, in order; none where it is all of a piece. */
  readonly parts: readonly Part[];
  /** The chance that the Great Ship strikes, 0..1; null when none sails tonight, or on water of which the chart says nothing. */
  readonly liner: number | null;
}

const inUse = (def: NightDef): Set<number> => new Set(def.ships.filter((c) => c.count > 0).map((c) => c.lane));

/** The lanes in use tonight that are uncharted. What counts is where ships have sailed: some lanes open without saying so. */
export function unchartedLanes({ nights }: Pick<MapDef, 'nights'>, night: number, def: NightDef, { uncharted }: Pick<Rules, 'uncharted'>): number[] {
  if (uncharted === 'none' || (uncharted === 'new' && night === 0)) return [];
  const sailed = new Set(uncharted !== 'all' ? nights.slice(0, night).flatMap((n) => [...inUse(n)]) : []);
  return [...inUse(def)].filter((lane) => !sailed.has(lane)).sort((a, b) => a - b);
}

/** Can the coast be left to itself? Never said while any of its water is uncharted. */
export const isSettled = ({ trouble, uncharted }: Forecast): boolean => trouble < 0.1 && uncharted.length === 0;

/** What is seen of one lane, over a whole night or a part of it. */
class Tally {
  private readonly seen: Float32Array;
  private readonly known: Float32Array;
  private readonly ground: Float32Array;
  private readonly marks: { x: number; y: number; w: number; b: number; kind: ShipKind }[] = [];
  private worst: readonly Vec2[] = [];
  private worstOff = 12;
  constructor(private readonly n: number) {
    [this.seen, this.known, this.ground] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  }
  passes(b: number, made: number, known: boolean): void {
    this.seen[b]! += made;
    if (known) this.known[b]! += made;
  }
  strikes(b: number, { x, y, kind }: Vec2 & { readonly kind: ShipKind }, weight: number): void {
    this.ground[b]! += weight;
    const near = this.marks.find((m) => Math.hypot(m.x / m.w - x, m.y / m.w - y) < 46);
    if (near) {
      near.x += x * weight;
      near.y += y * weight;
      near.w += weight;
    } else this.marks.push({ x: x * weight, y: y * weight, w: weight, b, kind });
  }
  sailed(track: readonly Vec2[], off: number): void {
    if (off <= this.worstOff) return;
    this.worstOff = off;
    this.worst = track;
  }
  /** `part`: shares are of the ships that came by, and not of all that sail tonight. */
  told(lane: number, part: boolean): LaneForecast {
    const { n, seen, known, ground, marks, worst } = this;
    /** How many came by, as a share of all that sail; taken over a few buckets, for a ship that strikes has not made the whole of one. */
    const by = (b: number): number => {
      const near = seen.subarray(Math.max(0, b - 2), b + 3);
      return near.reduce((sum, x) => sum + x, 0) / near.length / BUCKET;
    };
    const share = (w: number, b: number): number => (part && w > 0 ? Math.min(1, w / by(b)) : w);
    return {
      lane,
      buckets: Array.from({ length: n }, (_, b) => ({ known: seen[b]! > 0 ? known[b]! / seen[b]! : 1, ground: share(ground[b]!, b) })),
      marks: marks.map((m) => ({ x: m.x / m.w, y: m.y / m.w, share: share(m.w, m.b), kind: m.kind })),
      track: worst,
    };
  }
}

/** Every signal of a night, step by step. */
interface Course {
  /** How many arrivals to try for so many ships of a kind, and the step at which each of them comes in. */
  readonly enters: (ships: number) => readonly number[];
  /** What a ship is told at this step, and the water she is in. */
  readonly at: (k: number) => { readonly now: Signals; readonly sea: Sea; readonly part: number };
}

function courseOf(w: World, buildings: readonly Building[], def: NightDef, rules: Rules, hours: readonly Hour[], runs: number): Course {
  const bells = bellsOf(buildings);
  const emitters = makeEmitters(buildings, def, rules);
  const facing = emitters.map((e) => e.bearing);
  // Only a light in the hand moves it, and nobody holds one here.
  const flat = liesAt(w, buildings, rules.flat);
  if (flat) runs *= FLAT_RUNS;
  // A ridge beyond an emitter's range can never come between it and a ship it reaches.
  const near = new Map(emitters.map((e) => [e.id, w.occluders.filter((o) =>
    segmentDistance(e.x, e.y, { x: o.ax, y: o.ay }, { x: o.bx, y: o.by }) <= e.range)]));
  const moment = (k: number): Signals => {
    emitters.forEach((e: Emitter, i) => { if (e.kind === 'lamp') e.bearing = clockBearing(facing[i]!, k * FORECAST_DT, e.spin); });
    return signalsNow(w, emitters, bells, FORECAST_DT, rules, (e) => near.get(e.id)!, k * FORECAST_DT, flat);
  };

  if (hours.length === 1) {
    // One turn of the clockwork, precomputed: every run and lane shares it.
    const steps = Math.round(PERIOD / FORECAST_DT);
    // What glows or rings on after the light has gone has to be found glowing: a turn goes by first.
    if (rules.afterglow > 0 || rules.wakes > 0) for (let k = -steps; k < 0; k++) moment(k);
    const clock = Array.from({ length: steps }, (_, k) => moment(k));
    const { sea } = hours[0]!;
    const enters = Array.from({ length: runs }, (_, r) => Math.round((r / runs) * steps));
    return { enters: () => enters, at: (k) => ({ now: clock[k % steps]!, sea, part: 0 }) };
  }

  // The whole night, as far on as any ship has needed it.
  const night: { now: Signals; sea: Sea; part: number }[] = [];
  let part = 0;
  const upTo = (k: number): typeof night[number] => {
    while (night.length <= k) {
      while (hours[part + 1] && hours[part + 1]!.from <= night.length * FORECAST_DT) setHour(emitters, buildings, def, rules, hours[++part]!);
      night.push({ now: moment(night.length), sea: hours[part]!.sea, part });
    }
    return night[k]!;
  };
  const { from, to } = entries(def);
  // Evenly over the night, and within that evenly round the clock, however the two would beat.
  const enters = (ships: number): number[] => {
    const many = Math.ceil((Math.max(SPREAD.least, Math.min(SPREAD.most, ships * SPREAD.each)) * runs) / RUNS);
    return Array.from({ length: many }, (_, r) => Math.round((from + ((r + ((r * 0.618034) % 1)) / many) * (to - from)) / FORECAST_DT));
  };
  return { enters, at: upTo };
}

/** Judges every lane but those in `uncharted`, of which it only counts the ships. */
export function forecastNight(
  w: World, buildings: readonly Building[], def: NightDef, rules: Rules = RULES, runs = RUNS, uncharted: readonly number[] = [],
): Forecast {
  const unknown = def.ships.reduce((n, c) => n + (uncharted.includes(c.lane) ? c.count : 0), 0);
  const hours = hoursOf(w, buildings, def, rules);
  const lanes: LaneForecast[] = [];
  const parts = hours.length === 1 ? [] : hours.map((hour, i) => ({ hour, to: hours[i + 1]?.from ?? Infinity, lanes: [] as LaneForecast[], trouble: 0 }));
  let trouble = 0;
  let total = 0;
  let liner: number | null = null;
  if (uncharted.length > 0 && [...inUse(def)].every((lane) => uncharted.includes(lane))) return { lanes, trouble, ships: total, uncharted, unknown, parts, liner };

  const course = courseOf(w, buildings, def, rules, hours, runs);
  for (let li = 0; li < w.lanes.length; li++) {
    const convoys = def.ships.filter((c) => c.lane === li && c.count > 0);
    if (convoys.length === 0 || uncharted.includes(li)) continue;
    const n = Math.ceil(w.lanes[li]!.length / BUCKET);
    const whole = new Tally(n);
    const by = parts.map(() => new Tally(n));
    const count = convoys.reduce((a, c) => a + c.count, 0);
    total += count;

    for (const c of convoys) {
      const enters = course.enters(c.count);
      const weight = c.count / count / enters.length;
      if (c.kind === 'liner') liner = 0;
      for (const first of enters) {
        const ship = makeShip(w, 0, c.kind, li);
        const track: Vec2[] = [];
        let maxOff = 0;
        let grounded = false;
        /** The part of the night she began to stray in. */
        let strayed = 0;
        const limit = (w.lanes[li]!.length / SHIP[c.kind].speed) * 3 * (1 / FORECAST_DT);
        for (let k = 0; k < limit && ship.state === 'sailing'; k++) {
          const from = ship.s;
          const { now, sea, part } = course.at(first + k);
          tell(now, ship);
          sail(w, sea, ship, FORECAST_DT);
          const b = Math.min(n - 1, Math.floor(ship.s / BUCKET));
          // Weighed by distance, not time: a slow lost ship is still one ship.
          const made = (ship.s - from) * weight;
          whole.passes(b, made, ship.fix > 0);
          by[part]?.passes(b, made, ship.fix > 0);
          if (k % 5 === 0) track.push({ x: ship.x, y: ship.y });
          const off = Math.sqrt(ship.offX * ship.offX + ship.offY * ship.offY);
          if (off > maxOff) [maxOff, strayed] = [off, grounded ? strayed : part];
          if ((ship.state as string) === 'aground') {
            whole.strikes(b, ship, weight);
            by[part]?.strikes(b, ship, weight);
            if (!grounded) {
              trouble += c.count / enters.length;
              if (parts[part]) parts[part].trouble += c.count / enters.length;
              if (c.kind === 'liner') liner! += 1 / enters.length;
              strayed = part;
            }
            grounded = true;
            // Carry on as if refloated, so later dangers on the lane still show.
            ship.state = 'sailing';
            ship.returning = true;
            ship.fix = sea.fixTime * SHIP[c.kind].keeps;
          }
        }
        const worst = maxOff + (grounded ? 1000 : 0);
        whole.sailed(track, worst);
        by[strayed]?.sailed(track, worst);
      }
    }
    lanes.push(whole.told(li, false));
    parts.forEach((p, i) => p.lanes.push(by[i]!.told(li, true)));
  }
  return { lanes, trouble, ships: total, uncharted, unknown, parts, liner };
}
