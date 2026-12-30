import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { newSession } from '../game/session';
import { bakeField, sample } from './field';
import { lanePlans, PlanCache } from './plan';
import { placeShares, ShareCache, type ShareSize } from './shares';

const night = (map: (typeof CAMPAIGN)[number], n: number): ReturnType<typeof newSession> =>
  newSession({ ...map, nights: map.nights.slice(n), opensAtNight: false, preset: [] }, 3);

describe.each([...CAMPAIGN, LONG_WATCH])('forecast marks on $name', (map) => {
  // A large window, and a phone, where the figures are three times the size beside the coast.
  it.each<[string, ShareSize]>([
    ['large', { high: 25, wide: 0.57, cross: 26, rim: 0 }],
    ['small', { high: 65, wide: 0.57, cross: 39, rim: 28 }],
  ])('never print one share over another or over a cross: %s', (_name, size) => {
    for (let n = 0; n < map.nights.length; n++) {
      const s = night(map, n);
      const f = bakeField(s.world);
      const crosses = lanePlans(s.world, f, s.forecast).flatMap((l) => l.crosses);
      const notes = placeShares(crosses, size, s.world, f, []);
      if (crosses.length > 0) expect(notes.length).toBeGreaterThan(0);
      const hw = (t: number): number => (`${t}%`.length * size.wide * size.high) / 2;
      const hh = size.high * 0.42;
      notes.forEach((a, i) => {
        for (const b of notes.slice(i + 1)) expect(Math.abs(a.x - b.x) > hw(a.share) + hw(b.share) || Math.abs(a.y - b.y) > hh * 2).toBe(true);
        for (const c of crosses) expect(Math.abs(a.x - c.x) > hw(a.share) + size.cross * 0.7 || Math.abs(a.y - c.y) > hh + size.cross * 0.7).toBe(true);
      });
    }
  });

  it('leave the ground of another mark alone', () => {
    const s = night(map, map.nights.length - 1);
    const f = bakeField(s.world);
    const { crosses } = new PlanCache().get(s.world, f, s.forecast);
    const size: ShareSize = { high: 25, wide: 0.57, cross: 26, rim: 0 };
    const [first] = placeShares(crosses, size, s.world, f, []);
    if (!first) return;
    const taken = { x: first.x - 30, y: first.y - 15, w: 60, h: 30 };
    for (const n of placeShares(crosses, { ...size, taken }, s.world, f, [])) expect(Math.abs(n.x - first.x) >= 30 || Math.abs(n.y - first.y) >= 15).toBe(true);
  });

  it('stand to seaward of what they mark', () => {
    const s = night(map, map.nights.length - 1);
    const f = bakeField(s.world);
    for (const c of lanePlans(s.world, f, s.forecast).flatMap((l) => l.crosses)) {
      expect(Math.min(sample(f.land, c.x, c.y), sample(f.reef, c.x, c.y))).toBeGreaterThan(4);
    }
  });
});

describe('what is printed of a forecast', () => {
  it('is worked out once for each forecast, however often it is drawn', () => {
    const s = night(CAMPAIGN[1]!, 1);
    const f = bakeField(s.world);
    const plans = new PlanCache();
    const told = plans.get(s.world, f, s.forecast);
    expect(plans.get(s.world, f, s.forecast)).toBe(told);
    expect(told.lanes).toEqual(lanePlans(s.world, f, s.forecast));
    expect(plans.get(s.world, f, { lanes: s.forecast.lanes })).not.toBe(told);
    const shares = new ShareCache();
    const size = (high: number): ShareSize => ({ high, wide: 0.57, cross: 26, rim: 0 });
    const notes = shares.get(told.crosses, size(25), s.world, f, []);
    expect(shares.get(told.crosses, size(25), s.world, f, [])).toBe(notes);
    expect(shares.get(told.crosses, size(40), s.world, f, [])).not.toBe(notes);
  });
});
