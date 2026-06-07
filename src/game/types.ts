// Renderer-agnostic core types. NOTHING under src/game/ may import pixi.js.
//
// Coordinate convention (matches the validated spikes): continuous world space,
// y-DOWN, origin at top-left. Terrain, occluders, ships and lights all live in
// world coordinates; only buildings will snap to the grid (later phases).

/** A point in continuous world space (pixels, y-down). */
export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/**
 * One occluder edge in world space: the segment a->b.
 * The lit-test's clear-line-of-sight clause (DESIGN.md) tests a light->ship ray
 * against every edge in a single flat list. We flatten authored polygons into
 * this representation up front so consumers never re-walk polygon structure.
 */
export interface OccluderEdge {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

/**
 * A closed polygon in world space (authoring form for terrain / coastline).
 * The last vertex is implicitly connected back to the first.
 */
export type Polygon = readonly Vec2[];

/**
 * Lamp configuration — DATA, so "lamp tiers" can be added later without surgery
 * (DESIGN.md finding 2: beam geometry is a first-class progression lever). The
 * default lamp is double-ended (beamCount: 2) — the validated baseline that makes
 * the placement puzzle solvable.
 *
 * `sweepSpeed` is the SAME for every lighthouse (locked design rule); it lives on
 * the lamp config purely so the demo can construct cones from one source of truth.
 * Per-lighthouse variation is ONLY position + initial bearing (a stable phase
 * offset), never speed.
 */
export interface LampConfig {
  /** Number of equally-spaced beams. 1 = single wedge, 2 = double-ended (default). */
  readonly beamCount: number;
  /** Half the angular width of each beam wedge, radians. */
  readonly halfArc: number;
  /** Maximum lit distance from the lamp, world units. */
  readonly range: number;
  /** Angular sweep rate, rad/s. IDENTICAL across all lighthouses. */
  readonly sweepSpeed: number;
}

/**
 * A lighthouse: a sweeping lamp at a fixed origin. `bearing` is the live swept
 * angle of the primary beam; the lamp's other beams are derived from it
 * (`beamCount` equally-spaced around the circle). `bearing` is advanced every
 * tick by the sweep system at the shared `lamp.sweepSpeed`.
 *
 * Initial `bearing` IS the placement phase offset (DESIGN.md): two lighthouses
 * with the same speed but different initial bearings keep a stable offset forever,
 * producing different coverage rhythms.
 */
export interface Lighthouse {
  readonly origin: Vec2;
  /** Live bearing of the primary beam, radians, wrapped to [0, 2π). */
  bearing: number;
  /** Bearing on the previous sim step, for render interpolation. */
  prevBearing: number;
  readonly lamp: LampConfig;
}

/** A ship's lifecycle status. */
export type ShipStatus = 'sailing' | 'arrived' | 'wrecked';

/**
 * A ship following a lane polyline via a lightweight steering model (steer toward
 * the next waypoint at a bounded turn rate — not instant lerp, not free seeking).
 * Positions are simulated at the fixed step; the renderer lerps prev->current.
 */
export interface Ship {
  /** Index of the lane this ship follows (into GameState.lanes). */
  readonly laneIndex: number;
  position: Vec2;
  /** Position on the previous sim step, for render interpolation. */
  prevPosition: Vec2;
  /** Heading, radians (direction of travel). */
  heading: number;
  /** Previous heading, for render interpolation. */
  prevHeading: number;
  /** Constant cruising speed for this ship, world units/s. */
  readonly speed: number;
  /** Index of the next waypoint this ship is steering toward. */
  targetWaypoint: number;
  /** Authoritative lit flag this step (set by the lit-test). */
  lit: boolean;
  /** Continuous time spent unlit, seconds. Reset to 0 whenever lit. */
  darkTime: number;
  status: ShipStatus;
  /** Crash FX countdown, seconds; >0 means the wreck ring is still animating. */
  wreckFx: number;
}

/**
 * A lane: a fixed polyline ships follow, plus a deterministic spawn schedule.
 * The player never draws routes — lanes are authored map data.
 */
export interface Lane {
  /** Ordered waypoints; the last is the harbor (arrival). World-space. */
  readonly waypoints: readonly Vec2[];
  /** Number of ships to spawn on this lane. */
  readonly count: number;
  /** Cruising speed of each ship, world units/s. */
  readonly speed: number;
  /** Seconds between consecutive spawns. */
  readonly interval: number;
  /** Seconds before the first spawn. */
  readonly startOffset: number;
}
