// Nights that change part-way: when, for whom, and whether the forecast, the night and a save all agree on it.
import { describe, expect, it } from 'vitest';
import { forecastNight } from './forecast';
import { entries, hoursOf, lastLight, seaOf } from './hours';
import { makeEmitters } from './light';
import { holdLight, lashLight, makeNight, nightOver, pickLamp, resumeNight, saveNight, stepNight, tollOf, type Night } from './night';
import { withGift } from './gifts';
import { RULES, type Rules } from './rules';
import { lightLamps, newSession, resumeSession, saveSession, step } from './session';
import { at, building, calm, coast, json, run } from './testkit';
import { DT, GIFT, LAST, LENS, PERIOD, SHIP, TWIST } from './tuning';
import type { Building, NightDef, SimEvent } from './types';
import { buildWorld } from './world';

/** Rock all along the south of the channel, so that whoever is lost for long strikes. */
const w = buildWorld(coast({ reefs: Array.from({ length: 24 }, (_, i) => ({ x: 180 + i * 50, y: 610, r: 30 })) }));
const ships = [{ lane: 0, kind: 'sloop' as const, count: 12 }];
const night = (over: Partial<NightDef>): NightDef => calm({ ships, currentSpeed: 14, ...over });
const oil: Rules = { ...RULES, badOil: true };
/** From the open sea in the west to the harbour in the east. */
const [far, middle, near] = [building('lamp', at(6, 6)), building('lamp', at(18, 6)), building('lamp', at(34, 6))];
const three = [middle, near, far] as const;
const begin = (buildings: readonly Building[], def: NightDef, rules = RULES, spare = 100): Night => makeNight(buildings, def, { seed: 3, oil: spare, rules });
/** Every event of a whole night, with the moment it came. */
function watch(n: Night, buildings: readonly Building[], each?: () => void): { t: number; e: SimEvent }[] {
  const out: { t: number; e: SimEvent }[] = [];
  run(w, n, buildings, Infinity, () => {
    out.push(...n.events.map((e) => ({ t: n.t, e })));
    n.events = [];
    each?.();
  });
  return out;
}

describe('the hours of a night', () => {
  it('are one on any ordinary night, whatever stands and whatever the weather', () => {
    for (const weather of ['clear', 'fog', 'gale'] as const) {
      const [hour, ...more] = hoursOf(w, three, calm({ weather }));
      expect(more).toEqual([]);
      expect(hour).toEqual({ from: 0, sea: seaOf(calm({ weather })), failing: new Map(), reach: 1 });
    }
    expect(forecastNight(w, three, calm()).parts).toEqual([]);
  });

  it('turn the tide right round in the Great Storm, and take from light and crews', () => {
    const def = night({ last: 'storm', weather: 'gale' });
    const [before, after] = hoursOf(w, three, def) as [ReturnType<typeof hoursOf>[number], ReturnType<typeof hoursOf>[number]];
    expect(after.from).toBeCloseTo(LAST.storm.at * lastLight(def));
    expect(after.sea.currentY).toBeCloseTo(-LAST.storm.turned * before.sea.currentY);
    expect(after.sea.fixTime).toBeCloseTo(LAST.storm.fix * before.sea.fixTime);
    expect([before.reach, after.reach]).toEqual([1, LAST.storm.reach]);
    expect(makeEmitters(three, def, RULES, after)[0]!.reach).toBeCloseTo(LENS.standard.range * LAST.storm.reach);
  });

  it('put the lamps out one by one in the Long Dark, the furthest from the harbour first and the nearest never', () => {
    const def = night({ last: 'dark' });
    const hours = hoursOf(w, three, def);
    expect(hours.map((h) => [...h.failing.keys()])).toEqual([[], [far.id], [far.id, middle.id]]);
    expect(hours[1]!.from).toBeCloseTo(LAST.dark.first * lastLight(def));
    expect(hours.at(-1)!.from).toBeLessThan(entries(def).to);
    expect(hours.every((h) => [...h.failing.values()].every((how) => how === 'out'))).toBe(true);
  });

  it('put out for a while, where the oil is bad, the lamp that overlooks the most of tonight\'s channels', () => {
    // The harbour lamp sees half as much water as either of the others, and of those two the long lens sees more.
    const all = [near, { ...middle, lens: 'long' as const }, far];
    const hours = hoursOf(w, all, night({}), oil);
    expect(hours.map((h) => [...h.failing.entries()])).toEqual([[], [[middle.id, 'out']], []]);
    expect([hours[1]!.from, hours[2]!.from].map((t) => t / lastLight(night({})))).toEqual([TWIST.badOil.from, TWIST.badOil.to].map((x) => expect.closeTo(x) as number));
    // One with no oil tonight is not there to go out.
    expect([...hoursOf(w, [near, { ...middle, lens: 'long', fuelled: false }, far], night({}), oil)[1]!.failing.keys()]).toEqual([far.id]);
  });

  it('say nothing of how many ships sail where: only which channels are in use', () => {
    const lanes = [0, 1].map((k) => ({ name: `${k}`, points: [{ x: 0, y: 400 + k * 200 }, { x: 750, y: 400 + k * 200 }, { x: 1480, y: 500 }] }));
    const two = buildWorld(coast({ lanes }));
    const which = (a: number, b: number): (number | undefined)[] => hoursOf(two, three, night({ ships: [{ lane: 0, kind: 'sloop', count: a }, { lane: 1, kind: 'sloop', count: b }] }), oil).map((h) => [...h.failing.keys()][0]);
    expect(which(1, 9)).toEqual(which(9, 1));
  });

  it.each([['dark', night({ last: 'dark' }), RULES], ['bad oil', night({}), oil]] as const)('never leave the hand without a lamp: an only one burns low. %s', (_, def, rules) => {
    const hours = hoursOf(w, [middle], def, rules);
    expect(hours.map((h) => h.failing.get(middle.id))).toEqual([undefined, 'low', undefined]);
    const [e] = makeEmitters([middle], def, rules, hours[1]);
    expect([e!.on, e!.reach, e!.grasp]).toEqual([true, LENS.standard.range * TWIST.badOil.low, LENS.standard.range * TWIST.badOil.low]);
    // The great light would still cross half the chart, and nobody would notice.
    const great = withGift(rules, 'great');
    expect(makeEmitters([middle], def, great, hoursOf(w, [middle], def, great)[1])[0]!.reach).toBe(LENS.long.range);
    expect(hoursOf(w, [], def, rules)).toHaveLength(1);
  });
});

describe('a night that changes', () => {
  it('plays by its hours, and says so once each', () => {
    const def = night({ last: 'dark' });
    const hours = hoursOf(w, three, def);
    const n = begin(three, def);
    const said = watch(n, three).filter((x) => ['out', 'low', 'relit', 'turned'].includes(x.e.type));
    expect(said.map((x) => x.e)).toEqual([{ type: 'out', emitter: far.id }, { type: 'out', emitter: middle.id }]);
    said.forEach((x, i) => expect(x.t - hours[i + 1]!.from).toBeLessThan(DT * 1.01));
    expect(n.emitters.map((e) => [e.id, e.on])).toEqual(expect.arrayContaining([[far.id, false], [middle.id, false], [near.id, true]]));
    expect(n.emitters.find((e) => e.id === far.id)!.glow).toBeLessThan(0.05);
  });

  it('turns the water under ships already at sea', () => {
    const def = night({ last: 'storm', weather: 'gale' });
    const n = begin([], def);
    const said = watch(n, []);
    expect(said.filter((x) => x.e.type === 'turned')).toHaveLength(1);
    expect(n.sea.currentY).toBeLessThan(0);
  });

  it('brings a lamp back in step with the rest', () => {
    const [a, b] = [begin(three, night({}), oil), begin(three, night({}))];
    run(w, a, three, 0.75 * lastLight(night({})));
    run(w, b, three, 0.75 * lastLight(night({})));
    expect(a.emitters.every((e) => e.on)).toBe(true);
    expect(a.emitters.map((e) => e.bearing)).toEqual(b.emitters.map((e) => e.bearing));
  });

  it('takes a lamp that goes out from the hand and off the rope, and gives it back to neither', () => {
    const rules = withGift(oil, 'lash');
    const all = [middle, near];
    const [, out] = hoursOf(w, all, night({}), rules);
    expect(out!.failing.has(middle.id)).toBe(true);
    const p = { x: middle.x, y: 500 };
    for (const tie of [false, true]) {
      const n = begin(all, night({}), rules);
      run(w, n, all, out!.from - 1);
      holdLight(w, n, p, middle.id);
      expect(n.hold?.emitter).toBe(middle.id);
      if (tie) expect(lashLight(n)).toBe(true);
      run(w, n, all, 1.5);
      expect([n.hold, n.lashed]).toEqual([null, null]);
      const e = n.emitters.find((x) => x.id === middle.id)!;
      expect([e.held, e.on, e.range]).toEqual([false, false, e.reach]);
      // Whichever lamp answers now, it is not that one, not even if asked for by name.
      expect(pickLamp(w, n, p)!.emitter.id).toBe(near.id);
      holdLight(w, n, p, middle.id);
      expect(n.hold).toBeNull();
    }
  });

  it('shortens the reach of a lamp in the hand too, and lengthens it again', () => {
    const def = night({});
    const [, low, after] = hoursOf(w, [middle], def, oil);
    const n = begin([middle], def, { ...oil, handOil: 0 });
    run(w, n, [middle], low!.from - 1);
    holdLight(w, n, { x: middle.x, y: 500 });
    const e = n.emitters[0]!;
    const full = e.grasp;
    run(w, n, [middle], 2);
    expect([n.hold?.emitter, e.range]).toEqual([middle.id, full * TWIST.badOil.low]);
    run(w, n, [middle], after!.from - low!.from);
    expect(e.range).toBe(full);
  });

  it.each([['storm', night({ last: 'storm', weather: 'gale' }), RULES], ['dark', night({ last: 'dark' }), RULES], ['bad oil', night({}), oil]] as const)('is the same night put down at any moment: %s', (_, def, rules) => {
    const all = [...three, building('mirror', at(12, 6), 1), building('buoy', at(20, 13))];
    const whole = begin(all, def, rules);
    const saved: string[] = [];
    let i = 0;
    run(w, whole, all, Infinity, () => { if (i++ % 900 === 450) saved.push(JSON.stringify(saveNight(whole))); });
    expect(saved.length).toBeGreaterThan(5);
    for (const s of saved) {
      const n = resumeNight(JSON.parse(s) as ReturnType<typeof saveNight>, def, rules);
      run(w, n, all);
      expect(json(saveNight(n))).toEqual(json(saveNight(whole)));
    }
  });
});

it('a night taken up again knows its hour at once, before anything moves', () => {
  const map = coast({ reefs: [...w.map.reefs], nights: [night({ last: 'storm', weather: 'gale' })], startOil: 400, lives: 99 });
  const s = newSession(map, 3);
  s.buildings.push(...three.map((b) => ({ ...b })));
  lightLamps(s);
  expect(s.night!.hours).toHaveLength(2);
  while (s.night!.hour === 0) step(s, DT);
  const t = resumeSession(map, json(saveSession(s)));
  expect([t.night!.hour, t.night!.sea]).toEqual([1, s.night!.sea]);
  // It is not a second midnight.
  t.night!.events = [];
  step(t, DT);
  expect(t.night!.events.filter((e) => e.type === 'turned')).toEqual([]);
});

describe('the forecast of a night that changes', () => {
  /** Ships that strike on real nights that nobody has a hand in, and in which of its hours. */
  function real(all: readonly Building[], def: NightDef, rules: Rules, nights = 60): number[] {
    const hours = hoursOf(w, all, def, rules);
    const struck = hours.map(() => 0);
    for (let seed = 0; seed < nights; seed++) {
      const n = makeNight(all, def, { seed, oil: 0, rules });
      const seen = new Set<number>();
      while (!nightOver(n)) {
        stepNight(w, n, all, 1 / 20);
        for (const e of n.events) if (e.type === 'aground' && !seen.has(e.ship)) { seen.add(e.ship); struck[n.hour]! += 1 / nights; }
        n.events = [];
      }
    }
    return struck;
  }

  it.each([['storm', night({ last: 'storm', weather: 'gale' }), RULES], ['dark', night({ last: 'dark' }), RULES], ['bad oil', night({}), oil]] as const)('is borne out by real nights, part by part: %s', (_, def, rules) => {
    const all = [middle, near];
    const f = forecastNight(w, all, def, rules);
    const struck = real(all, def, rules);
    expect(f.trouble).toBeGreaterThan(0.5);
    expect(Math.abs(f.trouble - struck.reduce((a, b) => a + b))).toBeLessThan(0.6);
    f.parts.forEach((p, i) => expect(Math.abs(p.trouble - struck[i]!), `part ${i}`).toBeLessThan(0.6));
    expect(f.parts.reduce((sum, p) => sum + p.trouble, 0)).toBeCloseTo(f.trouble);
    expect(f.parts.at(-1)!.to).toBe(Infinity);
    for (const l of [...f.lanes, ...f.parts.flatMap((p) => p.lanes)]) for (const m of l.marks) expect(m.share).toBeLessThanOrEqual(1.0001);
  }, 60_000);

  it('gives in each part the share of the ships that come by in it', () => {
    // With nothing built every ship is driven onto the rocks before midnight, and none after it: then the water runs away from them.
    const f = forecastNight(w, [], night({ last: 'storm', weather: 'gale' }));
        const most = (lanes: typeof f.lanes): number => Math.max(...lanes[0]!.marks.filter((m) => m.y > 500).map((m) => m.share));
    expect(most(f.parts[0]!.lanes)).toBeGreaterThan(0.6);
    expect(most(f.lanes)).toBeLessThan(0.8 * most(f.parts[0]!.lanes));
  });

  it('promises nothing of uncharted water, but still says when lamps go out', () => {
    const f = forecastNight(w, three, night({ last: 'dark' }), RULES, undefined, [0]);
    expect(f).toMatchObject({ lanes: [], trouble: 0, unknown: 12, liner: null });
    expect(f.parts.map((p) => [p.trouble, p.lanes.length, p.hour.failing.size])).toEqual([[0, 0, 0], [0, 0, 1], [0, 0, 2]]);
  });
});

describe('the Great Ship', () => {
  const def = night({ last: 'ship', ships: [...ships, { lane: 0, kind: 'liner', count: 1 }] });

  it('comes in the middle of the night, at a moment nobody can know to the second, and moves nobody else', () => {
    const { from, to } = entries(def);
    const came = Array.from({ length: 40 }, (_, seed) => makeNight([], def, { seed, oil: 0 }).arrivals.find((a) => a.kind === 'liner')!.t);
    for (const t of came) expect(Math.abs(t - (from + to) / 2)).toBeLessThanOrEqual(PERIOD / 2);
    expect(Math.max(...came) - Math.min(...came)).toBeGreaterThan(PERIOD * 0.7);
    const without = makeNight([], night({}), { seed: 7, oil: 0 }).arrivals;
    const withHer = makeNight([], def, { seed: 7, oil: 0 }).arrivals;
    expect(withHer.filter((a) => a.kind !== 'liner')).toEqual(without);
    expect(withHer.map((a) => a.t)).toEqual([...withHer.map((a) => a.t)].sort((a, b) => a - b));
  });

  it('has a line of her own in the forecast', () => {
    expect(forecastNight(w, [], def).liner).toBe(1);
    expect(forecastNight(w, [], night({})).liner).toBeNull();
    expect(forecastNight(w, [], def, RULES, undefined, [0]).liner).toBeNull();
  });

  it('puts out three lanterns if she founders, and pays if she comes in', () => {
    const alone = { ...def, ships: [{ lane: 0, kind: 'liner' as const, count: 1 }] };
    const n = begin([], alone);
    run(w, n, []);
    expect([n.lost, n.liner, tollOf(n)]).toEqual([1, 'lost', LAST.ship.lanterns]);
    // And a coast loses them all: she can end it by herself.
    for (const lives of [5, 3]) {
      const s = newSession(coast({ reefs: [...w.map.reefs], nights: [alone], lives }), 3);
      lightLamps(s);
      while (s.phase === 'dusk' || s.phase === 'night') step(s, DT);
      expect([s.lives, s.phase, s.reports.at(-1)!.liner]).toEqual([lives - LAST.ship.lanterns, lives > 3 ? 'won' : 'lost', 'lost']);
    }
    const calmer = buildWorld(coast());
    const home = begin([], alone);
    run(calmer, home, []);
    expect([home.home, home.liner, tollOf(home), home.earned]).toEqual([1, 'home', 0, SHIP.liner.pay]);
  });
});

it('sea smoke takes from a lamp that turns, and nothing from one in the hand', () => {
  const smoke = { ...RULES, turningReach: TWIST.smoke.reach };
  const of = (rules: Rules): number[] => { const e = makeEmitters([middle], calm(), rules)[0]!; return [e.reach, e.grasp]; };
  expect(of(smoke)).toEqual([LENS.standard.range * TWIST.smoke.reach, LENS.standard.range]);
  expect(of(withGift(smoke, 'glass'))).toEqual([LENS.standard.range * TWIST.smoke.reach, LENS.standard.range * GIFT.heldReach]);
  expect(of(withGift(smoke, 'great'))).toEqual([GIFT.greatReach * TWIST.smoke.reach, GIFT.greatReach]);
  expect(makeEmitters([building('mirror', at(9, 5))], calm(), smoke)[0]!.reach).toBe(makeEmitters([building('mirror', at(9, 5))], calm())[0]!.reach);
});
