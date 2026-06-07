import type { OccluderEdge, Polygon, Lighthouse, Ship, Lane } from './types';
import type { GridConfig } from './grid';
import { expandPolygons } from './Occluder';
import { DEMO_MAP, type MapDef, CRASH_THRESHOLD } from './maps/demo';
import { stepSweep } from './systems/sweep';
import { spawnShip, stepShip } from './systems/steering';
import { isLit, type Cone } from './lit';

/** Seconds a wreck FX ring animates before the ship is removed. */
const WRECK_FX_DURATION = 0.8;

/**
 * The authoritative simulation state. The renderer receives this as Readonly and
 * only draws it — it never mutates GameState (architecture boundary).
 *
 * Phase 1 adds the signature mechanic: sweeping double-ended cones, lane-following
 * ships, the authoritative lit-test (with terrain occlusion), and wreck-in-darkness
 * with a lives/score cost.
 */
export interface GameState {
  readonly grid: GridConfig;
  /** Authored coastline polygons (world-space, for drawing terrain). */
  readonly terrain: readonly Polygon[];
  /** Flat occluder edge list derived from terrain at load (the lit-test reads it). */
  readonly occluders: readonly OccluderEdge[];
  /** Sweeping lighthouses; their bearings advance every tick. */
  readonly lighthouses: Lighthouse[];
  /** Authored lanes + spawn schedules ships follow. */
  readonly lanes: readonly Lane[];
  /** Live ships (sailing or animating their wreck FX). */
  ships: Ship[];
  /** Remaining lives; a wreck decrements it. */
  lives: number;
  /** Ships that reached the harbor safely. */
  arrived: number;
  /** Ships lost to darkness. */
  wrecked: number;
  /** Total elapsed simulation time, seconds. Advanced by the fixed-timestep loop. */
  elapsed: number;
}

/** A scheduled spawn: lane index + absolute spawn time. */
interface ScheduledSpawn {
  readonly laneIndex: number;
  readonly time: number;
}

// The spawn schedule is derived from lane data and is module-private — it is sim
// bookkeeping, not part of the drawable state the renderer reads.
const spawnSchedules = new WeakMap<
  GameState,
  { plan: ScheduledSpawn[]; spawned: number }
>();

/** Build the deterministic, time-sorted spawn plan from lane schedules. */
function buildSpawnPlan(lanes: readonly Lane[]): ScheduledSpawn[] {
  const plan: ScheduledSpawn[] = [];
  lanes.forEach((lane, laneIndex) => {
    for (let i = 0; i < lane.count; i++) {
      plan.push({ laneIndex, time: lane.startOffset + i * lane.interval });
    }
  });
  plan.sort((a, b) => a.time - b.time);
  return plan;
}

/** Build the initial GameState from a map definition. */
export function createGameState(map: MapDef = DEMO_MAP): GameState {
  const occluders = expandPolygons(map.terrain);
  const lighthouses: Lighthouse[] = map.lighthouses.map((def) => ({
    origin: def.origin,
    bearing: def.initialBearing,
    prevBearing: def.initialBearing,
    lamp: map.lamp,
  }));

  const state: GameState = {
    grid: map.grid,
    terrain: map.terrain,
    occluders,
    lighthouses,
    lanes: map.lanes,
    ships: [],
    lives: map.startingLives,
    arrived: 0,
    wrecked: 0,
    elapsed: 0,
  };

  spawnSchedules.set(state, { plan: buildSpawnPlan(map.lanes), spawned: 0 });
  return state;
}

/** Snapshot the lighthouses as cones for the lit-test. */
function conesOf(state: GameState): Cone[] {
  return state.lighthouses.map((lh) => ({
    origin: lh.origin,
    bearing: lh.bearing,
    lamp: lh.lamp,
  }));
}

/**
 * Advance the simulation by one fixed timestep (seconds). Order matters:
 *   1. sweep cones,
 *   2. spawn scheduled ships,
 *   3. move ships (a ship reaching the harbor this step becomes 'arrived'),
 *   4. run the authoritative lit-test on ships still sailing,
 *   5. accumulate darkness and wreck past the threshold,
 *   6. tick wreck FX and reap finished ships.
 * Step 3 before 4/5 guarantees a ship that arrives on the same step counts as
 * arrived, never wrecked.
 */
export function update(state: GameState, dt: number): void {
  state.elapsed += dt;

  stepSweep(state.lighthouses, dt);

  // Deterministic spawns: emit every ship whose scheduled time has arrived.
  const sched = spawnSchedules.get(state);
  if (sched) {
    while (
      sched.spawned < sched.plan.length &&
      sched.plan[sched.spawned]!.time <= state.elapsed
    ) {
      const { laneIndex } = sched.plan[sched.spawned]!;
      state.ships.push(spawnShip(laneIndex, state.lanes[laneIndex]!));
      sched.spawned++;
    }
  }

  const cones = conesOf(state);

  for (const ship of state.ships) {
    if (ship.status === 'wrecked') {
      if (ship.wreckFx > 0) ship.wreckFx -= dt;
      continue;
    }

    stepShip(ship, state.lanes[ship.laneIndex]!, dt);

    // Arrived this step -> safe; no darkness/wreck check.
    if (ship.status === 'arrived') {
      state.arrived++;
      continue;
    }

    ship.lit = isLit(ship.position, cones, state.occluders, ship.lit);

    if (ship.lit) {
      ship.darkTime = 0;
    } else {
      ship.darkTime += dt;
      if (ship.darkTime >= CRASH_THRESHOLD) {
        ship.status = 'wrecked';
        ship.wreckFx = WRECK_FX_DURATION;
        state.wrecked++;
        state.lives--;
      }
    }
  }

  // Reap arrived ships and wrecks whose FX has finished.
  state.ships = state.ships.filter((s) => {
    if (s.status === 'arrived') return false;
    if (s.status === 'wrecked' && s.wreckFx <= 0) return false;
    return true;
  });
}
