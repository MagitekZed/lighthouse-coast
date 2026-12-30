import { asLast, drawLeg, planOf, RUN_LEGS, runCoast } from '../game/maps/run';
import { rng } from '../game/rng';
import { newSession, type Session } from '../game/session';
import { WORLD_H, WORLD_W } from '../game/tuning';
import type { Flip, WaterId } from '../game/types';
import { DueCache, dueSpot, hersOf, type DueRoom, type DueSize } from './due';
import { bakeField, sample, type Field } from './field';
import { PlanCache } from './plan';

const LEG = RUN_LEGS.length - 1;
const COASTS = RUN_LEGS[LEG]!.map((c) => c.chart.id);
const FLIPS: readonly Flip[] = ['plain', 'across', 'down', 'round'];
const mapOf = (id: string, flip: Flip, water: WaterId = 'fair', seed = 1): ReturnType<typeof runCoast> =>
  runCoast(asLast(drawLeg(planOf({ coast: id, leg: LEG }), LEG, water, rng(seed), flip), 'ship'), 200, [], { seed, gifts: [], crew: [], pledge: null });
/** The morning of the night she sails. */
const morning = (map: ReturnType<typeof runCoast>, night = map.nights.length - 1): Session => {
  const s = newSession({ ...map, nights: map.nights.slice(night) });
  return s;
};
const plain: DueSize = () => [47, 31];
const phone: DueSize = () => [70, 47];
const roomOf = (s: Session, f: Field, over: Partial<DueRoom> = {}): DueRoom => ({
  crosses: new PlanCache().get(s.world, f, s.forecast).crosses, cross: 26, gap: 17, rim: 0, names: [], rose: null, built: s.buildings, panels: [], ...over,
});

describe('where the Great Ship is printed by day', () => {
  for (const id of COASTS) for (const flip of FLIPS) {
    it(`is beside the mouth of her own channel, clear of every cross: ${id}, ${flip}`, () => {
      for (const seed of [1, 2]) {
        const s = morning(mapOf(id, flip, 'fair', seed));
        const f = bakeField(s.world);
        const lane = hersOf(s.world, s.def)!;
        for (const [size, over] of [[plain, {}], [phone, { cross: 39, gap: 26, rim: 28 }]] as const) {
          const room = roomOf(s, f, over);
          const due = dueSpot(s.world, f, lane, size, room);
          const [hw, hh] = size(due.heading);
          expect(due.x - hw).toBeGreaterThan(room.rim);
          expect(due.x + hw).toBeLessThan(WORLD_W - room.rim);
          expect(due.y - hh).toBeGreaterThan(room.rim);
          expect(due.y + hh).toBeLessThan(WORLD_H - room.rim);
          for (const c of room.crosses) expect(Math.abs(c.x - due.x) > hw + room.cross || Math.abs(c.y - due.y) > hh + room.cross).toBe(true);
          const off = (i: number): number => Math.min(...s.world.lanes[i]!.points.map((p) => Math.hypot(p.x - due.x, p.y - due.y)));
          const her = s.world.lanes.indexOf(lane);
          for (const i of s.world.lanes.keys()) if (i !== her) expect(off(i)).toBeGreaterThan(off(her));
          expect(Math.hypot(lane.points[0]!.x - due.x, lane.points[0]!.y - due.y)).toBeLessThan(520);
          expect(sample(f.reef, due.x, due.y)).toBeGreaterThan(0);
        }
      }
    });
  }

  it('is known on uncharted water too, though how she fares there is not', () => {
    const s = newSession(mapOf(COASTS[0]!, 'plain', 'uncharted'));
    const last = morning(s.map);
    expect(hersOf(last.world, last.def)).not.toBeNull();
  });

  it('is nowhere on the other days of that coast, or on any other last night', () => {
    const map = mapOf(COASTS[0]!, 'plain');
    for (const night of [0, 1]) {
      const s = morning(map, night);
      expect(hersOf(s.world, s.def)).toBeNull();
    }
    const s = newSession({ ...map, nights: [asLast(drawLeg(planOf({ coast: COASTS[0]!, leg: LEG }), LEG, 'fair', rng(1), 'plain'), 'storm').nights.at(-1)!] });
    expect(hersOf(s.world, s.def)).toBeNull();
  });

  it('gives way to panels, names and buildings, and is only looked for again when they change', () => {
    const s = morning(mapOf(COASTS[0]!, 'plain'));
    const f = bakeField(s.world);
    const lane = hersOf(s.world, s.def)!;
    const cache = new DueCache();
    const room = roomOf(s, f);
    const free = cache.get(s.world, f, lane, plain, s.forecast, room);
    expect(cache.get(s.world, f, lane, plain, s.forecast, { ...room })).toBe(free);
    const panel = { x: free.x - 60, y: free.y - 40, w: 120, h: 80, always: true };
    const moved = cache.get(s.world, f, lane, plain, s.forecast, { ...room, panels: [panel] });
    expect(Math.abs(moved.x - free.x) >= 107 || Math.abs(moved.y - free.y) >= 71).toBe(true);
    const lamp = { kind: 'field', cell: { col: Math.floor(free.x / 40), row: Math.floor(free.y / 40) }, x: free.x, y: free.y, facing: 0 } as const;
    expect(dueSpot(s.world, f, lane, plain, { ...room, built: [lamp] })).not.toEqual(free);
  });
});
