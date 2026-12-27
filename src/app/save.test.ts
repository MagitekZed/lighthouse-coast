import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { beginDay, dawnSnapshot, lightLamps, newSession, place, takeBoon } from '../game/session';
import { at, coast, until } from '../game/testkit';
import { restore, saveDay, type Saved } from './save';

const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('a saved coast', () => {
  it('loads just as it was, by day and at dawn, on every coast', () => {
    for (const def of [...CAMPAIGN, LONG_WATCH]) {
      // One coast opens too poor to build anything on its first day.
      const map = { ...def, opensAtNight: false, startOil: 60 };
      const s = newSession(map);
      const foot = s.world.ground.findIndex((g, k) => g === 'land' && place(s, 'lamp', at(k % 40, Math.floor(k / 40)), 2) !== null);
      expect(foot).toBeGreaterThan(-1);
      const day = json(saveDay(s));
      const again = restore(map, day)!;
      expect(saveDay(again)).toEqual(day);
      expect(again.forecast).toEqual(s.forecast);
      const dawn: Saved = json({ morning: { ...dawnSnapshot(s), dawn: [] }, today: null });
      const back = restore(map, dawn)!;
      expect(back.phase).toBe('dawn');
      expect(dawnSnapshot(back)).toEqual(dawn.morning);
    }
  });

  it('comes back at the dawn report, gifts and all, and plays on the same', () => {
    const map = coast({ endless: true, lives: 99 });
    const s = newSession(map, 5);
    expect(place(s, 'lamp', at(34, 5), 1)).not.toBeNull();
    for (let i = 0; i < 3; i++) {
      lightLamps(s);
      until(s, 'dawn');
      if (i < 2) beginDay(s);
    }
    expect(s.boons).toHaveLength(2);
    const t = restore(map, json({ morning: dawnSnapshot(s), today: null }))!;
    expect(t.boons).toEqual(s.boons);
    for (const x of [s, t]) { takeBoon(x, x.boons[0]!); beginDay(x); }
    expect(t.forecast).toEqual(s.forecast);
    expect(t.dayStart).toEqual(s.dayStart);
  });

  it('is refused, not fatal, when damaged', () => {
    const junk = [null, undefined, 5, 'x', [], {}, { morning: {} }];
    for (const x of junk) expect(restore(coast(), x as unknown as Saved)).toBeNull();
  });
});
