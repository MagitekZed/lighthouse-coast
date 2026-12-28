import { describe, expect, it } from 'vitest';
import type { Building, MapDef } from './types';
import { DT, FIX_TIME, HAND_OIL, HULL, LENS, SHOALS, TIRING, TIRING_FROM } from './tuning';
import { BOONS, boonsFor, endlessNight, risingShoals, type BoonId } from './endless';
import { rulesFor } from './gifts';
import { RULES } from './rules';
import {
  beginDay, handSeconds, hold, lightLamps, newSession, nightUpkeep, place, rehearse, release, remove, retryNight,
  setFacing, setLens, step, takeBoon, type Session, type Snapshot,
} from './session';
import { at, building, calm, coast, reefAt, until } from './testkit';
import { cellAt } from './world';

const SNARE = [{ x: 500, y: 585, r: 40 }];
const DARK = coast({ reefs: SNARE, nights: [calm({ ships: [{ lane: 0, kind: 'sloop', count: 2 }] })] });
const sleep = (s: Session): void => { lightLamps(s); until(s, 'dawn', 'won', 'lost'); };
/** Everything that carries forward, without the derived world. */
const state = (s: Session) => JSON.parse(JSON.stringify({ ...s, map: 0, world: 0, dayStart: 0, night: 0 }));

describe('a sitting', () => {
  it('runs day, dusk, night, dawn, and adds up the oil', () => {
    const s = newSession(coast());
    place(s, 'lamp', at(34, 5)); // 25
    place(s, 'field', at(12, 3));
    const spent = 200 - s.oil;
    lightLamps(s);
    expect(s.phase).toBe('dusk');
    expect(s.oil).toBe(200 - spent - LENS.standard.upkeep);
    hold(s, { x: 1300, y: 480 });
    expect(s.night!.hold).toBeNull(); // not before nightfall
    until(s, 'night');
    hold(s, { x: 1300, y: 480 });
    for (let i = 0; i < 120; i++) step(s, DT); // two seconds: one oil
    release(s);
    until(s, 'dawn');
    const r = s.reports[0]!;
    expect(r).toMatchObject({ night: 0, home: 4, lost: 0, scraped: 0, earned: 20, harvest: 3, stipend: 10, sent: 0 });
    expect(r.held).toBeCloseTo(2);
    expect(s.oil).toBe(200 - spent - 2 - 1 + 33); // whole casks, no dust
    beginDay(s);
    expect([s.phase, s.nightIndex, s.night]).toEqual(['day', 1, null]);
  });

  it('brings in the harvest even where there is no stipend', () => {
    const s = newSession(coast({ stipend: 0 }));
    place(s, 'field', at(12, 3));
    sleep(s);
    expect(s.reports[0]).toMatchObject({ harvest: 3, stipend: 0 });
  });

  it('takes in what fields elsewhere send, and on a run gives no marks', () => {
    const s = newSession(coast({ nights: [calm()], sent: [5], run: { leg: 1, from: 'test', water: 'fair', seed: 1, gifts: [], crew: [], pledge: null } }));
    sleep(s);
    expect(s.reports[0]).toMatchObject({ earned: 20, harvest: 0, stipend: 10, sent: 5 });
    expect([s.phase, s.oil, s.marks]).toEqual(['won', 235, null]);
  });

  it('takes in at each dawn what is sent for that one', () => {
    const s = newSession(coast({ sent: [9, 0, 4] }));
    for (let i = 0; i < 3; i++) { sleep(s); beginDay(s); }
    expect(s.reports.map((r) => r.sent)).toEqual([9, 0, 4]);
    expect(s.oil).toBe(200 + 3 * 30 + 13);
  });

  it('refuses day work at night', () => {
    const s = newSession(coast());
    const b = place(s, 'lamp', at(34, 5))!;
    lightLamps(s);
    expect(place(s, 'lamp', at(30, 5))).toBeNull();
    expect(remove(s, b.id)).toBe(false);
    expect(setLens(s, b.id, 'twin')).toBe(false);
    setFacing(s, b.id, 2);
    expect(b.facing).toBe(0);
  });

  it('is won after the last night, with marks for how', () => {
    const map = coast({ nights: [calm()], steadyLamps: 1 });
    const s = newSession(map);
    place(s, 'lamp', at(34, 5));
    sleep(s);
    expect(s.phase).toBe('won');
    expect(s.marks).toEqual({ kept: true, allHome: true, clockwork: true, steadyHand: true });
    const t = newSession(map);
    for (const c of [34, 30]) place(t, 'lamp', at(c, 5));
    lightLamps(t);
    until(t, 'night');
    hold(t, { x: 1300, y: 480 });
    step(t, DT);
    release(t);
    until(t, 'won');
    expect(t.marks).toMatchObject({ clockwork: false, steadyHand: false });
  });

  it('is lost with the last lantern, even on the last night', () => {
    const s = newSession({ ...DARK, lives: 2 });
    sleep(s);
    expect([s.phase, s.lives, s.marks]).toEqual(['lost', 0, null]);
    expect(s.reports[0]).toMatchObject({ lost: 2, stipend: 0, harvest: 0 });
    expect(s.wrecks).toHaveLength(2);
    const t = newSession({ ...DARK, lives: 3 });
    sleep(t);
    expect([t.phase, t.lives, t.marks!.allHome]).toEqual(['won', 1, false]);
  });
});

describe('oil running short', () => {
  it('lights lamps in the order they were built, by day as at dusk', () => {
    const s = newSession(coast({ startOil: 200 }));
    const a = place(s, 'lamp', at(34, 5))!;
    const b = place(s, 'lamp', at(31, 5))!;
    setLens(s, a.id, 'twin');
    s.oil = 3; // the twin needs four
    setFacing(s, a.id, 1);
    expect([a.fuelled, b.fuelled]).toEqual([false, true]);
    lightLamps(s);
    expect([a.fuelled, b.fuelled, s.oil]).toEqual([false, true, 1]);
    expect(s.night!.emitters.map((e) => e.on)).toEqual([false, true]);
  });

  it('spends finer wicks on lamps that do burn', () => {
    const s = newSession(coast());
    const a = place(s, 'lamp', at(34, 5))!;
    const b = place(s, 'lamp', at(31, 5))!;
    setLens(s, a.id, 'twin');
    s.rules = { ...s.rules, upkeepOff: 3 };
    expect(nightUpkeep(s)).toBe(3);
    s.oil = 0;
    lightLamps(s);
    expect([a.fuelled, b.fuelled, s.oil]).toEqual([false, true, 0]);
  });

  it('shows on the chart before it is too late', () => {
    const s = newSession(coast({ reefs: SNARE, startOil: 200 }));
    place(s, 'lamp', at(10, 6), 1);
    place(s, 'lamp', at(12, 6), 1 + Math.PI);
    expect(s.forecast.trouble).toBe(0);
    s.oil = 0;
    setFacing(s, 1, 1);
    expect(s.forecast.trouble).toBe(4);
  });
});

describe('rehearsal', () => {
  it('promises exactly what building delivers', () => {
    for (const startOil of [200, 47]) {
      const s = newSession(coast({ reefs: reefAt(14), startOil, preset: [{ kind: 'lamp', cell: at(15, 6), facing: 2 }] }));
      const promise = rehearse(s, 'lamp', at(17, 6), 5);
      const built = place(s, 'lamp', at(17, 6), 5);
      expect(built).not.toBeNull();
      expect(s.forecast).toEqual(promise);
    }
  });
});

describe('going back', () => {
  const played = (): Session => {
    const s = newSession(coast({ reefs: SNARE, endless: true, lives: 99 }), 77);
    place(s, 'lamp', at(34, 5), 1);
    for (let i = 0; i < 3; i++) {
      sleep(s);
      if (s.boons[0]) takeBoon(s, s.boons[0]);
      beginDay(s);
    }
    return s;
  };

  it('survives a trip through JSON', () => {
    const s = played();
    expect(s.nightIndex).toBe(3);
    const saved = JSON.parse(JSON.stringify(s.dayStart)) as Snapshot;
    expect(saved).toEqual(s.dayStart);
    const t = newSession(s.map, saved.seed, saved);
    expect(state(t)).toEqual({ ...state(s), clock: 0, phaseT: 0 });
    // And the two play on identically.
    for (const x of [s, t]) { place(x, 'lamp', at(12, 6), 2); sleep(x); }
    expect(t.reports).toEqual(s.reports);
    expect([t.oil, t.lives]).toEqual([s.oil, s.lives]);
  });

  it('retries from the morning, sharing nothing with the day that went wrong', () => {
    const s = played();
    const morning = JSON.stringify(s.dayStart);
    setFacing(s, 1, 3);
    setLens(s, 1, 'long');
    s.gifts.push({ id: 'patron', night: 3 });
    place(s, 'buoy', at(9, 13));
    sleep(s);
    expect(JSON.stringify(s.dayStart)).toBe(morning);
    const t = retryNight(s);
    expect(t.phase).toBe('day');
    // All that is new is that the night has been begun before.
    expect(t.dayStart).toEqual({ ...JSON.parse(morning), twice: true });
    expect(t.buildings[0]).toMatchObject({ facing: 1, lens: 'standard' });
    t.gifts.push({ id: 'crews', night: 3 });
    t.buildings[0]!.facing = 5;
    expect(JSON.stringify(s.dayStart)).toBe(morning);
  });

  it('retries straight into nightfall where the coast opens at night', () => {
    const map = coast({ opensAtNight: true, preset: [{ kind: 'lamp', cell: at(34, 5), facing: 1.2 }] });
    const s = newSession(map);
    expect([s.phase, s.oil]).toEqual(['dusk', 198]);
    until(s, 'dawn');
    const t = retryNight(s);
    expect([t.phase, t.nightIndex, t.oil, t.reports.length]).toEqual(['dusk', 0, 198, 0]);
    beginDay(s);
    expect(retryNight(s).phase).toBe('day');
  });

  it('plays the same night the same way every time', () => {
    const play = (): string => {
      const s = newSession(coast({ reefs: SNARE }), 5);
      place(s, 'lamp', at(11, 6), 0.4);
      lightLamps(s);
      const log: unknown[] = [];
      while (s.phase === 'dusk' || s.phase === 'night') {
        step(s, DT);
        const n = s.night!;
        if (n.t % 9 < 3) hold(s, { x: 480 + n.t, y: 520 });
        else release(s);
        log.push(...n.events.splice(0));
      }
      return JSON.stringify([log, state(s)]);
    };
    expect(play()).toBe(play());
  });
});

describe('Watch Island', () => {
  it('raises shoals that narrow a lane but never block one', () => {
    const watch = coast({ endless: true, lives: 99, nights: [calm()] });
    const play = (): Session => {
      const s = newSession(watch, 9);
      for (let i = 0; i < 14; i++) {
        s.phase = 'dawn';
        s.boons = [];
        beginDay(s);
      }
      return s;
    };
    const s = play();
    expect(s.shoals.length).toBeGreaterThan(4);
    expect(s.shoals[0]!.from).toBeGreaterThanOrEqual(SHOALS.from);
    expect(s.world.reefs.length).toBe(s.shoals.length);
    for (const q of s.shoals) {
      const gap = Math.min(...s.world.lanes[0]!.points.map((p) => Math.hypot(p.x - q.x, p.y - q.y))) - q.r;
      expect(gap).toBeGreaterThan(HULL + 10);
      expect(gap).toBeLessThan(45);
    }
    expect(play().shoals).toEqual(s.shoals);
    const back = newSession(watch, s.seed, JSON.parse(JSON.stringify(s.dayStart)) as Snapshot);
    expect(back.shoals).toEqual(s.shoals);
    expect(back.world.reefs).toEqual(s.world.reefs);
  });

  it('raises them from the morning a coast of the campaign asks for, and on no other', () => {
    const waking = (map: MapDef): number[] => {
      const s = newSession(map, 9);
      return map.nights.map((_, i) => {
        if (i > 0) {
          s.phase = 'dawn';
          beginDay(s);
        }
        return s.shoals.length;
      });
    };
    const nights = Array.from({ length: 4 }, () => calm());
    expect(waking(coast({ nights }))).toEqual([0, 0, 0, 0]);
    expect(waking(coast({ nights, shoals: { from: 1, twice: 3 } }))).toEqual([0, 1, 2, 4]);
  });

  it('raises no shoal under a lantern that hangs over the water', () => {
    // A cape just north of the lane, so that a tower on it leans out over the shoals' ground.
    const cape = coast({
      endless: true, nights: [calm({ currentDir: -Math.PI / 2 })],
      lanes: [{ name: 'Lane', points: [{ x: 0, y: 400 }, { x: 750, y: 400 }, { x: 1480, y: 400 }] }],
    });
    const w = newSession(cape).world;
    const rise = (seed: number, b: Building[]) => risingShoals(w, cape.nights[0]!, seed, SHOALS.from, 0, b);
    let moved = 0;
    for (let seed = 1; seed < 40; seed++) {
      const [free] = rise(seed, []);
      if (!free) continue;
      const under = cellAt(free.x, free.y);
      const lamp = building('lamp', { col: under.col, row: under.row + 1 });
      for (const q of rise(seed, [lamp])) expect(Math.hypot(q.x - lamp.x, q.y - lamp.y)).toBeGreaterThanOrEqual(q.r + 29);
      if (rise(seed, [lamp])[0]?.x !== free.x) moved++;
    }
    expect(moved).toBeGreaterThan(5);
  });

  it('tires the crews from the sixth night, and never on a campaign coast', () => {
    const fixAfter = (endless: boolean, days: number): number => {
      const s = newSession(coast({ endless, lives: 99, nights: Array.from({ length: 12 }, () => calm()) }), 3);
      for (let i = 0; i < days; i++) {
        s.phase = 'dawn';
        s.boons = [];
        beginDay(s);
      }
      return s.rules.fixTime;
    };
    expect(fixAfter(true, TIRING_FROM - 1)).toBe(FIX_TIME);
    expect(fixAfter(true, TIRING_FROM + 1)).toBeCloseTo(FIX_TIME - 2 * TIRING);
    expect(fixAfter(false, TIRING_FROM + 1)).toBe(FIX_TIME);
  });

  const watch: MapDef = coast({
    endless: true, nights: [calm()],
    lanes: [coast().lanes[0]!, { ...coast().lanes[0]!, opens: 4 }, { ...coast().lanes[0]!, opens: 9 }],
  });

  it('grows within its bounds for sixty nights', () => {
    for (let seed = 1; seed < 9; seed++) {
      let before = 0;
      for (let i = 1; i <= 60; i++) {
        const d = endlessNight(watch, seed, i);
        const count = d.ships.reduce((a, c) => a + c.count, 0);
        expect(count).toBeGreaterThanOrEqual(before);
        expect(count).toBeLessThanOrEqual(18);
        before = count;
        for (const c of d.ships) {
          expect(watch.lanes[c.lane]!.opens ?? 0).toBeLessThanOrEqual(i);
          expect(c.count).toBeGreaterThan(0);
        }
        // A lane sees ships from the very night it opens.
        expect(new Set(d.ships.map((c) => c.lane)).size).toBe(i < 4 ? 1 : i < 9 ? 2 : 3);
        if (i < 3) expect(d.ships.every((c) => c.kind === 'sloop')).toBe(true);
        if (i < 5) expect(d.ships.every((c) => c.kind !== 'freighter' && d.weather === 'clear')).toBe(true);
        expect(d.currentSpeed).toBeGreaterThanOrEqual(12);
        expect(d.currentSpeed).toBeLessThanOrEqual(26);
        expect(Number.isFinite(d.currentDir)).toBe(true);
        expect(endlessNight(watch, seed, i)).toEqual(d);
      }
    }
  });

  it('offers two different gifts, and a lantern only when one is out', () => {
    for (let night = 2; night < 300; night += 3) {
      const [a, b] = boonsFor(9, night);
      expect(a).not.toBe(b);
      expect(boonsFor(9, night)).toEqual([a, b]);
      const lit = boonsFor(9, night, true);
      expect(new Set(lit).size).toBe(2);
      expect(lit).not.toContain('lantern');
    }
  });

  it('waits for the choice, and each gift does what it says', () => {
    const s = newSession({ ...watch, lives: 99 });
    for (let i = 0; i < 2; i++) { sleep(s); beginDay(s); }
    sleep(s);
    expect(s.boons).toHaveLength(2);
    beginDay(s);
    expect(s.phase).toBe('dawn');
    const missing = (Object.keys(BOONS) as BoonId[]).find((id) => !s.boons.includes(id))!;
    takeBoon(s, missing);
    expect(s.boons).toHaveLength(2);
    takeBoon(s, s.boons[0]!);
    beginDay(s);
    expect(s.phase).toBe('day');

    const t = newSession(watch);
    const { oil, lives } = t;
    for (const id of Object.keys(BOONS) as BoonId[]) {
      Object.assign(t, { phase: 'dawn', boons: [id] });
      takeBoon(t, id);
    }
    t.phase = 'day';
    expect(t.oil).toBe(oil + 30);
    expect(t.lives).toBe(lives); // never more lanterns than the coast has
    expect(t.rules).toEqual({ ...RULES, stipend: watch.stipend + 4, fixTime: FIX_TIME + 0.4, handOil: HAND_OIL * 0.75, upkeepOff: 3 });
    expect(handSeconds(t)).toBe(0); // nothing to hold
    t.buildings.push(building('lamp', at(10, 3)));
    expect(handSeconds(t)).toBeCloseTo(t.oil / (HAND_OIL * 0.75));
    lightLamps(t);
    expect(t.night!.sea.fixTime).toBe(FIX_TIME + 0.4);
    expect(t.night!.rules.handOil).toBe(HAND_OIL * 0.75);
  });

  it('works its rules out from the gifts taken, in the order they came', () => {
    const gifts = [{ id: 'crews', night: 2 }, { id: 'arms', night: 5 }, { id: 'arms', night: 8 }] as const;
    expect(rulesFor(watch, gifts, 1)).toEqual({ ...RULES, stipend: watch.stipend });
    expect(rulesFor(watch, gifts, 2).fixTime).toBe(FIX_TIME + 0.4);
    expect(rulesFor(watch, gifts, 6)).toMatchObject({ fixTime: FIX_TIME + 0.4 - TIRING - TIRING, handOil: HAND_OIL * 0.75 });
    expect(rulesFor(watch, gifts, 8).handOil).toBe(HAND_OIL * 0.75 * 0.75);
    expect(rulesFor(coast(), gifts, 8)).toEqual({ ...RULES, stipend: 10 });
  });

  it('relights a lantern after a flawless night, up to the full five', () => {
    const s = newSession(watch);
    s.lives = 3;
    sleep(s);
    expect(s.lives).toBe(4);
    const full = newSession(watch);
    sleep(full);
    expect(full.lives).toBe(5);
  });
});
