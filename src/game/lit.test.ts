import { describe, it, expect } from 'vitest';
import { isLit, inArc, type Cone } from './lit';
import { expandPolygon } from './Occluder';
import type { LampConfig, OccluderEdge } from './types';
import { createGameState, update } from './GameState';
import { DEFAULT_LAMP } from './maps/demo';
import { FIXED_DT } from './loop';

// Headless: NO pixi.js, NO src/render import. This file is the proof the
// architecture boundary holds and the signature mechanic is correct.

const LAMP: LampConfig = {
  beamCount: 2,
  halfArc: (20 * Math.PI) / 180,
  range: 500,
  sweepSpeed: 0.9,
};

const NO_OCC: OccluderEdge[] = [];

describe('isLit — the authoritative three-clause test', () => {
  it('lights a point inside the forward wedge, in range, with clear LoS', () => {
    const cone: Cone = { origin: { x: 0, y: 0 }, bearing: 0, lamp: LAMP };
    expect(isLit({ x: 100, y: 0 }, [cone], NO_OCC)).toBe(true);
  });

  it('does NOT light a point outside the arc', () => {
    const cone: Cone = { origin: { x: 0, y: 0 }, bearing: 0, lamp: LAMP };
    // Straight down (π/2) is far outside a 20° wedge facing +x.
    expect(isLit({ x: 0, y: 100 }, [cone], NO_OCC)).toBe(false);
  });

  it('does NOT light a point beyond range even if in arc', () => {
    const cone: Cone = { origin: { x: 0, y: 0 }, bearing: 0, lamp: LAMP };
    expect(isLit({ x: 600, y: 0 }, [cone], NO_OCC)).toBe(false);
  });

  // (b) the opposed wedge of a DOUBLE-ENDED beam lights its point.
  it('lights a point in the OPPOSED wedge of a double-ended beam', () => {
    const cone: Cone = { origin: { x: 0, y: 0 }, bearing: 0, lamp: LAMP };
    // Behind the lamp (facing -x). Single-ended would miss this; double-ended hits.
    expect(isLit({ x: -100, y: 0 }, [cone], NO_OCC)).toBe(true);
    // Sanity: a single-ended lamp would NOT light it.
    const single: Cone = {
      origin: { x: 0, y: 0 },
      bearing: 0,
      lamp: { ...LAMP, beamCount: 1 },
    };
    expect(isLit({ x: -100, y: 0 }, [single], NO_OCC)).toBe(false);
  });

  // (a) a point in arc + range but BLOCKED by an occluder reads unlit.
  it('does NOT light a point blocked by a terrain occluder', () => {
    const cone: Cone = { origin: { x: 0, y: 0 }, bearing: 0, lamp: LAMP };
    // A wall between the lamp (0,0) and the point (100,0).
    const wall = expandPolygon([
      { x: 40, y: -20 },
      { x: 60, y: -20 },
      { x: 60, y: 20 },
      { x: 40, y: 20 },
    ]);
    // Without the wall: lit. With it: blocked.
    expect(isLit({ x: 100, y: 0 }, [cone], NO_OCC)).toBe(true);
    expect(isLit({ x: 100, y: 0 }, [cone], wall)).toBe(false);
  });

  // (c) wrap-around at the 0/2π seam: a beam near 2π still lights a point near 0.
  it('handles arc wrap-around at the 0/2π seam', () => {
    const cone: Cone = {
      origin: { x: 0, y: 0 },
      bearing: Math.PI * 2 - 0.05, // just shy of a full turn, ~ facing +x
      lamp: LAMP,
    };
    expect(inArc({ x: 100, y: 0 }, cone)).toBe(true);
    expect(isLit({ x: 100, y: 0 }, [cone], NO_OCC)).toBe(true);
  });

  it('a point is lit if ANY cone lights it', () => {
    const facingUp: Cone = {
      origin: { x: 0, y: 0 },
      bearing: -Math.PI / 2,
      lamp: LAMP,
    };
    const facingRight: Cone = {
      origin: { x: 0, y: 0 },
      bearing: 0,
      lamp: LAMP,
    };
    const p = { x: 100, y: 0 }; // only facingRight covers this
    expect(isLit(p, [facingUp], NO_OCC)).toBe(false);
    expect(isLit(p, [facingUp, facingRight], NO_OCC)).toBe(true);
  });
});

describe('sweep — identical speed, phase-staggered by initial bearing', () => {
  it('two lights at the same speed keep a stable bearing offset (different rhythms)', () => {
    const state = createGameState();
    expect(state.lighthouses.length).toBe(2);
    const a = state.lighthouses[0]!;
    const b = state.lighthouses[1]!;
    const initialOffset = b.bearing - a.bearing;
    expect(initialOffset).not.toBe(0); // different initial bearings

    for (let i = 0; i < 300; i++) update(state, FIXED_DT);

    // Offset (mod 2π) is preserved => identical speed; only phase differs.
    const TAU = Math.PI * 2;
    const wrap = (x: number): number => ((x % TAU) + TAU) % TAU;
    expect(wrap(b.bearing - a.bearing)).toBeCloseTo(wrap(initialOffset), 5);
  });

  it('advances bearing by sweepSpeed * dt and wraps at 2π', () => {
    const state = createGameState();
    const lh = state.lighthouses[0]!;
    const start = lh.bearing;
    update(state, FIXED_DT);
    expect(lh.bearing).toBeCloseTo(
      (start + DEFAULT_LAMP.sweepSpeed * FIXED_DT) % (Math.PI * 2),
      6,
    );
  });
});
