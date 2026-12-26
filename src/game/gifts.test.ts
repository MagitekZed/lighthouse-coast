import { describe, expect, it } from 'vitest';
import type { Emitter, MapDef, NightDef, ShipKind } from './types';
import { BUOY_RADIUS, DT, FIX_TIME, GIFT, LENS, OMEGA, PERIOD, RUN, SHIP, TAU } from './tuning';
import { angleDiff } from './geometry';
import { forecastNight } from './forecast';
import { GIFT_IDS, GIFTS, offersOf, withGift, type GiftId } from './gifts';
import { clockBearing, isFaint, isLive, makeEmitters, partnersOf, shineAmong, updateMirrors } from './light';
import { holdLight, lashLight, looseLight, makeNight, pickLamp, releaseLight, type Night } from './night';
import { rng } from './rng';
import { RULES, type Rules } from './rules';
import { accountOf, answerStop, chartOf, chooseCoast, choicesOf, giftsOf, leaveCoast, newRun, resumeRun, saveRun, stepRun } from './run';
import {
  beginDay, canFeed, canUse, handSeconds, hold, lash, lightLamps, newSession, place, quoteAt, reachedByLamp, rehearse, release, remove,
  resumeSession, saveSession, setCounter, setFacing, setLens, step, takeBoon, type Session,
} from './session';
import { makeShip, sail } from './ships';
import { bellsOf, signalsNow, tell } from './signals';
import { at, building, calm, coast, json, reefAt, run as play, until } from './testkit';
import { buildWorld } from './world';

const SOUTH = Math.PI / 2;
const NORTH = -SOUTH;
const w = buildWorld(coast());
const having = (...ids: GiftId[]): Rules => ids.reduce(withGift, RULES);
/** A run's coast with these gifts aboard, on water where nothing else is going on. */
const aboard = (ids: readonly GiftId[], over: Partial<MapDef> = {}): MapDef =>
  coast({ run: { leg: 1, from: 'test', seed: 5, gifts: ids, crew: [], pledge: null }, ...over });
const nightOf = (bs: ReturnType<typeof building>[], rules: Rules, oil = 100, def: NightDef = calm({ ships: [] })): Night =>
  ({ ...makeNight(bs, def, { seed: 1, oil, rules }), arrivals: [{ t: 9999, lane: 0, kind: 'sloop' }] });
const turnTo = (e: Emitter, t: number): void => { e.bearing = clockBearing(0, t, e.spin); };

describe('gifts on offer', () => {
  const taken = (seed: number): GiftId[] => {
    const r = rng(seed);
    const out: GiftId[] = [];
    for (let i = 0; i < 5; i++) out.push(offersOf(seed, out)[Math.floor(r() * 3)]!);
    return out;
  };

  it('are three different ones, none held already and none that those held have made useless', () => {
    for (let seed = 0; seed < 400; seed++) {
      const all = taken(seed);
      expect(new Set(all).size).toBe(5);
      for (let n = 0; n < 5; n++) {
        const held = all.slice(0, n);
        const three = offersOf(seed, held);
        expect(new Set(three).size).toBe(3);
        for (const id of three) expect(held).not.toContain(id);
        if (held.includes('great')) for (const id of ['bearings', 'pair', 'glass', 'blind', 'lash']) expect(three).not.toContain(id);
        if (held.some((id) => ['bearings', 'pair', 'glass', 'blind', 'lash'].includes(id))) expect(three).not.toContain('great');
      }
    }
  });

  it('do not hold out at once what was just turned down, and miss nothing over many runs', () => {
    const seen = new Set<GiftId>();
    let again = 0;
    for (let seed = 0; seed < 200; seed++) {
      const first = offersOf(seed, []);
      first.forEach((id) => seen.add(id));
      const next = offersOf(seed, [first[0]!]);
      if (next.some((id) => first.includes(id))) again++;
    }
    expect(seen.size).toBe(GIFT_IDS.length);
    expect(again).toBe(0);
  });

  it('come before the first day and at the first dawn of every coast: five in a run', () => {
    const run = newRun(3);
    chooseCoast(run, 0);
    const when: string[] = [];
    const offer = (): void => {
      if (run.session.boons.length === 0) return;
      when.push(`${run.leg}.${run.session.nightIndex} ${run.session.phase}`);
      expect(run.session.boons).toEqual(offersOf(run.ways[0]![0]!.seed, giftsOf(run)));
      takeBoon(run.session, run.session.boons[0]!);
    };
    do {
      for (let n = 0; n < 3; n++) {
        offer();
        run.session.lives = 99;
        lightLamps(run.session);
        while (run.session.phase === 'dusk' || run.session.phase === 'night') stepRun(run, 1 / 20);
        offer();
        if (n < 2) beginDay(run.session);
      }
      leaveCoast(run);
      chooseCoast(run, 0);
    } while (answerStop(run, choicesOf(run).find((c) => c.refusal === null)?.choice ?? 'pass'));
    expect(when).toEqual(['0.0 day', '0.0 dawn', '1.0 dawn', '2.0 dawn', '3.0 dawn']);
    expect(run.accounts.map((a) => a.gifts.length)).toEqual([2, 1, 1, 1]);
    expect(giftsOf(run)).toHaveLength(5);
  });

  it('hold up all work until one is taken, and cannot be drawn again by loading the run', () => {
    const run = newRun(8);
    chooseCoast(run, 0);
    const s = run.session;
    const cell = (() => { for (let k = 0; k < 1000; k++) { const c = at(k % 40, Math.floor(k / 40)); if (!quoteAt(s, 'lamp', c).refusal) return c; } throw new Error('no ground'); })();
    expect(place(s, 'lamp', cell)).toBeNull();
    lightLamps(s);
    expect(s.phase).toBe('day');
    const loaded = resumeRun(json(saveRun(run)));
    expect(loaded.session.boons).toEqual(s.boons);
    const [mine, , other] = s.boons as GiftId[];
    takeBoon(s, 'patron');
    expect(s.gifts).toEqual([]);
    takeBoon(s, mine!);
    takeBoon(s, other!);
    expect(giftsOf(run)).toEqual([mine]);
    expect(place(s, 'lamp', cell)).not.toBeNull();
    // Taken, saved and loaded, it is still there and nothing else is on offer.
    const again = resumeRun(json(saveRun(run)));
    expect(again.session.rules).toEqual(s.rules);
    expect(again.session.boons).toEqual([]);
    expect(json(saveRun(again))).toEqual(json(saveRun(run)));
  });

  it('are the same whichever coast the run sets out for', () => {
    const offers = [0, 1].map((side) => { const run = newRun(8); chooseCoast(run, side); return run.session.boons; });
    expect(offers[0]).toHaveLength(3);
    expect(offers[1]).toEqual(offers[0]);
  });

  it('sail on with the crew, and are written in the books of the coast that gave them', () => {
    const run = newRun(5);
    chooseCoast(run, 0);
    const books = { ...accountOf(run), gifts: ['hall', 'lash'] as const };
    const next = chartOf({ ...run, leg: 1, accounts: [books] });
    expect(next.run!.gifts).toEqual(['hall', 'lash']);
    expect(newSession(next).rules).toMatchObject({ chain: true, lash: true, pay: RUN.pay });
    expect(newSession(next).boons).toEqual([]);
  });

  it('change nothing in the campaign or on Watch Island', () => {
    for (const map of [coast(), coast({ endless: true })]) {
      const s = newSession(map);
      expect(s.boons).toEqual([]);
      expect(s.rules).toEqual({ ...RULES, stipend: map.stipend });
    }
  });
});

describe('Cross bearings', () => {
  const rules = having('bearings');
  /** Fix of a ship south of two lamps, lit for one step by each, `apart` seconds between them. */
  const fixAfter = (apart: number, bs = [building('lamp', at(18, 5), SOUTH), building('lamp', at(21, 5), SOUTH)], r = rules, second = 1): number => {
    const em = makeEmitters(bs, calm(), r);
    const ship = { ...makeShip(w, 1, 'sloop', 0), x: 800, y: 500, fix: 0 };
    const sea = { currentX: 0, currentY: 0, fixTime: r.fixTime, crossFix: r.crossFix };
    const lit = (which: number[]): void => {
      em.forEach((e, i) => { if (e.kind === 'lamp') e.on = which.includes(i); });
      tell(signalsNow(w, em, [], DT, r), ship);
      sail(w, sea, ship, DT);
      Object.assign(ship, { x: 800, y: 500 });
    };
    const steps = Math.round(apart / DT);
    lit([0]);
    for (let i = 1; i < steps; i++) lit([]);
    lit(steps === 0 ? [0, 1] : [second]);
    return ship.fix;
  };

  it('stretch the time a course is kept when two lamps light a ship close together', () => {
    expect(fixAfter(0)).toBe(FIX_TIME * GIFT.crossFix);
    expect(fixAfter(GIFT.crossWithin - 0.05)).toBe(FIX_TIME * GIFT.crossFix);
    expect(fixAfter(GIFT.crossWithin + 0.1)).toBe(FIX_TIME);
    expect(fixAfter(0, undefined, RULES)).toBe(FIX_TIME);
  });

  it('take two different lamps: neither a twin lens nor a lamp with its mirror will do', () => {
    expect(fixAfter(0.5, [building('lamp', at(18, 5), SOUTH, 'twin')], rules, 0)).toBe(FIX_TIME);
    expect(fixAfter(0, [building('lamp', at(18, 5), SOUTH), building('mirror', at(18, 6), SOUTH)])).toBe(FIX_TIME);
  });

  it('are called out once each time they are taken', () => {
    const bs = [building('lamp', at(18, 5), 0), building('lamp', at(21, 5), 0)];
    const n = { ...nightOf(bs, rules, 100, calm({ ships: [], currentSpeed: 0 })), arrivals: [{ t: 0, lane: 0, kind: 'sloop' as const }] };
    play(w, n, bs, 40);
    const crossed = n.events.filter((e) => e.type === 'crossed').length;
    expect(crossed).toBeGreaterThan(0);
    expect(crossed).toBeLessThan(6);
  });
});

describe('Matched pair', () => {
  const rules = having('pair');
  const reach = (bs: ReturnType<typeof building>[]): number[] => makeEmitters(bs, calm(), rules).map((e) => e.range);

  it('reaches a third further when two lamps face exactly opposite ways, and only then', () => {
    const a = building('lamp', at(10, 4), 1);
    const far = LENS.standard.range * GIFT.pairReach;
    expect(reach([a, building('lamp', at(20, 4), 1 + Math.PI)])).toEqual([far, far]);
    expect(reach([a, building('lamp', at(20, 4), 1 + Math.PI + 0.1)])).toEqual([LENS.standard.range, LENS.standard.range]);
    expect(reach([a, building('lamp', at(20, 4), 1)])).toEqual([LENS.standard.range, LENS.standard.range]);
    expect(reach([a])).toEqual([LENS.standard.range]);
    expect(makeEmitters([a, building('lamp', at(20, 4), 1 + Math.PI)], calm()).map((e) => e.range)).toEqual([LENS.standard.range, LENS.standard.range]);
  });

  it('needs both alight and turning the same way, and counts either beam of a twin', () => {
    const a = building('lamp', at(10, 4), 1);
    const b = building('lamp', at(20, 4), 1 + Math.PI);
    expect(partnersOf(a, [a, { ...b, fuelled: false }], rules)).toEqual([]);
    expect(partnersOf(a, [a, { ...b, counter: true }], rules)).toEqual([]);
    expect(partnersOf(a, [a, b, building('lamp', at(30, 4), 1, 'twin')], rules)).toHaveLength(2);
    const twins = (turn: number): number => {
      const [p, q] = [building('lamp', at(10, 4), 1, 'twin'), building('lamp', at(20, 4), 1 + turn, 'twin')];
      return partnersOf(p, [p, q], rules).length;
    };
    expect([0, 0.25, 0.5, 0.75].map((t) => twins(t * TAU))).toEqual([1, 0, 1, 0]);
    expect(shineAmong(a, [a, b], calm({ weather: 'fog' }), rules).range).toBeCloseTo(LENS.standard.range * 0.66 * GIFT.pairReach);
  });
});

describe('Counter-turn', () => {
  it('turns a lamp the other way, in the bar and back into step after a hold', () => {
    const b = { ...building('lamp', at(19, 4), 1), counter: true };
    const n = nightOf([b], having('counter'));
    play(w, n, [b], 2);
    expect(Math.abs(angleDiff(n.emitters[0]!.bearing, 1 - OMEGA * n.t))).toBeLessThan(1e-6);
    holdLight(w, n, { x: 780, y: 500 });
    play(w, n, [b], 1.3);
    releaseLight(n);
    play(w, n, [b], 4);
    expect(Math.abs(angleDiff(n.emitters[0]!.bearing, 1 - OMEGA * n.t))).toBeLessThan(1e-6);
  });

  it('may only be set by day, on a lamp, and with the gift', () => {
    const s = newSession(aboard(['counter']));
    const lamp = place(s, 'lamp', at(34, 5))!;
    const buoy = place(s, 'buoy', at(30, 12))!;
    const before = s.forecast;
    expect([setCounter(s, buoy.id, true), setCounter(s, lamp.id, true)]).toEqual([false, true]);
    expect(s.buildings[0]!.counter).toBe(true);
    expect(s.forecast).not.toBe(before);
    lightLamps(s);
    expect(setCounter(s, lamp.id, false)).toBe(false);
    const plain = newSession(coast());
    expect(setCounter(plain, place(plain, 'lamp', at(34, 5))!.id, true)).toBe(false);
  });
});

describe('Burning glass', () => {
  const b = building('lamp', at(19, 4), NORTH);
  const far = { x: 780, y: b.y + LENS.standard.range * 1.7 };

  it('reaches twice as far in the hand, and no further than before once let go', () => {
    const n = nightOf([b], having('glass'));
    expect(pickLamp(w, n, far)).toMatchObject({ clear: true });
    expect(pickLamp(w, nightOf([b], RULES), far)).toMatchObject({ clear: false });
    holdLight(w, n, far);
    expect(n.emitters[0]!.range).toBe(LENS.standard.range * 2);
    releaseLight(n);
    expect(n.emitters[0]!.range).toBe(LENS.standard.range);
  });

  it('counts for what the chart says a lamp can reach', () => {
    const s = newSession(aboard(['glass']));
    s.buildings.push(b);
    expect(reachedByLamp(s, far.x, far.y)).toBe(true);
    s.rules = RULES;
    expect(reachedByLamp(s, far.x, far.y)).toBe(false);
  });
});

describe('Lashed lamp', () => {
  const one = building('lamp', at(15, 4), 0);
  const two = building('lamp', at(21, 4), 0);
  const p = { x: 700, y: 480 };
  const aims = (n: Night, id: number, q = p): number => {
    const e = n.emitters.find((x) => x.id === id)!;
    return Math.abs(angleDiff(e.bearing, Math.atan2(q.y - e.y, q.x - e.x)));
  };

  it('stays where it was pointed, for no oil, until it is taken again', () => {
    const n = nightOf([one, two], having('lash'));
    holdLight(w, n, p, one.id);
    play(w, n, [one, two], 0.1); // still swinging round: it gets there all the same
    expect(lashLight(n)).toBe(true);
    expect([n.hold, n.emitters[0]!.held]).toEqual([null, false]);
    const { oil } = n;
    play(w, n, [one, two], 12);
    expect(n.oil).toBe(oil);
    expect(aims(n, one.id)).toBeLessThan(1e-6);
    expect(Math.abs(angleDiff(n.emitters[1]!.bearing, OMEGA * n.t))).toBeLessThan(1e-6);
    holdLight(w, n, { x: 500, y: 480 }, one.id);
    expect(n.lashed).toBeNull();
    releaseLight(n);
    play(w, n, [one, two], 4);
    expect(Math.abs(angleDiff(n.emitters[0]!.bearing, OMEGA * n.t))).toBeLessThan(1e-6);
  });

  it('is one at a time, and is left to its work while another lamp can answer', () => {
    const n = nightOf([one, two], having('lash'));
    holdLight(w, n, p, one.id);
    lashLight(n);
    play(w, n, [one, two], 2);
    expect(pickLamp(w, n, p)!.emitter.id).toBe(two.id);
    expect(pickLamp(w, { ...n, emitters: n.emitters.slice(0, 1) }, p)).toMatchObject({ emitter: { id: one.id }, clear: true });
    holdLight(w, n, p, two.id);
    lashLight(n);
    expect(n.lashed!.emitter).toBe(two.id);
    looseLight(n);
    play(w, n, [one, two], 4);
    for (const e of n.emitters) expect(Math.abs(angleDiff(e.bearing, OMEGA * n.t))).toBeLessThan(1e-6);
  });

  it('takes the gift, and a lamp in hand', () => {
    const n = nightOf([one], RULES);
    holdLight(w, n, p);
    expect(lashLight(n)).toBe(false);
    expect(n.hold).not.toBeNull();
    expect(lashLight(nightOf([one], having('lash')))).toBe(false);
  });
});

describe('First hand free', () => {
  const b = building('lamp', at(19, 4), 0);
  const p = { x: 780, y: 500 };

  it('burns nothing for three seconds, and then as ever', () => {
    const n = nightOf([b], having('free'), 10);
    holdLight(w, n, p);
    play(w, n, [b], 3);
    expect(n.oil).toBeCloseTo(10, 6);
    play(w, n, [b], 2);
    expect(n.oil).toBeCloseTo(10 - 2 * RULES.handOil, 6);
    expect(n.held).toBeCloseTo(5);
  });

  it('gives them again only once the lamp is back in step', () => {
    const n = nightOf([b], having('free'), 10);
    holdLight(w, n, p);
    play(w, n, [b], 3);
    releaseLight(n);
    play(w, n, [b], DT);
    holdLight(w, n, p);
    play(w, n, [b], 1);
    expect(n.oil).toBeLessThan(9.6);
    releaseLight(n);
    play(w, n, [b], 4);
    const { oil } = n;
    holdLight(w, n, p);
    play(w, n, [b], 2.9);
    expect(n.oil).toBe(oil);
  });

  it('can be used with the casks empty, and then runs dry once', () => {
    const n = nightOf([b], having('free'), 0);
    holdLight(w, n, p);
    expect(n.hold).not.toBeNull();
    play(w, n, [b], 3.2);
    expect(n.hold).toBeNull();
    expect(n.events.filter((e) => e.type === 'dry')).toHaveLength(1);
    holdLight(w, n, p);
    expect(n.hold).toBeNull(); // not yet back in step
    const none = nightOf([b], RULES, 0);
    holdLight(w, none, p);
    expect(none.hold).toBeNull();
  });
});

describe('mirrors', () => {
  const lamp = building('lamp', at(5, 4), 0);
  // East along a row to the first, which throws it south to the second, which throws it east to the third.
  const row = [building('mirror', at(12, 3), SOUTH), building('mirror', at(12, 6), 0), building('mirror', at(17, 6), SOUTH)];
  const light = (rules: Rules, bearing: number, steps = 1, em = makeEmitters([lamp, ...row], calm(), rules)): Emitter[] => {
    em[0]!.bearing = bearing;
    for (let i = 0; i < steps; i++) updateMirrors(em, [], DT, rules);
    return em;
  };
  const on = (em: Emitter[]): boolean[] => em.slice(1).map((e) => e.on);

  it('pass light on down a whole row in the same moment with the Hall of mirrors, and only one step without', () => {
    expect(on(light(RULES, 0))).toEqual([true, false, false]);
    expect(on(light(having('hall'), 0))).toEqual([true, true, true]);
  });

  it('that face each other go dark with the lamp', () => {
    const facing = [building('mirror', at(12, 3), 0), building('mirror', at(17, 3), Math.PI)];
    const em = makeEmitters([lamp, ...facing], calm(), having('hall'));
    updateMirrors(em, [], DT, having('hall'));
    expect(on(em)).toEqual([true, true]);
    turnTo(em[0]!, 3);
    updateMirrors(em, [], DT, having('hall'));
    expect(on(em)).toEqual([false, false]);
  });

  it('go on shining a while with the Afterglow, passing nothing on', () => {
    const rules = having('hall', 'afterglow');
    const em = light(rules, 0);
    expect(em.slice(1).every(isLive)).toBe(true);
    light(rules, SOUTH, Math.round((GIFT.afterglow - 0.1) / DT), em);
    expect(em.slice(1).map((e) => [e.on, isFaint(e)])).toEqual([[true, true], [true, true], [true, true]]);
    light(rules, SOUTH, Math.round(0.2 / DT), em);
    expect(on(em)).toEqual([false, false, false]);
  });

  it('hold a ship\'s course by their afterglow, but neither refloat her nor wake a bell', () => {
    const rules = having('afterglow', 'bells');
    const m = building('mirror', at(19, 7), SOUTH);
    const bell = building('buoy', at(19, 12));
    const l = building('lamp', at(19, 2), SOUTH);
    const em = makeEmitters([l, m], calm(), rules);
    const bells = bellsOf([bell]);
    const ship = { ...makeShip(w, 1, 'sloop', 0), x: 780, y: 470, state: 'aground' as const };
    const sea = { currentX: 0, currentY: 0, fixTime: rules.fixTime, crossFix: 1 };
    tell(signalsNow(w, em, bells, DT, rules), ship);
    expect([ship.lit, ship.faint, bells[0]!.awake]).toEqual([true, false, GIFT.wakes]);
    sail(w, sea, ship, DT);
    expect(ship.refloatT).toBeGreaterThan(0);
    em[0]!.bearing = NORTH;
    tell(signalsNow(w, em, bells, DT, rules), ship);
    expect([ship.lit, ship.faint]).toEqual([true, true]);
    expect(bells[0]!.awake).toBeLessThan(GIFT.wakes);
    const was = ship.refloatT;
    sail(w, sea, ship, DT);
    expect(ship.refloatT).toBeLessThan(was);
  });

  it('are worth placing wherever light can come, down a row of them too', () => {
    const s = newSession(aboard(['hall'], { ridges: [[{ x: 560, y: 270 }, { x: 600, y: 270 }, { x: 600, y: 295 }, { x: 560, y: 295 }]] }));
    s.buildings.push(lamp, ...row.slice(0, 2));
    const [x, y] = [660, 260];
    expect(canFeed(s, x, y)).toBe(true);
    // Out of every lamp's own reach, whatever a mirror can do for it.
    const out = { x: 740, y: 260 };
    expect(reachedByLamp(s, out.x, out.y)).toBe(false);
    expect(canFeed(s, out.x, out.y)).toBe(true);
    s.rules = RULES;
    expect(canFeed(s, out.x, out.y)).toBe(false);
  });
});

describe('Woken bells', () => {
  it('are heard twice as far for five seconds after light strikes them', () => {
    const rules = having('bells');
    const bell = building('buoy', at(19, 10));
    const l = building('lamp', at(19, 5), SOUTH);
    const bs = [l, bell];
    const n = nightOf(bs, rules);
    const ship = { ...makeShip(w, 1, 'sloop', 0), x: bell.x + BUOY_RADIUS * 1.9, y: bell.y };
    const hears = (): boolean => { tell({ beams: signalsNow(w, [], [], 0).beams, faint: null, bells: n.bells, dt: 0, lamps: null }, ship); return ship.heard; };
    expect(hears()).toBe(false);
    play(w, n, bs, DT * 2);
    expect(hears()).toBe(true);
    expect(n.events.filter((e) => e.type === 'woken')).toHaveLength(1);
    // The beam is on it for about 0.36 s more; then five seconds go by, and it sleeps till the next turn.
    play(w, n, bs, 4.8);
    expect(hears()).toBe(true);
    play(w, n, bs, 0.8);
    expect(hears()).toBe(false);
    play(w, n, bs, 2.4);
    expect(hears()).toBe(true);
  });
});

describe('Blind chart', () => {
  it('reaches further and says nothing of what will happen, by day, in the hand or on trial', () => {
    const map = aboard(['blind'], { reefs: reefAt(10) });
    const s = newSession(map);
    expect(s.forecast).toEqual({ lanes: [], trouble: 0, ships: 4, blind: true });
    const lamp = place(s, 'lamp', at(34, 5))!;
    expect(s.forecast.blind).toBe(true);
    expect(rehearse(s, 'lamp', at(20, 5), 1).blind).toBe(true);
    expect(makeEmitters([lamp], calm(), s.rules)[0]!.range).toBeCloseTo(LENS.standard.range * 4 / 3);
    lightLamps(s);
    until(s, 'night');
    expect(resumeSession(map, json(saveSession(s))).forecast.blind).toBe(true);
    // Mirrors are no lamps.
    expect(makeEmitters([building('mirror', at(9, 5))], calm(), s.rules)[0]!.range).toBe(270);
  });
});

describe('Wreckers\' luck', () => {
  it('pays double for a ship pulled off the rocks, and as ever for one that never touched', () => {
    const paid = (rules: Rules, kind: ShipKind = 'sloop'): number[] => {
      const b = building('lamp', at(19, 5), NORTH);
      const n = nightOf([b], rules, 999, calm({ ships: [], currentSpeed: 0 }));
      const struck = { state: 'aground', s: 760, x: 760, y: 520, offY: 20, scraped: true } as const;
      n.ships = [{ ...makeShip(w, 1, kind, 0), ...struck }, makeShip(w, 2, kind, 0)];
      play(w, n, [b], 120, () => {
        const ship = n.ships.find((x) => x.state === 'aground');
        if (ship) holdLight(w, n, ship);
        else releaseLight(n);
      });
      expect([n.home, n.scraped]).toEqual([2, 1]);
      return [1, 2].map((id) => n.events.flatMap((e) => (e.type === 'home' && e.ship === id ? [e.pay] : []))[0]!);
    };
    expect(paid(RULES)).toEqual([Math.ceil(SHIP.sloop.pay / 2), SHIP.sloop.pay]);
    expect(paid(having('luck'))).toEqual([SHIP.sloop.pay * 2, SHIP.sloop.pay]);
    // On a run pay is rounded, and there may be something on top. Double is double all the same.
    for (const kind of ['sloop', 'packet', 'freighter'] as const) {
      const [scraped, clean] = paid({ ...having('luck'), pay: RUN.pay, bonus: 1 }, kind);
      expect(scraped).toBe(clean! * 2);
    }
  });
});

describe('One great light', () => {
  it('takes every lighthouse down for all that was paid, and lets one alone be built', () => {
    const s = newSession(aboard([], { startOil: 300 }));
    const old = [place(s, 'lamp', at(34, 5))!, place(s, 'lamp', at(20, 5))!];
    setLens(s, old[0]!.id, 'long');
    const mirror = place(s, 'mirror', at(25, 5))!;
    s.nightIndex = 0;
    lightLamps(s);
    until(s, 'dawn');
    s.boons = ['great'];
    const { oil } = s;
    takeBoon(s, 'great');
    expect(s.oil).toBe(oil + old[0]!.paid + old[1]!.paid);
    expect(s.buildings).toEqual([mirror]);
    beginDay(s);
    expect([canUse(s, 'twin'), canUse(s, 'long'), canUse(s, 'lamp')]).toEqual([false, false, true]);
    const great = place(s, 'lamp', at(20, 5), 1)!;
    expect(quoteAt(s, 'lamp', at(30, 5)).refusal).toBe('only');
    expect(setLens(s, great.id, 'long')).toBe(false);
    const [e] = makeEmitters(s.buildings, calm({ weather: 'fog' }), s.rules);
    expect([e!.beams, e!.range, e!.grasp]).toEqual([1, GIFT.greatReach, GIFT.greatReach]);
    // Taken down the same day it costs nothing, so the best place can be looked for.
    const full = s.oil;
    remove(s, great.id);
    expect(place(s, 'lamp', at(20, 5), 1)).not.toBeNull();
    expect(s.oil).toBe(full);
  });

  it('stands through every gift that comes after it', () => {
    const s = newSession(aboard(['great'], { startOil: 300 }));
    const great = place(s, 'lamp', at(20, 5), 1)!;
    lightLamps(s);
    until(s, 'dawn');
    const { oil } = s;
    s.boons = ['luck'];
    takeBoon(s, 'luck');
    expect([s.oil, s.buildings]).toEqual([oil, [great]]);
  });
});

describe('every gift', () => {
  const ALONE = GIFT_IDS.map((id) => [id]);
  const TOGETHER: GiftId[][] = [
    ['bearings', 'pair', 'counter', 'hall', 'afterglow', 'bells', 'glass', 'lash', 'free', 'blind', 'luck'],
    ['great', 'counter', 'hall', 'afterglow', 'bells', 'free', 'luck'],
  ];
  const { ways } = newRun(4);
  const legs = ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));
  const chart = (gifts: readonly GiftId[], leg: number): MapDef =>
    ({ ...legs[leg]!, startOil: 500, lives: 99, nights: [legs[leg]!.nights.at(-1)!], run: { ...legs[leg]!.run!, gifts, leg: 1 } });

  function furnish(s: Session, seed: number): void {
    const r = rng(seed);
    const set = (kind: 'lamp' | 'mirror' | 'buoy', count: number): void => {
      for (let tries = 0; tries < 6000 && count > 0; tries++) {
        const cell = at(Math.floor(r() * 40), Math.floor(r() * 25));
        const near = s.def.ships.some((c) => s.world.lanes[c.lane]!.points.some((q) => Math.hypot(q.x - cell.col * 40, q.y - cell.row * 40) < 260));
        if (near && place(s, kind, cell, r() * TAU)) count--;
      }
    };
    set('lamp', 4);
    set('mirror', 4);
    set('buoy', 2);
    const lamps = s.buildings.filter((b) => b.kind === 'lamp');
    if (lamps[1]) setFacing(s, lamps[1].id, lamps[0]!.facing + Math.PI);
    if (lamps[2]) setCounter(s, lamps[2].id, true);
    s.oil = 60;
  }

  it.each([...ALONE, ...TOGETHER].map((ids) => [ids.length > 1 ? `${ids[0]} and all that go with it` : ids[0]!, ids] as const))('forecasts what the night will do when nobody lifts a hand: %s', (_, gifts) => {
    // The chart samples arrival times; many nights of real ones must come out about the same.
    let said = 0;
    let done = 0;
    let ships = 0;
    for (let leg = 0; leg < legs.length; leg++) {
      const map = chart(gifts, leg);
      const s = newSession(map, 3);
      furnish(s, 11 + leg);
      const f = forecastNight(s.world, s.buildings, s.def, s.rules, 48);
      for (let seed = 0; seed < 6; seed++) {
        const n = makeNight(s.buildings, s.def, { seed, oil: 0, rules: s.rules });
        const struck = new Set<number>();
        play(s.world, n, s.buildings, 400, () => { for (const e of n.events) if (e.type === 'aground') struck.add(e.ship); n.events = []; });
        done += struck.size;
        ships += f.ships;
        said += f.trouble;
      }
    }
    expect(Math.abs(said - done) / ships).toBeLessThan(0.06);
  }, 60_000);

  it.each([...TOGETHER, ['afterglow', 'bells'] as GiftId[]].map((ids) => [ids.join(' '), ids] as const))('can be put down in the middle of a night and taken up again: %s', (_, gifts) => {
    for (const leg of [0, 2]) {
      const map = chart(gifts, leg);
      const s = newSession(map, 9);
      furnish(s, 5);
      lightLamps(s);
      const saved: { i: number; data: string }[] = [];
      const steer = (x: Session): void => {
        const n = x.night;
        if (x.phase !== 'night' || !n) return;
        const ship = n.ships.find((q) => q.state === 'aground') ?? n.ships.find((q) => q.state === 'sailing');
        if (n.t % 9 < 4 && ship) hold(x, ship);
        else if (Math.floor(n.t / 9) % 2 === 1 || !lash(x)) release(x);
      };
      const trace = (x: Session): string => JSON.stringify(saveSession(x).night);
      const steps: string[] = [];
      while (s.phase === 'dusk' || s.phase === 'night') {
        if (steps.length % 397 === 60) saved.push({ i: steps.length, data: JSON.stringify(saveSession(s)) });
        steer(s);
        step(s, DT);
        steps.push(steps.length % 20 === 0 ? trace(s) : '');
      }
      expect(saved.length).toBeGreaterThan(8);
      for (const { i: from, data } of saved.filter((_x, k) => k % 3 === 0)) {
        const t = resumeSession(map, JSON.parse(data));
        expect(JSON.stringify(saveSession(t))).toBe(data);
        for (let i = from; i < steps.length; i++) {
          steer(t);
          step(t, DT);
          if (steps[i] && trace(t) !== steps[i]) throw new Error(`parted ways ${i - from} steps after ${from}`);
        }
      }
    }
  }, 60_000);

  it('leaves the oil and the hand as they were unless it says otherwise', () => {
    const s = newSession(aboard([]));
    place(s, 'lamp', at(34, 5));
    const seconds = handSeconds(s);
    for (const id of GIFT_IDS) {
      const t = newSession(aboard([id]));
      place(t, 'lamp', at(34, 5));
      expect(handSeconds(t), id).toBe(seconds);
    }
  });

  it('tells its numbers as they are', () => {
    expect(GIFTS.free.text).toContain(`${GIFT.freeHold} seconds`);
    expect(GIFTS.afterglow.text).toContain(`${GIFT.afterglow} seconds`);
    expect(GIFTS.bells.text).toContain(`${GIFT.wakes} seconds`);
    expect(GIFTS.bearings.text).toContain(`${GIFT.crossWithin} seconds keeps its course ${GIFT.crossFix} times`);
    expect(GIFT.mirrorCost).toBe(RULES.cost.mirror / 2);
    expect([GIFT.mirrorReach, GIFT.heldReach, GIFT.wokenReach, GIFT.scraped]).toEqual([2, 2, 2, 2]);
    expect([GIFT.pairReach, GIFT.blindReach]).toEqual([4 / 3, 4 / 3]);
    expect(GIFT.greatReach).toBeGreaterThan(Math.hypot(1600, 1000));
    expect(PERIOD).toBe(8);
  });
});
