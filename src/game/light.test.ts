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
  const lamp = building('lamp', at(19, 4), SOUTH);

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
      const e = only(building('lamp', at(19, 4), SOUTH, lens));
      const point = (a: number, r: number) => [e.x + Math.cos(a) * r, e.y + Math.sin(a) * r] as const;
      expect(inBeam(e, ...point(SOUTH, range - 1))).toBe(true);
      expect(inBeam(e, ...point(SOUTH, range + 1))).toBe(false);
      expect(inBeam(e, ...point(SOUTH + halfArc - 0.01, 200))).toBe(true);
      expect(inBeam(e, ...point(SOUTH + halfArc + 0.01, 200))).toBe(false);
      expect(inBeam(e, ...point(-SOUTH, 100))).toBe(beams === 2);
      const fog = only(building('lamp', at(19, 4), SOUTH, lens), calm({ weather: 'fog' }));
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

  it('leaves a lighthouse from its lantern, one cell above its foot', () => {
    const e = only(building('lamp', at(19, 6), SOUTH));
    expect([e.x, e.y]).toEqual([780, 220]);
    expect(inBeam(e, 780, 220 + LENS.standard.range - 1)).toBe(true);
    expect(inBeam(e, 780, 220 + LENS.standard.range + 1)).toBe(false);
    const mirror = only(building('mirror', at(19, 6), SOUTH));
    expect([mirror.x, mirror.y]).toEqual([780, 260]);
    // High ground beside the foot throws no shadow; the same ground level with the lantern does.
    const foot = buildWorld(coast({ ridges: [square(840, 262, 14)] }));
    const lantern = buildWorld(coast({ ridges: [square(840, 220, 14)] }));
    const east = { ...e, bearing: 0 };
    expect(lights(east, 1000, 220, foot.occluders)).toBe(true);
    expect(lights(east, 1000, 220, lantern.occluders)).toBe(false);
  });

  it('strikes a mirror beside a lighthouse only when the beam comes round', () => {
    const tower = building('lamp', at(19, 6), 0);
    // As close as one may stand: beside the lantern, beside the foot, and just above and below.
    for (const cell of [at(20, 5), at(20, 6), at(19, 4), at(19, 7)]) {
      const [l, m] = makeEmitters([tower, building('mirror', cell)], calm()) as [Emitter, Emitter];
      let struck = 0;
      for (let k = 0; k < 64; k++) {
        l.bearing = (k / 64) * Math.PI * 2;
        updateMirrors([l, m], [], 1 / 60);
        if (m.on) struck++;
      }
      expect(struck).toBeGreaterThan(0);
      expect(struck).toBeLessThan(10);
    }
  });
});
