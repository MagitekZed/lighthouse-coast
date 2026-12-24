import { describe, expect, it } from 'vitest';
import type { Emitter } from './types';
import { FOG_RANGE, LENS, OMEGA } from './tuning';
import { angleDiff } from './geometry';
import { clockBearing, inBeam, lights, makeEmitters, updateMirrors } from './light';
import { buildWorld } from './world';
import { at, building, calm, coast } from './testkit';

const SOUTH = Math.PI / 2;
const only = (b: ReturnType<typeof building>, def = calm()): Emitter => makeEmitters([b], def)[0]!;

describe('light', () => {
  const square = (x: number, y: number, r: number) =>
    [{ x: x - r, y: y - r }, { x: x + r, y: y - r }, { x: x + r, y: y + r }, { x: x - r, y: y + r }];
  // Lamp at (780, 140), looking south at a point on the lane.
  const lamp = building('lamp', at(19, 3), SOUTH);

  it('is blocked by high ground and by nothing else', () => {
    const low = buildWorld(coast({ land: [...coast().land, square(780, 380, 40)], reefs: [{ x: 780, y: 450, r: 20 }] }));
    const high = buildWorld(coast({ ridges: [square(780, 240, 30)] }));
    expect(lights(only(lamp), 780, 500, low.occluders)).toBe(true);
    expect(lights(only(lamp), 780, 500, high.occluders)).toBe(false);
    expect(lights(only(lamp), 780, 200, high.occluders)).toBe(true); // in front of the ridge
  });

  it('reaches as far and as wide as its lens says, and less in fog', () => {
    for (const lens of ['standard', 'twin', 'long'] as const) {
      const { range, halfArc, beams } = LENS[lens];
      const e = only(building('lamp', at(19, 3), SOUTH, lens));
      const point = (a: number, r: number) => [e.x + Math.cos(a) * r, e.y + Math.sin(a) * r] as const;
      expect(inBeam(e, ...point(SOUTH, range - 1))).toBe(true);
      expect(inBeam(e, ...point(SOUTH, range + 1))).toBe(false);
      expect(inBeam(e, ...point(SOUTH + halfArc - 0.01, 200))).toBe(true);
      expect(inBeam(e, ...point(SOUTH + halfArc + 0.01, 200))).toBe(false);
      expect(inBeam(e, ...point(-SOUTH, 100))).toBe(beams === 2);
      const fog = only(building('lamp', at(19, 3), SOUTH, lens), calm({ weather: 'fog' }));
      expect(fog.range).toBeCloseTo(range * FOG_RANGE);
    }
  });

  it('keeps its bearing exact after many turns', () => {
    const e = only(lamp);
    e.bearing = clockBearing(SOUTH, 8 * 500);
    expect(inBeam(e, 780, 500)).toBe(true);
    expect(Math.abs(angleDiff(clockBearing(0, 2), Math.PI / 2))).toBeLessThan(1e-9);
    expect(OMEGA * 8).toBeCloseTo(Math.PI * 2);
  });

  it('is thrown on by a mirror only while a lamp strikes it, and mirrors do not chain', () => {
    const struck = building('mirror', at(19, 8), 0);
    const chained = building('mirror', at(24, 8), SOUTH);
    // Mirrors listed first: the result must not depend on building order.
    const em = makeEmitters([chained, struck, lamp], calm());
    const [l, c, s] = [em[0]!, em[1]!, em[2]!];
    updateMirrors(em, [], 1 / 60);
    expect([l.kind, s.on, c.on]).toEqual(['lamp', true, false]);
    expect(inBeam(s, c.x, c.y)).toBe(true); // it does shine on the second mirror
    l.bearing = -SOUTH;
    updateMirrors(em, [], 1 / 60);
    expect(s.on).toBe(false);
    l.bearing = SOUTH;
    l.on = false; // no oil
    updateMirrors(em, [], 1 / 60);
    expect(s.on).toBe(false);
  });
});
