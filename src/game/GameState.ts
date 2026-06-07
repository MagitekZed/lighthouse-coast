import type { OccluderEdge, Polygon } from './types';
import type { GridConfig } from './grid';
import { expandPolygons } from './Occluder';
import { DEMO_MAP, type MapDef } from './maps/demo';

/**
 * The authoritative simulation state. The renderer receives this as Readonly
 * and only draws it — it never mutates GameState (architecture boundary).
 *
 * Phase 0 is foundation only: state holds the static world (grid + terrain) and
 * the precomputed occluder edge list. Ships, lights, cones and the lit-test
 * arrive in later phases.
 */
export interface GameState {
  readonly grid: GridConfig;
  /** Authored coastline polygons (world-space, for drawing terrain). */
  readonly terrain: readonly Polygon[];
  /**
   * Flat occluder edge list derived from terrain at load. The clear-line-of-sight
   * clause of the lit-test will read these; nothing reads them yet in Phase 0,
   * but populating them proves the authoring->edge-list pipeline end to end.
   */
  readonly occluders: readonly OccluderEdge[];
  /** Total elapsed simulation time, seconds. Advanced by the fixed-timestep loop. */
  elapsed: number;
}

/** Build the initial GameState from a map definition. */
export function createGameState(map: MapDef = DEMO_MAP): GameState {
  const occluders = expandPolygons(map.terrain);
  return {
    grid: map.grid,
    terrain: map.terrain,
    occluders,
    elapsed: 0,
  };
}

/**
 * Advance the simulation by one fixed timestep (seconds). Phase 0 has no game
 * logic yet, so this only accumulates elapsed time. Later phases sweep cones,
 * step ship steering, and run the authoritative lit-test here.
 */
export function update(state: GameState, dt: number): void {
  state.elapsed += dt;
}
