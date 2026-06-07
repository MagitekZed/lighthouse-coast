import type { Polygon, LampConfig, Lane, Vec2 } from '../types';
import { DEFAULT_GRID, type GridConfig } from '../grid';

/**
 * Hardcoded demo map. Maps are coordinate data, not images (DESIGN.md pillar 4).
 *
 * The coastline polygon is the validated "headland" from gameplay-spike.html
 * scenario 2 — a peninsula jutting up from the bottom coast into mid-sea. It is
 * a closed polygon in world space (y-down), authored on the 1280x800 board.
 *
 * Lighthouses, lanes and lamp tuning are also data here. Phase 1 has no player
 * placement (that's Phase 2): the demo scene is hardcoded so the mechanic runs
 * watchably end to end.
 */
export interface LighthouseDef {
  readonly origin: Vec2;
  /** Initial beam bearing, radians. This IS the placement phase offset. */
  readonly initialBearing: number;
}

export interface MapDef {
  readonly name: string;
  readonly grid: GridConfig;
  /** Closed terrain polygons (the coastline). World-space, y-down. */
  readonly terrain: readonly Polygon[];
  /** The shared lamp config (default = double-ended). */
  readonly lamp: LampConfig;
  /** Lighthouse placements (position + initial bearing only). */
  readonly lighthouses: readonly LighthouseDef[];
  /** Ship lanes + their deterministic spawn schedules. */
  readonly lanes: readonly Lane[];
  /** Starting lives. A wreck decrements this. */
  readonly startingLives: number;
}

const HEADLAND: Polygon = [
  { x: 560, y: 760 },
  { x: 560, y: 430 },
  { x: 640, y: 360 },
  { x: 740, y: 380 },
  { x: 760, y: 470 },
  { x: 720, y: 560 },
  { x: 700, y: 760 },
];

// ---------------------------------------------------------------------------
// Tuning — ported from the validated gameplay-spike (scenario 2, "The Headland").
// sweepSpeed and crashThreshold are global; coneRange/halfArc are this lamp's.
// ---------------------------------------------------------------------------

/** Continuous-darkness seconds before a ship wrecks. Validated in the spike. */
export const CRASH_THRESHOLD = 2.8;

/**
 * The default lamp: DOUBLE-ENDED (beamCount 2), the validated baseline that makes
 * the placement puzzle solvable (DESIGN.md finding 1). sweepSpeed is SHARED by
 * every lighthouse (locked rule); only position + initial bearing vary per light.
 */
export const DEFAULT_LAMP: LampConfig = {
  beamCount: 2,
  halfArc: (34 * Math.PI) / 180, // 34° half-arc (spike scenario 2)
  range: 640, // px (spike scenario 2)
  sweepSpeed: 0.9, // rad/s, identical for all lights (locked rule)
};

// The seaward lane from spike scenario 2: passes on the upper/seaward side of the
// headland tip, then to the harbor at (1080, 300). The stretch just left of the
// tip is hidden from any light placed low/right of it — the occlusion proof.
const SEAWARD_LANE: Lane = {
  waypoints: [
    { x: 360, y: 560 },
    { x: 520, y: 430 },
    { x: 640, y: 330 },
    { x: 780, y: 320 },
    { x: 920, y: 300 },
    { x: 1080, y: 300 },
  ],
  count: 10,
  speed: 95, // px/s (spike scenario 2)
  interval: 1.5, // s between spawns
  startOffset: 0,
};

// Two lighthouses at the SAME sweepSpeed but different initial bearings, so their
// coverage rhythms differ (phase-staggering is emergent — confirmed in tests).
//
// LH1 sits low and to the RIGHT of the headland: the headland occludes its light
// over the lane's mid-stretch around (567, 391) — exactly the spot the spike
// flags as "hidden from any light placed low/right of it".
//
// LH2 sits up by the harbor and covers the lane's right half, but its line of
// sight to that same mid-stretch also grazes the headland. So that stretch is
// lit only during part of each sweep; ships arriving there at the wrong phase
// fall dark and wreck (5 of 10 in this placement), while well-phased ships pass.
// This demonstrates occlusion + sweep timing together, without a total wipe.
const LIGHTHOUSES: readonly LighthouseDef[] = [
  { origin: { x: 980, y: 600 }, initialBearing: 0 },
  { origin: { x: 1000, y: 140 }, initialBearing: 2.36 },
];

export const DEMO_MAP: MapDef = {
  name: 'demo — The Headland',
  grid: DEFAULT_GRID,
  terrain: [HEADLAND],
  lamp: DEFAULT_LAMP,
  lighthouses: LIGHTHOUSES,
  lanes: [SEAWARD_LANE],
  startingLives: 10,
};
