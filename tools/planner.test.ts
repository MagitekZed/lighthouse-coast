// The bots keep a quick copy of what lights, bells, the horn and the water do. It must say about what the game says.
import { forecastNight } from '../src/game/forecast';
import { FLIPS } from '../src/game/flip';
import { withGift, type GiftId } from '../src/game/gifts';
import { LAST_IDS, TWISTS } from '../src/game/twists';
import { asLast, drawLeg, planOf, RUN_LEGS, runCoast, withConvoy, withDerelict } from '../src/game/maps/run';
import { holdLight, makeNight, releaseLight, type Arrival } from '../src/game/night';
import { rng } from '../src/game/rng';
import { chartOf, newRun } from '../src/game/run';
import { RULES } from '../src/game/rules';
import { beginDay, lightLamps, newSession, place, step, type Session } from '../src/game/session';
import { makeShip } from '../src/game/ships';
import { at, building, calm, coast, reefAt, run, until } from '../src/game/testkit';
import { COLS, DT, GIFT, ROWS, TAU } from '../src/game/tuning';
import type { LastId, MapDef, ShipKind, TwistId } from '../src/game/types';
import { buildWorld } from '../src/game/world';
import { Hand, strike, work } from './bots';
import { Chart, expected, outlook, sites, standingNow } from './planner';

const { ways } = newRun(4);
const legs = ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));

/** Every coast a run may end on, for one that let the Rich Ship go: a derelict sails there too. */
const lasts = RUN_LEGS.at(-1)!.map((c, i) => runCoast(withDerelict(drawLeg(c, RUN_LEGS.length - 1, 'rough', rng(4), FLIPS[i]!)), 0, [], { seed: 1, gifts: [], crew: [], pledge: null, letGo: true }));

/** A coast of a run with these gifts, and a few lamps and bells set down by chance near its lanes. It is shallow all over, so that where they fall does not hang on where a bank lies. */
function furnished(map: MapDef, gifts: readonly GiftId[], seed: number): Session {
  const s = newSession({ ...map, shelf: 2000, startOil: 500, nights: [map.nights.at(-1)!], run: { ...map.run!, leg: 1, gifts } });
  const r = rng(seed);
  for (const [kind, count] of [['lamp', 2], ['buoy', 1]] as const) {
    for (let tries = 0, n = 0; tries < 6000 && n < count; tries++) {
      const cell = at(Math.floor(r() * COLS), Math.floor(r() * ROWS));
      const near = s.def.ships.some((c) => s.world.lanes[c.lane]!.points.some((q) => Math.hypot(q.x - cell.col * 40, q.y - cell.row * 40) < 260));
      if (near && place(s, kind, cell, r() * TAU)) n++;
    }
  }
  return s;
}

describe('the bots\' table of a night', () => {
  /** How far it is from the forecast, a ship, over every coast of a run: all together, and one by one. */
  const apart = (gifts: readonly GiftId[], maps: readonly MapDef[] = legs): { bias: number; each: number } => {
    let sum = 0, each = 0, n = 0;
    for (const map of maps) for (let seed = 1; seed <= 3; seed++) {
      const s = furnished(map, gifts, seed);
      const real = forecastNight(s.world, s.buildings, s.def, s.rules, 32);
      const off = (new Chart(s.world, s.def, s.rules, 0, 32).judge(standingNow(s)).trouble - real.trouble) / real.ships;
      sum += off;
      each += Math.abs(off);
      n++;
    }
    return { bias: Math.abs(sum) / n, each: each / n };
  };

  it.each([[[]], [['horn']], [['siren']], [['horn', 'siren', 'fields', 'two']]] as [GiftId[]][])('agrees with the forecast on what is in trouble: %s', (gifts) => {
    const { bias, each } = apart(gifts);
    expect(bias).toBeLessThan(0.05);
    expect(each).toBeLessThan(0.1);
  }, 60_000);

  it('is all a keeper has to go by on uncharted water, whatever the books know', () => {
    const map = coast({ reefs: [{ x: 500, y: 585, r: 40 }], nights: [calm({ ships: [] }), calm()], rules: { uncharted: 'new' } });
    const s = newSession(map);
    lightLamps(s);
    until(s, 'dawn');
    beginDay(s);
    expect(s.forecast).toMatchObject({ trouble: 0, uncharted: [0] });
    expect(expected(s)).toBeCloseTo(new Chart(s.world, s.def, s.rules, 8).judge([]).trouble);
    expect(expected(s)).toBeGreaterThan(3);
    expect(outlook(s)).toEqual(forecastNight(s.world, [], s.def, s.rules));
  });

  it('is all a keeper has on the first night of a run\'s uncharted coast too, and never again on a lane that ships have sailed', () => {
    const coast = RUN_LEGS[1]!.find((c) => c.opens.length === 3)!;
    const s = newSession(runCoast(drawLeg(coast, 1, 'uncharted', rng(3), 'plain'), 200, [], { seed: 1, gifts: [], crew: [], pledge: null }));
    s.boons = [];
    const byTable = (def = s.def): number => new Chart(s.world, def, s.rules, 8).judge(standingNow(s)).trouble;
    expect(s.forecast).toMatchObject({ trouble: 0, uncharted: [0] });
    expect(expected(s)).toBeCloseTo(byTable());
    expect(expected(s)).toBeGreaterThan(1);
    // And it is enough to build by.
    const before = outlook(s).trouble;
    work(s, 'builder', rng(1), 0.01);
    expect(outlook(s).trouble).toBeLessThan(before - 1);
    lightLamps(s);
    until(s, 'dawn');
    s.boons = [];
    beginDay(s);
    expect(s.forecast.uncharted).toEqual([1]);
    const fresh = s.def.ships.filter((c) => c.lane === 1);
    expect(fresh.length).toBeGreaterThan(0);
    expect(expected(s)).toBeCloseTo(s.forecast.trouble + byTable({ ...s.def, ships: fresh }));
  });

  it('counts the ships that follow from the Anchorage, and the shoals that have risen since yesterday', () => {
    const moving = RUN_LEGS.flatMap((coasts, leg) => coasts.filter((c) => c.chart.shoals).map((c) => ({ c, leg })));
    expect(moving.length).toBeGreaterThan(0);
    for (const { c, leg } of moving) {
      const plain = drawLeg(c, leg, 'fair', rng(6), 'plain');
      const led = withConvoy(plain, 1, 'freighter', 4);
      expect(planOf(led)).toBe(c);
      const s = newSession({ ...runCoast(led, 200, [], { seed: 1, gifts: [], crew: [], pledge: null }), lives: 99 });
      s.boons = [];
      lightLamps(s);
      until(s, 'dawn');
      s.boons = [];
      beginDay(s);
      expect(s.shoals.length).toBeGreaterThan(0);
      const table = new Chart(s.world, s.def, s.rules, 0, 32).judge([]).trouble;
      expect(Math.abs(table - s.forecast.trouble) / s.forecast.ships).toBeLessThan(0.1);
      expect(s.forecast.ships).toBe(plain.nights[1]!.ships.reduce((n, x) => n + x.count, 0) + 4);
    }
  });

  it('agrees with it on a night with a derelict, with and without gifts that tell on her', () => {
    for (const gifts of [[], ['horn', 'siren', 'bearings', 'fields', 'two']] as GiftId[][]) {
      const { bias, each } = apart(gifts, lasts);
      expect(bias).toBeLessThan(0.05);
      expect(each).toBeLessThan(0.1);
    }
    // And on her alone.
    for (const map of lasts) {
      const s = furnished({ ...map, nights: [{ ...map.nights[2]!, ships: map.nights[2]!.ships.slice(-1) }] }, ['horn', 'bearings'], 2);
      const real = forecastNight(s.world, s.buildings, s.def, s.rules, 48).trouble;
      expect(Math.abs(new Chart(s.world, s.def, s.rules, 0, 48).judge(standingNow(s)).trouble - real), map.name).toBeLessThan(0.35);
    }
  }, 60_000);

  it('sees the rock that strong water carries a ship to once she has been lit past the first', () => {
    const leg = drawLeg(RUN_LEGS[1]!.find((c) => c.chart.id === 'first-light')!, 1, 'fair', rng(5), 'plain');
    // A bell at the first gate, wherever the shallows are, and water that sets south from there to the small island.
    const s = newSession({ ...runCoast({ ...leg, nights: [{ ...leg.nights[0]!, currentDir: Math.PI * 0.98 / 2 }] }, 200, [], { seed: 1, gifts: ['siren'], crew: [], pledge: null }), shelf: 2000 });
    s.boons = [];
    expect(place(s, 'buoy', at(8, 15))).not.toBeNull();
    expect(s.forecast.trouble).toBeGreaterThan(4);
    expect(new Chart(s.world, s.def, s.rules, 0, 32).judge(standingNow(s)).trouble).toBeGreaterThan(4);
  });

  it('has a derelict off the rocks lose her course again sooner than another, as the forecast does', () => {
    // As slow as each other, both strike the first; only one still knows her way past the second.
    const w = buildWorld(coast({ reefs: [{ x: 330, y: 570, r: 30 }, { x: 470, y: 565, r: 14 }] }));
    const [other, her] = (['freighter', 'derelict'] as const).map((kind) => new Chart(w, calm({ ships: [{ lane: 0, kind, count: 1 }], currentSpeed: 14 }), RULES, 0, 32).judge([]));
    expect([other!.trouble, her!.trouble]).toEqual([1, 1]);
    // Striking twice is worse than once.
    expect(her!.score).toBeGreaterThan(other!.score + 0.2);
  });

  it('knows that strong water leaves a lost ship at the edge of the chart, where a lamp may still find her', () => {
    const w = buildWorld(coast({ reefs: [{ x: 1100, y: 985, r: 20 }], run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts: ['siren'], crew: [], pledge: null } }));
    const lamp = building('lamp', at(32, 17), -Math.PI / 2);
    const [def, rules] = [calm({ currentSpeed: 34 }), withGift(RULES, 'siren')];
    // By itself its light comes too late for any of them, but all lie within reach of the hand.
    expect(forecastNight(w, [lamp], def, rules, 32).trouble).toBe(4);
    expect(new Chart(w, def, rules, 0, 32).judge([{ ...lamp, counter: false }])).toMatchObject({ trouble: 4, hidden: 0 });
  });

  it('hears the horn as the forecast does', () => {
    const w = buildWorld(coast({ harbour: at(15, 6), reefs: [{ x: 760, y: 690, r: 50 }] }));
    const trouble = (horn: number): number => new Chart(w, calm(), { ...withGift(RULES, 'horn'), horn }, 0, 48).judge([]).trouble;
    const real = (horn: number): number => forecastNight(w, [], calm(), { ...withGift(RULES, 'horn'), horn }, 48).trouble;
    expect(real(450)).toBeLessThan(real(0) - 1);
    for (const far of [0, 450]) expect(Math.abs(trouble(far) - real(far))).toBeLessThan(0.5);
  });

  it('counts what a lamp beside a field could mend for nothing', () => {
    const w = buildWorld(coast({ reefs: [{ x: 700, y: 560, r: 60 }] }));
    const items = (...bs: ReturnType<typeof building>[]) => bs.map((b) => ({ ...b, counter: false }));
    const lamp = building('lamp', at(19, 6), -Math.PI / 2);
    const judge = (...bs: ReturnType<typeof building>[]) => new Chart(w, calm(), withGift(RULES, 'fields'), 0).judge(items(...bs));
    const alone = judge(lamp);
    const fed = judge(lamp, building('field', at(18, 6)));
    expect(alone.trouble).toBeGreaterThan(0);
    expect(alone.eased).toBe(0);
    expect(fed.eased).toBeGreaterThan(0);
    expect(fed.trouble).toBe(alone.trouble);
  });
});

describe('the bots looking ahead', () => {
  const w = buildWorld(coast({ reefs: reefAt(10) }));
  // It has just gone by.
  const lamp = building('lamp', at(17, 5), 2.5);
  const night = (gift: GiftId) => {
    const rules = { ...withGift(RULES, gift), fixTime: 0.5 };
    const n = { ...makeNight([lamp], calm({ ships: [] }), { seed: 1, oil: 99, rules }), arrivals: [{ t: 9999, lane: 0, kind: 'sloop' as const }] };
    n.ships = [{ ...makeShip(w, 1, 'sloop', 0), s: 660, x: 660, y: 500, fix: 0.5 }];
    return n;
  };

  it('knows that a lamp let go of stays on its ship, and for how long', () => {
    const n = night('two');
    const ship = n.ships[0]!;
    expect(strike(w, n, ship, 5)).not.toBeNull();
    holdLight(w, n, ship);
    run(w, n, [lamp], 1.5, () => holdLight(w, n, ship));
    Object.assign(ship, { s: 660, x: 660, y: 500, offX: 0, offY: 0 });
    releaseLight(n);
    expect(n.minding).not.toBeNull();
    expect(strike(w, n, ship, 5)).toBeNull();
    n.minding!.left = DT;
    expect(strike(w, n, ship, 5)).not.toBeNull();
  });

  it('lets a ship strike for the pay, but never one that pays nothing', () => {
    const takes = (kind: ShipKind): boolean => {
      const s = newSession(coast({ reefs: reefAt(10), nights: [calm({ ships: [{ lane: 0, kind, count: 1 }] })], run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts: ['luck'], crew: [], pledge: null } }));
      s.boons = [];
      s.buildings.push(building('lamp', at(17, 5), 2.5));
      lightLamps(s);
      until(s, 'night');
      const n = s.night!;
      n.arrivals.forEach((a, i) => { (n.arrivals as Arrival[])[i] = { ...a, t: 9999 }; });
      n.ships = [{ ...makeShip(s.world, 1, kind, 0), s: 690, x: 690, y: 500, fix: 0.2 }];
      const hand = new Hand(() => 0.99);
      for (let t = 0; t < 1.5; t += DT) {
        hand.act(s);
        step(s, DT);
      }
      expect(n.ships[0]!.state).toBe('sailing');
      return n.hold !== null;
    };
    expect([takes('freighter'), takes('derelict')]).toEqual([false, true]);
  });

  it('knows when the horn will next be heard', () => {
    const near = buildWorld(coast({ harbour: at(17, 6), reefs: reefAt(10) }));
    const n = night('horn');
    const ship = n.ships[0]!;
    const due = strike(near, n, ship, 5)!.due;
    expect(due).toBeGreaterThan(1);
    n.t = 8 - due / 2;
    expect(strike(near, n, ship, 5)?.due ?? Infinity).toBeGreaterThan(due);
    expect(GIFT.horn).toBeGreaterThan(240);
  });
});

describe('a night that changes, on the table', () => {
  const last = RUN_LEGS.length - 1;
  it.each([...LAST_IDS, 'badOil', 'smoke', 'green'] as const)('is judged about as the forecast has it: %s', (odd) => {
    const off: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const leg = drawLeg(RUN_LEGS[last]![seed % RUN_LEGS[last]!.length]!, last, 'rough', rng(seed));
      const at = odd in TWISTS ? { ...leg, twist: odd as TwistId } : asLast(leg, odd as LastId);
      const map = runCoast(at, 300, [0, 0, 0], { seed: 1, gifts: [], crew: [], pledge: null });
      const s = newSession({ ...map, nights: map.nights.slice(-1), lanes: map.lanes.map((l) => ({ ...l, opens: 0 })) }, seed);
      s.boons = [];
      const all = sites(s, 'lamp', 300);
      const r = rng(seed);
      for (let i = 0; i < 40 && s.buildings.length < 3; i++) place(s, 'lamp', all[Math.floor(r() * all.length)]!, r() * 6);
      off.push(new Chart(s.world, s.def, s.rules, 0, 24).judge(standingNow(s)).trouble - s.forecast.trouble);
    }
    // One coast may be well out, for the table does not follow a ship from one hour into the next. They must not all be out the same way.
    expect(Math.abs(off.reduce((a, b) => a + b) / off.length)).toBeLessThan(1.2);
    for (const x of off) expect(Math.abs(x)).toBeLessThan(3);
  }, 30_000);
});
