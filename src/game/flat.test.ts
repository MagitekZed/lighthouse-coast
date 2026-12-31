import { describe, expect, it } from 'vitest';
import type { Building, Ship } from './types';
import { DT, FLAT, FOUNDER, SHIP } from './tuning';
import { berthOf, companyOf, elsewhere, hushed, inFlat, liesAt, moveFlat, tomorrow, type Flat } from './flat';
import { forecastNight } from './forecast';
import { CAMPAIGN } from './maps';
import { CALDER } from './maps/calder';
import { knowHours, makeNight, nightOver, pullOf, settled, stepNight, type Night } from './night';
import { RULES } from './rules';
import { beginDay, hold, lightLamps, newSession, nightUpkeep, place, rehearse, release, resumeSession, saveSession, setDark, setFacing, step, type Session } from './session';
import { makeShip, sail } from './ships';
import { seaOf } from './hours';
import { signalsNow, tell } from './signals';
import { at, building, calm, coast, json, until } from './testkit';
import { buildWorld, hazardDistance } from './world';

const w = buildWorld(coast());
const lit = (col: number, over: Partial<Building> = {}): Building => ({ ...building('lamp', at(col, 7)), nights: 1, ...over });
const RULED = { ...RULES, flat: 'company' as const };
const far = (p: { x: number; y: number }, q: { x: number; y: number }): number => Math.hypot(p.x - q.x, p.y - q.y);
const lampsOf = (s: Session): Building[] => s.buildings.filter((b) => b.kind === 'lamp');

describe('the lamp that flat water keeps company with', () => {
  const by = (...lamps: Building[]): Building | null => companyOf(lamps, 'company');
  it('is the one that has burned the most nights running, or the oldest of several', () => {
    const [a, b, c] = [lit(10), lit(20), lit(30, { nights: 3 })];
    expect(by(a, b)).toBe(a);
    expect(by(b, a)).toBe(a);
    expect(by(a, b, c)).toBe(c);
    expect(by({ ...a, nights: 0 }, b)).toBe(b);
    expect(by(lit(10, { nights: undefined as never }), building('mirror', at(12, 6)))?.x).toBe(420);
  });

  it('burns tonight', () => {
    const [a, b] = [lit(10, { nights: 5 }), lit(20)];
    expect(by({ ...a, fuelled: false }, b)).toBe(b);
    expect(by({ ...a, dark: true }, b)).toBe(b);
    expect(by({ ...a, dark: true }, { ...b, fuelled: false }, building('mirror', at(12, 6)), building('buoy', at(20, 14)))).toBeNull();
    expect(companyOf([a, b], 'none')).toBeNull();
    // All of them burn again tomorrow, whatever was done today.
    expect(tomorrow([{ ...a, nights: 0, dark: true, fuelled: false }, b]).map((x) => companyOf([x], 'company')?.id)).toEqual([a.id, b.id]);
  });
});

describe('where flat water lies', () => {
  it('is on the open water nearest to its lamp, whether ships sail there or not', () => {
    const s = newSession(CALDER);
    for (let col = 1; col < 39; col += 3) for (let row = 1; row < 24; row += 3) {
      const { x, y } = building('lamp', at(col, row));
      const p = berthOf(s.world, { x, y })!;
      expect(hazardDistance(s.world, p.x, p.y)).toBeGreaterThanOrEqual(FLAT.room);
      // Nothing as open is nearer by more than the grid it is looked for on.
      for (let k = 0; k < 40 && far(p, { x, y }) > 21; k++) {
        const q = { x: x + Math.cos(k) * (far(p, { x, y }) - 21), y: y + Math.sin(k) * (far(p, { x, y }) - 21) };
        if (q.x > 20 && q.x < 1580 && q.y > 20 && q.y < 980) expect(hazardDistance(s.world, q.x, q.y)).toBeLessThan(FLAT.room + 29);
      }
    }
    // The water behind the Holm is nobody's way on the first night.
    expect(berthOf(s.world, building('lamp', at(21, 23)))!.y).toBeGreaterThan(720);
  });

  it('is an exact mirror on a chart that is an exact mirror', () => {
    const both = buildWorld(coast({ land: [[{ x: -10, y: -10 }, { x: 1610, y: -10 }, { x: 1610, y: 300 }, { x: -10, y: 300 }]], harbour: { col: 20, row: 5 } }));
    for (const x of [300, 520, 700]) expect(berthOf(both, { x, y: 280 })).toEqual({ x, y: expect.any(Number) as number });
  });

  it('is somewhere else by what may be done with one lamp', () => {
    const [a, b, c] = [lit(10, { nights: 3 }), lit(20, { nights: 2 }), lit(30)];
    const all = [a, b, c];
    const to = (x: Building, among = all) => elsewhere(w, among, x, 'company');
    expect(liesAt(w, all, 'company')).toEqual({ ...berthOf(w, a), r: FLAT.radius });
    expect(to(a)).toEqual({ at: berthOf(w, b), when: 'dark' });
    expect(to(b)).toEqual({ at: berthOf(w, b), when: 'longest' });
    const out = { ...a, dark: true, fuelled: false };
    expect(to(out, [out, b, c])).toEqual({ at: berthOf(w, a), when: 'lit' });
    expect(to(b, [out, b, c])).toEqual({ at: berthOf(w, c), when: 'dark' });
    // Where there is only one it can go nowhere.
    expect(to(a, [a])).toBeNull();
    expect(elsewhere(w, all, a, 'none')).toBeNull();
    expect(to(building('mirror', at(12, 6)))).toBeNull();
  });
});

describe('how flat water moves', () => {
  const a = { x: 300, y: 600 };
  it('goes to a light in the hand, and slowly home', () => {
    const f = { ...a, r: FLAT.radius };
    expect(moveFlat(w, f, a, { x: 700, y: 600, v: FLAT.follow }, 1).x).toBeCloseTo(a.x + FLAT.follow);
    expect(moveFlat(w, { ...f, x: a.x + 200 }, a, null, 1).x).toBeCloseTo(a.x + 200 - FLAT.home);
    expect(moveFlat(w, f, a, null, 1)).toBe(f);
  });

  it('is never led ashore', () => {
    let f: Flat = { ...a, r: FLAT.radius };
    for (let k = 0; k < 60 * 60; k++) {
      f = moveFlat(w, f, a, { x: 700, y: 100, v: FLAT.follow }, DT);
      expect(hazardDistance(w, f.x, f.y)).toBeGreaterThan(0);
    }
    expect(f.x).toBeGreaterThan(a.x + 100);
  });

  /** A night with one lamp and no ships but those given, and the lamp pointing away. */
  const watch = (ships: Ship[] = []): { n: Night; lamp: Building; run: (time: number) => void } => {
    const lamp = lit(10, { facing: Math.PI });
    const n = makeNight([lamp], calm({ ships: [{ lane: 0, kind: 'sloop', count: 1 }] }), { seed: 1, oil: 50, rules: RULED });
    Object.assign(n, { arrivals: [{ t: 9999, lane: 0, kind: 'sloop' }], ships });
    knowHours(w, n, [lamp]);
    return { n, lamp, run: (time) => { for (let t = 0; t < time; t += DT) stepNight(w, n, [lamp], DT); } };
  };

  it('follows no lamp that turns by itself, and answers one as soon as it is taken up', () => {
    const { n, lamp, run } = watch();
    const home = n.flat!;
    run(5);
    expect(n.flat).toEqual(home);
    const target = { x: home.x + 60, y: home.y };
    n.hold = { emitter: lamp.id, target };
    Object.assign(n.emitters[0]!, { held: true, bearing: Math.PI });
    expect(settled(n)).toBe(false);
    expect(pullOf(w, n)).toEqual(target);
    run(DT);
    expect(n.flat!.x).toBeGreaterThan(home.x);
    run(1);
    expect(settled(n)).toBe(true);
    // It showed nobody anything, so it goes home at once.
    const led = n.flat!.x;
    Object.assign(n.emitters[0]!, { held: false });
    n.hold = null;
    run(0.5);
    expect(n.flat!.x).toBeLessThan(led);
  });

  it('goes after a ship that a light in the hand has found, for a while after it is let go', () => {
    const ship: Ship = { ...makeShip(w, 1, 'sloop', 0), fix: 9 };
    const { n, run } = watch([ship]);
    ship.s = n.flat!.x + FLAT.radius + 60;
    run(DT);
    const s = { night: n, phase: 'night', world: w } as unknown as Session;
    hold(s, { x: ship.x, y: ship.y });
    while (!n.lure) run(DT);
    release(s);
    const from = { ...n.flat! };
    const near = far(from, ship);
    run(FLAT.lure - 1);
    expect(n.flat!.x - from.x).toBeGreaterThan((FLAT.lure - 2) * SHIP.sloop.speed);
    expect(far(n.flat!, ship)).toBeLessThan(near);
    run(1.1);
    expect(n.lure).toBeNull();
    const to = n.flat!.x;
    run(1);
    expect(n.flat!.x).toBeCloseTo(to - FLAT.home, 0);
  });
});

describe('what flat water does', () => {
  const flat = { x: 760, y: 500, r: FLAT.radius };
  const lamp = building('lamp', at(18, 7), Math.PI / 2);
  const emitters = makeNight([lamp], calm(), { seed: 1, oil: 0 }).emitters;
  const bell = (x: number) => ({ x, y: 500, awake: 0 });
  const adrift = (x: number, over: Partial<Ship> = {}): Ship => ({ ...makeShip(w, 1, 'sloop', 0), s: x, x, fix: 0, lostFor: 5, ...over });

  it('lets neither light nor bell nor horn reach a ship, and silences bells near by', () => {
    const now = { ...signalsNow(w, emitters, [bell(740)], DT), horn: { x: 760, y: 500, far: 300 } };
    const ship = adrift(745);
    tell(now, ship);
    expect(ship).toMatchObject({ flat: false, lit: true, heard: true, called: true });
    tell({ ...now, flat }, ship);
    expect(ship).toMatchObject({ flat: true, lit: false, heard: false, called: false });
    // A ship outside it hears nothing of a bell that lies near it, but is lit as ever.
    const out = adrift(flat.x - FLAT.radius - 1);
    tell({ ...now, bells: [bell(out.x)], flat }, out);
    expect(out).toMatchObject({ flat: false, heard: false });
    expect(hushed(flat, bell(flat.x + FLAT.hush * FLAT.radius + 1))).toBe(false);
  });

  it('lets no cross bearing taken before it count for one taken after', () => {
    const rules = { ...RULES, crossFix: 2 };
    const now = signalsNow(w, emitters, [], DT, rules);
    const ship = adrift(745, { lamps: [77, 0], since: [0, 99] });
    for (let t = 0; t < 30; t += DT) tell({ ...now, flat }, ship);
    expect(ship.crossed).toBe(false);
    tell(now, ship);
    expect(ship).toMatchObject({ lit: true, crossed: false });
  });

  it('carries nobody off, while the tide has her again at its edge', () => {
    const sea = seaOf(calm());
    const ship = adrift(flat.x + 60, { flat: true });
    let k = 0;
    while (inFlat(flat, ship)) {
      expect(ship.offY).toBe(0);
      tell({ ...signalsNow(w, [], [], DT), flat }, ship);
      if (!ship.flat) break;
      sail(w, sea, ship, DT);
      if (++k > 9999) throw new Error('she never came off');
    }
    // Her crew have not found their course on it: she comes off as lost as she went on.
    expect(ship.fix).toBe(0);
    tell({ ...signalsNow(w, [], [], DT), flat }, ship);
    sail(w, sea, ship, DT);
    expect(ship.offY).toBeCloseTo(calm().currentSpeed * DT);
  });

  it('keeps a ship aground just as she is', () => {
    const ship = adrift(flat.x, { state: 'aground', groundT: 4, refloatT: 1, flat: true });
    for (let t = 0; t < FOUNDER * 3; t += DT) sail(w, seaOf(calm()), ship, DT);
    expect(ship).toMatchObject({ state: 'aground', groundT: 4, refloatT: 1 });
  });

  it('stays with a ship aground once it has been led over her, and the boats fetch her though others are still out', () => {
    const a = lit(18);
    const n: Night = { ...makeNight([a], calm(), { seed: 1, oil: 0, rules: RULED }), arrivals: [] };
    knowHours(w, n, [a]);
    const berth = n.berth!;
    // Led away from its lamp until its edge is just over her, and let go.
    n.flat = { ...berth, x: berth.x + 100 };
    const her = { ...adrift(berth.x + 215), y: berth.y, state: 'aground' as const, scraped: true };
    n.ships = [her, { ...adrift(berth.x - 300), id: her.id + 1 }];
    for (let t = 0; t < FLAT.boats - 1; t += DT) stepNight(w, n, [a], DT);
    expect(n.flat.x).toBeGreaterThan(berth.x + 99);
    expect(her).toMatchObject({ state: 'aground', groundT: 0 });
    for (let t = 0; t < 2; t += DT) stepNight(w, n, [a], DT);
    expect(n).toMatchObject({ home: 1, scraped: 1, lost: 0 });
    expect(n.flat.x).toBeLessThan(berth.x + 99);
  });

  it('gives her up to the boats, so that every night ends', () => {
    const a = lit(18);
    const n: Night = { ...makeNight([a], calm(), { seed: 1, oil: 0, rules: RULED }), arrivals: [] };
    knowHours(w, n, [a]);
    n.ships = [{ ...adrift(n.flat!.x), y: n.flat!.y, state: 'aground', scraped: true }];
    let t = 0;
    for (; !nightOver(n) && t < 60; t += DT) stepNight(w, n, [a], DT);
    expect(t).toBeLessThan(FLAT.boats + 3);
    expect(n).toMatchObject({ home: 1, scraped: 1, lost: 0, earned: 3 });
  });
});

describe('leaving a lamp dark', () => {
  it('saves its oil, sends flat water to the next, begins its count again, and lasts one night', () => {
    const s = newSession(CALDER);
    const [a, b] = lampsOf(s) as [Building, Building];
    const before = nightUpkeep(s);
    expect(setDark(s, a.id, true)).toBe(true);
    expect(nightUpkeep(s)).toBe(before - 2);
    expect(a.fuelled).toBe(false);
    expect(companyOf(s.buildings, 'company')).toBe(b);
    lightLamps(s);
    expect(s.night!.flat).toEqual({ ...berthOf(s.world, b), r: FLAT.radius });
    until(s, 'dawn');
    beginDay(s);
    const [c, d] = lampsOf(s) as [Building, Building];
    expect([c, d].map((x) => [x.nights, x.dark, x.fuelled])).toEqual([[0, undefined, true], [1, undefined, true]]);
    expect(companyOf(s.buildings, 'company')).toBe(d);
  });

  it('is taken back as freely, and is not for a mirror or a coast without flat water', () => {
    const s = newSession(CALDER);
    const was = s.forecast;
    const [{ id }] = lampsOf(s) as [Building];
    setDark(s, id, true);
    expect(s.forecast).not.toEqual(was);
    setDark(s, id, false);
    expect(s.forecast).toEqual(was);
    expect(setDark(s, s.buildings.find((b) => b.kind === 'buoy')!.id, true)).toBe(false);
    const dry = newSession({ ...CALDER, rules: { flat: 'none' } });
    expect(setDark(dry, id, true)).toBe(false);
    expect(dry.buildings[0]!.fuelled).toBe(true);
  });

  it('sends flat water to a younger lamp once the older ones have each been dark for a night', () => {
    const s = newSession({ ...CALDER, lives: 99 });
    s.oil = 200;
    const own = place(s, 'lamp', at(15, 23))!;
    const away = berthOf(s.world, own)!;
    const nights: (number | undefined)[] = [];
    for (const dark of [null, 0, 1]) {
      if (dark !== null) setDark(s, lampsOf(s)[dark]!.id, true);
      nights.push(companyOf(s.buildings, 'company')?.id);
      lightLamps(s);
      until(s, 'dawn', 'lost');
      expect(s.phase).toBe('dawn');
      beginDay(s);
    }
    expect(nights).toEqual([1, 2, 4]);
    expect(liesAt(s.world, s.buildings, 'company')).toMatchObject(away);
  });
});

describe('the forecast with flat water', () => {
  it('is what the nights turn out to be, if nobody lifts a hand', () => {
    const off: number[] = [];
    for (const [i, dark] of [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]] as const) for (const turn of [0, 2]) {
      const s = newSession(CALDER);
      s.def = CALDER.nights[i]!;
      for (const [k, b] of lampsOf(s).entries()) Object.assign(b, { facing: b.facing + turn, ...(dark && k === 0 && { dark: true, fuelled: false }) });
      const { trouble } = forecastNight(s.world, s.buildings, s.def, s.rules);
      let struck = 0;
      for (let seed = 0; seed < 40; seed++) {
        const n = makeNight(s.buildings, s.def, { seed, oil: 0, rules: s.rules });
        while (!nightOver(n)) stepNight(s.world, n, s.buildings, 1 / 30);
        struck += new Set(n.events.flatMap((e) => (e.type === 'aground' ? [e.ship] : []))).size / 40;
      }
      off.push(Math.abs(struck - trouble));
    }
    expect(Math.max(...off)).toBeLessThan(0.7);
    expect(off.reduce((a, b) => a + b, 0) / off.length).toBeLessThan(0.3);
  }, 60_000);

  it('changes with a lamp that is only tried, where that one leaves no oil for the old', () => {
    const s = newSession(CALDER);
    s.oil = 60;
    const tried = rehearse(s, 'lamp', at(15, 23), 0);
    place(s, 'lamp', at(15, 23), 0);
    expect(s.forecast).toEqual(tried);
  });

  it('finds the first night safe but for flat water', () => {
    const s = newSession(CALDER);
    expect(s.forecast.trouble).toBeGreaterThan(1);
    expect(forecastNight(s.world, s.buildings, s.def, { ...s.rules, flat: 'none' }).trouble).toBeLessThan(0.1);
  });
});

it('plays on step for step after a night with flat water is put down and taken up again, a light held and the water away from its lamp', () => {
  const s = newSession(CALDER, 11);
  setFacing(s, s.buildings[0]!.id, 1.2);
  lightLamps(s);
  const steer = (x: Session): void => {
    const ship = x.night!.ships[0];
    if (x.phase === 'night' && ship && x.night!.t % 9 < 4) hold(x, { x: ship.x, y: ship.y });
    else release(x);
  };
  while (!(s.phase === 'night' && s.night!.hold && s.night!.lure && far(s.night!.flat!, s.night!.berth!) > 25)) {
    steer(s);
    step(s, DT);
    if (s.phase === 'dawn') throw new Error('it never came to that');
  }
  const t = resumeSession(CALDER, json(saveSession(s)));
  expect(t.forecast).toEqual(s.forecast);
  while (s.phase === 'night') {
    for (const x of [s, t]) {
      steer(x);
      step(x, DT);
    }
    expect(t.night?.flat).toEqual(s.night?.flat);
  }
  expect(JSON.stringify(saveSession(t))).toBe(JSON.stringify(saveSession(s)));
});

it('is nowhere without the rule, whatever the lamps have been doing', () => {
  for (const map of CAMPAIGN) {
    const s = newSession({ ...map, rules: { ...map.rules, flat: 'none' } });
    const old = s.buildings.map((b) => ({ ...b, nights: 4 }));
    expect(forecastNight(s.world, old, s.def, s.rules)).toEqual(forecastNight(s.world, s.buildings, s.def, s.rules));
    const n = makeNight(old, s.def, { seed: 1, oil: 9, rules: s.rules });
    knowHours(s.world, n, old);
    expect(n).toMatchObject({ flat: null, berth: null });
  }
});
