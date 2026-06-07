import { describe, it, expect } from 'vitest';
import { createGameState, update } from './GameState';
import { FIXED_DT } from './loop';
import { CRASH_THRESHOLD } from './maps/demo';
import { DEFAULT_GRID } from './grid';
import type { MapDef } from './maps/demo';
import type { LampConfig } from './types';

// Headless integration tests for the wreck-in-darkness rule. NO pixi, no render.

const LAMP: LampConfig = {
  beamCount: 2,
  halfArc: (20 * Math.PI) / 180,
  range: 300,
  sweepSpeed: 0,
};

/** Run the sim for `seconds` at the fixed step. */
function run(state: ReturnType<typeof createGameState>, seconds: number): void {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) update(state, FIXED_DT);
}

describe('wreck logic', () => {
  // (d) a ship that stays dark past the threshold wrecks and costs a life.
  it('wrecks a ship left dark past crashThreshold and decrements lives', () => {
    const map: MapDef = {
      name: 'test — dark corridor',
      grid: DEFAULT_GRID,
      terrain: [],
      lamp: LAMP,
      // A single light parked far away, pointing nowhere near the lane.
      lighthouses: [{ origin: { x: 50, y: 50 }, initialBearing: 0 }],
      lanes: [
        {
          // A long straight, far from the light => permanently dark.
          waypoints: [
            { x: 100, y: 700 },
            { x: 1100, y: 700 },
          ],
          count: 1,
          speed: 1, // crawl, so it never reaches the harbor before wrecking
          interval: 1,
          startOffset: 0,
        },
      ],
      startingLives: 3,
    };
    const state = createGameState(map);

    // Just before the threshold: still alive, no life lost.
    run(state, CRASH_THRESHOLD - 0.2);
    expect(state.wrecked).toBe(0);
    expect(state.lives).toBe(3);

    // Past the threshold: wrecked, one life gone.
    run(state, 0.4);
    expect(state.wrecked).toBe(1);
    expect(state.lives).toBe(2);
    expect(state.arrived).toBe(0);
  });

  it('a lit ship never accumulates darkness and never wrecks', () => {
    const map: MapDef = {
      name: 'test — fully lit',
      grid: DEFAULT_GRID,
      terrain: [],
      // Wide lamp covering the whole lane, parked on the line.
      lamp: { ...LAMP, halfArc: Math.PI, range: 4000 },
      lighthouses: [{ origin: { x: 600, y: 400 }, initialBearing: 0 }],
      lanes: [
        {
          waypoints: [
            { x: 100, y: 400 },
            { x: 1100, y: 400 },
          ],
          count: 1,
          speed: 120,
          interval: 1,
          startOffset: 0,
        },
      ],
      startingLives: 3,
    };
    const state = createGameState(map);
    run(state, 12);
    expect(state.wrecked).toBe(0);
    expect(state.lives).toBe(3);
    expect(state.arrived).toBe(1);
  });

  it('a ship reaching the harbor counts as arrived, not wrecked', () => {
    const map: MapDef = {
      name: 'test — arrive in the dark',
      grid: DEFAULT_GRID,
      terrain: [],
      lamp: LAMP,
      lighthouses: [{ origin: { x: 50, y: 50 }, initialBearing: 0 }],
      lanes: [
        {
          // Short dark hop the ship can finish before crashThreshold elapses.
          waypoints: [
            { x: 100, y: 700 },
            { x: 200, y: 700 },
          ],
          count: 1,
          speed: 120, // covers ~100px in <1s, well under crashThreshold
          interval: 1,
          startOffset: 0,
        },
      ],
      startingLives: 3,
    };
    const state = createGameState(map);
    run(state, 2);
    expect(state.arrived).toBe(1);
    expect(state.wrecked).toBe(0);
    expect(state.lives).toBe(3);
  });
});

describe('demo scene — occlusion demonstrably kills some ships', () => {
  it('runs the headland demo and wrecks at least one but not all ships', () => {
    const state = createGameState(); // DEMO_MAP
    const totalShips = state.lanes.reduce((n, l) => n + l.count, 0);

    // Run long enough for all 10 ships to spawn (1.5s interval) and transit.
    run(state, 60);

    expect(state.arrived + state.wrecked).toBe(totalShips);
    // Occlusion + phase gaps must claim some ships in the headland's shadow...
    expect(state.wrecked).toBeGreaterThan(0);
    // ...but the placement must NOT be a total wipe (watchable, solvable-ish).
    expect(state.arrived).toBeGreaterThan(0);
    // Every wreck costs exactly one life.
    expect(state.lives).toBe(10 - state.wrecked);
  });
});
