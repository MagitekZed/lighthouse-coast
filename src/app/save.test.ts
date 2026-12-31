import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { beginDay, dawnSnapshot, hold, lightLamps, newSession, place, saveSession, setDark, step, takeBoon, type SavedSession } from '../game/session';
import { at, coast, until } from '../game/testkit';
import { challengeOf } from '../game/deal';
import { DT } from '../game/tuning';
import { readChallenge, restore, saveDay, type Saved } from './save';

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

describe('a challenge saved in the middle of a night with flat water', () => {
  const oxbow = { ...CAMPAIGN.find((m) => m.rules?.flat === 'company')!, startOil: 300 };
  const s = newSession(challengeOf(oxbow, 7));
  place(s, 'lamp', at(20, 10));
  setDark(s, s.buildings[1]!.id, true);
  lightLamps(s);
  until(s, 'night');
  while (!s.night!.lure) {
    const ship = s.night!.ships[0];
    if (ship) hold(s, ship);
    step(s, DT);
    if (s.phase !== 'night') throw new Error('nobody was shown her course');
  }
  const good = JSON.stringify(saveSession(s));

  it('is read back just as it was, with the water where it had come to and the lamp still dark', () => {
    const t = readChallenge(oxbow, JSON.parse(good) as SavedSession)!;
    expect(JSON.stringify(saveSession(t))).toBe(good);
    expect(t.night!.flat).toEqual(s.night!.flat);
    expect(t.night!.flat).not.toEqual(t.night!.berth);
    expect(t.buildings[1]).toMatchObject({ dark: true, fuelled: false, nights: 7 });
  });

  it('is refused when what it says of flat water is damaged', () => {
    const harms: ((d: ReturnType<typeof JSON.parse>) => void)[] = [
      (d) => { d.night.flat.x = null; }, (d) => { delete d.night.flat.r; }, (d) => { d.night.flat = 5; }, (d) => { d.night.lure.ship = null; }, (d) => { d.buildings[1].nights = null; },
    ];
    for (const harm of harms) {
      const d = JSON.parse(good);
      harm(d);
      expect(readChallenge(oxbow, d), harm.toString()).toBeNull();
    }
  });
});
