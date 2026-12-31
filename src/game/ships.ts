// How a ship sails. Darkness never hurts a ship: rock does. A lit ship knows its
// course for a few seconds; when that runs out, the current carries it off.
import type { Ship, ShipKind, Vec2 } from './types';
import {
  DRIFT_RAMP, ENTRY_FIX, FOUNDER, GIFT, HULL, LOST_SPEED, PILOT, RECOVER, REFLOAT_FADE, SHIP, WORLD_H, WORLD_W,
} from './tuning';
import { angleDiff } from './geometry';
import { hazardDistance, laneAt, laneHeading, type World } from './world';

export interface Sea {
  readonly currentX: number;
  readonly currentY: number;
  readonly fixTime: number;
  /** How much longer than that a ship keeps its course after cross bearings. */
  readonly crossFix: number;
  /** The water runs harder than the chart was drawn for, on a siren coast or on the last night of a run, and slackens at its edge: no light could follow a ship beyond. */
  readonly edged?: boolean;
}

/** Where water that slackens at the edge of the chart leaves whatever it carries. */
export const onChart = ({ x, y }: Vec2): Vec2 => ({ x: Math.max(0, Math.min(WORLD_W, x)), y: Math.max(0, Math.min(WORLD_H, y)) });

export function makeShip(w: World, id: number, kind: ShipKind, lane: number): Ship {
  const p = laneAt(w.lanes[lane]!, 0);
  const h = laneHeading(w.lanes[lane]!, 0);
  return {
    id, kind, lane, state: 'sailing', s: 0, offX: 0, offY: 0,
    x: p.x, y: p.y, heading: h, px: p.x, py: p.y, pHeading: h,
    fix: ENTRY_FIX, lostFor: 0, flat: false, lit: false, heard: false, called: false,
    // No building has the id 0, and nothing was ever so long ago as to matter.
    faint: false, lamps: [0, 0], since: [99, 99], crossed: false,
    groundT: 0, refloatT: 0, scraped: false, returning: false, goneFor: 0,
  };
}

export const isPiloted = (w: World, ship: Ship): boolean => ship.s >= w.lanes[ship.lane]!.length - PILOT;

/** Advance one ship. What `tell` in signals.ts writes on it must already be set for this step. */
export function stepShip(w: World, sea: Sea, ship: Ship, dt: number): void {
  ship.px = ship.x;
  ship.py = ship.y;
  ship.pHeading = ship.heading;
  const underWay = ship.state === 'sailing';
  sail(w, sea, ship, dt);
  if (!underWay) return;

  // The hull points where it is steering; a lost ship yaws toward the drift.
  const course = laneHeading(w.lanes[ship.lane]!, ship.s);
  const moved = Math.atan2(ship.y - ship.py, ship.x - ship.px);
  const want = course + angleDiff(moved, course) * 0.7;
  ship.heading += angleDiff(want, ship.heading) * Math.min(1, 3 * dt);
}

/** Note which lamps light a ship this step, by building id, and whether it takes cross bearings from them. */
export function takeBearings(ship: Ship, ids: readonly number[], dt: number): void {
  const { lamps, since } = ship;
  since[0] += dt;
  since[1] += dt;
  for (const id of ids) {
    const i = lamps[0] === id || (lamps[1] !== id && since[0] > since[1]) ? 0 : 1;
    lamps[i] = id;
    since[i] = 0;
  }
  ship.crossed = ids.length > 0 && Math.max(since[0], since[1]) <= GIFT.crossWithin;
}

/** How long a ship will still know its course. `told` means light, a bell, the harbour's horn or the pilot reaches it now. */
export const nextFix = (fix: number, told: boolean, returning: boolean, fixTime: number, dt: number): number =>
  (told ? Math.max(fix, fixTime) : returning ? fix : Math.max(0, fix - dt));

/** The rule itself: everything but the way the hull points, which the forecast never needs. */
export function sail(w: World, sea: Sea, ship: Ship, dt: number): void {
  const spec = SHIP[ship.kind];
  const lane = w.lanes[ship.lane]!;

  if (ship.state === 'aground') {
    // Nothing works on her there: she neither breaks up nor comes off.
    if (ship.flat) {
      ship.keptFor = (ship.keptFor ?? 0) + dt;
      return;
    }
    ship.groundT += dt;
    ship.refloatT = ship.lit && !ship.faint ? ship.refloatT + dt : Math.max(0, ship.refloatT - REFLOAT_FADE * dt);
    if (ship.refloatT >= spec.refloat) {
      ship.state = 'sailing';
      ship.returning = true;
      ship.fix = sea.fixTime * spec.keeps;
      ship.lostFor = 0;
    } else if (ship.groundT >= FOUNDER) {
      ship.state = 'foundered';
    }
    return;
  }
  if (ship.state !== 'sailing') return;

  const piloted = isPiloted(w, ship);
  ship.fix = nextFix(ship.fix, ship.lit || ship.heard || ship.called || piloted, ship.returning, sea.fixTime * spec.keeps * (ship.crossed ? sea.crossFix : 1), dt);

  ship.lostFor = ship.fix > 0 ? 0 : ship.lostFor + dt;
  const hold = Math.min(1, ship.lostFor / DRIFT_RAMP);

  let off = 0;
  if (hold > 0) {
    // There is no tide on flat water.
    if (!ship.flat) {
      ship.offX += sea.currentX * hold * dt;
      ship.offY += sea.currentY * hold * dt;
    }
  } else {
    off = Math.sqrt(ship.offX * ship.offX + ship.offY * ship.offY);
    const back = Math.min(off, RECOVER * (ship.returning ? 1.6 : 1) * dt);
    if (off > 0) {
      ship.offX -= (ship.offX / off) * back;
      ship.offY -= (ship.offY / off) * back;
    }
    off -= back;
  }

  const way = spec.speed * (1 - (1 - LOST_SPEED) * hold) * (ship.returning ? 0.4 : 1);
  ship.s = Math.min(lane.length, ship.s + way * dt);
  const p = laneAt(lane, ship.s);
  // One that is finding her way back is still wide of a lane that may bend towards the edge.
  if (sea.edged && (hold > 0 || off > 0)) {
    const kept = onChart({ x: p.x + ship.offX, y: p.y + ship.offY });
    ship.offX = kept.x - p.x;
    ship.offY = kept.y - p.y;
  }
  ship.x = p.x + ship.offX;
  ship.y = p.y + ship.offY;

  if (piloted) {
    if (off < 4) ship.returning = false;
    // A ship that drifted wide is brought all the way in to the quay before it pays.
    if (ship.s >= lane.length - 1 && off < 4) ship.state = 'home';
    return;
  }
  const onRock = hazardDistance(w, ship.x, ship.y) < HULL;
  if (ship.returning) {
    if (off < 4 && !onRock) ship.returning = false;
  } else if (onRock) {
    ship.state = 'aground';
    ship.groundT = 0;
    ship.refloatT = 0;
    ship.scraped = true;
  }
}
