import { describe, expect, it } from 'vitest';
import type { Emitter, MapDef, NightDef, ShipKind } from './types';
import { BUOY_RADIUS, DT, FIX_TIME, GIFT, LENS, MIRROR, OMEGA, PERIOD, RUN, SHIP, TAU } from './tuning';
import { angleDiff } from './geometry';
import { forecastNight } from './forecast';
import { GIFT_IDS, GIFTS, offersOf, withGift, type GiftId } from './gifts';
import { clockBearing, isFaint, isLive, makeEmitters, partnersOf, shineAmong, updateMirrors } from './light';
import { holdLight, lashLight, looseLight, makeNight, pickLamp, releaseLight, type Night } from './night';
import { seaOf } from './hours';
import { rng } from './rng';
import { payOf, RULES, type Rules } from './rules';
import { accountOf, answerStop, chartOf, chooseCoast, choicesOf, giftsOf, leaveCoast, newRun, resumeRun, saveRun, stepRun, tradeOf } from './run';
import {
  beginDay, canFeed, canUse, handSeconds, hold, lash, lightLamps, newSession, nightUpkeep, place, quoteAt, reachedByLamp, refundFor, rehearse, release, remove,
  resumeSession, saveSession, setCounter, setFacing, setLens, step, takeBoon, type Session,
} from './session';
import { makeShip, sail } from './ships';
import { bellsOf, hornSounds, signalsNow, tell } from './signals';
import { at, building, calm, coast, json, reefAt, run as play, until } from './testkit';
import { buildWorld } from './world';

const SOUTH = Math.PI / 2;
const NORTH = -SOUTH;
const w = buildWorld(coast());
const having = (...ids: GiftId[]): Rules => ids.reduce(withGift, RULES);
/** A run's coast with these gifts aboard, on water where nothing else is going on. */
const aboard = (ids: readonly GiftId[], over: Partial<MapDef> = {}): MapDef =>
  coast({ run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts: ids, crew: [], pledge: null }, ...over });
const nightOf = (bs: ReturnType<typeof building>[], rules: Rules, oil = 100, def: NightDef = calm({ ships: [] })): Night =>
  ({ ...makeNight(bs, def, { seed: 1, oil, rules }), arrivals: [{ t: 9999, lane: 0, kind: 'sloop' }] });
const turnTo = (e: Emitter, t: number): void => { e.bearing = clockBearing(0, t, e.spin); };

describe('gifts on offer', () => {
  /** What is never held together with the great light. */
  const SPOILED: readonly GiftId[] = ['bearings', 'pair', 'glass', 'blind', 'lash', 'fields'];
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
        if (held.includes('great')) for (const id of SPOILED) expect(three).not.toContain(id);
        if (held.some((id) => SPOILED.includes(id))) expect(three).not.toContain('great');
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

describe('Field lights', () => {
  const rules = having('fields');
  const lamp = building('lamp', at(12, 5), 0);
  const field = (col: number, row: number) => building('field', at(col, row));
  const fed = (...fields: ReturnType<typeof building>[]): boolean => makeEmitters([lamp, ...fields], calm(), rules)[0]!.fed;
  const p = { x: 500, y: 480 };

  it('spare a lamp all oil in the eight squares round its foot, and nowhere else', () => {
    const near = [-1, 0, 1].flatMap((c) => [-1, 0, 1].map((r) => [c, r] as const)).filter(([c, r]) => c !== 0 || r !== 0);
    for (const [c, r] of near) expect(fed(field(12 + c, 5 + r)), `${c},${r}`).toBe(true);
    // Its lantern stands one square up, but it is the foot that counts.
    for (const [c, r] of [[0, -2], [2, 0], [-2, 1], [1, 2]] as const) expect(fed(field(12 + c, 5 + r)), `${c},${r}`).toBe(false);
    expect(makeEmitters([lamp, field(13, 5)], calm(), RULES)[0]!.fed).toBe(false);
  });

  it('take a lamp off the night\'s oil whatever its lens, and light it from empty casks', () => {
    const s = newSession(aboard(['fields'], { startOil: 300 }));
    const one = place(s, 'lamp', at(11, 4))!;
    const two = place(s, 'lamp', at(30, 5))!;
    setLens(s, one.id, 'twin');
    expect(nightUpkeep(s)).toBe(LENS.twin.upkeep + LENS.standard.upkeep);
    const f = place(s, 'field', at(12, 3))!;
    expect(nightUpkeep(s)).toBe(LENS.standard.upkeep);
    s.oil = 1;
    setFacing(s, one.id, 1);
    expect([one.fuelled, two.fuelled]).toEqual([true, false]);
    s.oil = 50;
    lightLamps(s);
    expect(s.oil).toBe(50 - LENS.standard.upkeep);
    // Take the field away and it burns again.
    const t = newSession(aboard(['fields'], { startOil: 300 }), 1, s.dayStart);
    t.buildings = [one, f];
    remove(t, f.id);
    expect(nightUpkeep(t)).toBe(LENS.twin.upkeep);
  });

  it('let that lamp be held for nothing, with nothing in the casks too, and no other', () => {
    const bs = [lamp, field(13, 5), building('lamp', at(16, 5), 0)];
    const n = nightOf(bs, having('fields', 'free'), 10);
    holdLight(w, n, p, lamp.id);
    play(w, n, bs, 9);
    expect([n.oil, n.held > 8.9, n.emitters[0]!.free]).toEqual([10, true, GIFT.freeHold]);
    releaseLight(n);
    holdLight(w, n, p, bs[2]!.id);
    play(w, n, bs, 5);
    expect(n.oil).toBeCloseTo(10 - 2 * RULES.handOil);
    const dry = nightOf(bs, rules, 0);
    holdLight(w, dry, p, bs[2]!.id);
    expect(dry.hold).toBeNull();
    holdLight(w, dry, { x: 660, y: 480 });
    play(w, dry, bs, 6);
    expect(dry.hold!.emitter).toBe(lamp.id);
    expect(dry.events.some((e) => e.type === 'dry')).toBe(false);
  });

  it('make that lamp the one to answer where another is only a little better placed, or has no oil to be held with', () => {
    const other = building('lamp', at(16, 5), 0);
    /** Which lamp answers when the other already points at the press and this one has so far to swing. */
    const answers = (off: number, r: Rules, oil: number, q = { x: 580, y: 480 }): number => {
      const n = nightOf([lamp, field(13, 5), other], r, oil);
      for (const e of n.emitters) e.bearing = Math.atan2(q.y - e.y, q.x - e.x) + (e.id === lamp.id ? off : 0);
      return pickLamp(w, n, q)!.emitter.id;
    };
    const little = GIFT.thrifty / 2;
    expect([answers(little, RULES, 10), answers(little, rules, 10)]).toEqual([other.id, lamp.id]);
    const far = GIFT.thrifty * 2;
    expect([answers(far, rules, 10), answers(far, rules, 0)]).toEqual([other.id, lamp.id]);
    // Empty casks do not make it reach any further.
    expect(answers(far, rules, 0, { x: 960, y: 480 })).toBe(other.id);
  });
});

describe('Two hands', () => {
  const one = building('lamp', at(15, 4), 0);
  const two = building('lamp', at(23, 4), 0);
  const bs = [one, two];
  const rules = having('two');
  /** A night on still water, with ships that lie where they are put. */
  const among = (r: Rules, ...at: [x: number, y: number][]): Night => {
    const n = nightOf(bs, r, 100, calm({ ships: [], currentSpeed: 0 }));
    n.ships = at.map(([x, y], i) => ({ ...makeShip(w, i + 1, 'sloop', 0), s: x, x, y, offY: y - 500 }));
    return n;
  };
  const aims = (n: Night, id: number, q: { x: number; y: number }): number => {
    const e = n.emitters.find((x) => x.id === id)!;
    return Math.abs(angleDiff(e.bearing, Math.atan2(q.y - e.y, q.x - e.x)));
  };
  /** Take a lamp in hand, keep it on a ship for a while, and let it go. */
  const touch = (n: Night, lamp: number, ship: Night['ships'][number], seconds = 2): void => {
    holdLight(w, n, ship, lamp);
    for (let t = 0; t < seconds; t += DT) {
      holdLight(w, n, ship);
      play(w, n, bs, DT);
    }
    releaseLight(n);
  };

  it('keep a lamp on the ship it was lighting for five seconds, for no oil, and then let it hurry back', () => {
    const n = among(rules, [450, 480]);
    const ship = n.ships[0]!;
    touch(n, one.id, ship);
    expect(n.minding).toMatchObject({ emitter: one.id, ship: ship.id, left: GIFT.linger });
    expect(n.hold).toBeNull();
    const { oil } = n;
    const was = ship.x;
    play(w, n, bs, GIFT.linger - 0.1);
    expect(ship.x).toBeGreaterThan(was + 100);
    expect(aims(n, one.id, ship)).toBeLessThan(0.02);
    expect([n.oil, ship.lit]).toEqual([oil, true]);
    play(w, n, bs, 0.2);
    expect(n.minding).toBeNull();
    play(w, n, bs, 4);
    expect(Math.abs(angleDiff(n.emitters[0]!.bearing, OMEGA * n.t))).toBeLessThan(1e-6);
    const plain = among(RULES, [450, 480]);
    touch(plain, one.id, plain.ships[0]!);
    expect(plain.minding).toBeNull();
  });

  it('pull a ship off the rocks alone', () => {
    const n = among(rules, [620, 480]);
    Object.assign(n.ships[0]!, { state: 'aground', scraped: true });
    touch(n, one.id, n.ships[0]!, 1.2);
    expect(n.ships[0]!.state).toBe('aground');
    play(w, n, bs, 3);
    expect(n.events.filter((e) => e.type === 'refloat')).toHaveLength(1);
  });

  it('follow nothing from open water, or before the light has found her', () => {
    const n = among(rules, [1300, 480]);
    touch(n, one.id, { ...n.ships[0]!, x: 600, y: 480 });
    expect(n.minding).toBeNull();
    const quick = among(rules, [600, 480]);
    touch(quick, one.id, quick.ships[0]!, DT * 2);
    expect(quick.minding).toBeNull();
  });

  it('go back to the clockwork as soon as she is home, gone or out of reach', () => {
    for (const end of [{ state: 'home' }, { state: 'foundered' }, { x: 1300, s: 1300 }] as const) {
      const n = among(rules, [600, 480]);
      touch(n, one.id, n.ships[0]!);
      Object.assign(n.ships[0]!, end);
      play(w, n, bs, DT * 2);
      expect(n.minding).toBeNull();
    }
  });

  it('stay on nobody whom the lamp could reach only in the hand, and never say that they do', () => {
    const n = among(having('two', 'glass'), [600, 480], [900, 480 + 300]);
    const [near, far] = n.ships as [Night['ships'][number], Night['ships'][number]];
    touch(n, one.id, near, 1);
    expect(n.minding).toMatchObject({ emitter: one.id, ship: near.id });
    n.events = [];
    touch(n, two.id, far, 2);
    expect(far.lit).toBe(true);
    expect(n.events.some((e) => e.type === 'mind')).toBe(false);
    // It is still another ship let go of, so the first gives way.
    expect(n.minding).toBeNull();
  });

  it('are one at a time: another ship let go of, or that lamp taken again, ends it, and open water does not', () => {
    const n = among(rules, [600, 480], [900, 480]);
    const [a, b] = n.ships as [Night['ships'][number], Night['ships'][number]];
    touch(n, one.id, a, 1);
    // The lamp is left to its work while another can answer, unless the press falls where it is shining.
    expect(pickLamp(w, n, { x: 760, y: 470 })!.emitter.id).toBe(two.id);
    expect(pickLamp(w, n, a)!.emitter.id).toBe(one.id);
    touch(n, two.id, { ...b, x: 1250, y: 480 }, 0.5);
    expect(n.minding).toMatchObject({ emitter: one.id });
    touch(n, two.id, b, 1);
    expect(n.minding).toMatchObject({ emitter: two.id, ship: b.id });
    play(w, n, bs, 2);
    expect(aims(n, one.id, a)).toBeGreaterThan(0.05);
    holdLight(w, n, b, two.id);
    expect(n.minding).toBeNull();
  });

  it('live beside the rope: a lamp that is tied stays tied, and one on a ship stays on her', () => {
    const n = among(having('two', 'lash'), [600, 480], [900, 480]);
    const [a, b] = n.ships as [Night['ships'][number], Night['ships'][number]];
    touch(n, one.id, a, 1);
    holdLight(w, n, b, two.id);
    play(w, n, bs, 1);
    expect(lashLight(n)).toBe(true);
    expect([n.lashed!.emitter, n.minding!.emitter]).toEqual([two.id, one.id]);
    const { target } = n.lashed!;
    play(w, n, bs, 1);
    expect(aims(n, one.id, a)).toBeLessThan(0.02);
    expect(aims(n, two.id, target)).toBeLessThan(1e-6);
    // Untied by being taken in hand and let go on her, it follows her like any other.
    touch(n, two.id, b, 1);
    expect([n.lashed, n.minding!.emitter]).toEqual([null, two.id]);
  });
});

describe('Harbour horn', () => {
  const rules = having('horn');
  /** A ship this far from the harbour, on a night with nothing else to steer by. */
  const off = (far: number, weather: NightDef['weather'] = 'fog') => {
    const n = nightOf([], rules, 0, calm({ ships: [], currentSpeed: 0, weather }));
    const ship = { ...makeShip(w, 1, 'sloop', 0), s: 700, x: w.harbour.x - far, y: w.harbour.y, fix: 0, state: 'aground' as const };
    n.ships = [ship];
    return { n, ship };
  };

  it('sounds once in every turn, at its first moment, by any length of step', () => {
    for (const dt of [DT, 1 / 20, 0.1]) {
      const at: number[] = [];
      let t = 0;
      for (let i = 0; i < 40 / dt; i++) if (hornSounds((t += dt), dt)) at.push(Math.round(t * 1000) / 1000);
      expect(at.map((x) => Math.round(x))).toEqual([8, 16, 24, 32, 40].slice(0, at.length));
      expect(at.length).toBeGreaterThanOrEqual(4);
    }
    const { n } = off(100);
    play(w, n, [], 33);
    expect(n.events.filter((e) => e.type === 'horn')).toHaveLength(4);
  });

  it('gives every ship in earshot her course again, in fog too, and none beyond', () => {
    for (const [far, told] of [[GIFT.horn - 1, true], [GIFT.horn + 1, false]] as const) {
      const { n, ship } = off(far);
      let heard = 0;
      play(w, n, [], 8.5, () => { if (ship.called) heard++; });
      expect(heard).toBe(told ? 1 : 0);
    }
    const ship = { ...makeShip(w, 1, 'sloop', 0), s: 700, fix: 0, called: true };
    sail(w, { currentX: 0, currentY: 0, fixTime: rules.fixTime, crossFix: 1 }, ship, DT);
    expect(ship.fix).toBe(FIX_TIME);
  });

  it('is in the forecast, which changes with nothing built at all', () => {
    // Rock where a ship that is lost off the harbour's own headland ends up.
    const near = buildWorld(coast({ harbour: at(15, 6), reefs: [{ x: 760, y: 690, r: 50 }] }));
    const trouble = (r: Rules): number => forecastNight(near, [], calm(), r, 48).trouble;
    expect(trouble({ ...rules, horn: 450 })).toBeLessThan(trouble(RULES) - 1);
  });
});

describe('Siren coast', () => {
  const rules = having('siren');

  it('doubles what every ship pays, once that has been rounded', () => {
    for (const kind of ['sloop', 'packet', 'freighter'] as const) {
      for (const pay of [1, RUN.pay]) for (const bonus of [0, 1]) {
        expect(payOf(kind, { ...rules, pay, bonus })).toBe(2 * payOf(kind, { ...RULES, pay, bonus }));
      }
    }
    const leg = newRun(1).ways[2]![0]!;
    expect(tradeOf(leg, rules).oil).toBe(2 * tradeOf(leg).oil);
  });

  it('runs the water a third harder, in a gale as well', () => {
    for (const weather of ['clear', 'gale'] as const) {
      const [was, is] = [RULES, rules].map((r) => seaOf(calm({ weather }), r));
      expect(is!.currentY).toBeCloseTo(was!.currentY * 4 / 3);
    }
  });

  it('carries a lost ship along the edge of the chart, not over it', () => {
    const s = coast({ lanes: [{ name: 'Lane', points: [{ x: 0, y: 900 }, { x: 750, y: 900 }, { x: 1480, y: 500 }] }] });
    const open = buildWorld(s);
    const def = calm({ currentSpeed: 40 });
    const southmost = (r: Rules): number => {
      const ship = { ...makeShip(open, 1, 'freighter', 0), fix: 0 };
      let y = 0;
      for (let i = 0; i < 600; i++) { sail(open, seaOf(def, r), ship, 1 / 20); y = Math.max(y, ship.y); }
      return y;
    };
    expect(southmost(RULES)).toBeGreaterThan(1000);
    expect(southmost(rules)).toBe(1000);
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

  it('give back what was paid for them, whatever a gift has made of the price since', () => {
    const refunds = ([[], ['hall']] as GiftId[][]).map((gifts) => {
      const s = newSession(aboard([], { startOil: 300 }));
      const far = place(s, 'mirror', at(20, 5))!;
      place(s, 'lamp', at(20, 3));
      lightLamps(s);
      until(s, 'dawn');
      s.boons = [...gifts];
      if (gifts[0]) takeBoon(s, gifts[0]);
      beginDay(s);
      return refundFor(s, far);
    });
    expect(refunds[1]).toBe(refunds[0]);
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
    const hears = (): boolean => { tell({ beams: signalsNow(w, [], [], 0).beams, faint: null, bells: n.bells, dt: 0, lamps: null, horn: null, flat: null }, ship); return ship.heard; };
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
    const silent = { lanes: [], trouble: 0, ships: 0, uncharted: [0], unknown: 4, parts: [], liner: null };
    expect(s.forecast).toEqual(silent);
    const lamp = place(s, 'lamp', at(34, 5))!;
    expect(s.forecast).toEqual(silent);
    expect(rehearse(s, 'lamp', at(20, 5), 1)).toEqual(silent);
    expect(makeEmitters([lamp], calm(), s.rules)[0]!.range).toBeCloseTo(LENS.standard.range * 4 / 3);
    lightLamps(s);
    until(s, 'night');
    expect(resumeSession(map, json(saveSession(s))).forecast).toEqual(silent);
    // Mirrors are no lamps.
    expect(makeEmitters([building('mirror', at(9, 5))], calm(), s.rules)[0]!.range).toBe(MIRROR.range);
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
    // Bells are not to do its work for it.
    for (let i = 0; i < GIFT.greatBuoys; i++) expect(place(s, 'buoy', at(4 + i, 18))).not.toBeNull();
    expect(quoteAt(s, 'buoy', at(10, 18)).refusal).toBe('too-many');
    s.buildings = s.buildings.filter((b) => b.kind !== 'buoy');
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
    ['bearings', 'pair', 'counter', 'hall', 'afterglow', 'bells', 'glass', 'lash', 'free', 'blind', 'luck', 'fields', 'two', 'horn', 'siren'],
    ['great', 'counter', 'hall', 'afterglow', 'bells', 'free', 'luck', 'two', 'horn', 'siren'],
  ];
  const { ways } = newRun(4);
  const legs = ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));
  /** Shallow all over: where the bells of a test may lie should not hang on where a bank does. */
  const chart = (gifts: readonly GiftId[], leg: number): MapDef =>
    ({ ...legs[leg]!, shelf: 2000, startOil: 500, lives: 99, nights: [legs[leg]!.nights.at(-1)!], run: { ...legs[leg]!.run!, gifts, leg: 1 } });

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

  it.each([...TOGETHER, ['afterglow', 'bells'] as GiftId[], ['two', 'horn', 'fields', 'siren'] as GiftId[]].map((ids) => [ids.join(' '), ids] as const))('can be put down in the middle of a night and taken up again: %s', (_, gifts) => {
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
      if (gifts.includes('two')) expect(saved.some(({ data }) => JSON.parse(data).night.minding), 'saved while a lamp stays on a ship').toBe(true);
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
    expect(GIFTS.bells.text).toContain(`cost ${GIFT.bellCost},`);
    expect(GIFT.bellCost).toBeLessThan(RUN.cost.buoy);
    expect(GIFTS.bearings.text).toContain(`${GIFT.crossWithin} seconds keeps its course ${GIFT.crossFix} times`);
    expect(GIFTS.two.text).toContain(`${GIFT.linger} seconds`);
    expect(GIFT.siren).toEqual({ pay: 2, current: 4 / 3 });
    for (const id of ['hall', 'afterglow'] as const) expect(GIFTS[id].text).toContain(`Mirrors cost ${GIFT.mirrorCost}, reach a third further`);
    expect(GIFT.mirrorCost).toBeLessThan(RULES.cost.mirror);
    expect([GIFT.heldReach, GIFT.wokenReach, GIFT.scraped]).toEqual([2, 2, 2]);
    expect([GIFT.pairReach, GIFT.blindReach, GIFT.mirrorReach]).toEqual([4 / 3, 4 / 3, 4 / 3]);
    expect([GIFTS.great.text.includes('no more than three bell buoys'), GIFT.greatBuoys]).toEqual([true, 3]);
    expect(GIFT.greatReach).toBeGreaterThan(Math.hypot(1600, 1000));
    expect(PERIOD).toBe(8);
  });
});
