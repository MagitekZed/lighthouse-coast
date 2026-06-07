// Steering system: ships follow their lane polyline via a lightweight steering
// model (steer toward the next waypoint at a bounded turn rate, then advance at
// constant speed) — NOT instant lerp, NOT free seeking. Set pathing: the player
// never draws routes. Deterministic at the fixed step so behaviour is testable.

import type { Lane, Ship } from '../types';
import { angleDiff } from '../lit';

/** Max turn rate, rad/s. Bounded so ships arc toward waypoints, not snap. */
const TURN_RATE = 2.6;

/** Distance to a waypoint within which the ship advances to the next one. */
const WAYPOINT_RADIUS = 14;

/** Spawn a ship at the start of its lane, heading toward waypoint 1. */
export function spawnShip(laneIndex: number, lane: Lane): Ship {
  const p0 = lane.waypoints[0]!;
  const p1 = lane.waypoints[Math.min(1, lane.waypoints.length - 1)]!;
  const heading = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  return {
    laneIndex,
    position: { x: p0.x, y: p0.y },
    prevPosition: { x: p0.x, y: p0.y },
    heading,
    prevHeading: heading,
    speed: lane.speed,
    targetWaypoint: Math.min(1, lane.waypoints.length - 1),
    lit: false,
    darkTime: 0,
    status: 'sailing',
    wreckFx: 0,
  };
}

/**
 * Advance one sailing ship by `dt`. Steers heading toward the current target
 * waypoint (capped by TURN_RATE), moves forward at `speed`, and advances the
 * target as waypoints are reached. On reaching the final waypoint -> 'arrived'.
 */
export function stepShip(ship: Ship, lane: Lane, dt: number): void {
  if (ship.status !== 'sailing') return;

  ship.prevPosition = { x: ship.position.x, y: ship.position.y };
  ship.prevHeading = ship.heading;

  const target = lane.waypoints[ship.targetWaypoint]!;
  const toTarget = Math.atan2(
    target.y - ship.position.y,
    target.x - ship.position.x,
  );

  // Steer toward the target, bounded by the turn rate.
  const delta = angleDiff(toTarget, ship.heading);
  const maxTurn = TURN_RATE * dt;
  ship.heading += Math.max(-maxTurn, Math.min(maxTurn, delta));

  // Advance along the current heading.
  ship.position = {
    x: ship.position.x + Math.cos(ship.heading) * ship.speed * dt,
    y: ship.position.y + Math.sin(ship.heading) * ship.speed * dt,
  };

  // Reached the current waypoint? Advance, or arrive if it was the last.
  const dx = target.x - ship.position.x;
  const dy = target.y - ship.position.y;
  if (dx * dx + dy * dy <= WAYPOINT_RADIUS * WAYPOINT_RADIUS) {
    if (ship.targetWaypoint >= lane.waypoints.length - 1) {
      ship.position = { x: target.x, y: target.y };
      ship.status = 'arrived';
    } else {
      ship.targetWaypoint++;
    }
  }
}
