// What only comes about on a whole run: gifts, a ship that was let go and a chart turned over, all on one night.
import { describe, expect, it } from 'vitest';
import type { Flip } from './types';
import { COLS, DT, FIX_TIME, GIFT, ROWS, SHIP, TAU } from './tuning';
import { feeders } from './build';
import { flipBearing, FLIPS } from './flip';
import { forecastNight } from './forecast';
import { withGift, type GiftId } from './gifts';
import { drawLeg, RUN_LEGS, runCoast, withDerelict, type RunCoast } from './maps/run';
import { holdLight, lashLight, makeNight, nightOver, releaseLight, type Night } from './night';
import { rng } from './rng';
import { RULES, type Rules } from './rules';
import { hold, lash, lightLamps, newSession, place, release, resumeSession, saveSession, step, type Session } from './session';
import { makeShip } from './ships';
import { at, building, calm, coast, run as play } from './testkit';
import { buildWorld } from './world';

/** All that may be held at once, with the great light and without it. */
const ALL: readonly (readonly GiftId[])[] = [
  ['bearings', 'pair', 'counter', 'hall', 'afterglow', 'bells', 'glass', 'lash', 'free', 'blind', 'luck', 'fields', 'two', 'horn', 'siren'],
  ['great', 'counter', 'hall', 'afterglow', 'bells', 'free', 'luck', 'two', 'horn', 'siren'],
];
const having = (...ids: GiftId[]): Rules => ids.reduce(withGift, RULES);
const LAST = RUN_LEGS.length - 1;
const COASTS = RUN_LEGS.flatMap((cs, leg) => cs.map((c) => ({ name: c.chart.name, leg, c })));

describe('the last night of a run that let her go', () => {
  /** That night by itself, with these gifts aboard, a few of everything built and little oil left. */
  function lastNight(c: RunCoast, flip: Flip, gifts: readonly GiftId[], seed: number): Session {
    const leg = withDerelict(drawLeg(c, LAST, FLIPS.indexOf(flip) % 2 === 0 ? 'rough' : 'uncharted', rng(seed), flip));
    const map = runCoast(leg, 500, [], { seed: 1, gifts, crew: [], pledge: null, letGo: true });
    const s = newSession({ ...map, lives: 99, nights: [map.nights.at(-1)!] }, 3);
    const r = rng(seed);
    const near = (x: number, y: number): boolean => s.def.ships.some((c) => s.world.lanes[c.lane]!.points.some((q) => Math.hypot(q.x - x, q.y - y) < 260));
    for (const [kind, count] of [['lamp', 3], ['mirror', 2], ['buoy', 1], ['field', 2]] as const) {
      for (let tries = 0, n = 0; tries < 6000 && n < count; tries++) {
        const cell = at(Math.floor(r() * COLS), Math.floor(r() * ROWS));
        if ((kind === 'field' || near(cell.col * 40, cell.row * 40)) && place(s, kind, cell, r() * TAU)) n++;
      }
    }
    s.oil = 60;
    return s;
  }
  const LASTS = RUN_LEGS[LAST]!.flatMap((c) => FLIPS.map((flip) => [c.chart.name, flip, c] as const));

  it.each(LASTS)('is forecast as it comes out, whatever is aboard: %s, %s', (_, flip, c) => {
    for (const gifts of ALL) {
      const s = lastNight(c, flip, gifts, 7);
      expect(s.def.ships.at(-1)).toMatchObject({ kind: 'derelict', count: 1 });
      const f = forecastNight(s.world, s.buildings, s.def, s.rules, 48);
      let done = 0;
      const NIGHTS = 12;
      for (let seed = 0; seed < NIGHTS; seed++) {
        const n = makeNight(s.buildings, s.def, { seed, oil: 0, rules: s.rules });
        const struck = new Set<number>();
        play(s.world, n, s.buildings, 400, () => { for (const e of n.events) if (e.type === 'aground') struck.add(e.ship); n.events = []; });
        expect(nightOver(n)).toBe(true);
        expect(n.derelict).toBeDefined();
        done += struck.size;
      }
      expect(Math.abs(f.trouble - done / NIGHTS) / f.ships, gifts[0]).toBeLessThan(0.1);
    }
  }, 120_000);

  it.each(LASTS.filter((_, i) => i % 3 === 1))('goes on step for step, wherever it is put down with a lamp on her and another tied: %s, %s', (_, flip, c) => {
    for (const gifts of ALL) {
      /** Turn and turn about: her, then some other ship; and now and then the lamp is tied, not let go. */
      const steer = (x: Session): void => {
        const n = x.night;
        if (x.phase !== 'night' || !n) return;
        const go = Math.floor(n.t / 5);
        const ships = n.ships.filter((q) => (q.kind === 'derelict') === (go % 2 === 0) && (q.state === 'sailing' || q.state === 'aground'));
        if (n.t % 5 < 3 && ships[0]) hold(x, ships[0]);
        else if (go % 4 !== 1 || !lash(x)) release(x);
      };
      const trace = (x: Session): string => JSON.stringify(saveSession(x).night);
      const watch = (seed: number) => {
        const s = lastNight(c, flip, gifts, seed);
        lightLamps(s);
        const saves: { readonly from: number; readonly data: string }[] = [];
        const steps: string[] = [];
        let minded = 0;
        while (s.phase === 'dusk' || s.phase === 'night') {
          const on = s.night?.minding && s.night.ships.find((q) => q.id === s.night!.minding!.ship)?.kind === 'derelict';
          if (steps.length % 997 === 400 || (on && minded++ === 60)) saves.push({ from: steps.length, data: JSON.stringify(saveSession(s)) });
          steer(s);
          step(s, DT);
          steps.push(steps.length % 40 === 0 ? trace(s) : '');
        }
        return { s, saves, steps, minded };
      };
      // Lamps are set down by chance, and now and then none of them can reach her: then others are tried.
      let seed = 5;
      let watched = watch(seed);
      while (watched.minded <= 60 && seed < 20) watched = watch(++seed);
      const { s, saves, steps, minded } = watched;
      expect(minded).toBeGreaterThan(60);
      expect(saves.length).toBeGreaterThan(4);
      for (const { from, data } of saves) {
        const t = resumeSession(s.map, JSON.parse(data));
        for (let k = from; k < steps.length; k++) {
          steer(t);
          step(t, DT);
          if (steps[k] && trace(t) !== steps[k]) throw new Error(`${gifts[0]}: parted ways ${k - from} steps after ${from}`);
        }
        expect(JSON.stringify(saveSession(t))).toBe(JSON.stringify(saveSession(s)));
      }
    }
  }, 120_000);

  it('finds her paying nothing, whatever else pays double', () => {
    const w = buildWorld(coast());
    const rules = { ...having('siren', 'luck'), bonus: 3 };
    for (const scraped of [false, true]) {
      const n = makeNight([], calm({ ships: [{ lane: 0, kind: 'derelict', count: 1 }, { lane: 0, kind: 'sloop', count: 1 }] }), { seed: 1, oil: 0, rules });
      play(w, n, [], 400, () => { for (const x of n.ships) x.scraped = scraped; });
      expect([n.home, n.derelict]).toEqual([2, scraped ? 'scraped' : 'home']);
      expect(n.earned).toBe((SHIP.sloop.pay + 3) * 2 * (scraped ? 2 : 1));
    }
  });
});

describe('a derelict among gifts', () => {
  const w = buildWorld(coast());
  const [one, two] = [building('lamp', at(15, 4)), building('lamp', at(23, 4))];
  const meeting = (rules: Rules, x = 620): Night => {
    const n = { ...makeNight([one, two], calm({ ships: [], currentSpeed: 0 }), { seed: 1, oil: 100, rules }), arrivals: [{ t: 9999, lane: 0, kind: 'sloop' as const }] };
    n.ships = [{ ...makeShip(w, 1, 'derelict', 0), s: x, x, y: 480, offY: -20, fix: 0 }];
    return n;
  };
  const take = (n: Night, seconds: number): void => {
    const ship = n.ships[0]!;
    holdLight(w, n, ship, one.id);
    play(w, n, [one, two], seconds, () => holdLight(w, n, ship));
  };

  it('is pulled off the rocks by a lamp that stays on her, with the first seconds of the hold free besides', () => {
    const n = meeting(having('two', 'free'));
    const ship = n.ships[0]!;
    Object.assign(ship, { state: 'aground', scraped: true });
    take(n, 1.5);
    releaseLight(n);
    expect([ship.state, n.oil, n.minding?.ship]).toEqual(['aground', 100, ship.id]);
    // She needs three seconds of light, and gets the rest of them from nobody's hand.
    play(w, n, [one, two], 3.5);
    expect([ship.state, n.oil]).toEqual(['sailing', 100]);
    // Not a second more is given to the lamp until it is back in step.
    expect(n.emitters[0]!.free).toBeLessThan(GIFT.freeHold - 1);
  });

  it('is left to one lamp by the clock and another by the rope, and forgets both in half the usual time', () => {
    const n = meeting(having('two', 'lash'), 900);
    const ship = n.ships[0]!;
    holdLight(w, n, ship, two.id);
    play(w, n, [one, two], 1, () => holdLight(w, n, ship));
    lashLight(n);
    expect(n.lashed?.emitter).toBe(two.id);
    Object.assign(ship, { s: 620, x: 620 });
    take(n, 1.5);
    releaseLight(n);
    expect([n.minding?.emitter, n.lashed?.emitter]).toEqual([one.id, two.id]);
    expect(ship.fix).toBeCloseTo(FIX_TIME * SHIP.derelict.keeps, 1);
    play(w, n, [one, two], GIFT.linger + 0.1);
    expect([n.minding, n.lashed?.emitter]).toEqual([null, two.id]);
  });

  it('hears the horn, but keeps her course for half as long by it', () => {
    const near = buildWorld(coast({ harbour: at(17, 6) }));
    const n = meeting(having('horn'), 660);
    n.emitters.length = 0;
    n.ships.push({ ...makeShip(near, 2, 'freighter', 0), s: 660, x: 660, y: 500 });
    for (const s of n.ships) s.fix = 0;
    n.t = 8 - DT;
    play(near, n, [], DT);
    const [she, other] = n.ships.map((s) => s.fix);
    expect(other).toBeCloseTo(FIX_TIME, 1);
    expect(she).toBeCloseTo(other! / 2, 6);
  });
});

describe('gifts on a chart turned over', () => {
  it.each(COASTS)('carry the horn as far, and the water as hard: $name on leg $leg', ({ c, leg }) => {
    const plain = drawLeg(c, leg, 'rough', rng(2), 'plain');
    const nights = FLIPS.map((flip) => {
      const w = buildWorld(runCoast({ ...plain, flip }, 0, [], { seed: 1, gifts: [], crew: [], pledge: null }));
      return plain.nights.map((def) => forecastNight(w, [], { ...def, currentDir: flipBearing(flip, def.currentDir) }, having('horn', 'siren')).trouble);
    });
    for (const turned of nights) turned.forEach((x, i) => expect(x).toBeCloseTo(nights[0]![i]!, 6));
  }, 30_000);

  it.each(COASTS)('find lighthouses to stand beside the fields, wherever those have moved to: $name on leg $leg', ({ c, leg }) => {
    for (const flip of FLIPS) {
      const map = runCoast(drawLeg(c, leg, 'rough', rng(2), flip), 500, [], { seed: 1, gifts: ['fields'], crew: [], pledge: null });
      const s = newSession(map);
      s.boons = [];
      const field = [...s.world.meadowCells].map((k) => at(k % COLS, Math.floor(k / COLS)))
        .find((cell) => place(s, 'field', cell))!;
      expect(field, flip).toBeDefined();
      const beside = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => at(field.col + x, field.row + y)));
      const lamp = beside.map((cell) => place(s, 'lamp', cell)).find((b) => b !== null)!;
      expect(lamp, flip).toBeDefined();
      expect(feeders(s.buildings, lamp, s.rules)).toHaveLength(1);
    }
  });
});
