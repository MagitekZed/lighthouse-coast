// What a run may find on a coast besides its water, and the night that ends it.
import { describe, expect, it } from 'vitest';
import { forecastNight } from './forecast';
import { asLast, drawLeg, drawWays, RUN_LEGS, runCoast, type Leg } from './maps/run';
import { lineOfSight } from './geometry';
import { FLIPS } from './flip';
import { siteRefusal } from './build';
import { shineOf } from './light';
import { rng } from './rng';
import { RULES } from './rules';
import { accountOf, advanceOf, bravePays, chooseCoast, choicesOf, keptPays, lastOf, legOf, newRun, tradeOf, type Run } from './run';
import { choicesAt, type Call } from './stops';
import { decline } from './testkit';
import { COLS, FIX_TIME, LAST, RUN, SHIP, TWIST, WORLD_H, WORLD_W } from './tuning';
import { LAST_IDS, LASTS, TWIST_IDS, TWISTS } from './twists';
import type { TwistId } from './types';
import { buildWorld, worksAt } from './world';

const years = Array.from({ length: 150 }, (_, seed) => drawWays(rng(seed)));
const [SECOND, THIRD, FINAL] = [1, 2, 3] as const;

describe('the twists of a run', () => {
  it('lie on no first coast and on no last one, on the fair waters of the second leg and on every coast of the third', () => {
    for (const ways of years) {
      for (const p of [...ways[0]!, ...ways[FINAL]!]) expect(p.twist).toBeUndefined();
      for (const p of ways[SECOND]!) expect(p.twist !== undefined).toBe(p.water === 'fair');
      const third = ways[THIRD]!.map((p) => p.twist);
      expect(third).not.toContain(undefined);
      expect(new Set(third).size).toBe(third.length);
    }
  });

  it('can always be gone round on the second leg, and never need be met twice', () => {
    for (const ways of years) {
      for (const p of ways[0]!) expect(p.roads.map((x) => ways[SECOND]![x.to]!.twist)).toContain(undefined);
      for (const p of ways[SECOND]!) expect(p.roads.some((x) => ways[THIRD]![x.to]!.twist !== p.twist)).toBe(true);
    }
  });

  it('are each met in some years, wherever they may lie', () => {
    for (const leg of [SECOND, THIRD]) expect(new Set(years.flatMap((ways) => ways[leg]!.map((p) => p.twist)).filter(Boolean)).size).toBe(TWIST_IDS.length);
    expect(new Set(years.map((ways) => lastOf({ ways }))).size).toBe(LAST_IDS.length);
  });

  /** A run on the first morning of its second coast, which has this twist; or on that of the first, without one. */
  const on = (twist?: TwistId): Run => {
    const run = newRun(3);
    const ways = run.ways.map((places, leg) => places.map(({ twist: _was, ...p }) => (leg === 0 && twist ? { ...p, twist } : p)));
    const there: Run = { ...run, ways };
    chooseCoast(there, 0);
    decline(there.session);
    return there;
  };

  it('change the rules of that coast, and nothing else about it', () => {
    const plain = on().session;
    for (const twist of TWIST_IDS) {
      const { session: s } = on(twist);
      expect(s.map.run!.twist).toBe(twist);
      expect(s.rules).toEqual({ ...plain.rules, ...TWISTS[twist].rules, stipend: TWISTS[twist].stipend ?? plain.rules.stipend });
      expect(s.map.id).toBe(plain.map.id);
      expect(s.oil).toBe(plain.oil + (TWISTS[twist].advance ?? 0));
    }
    expect(on('green').session.rules.fixTime).toBeCloseTo(FIX_TIME * TWIST.green.keeps);
  });

  it('pay in quarantine only on arrival and on leaving, even for ships that would pay double', () => {
    const run = on('quarantine');
    const { rules, map } = run.session;
    expect([rules.pay, rules.bonus, rules.stipend]).toEqual([0, 0, 0]);
    expect(tradeOf(legOf(run, 0), { payTimes: 2 }).oil).toBe(0);
    expect(accountOf(run).income.stipend).toBe(TWIST.quarantine.advance);
    expect(advanceOf(map.run!)).toBe(TWIST.quarantine.advance);
    expect(keptPays({ twist: 'quarantine', leg: SECOND })).toBe(TWIST.quarantine.kept);
  });

  it('are paid for only where there was a way without', () => {
    expect([0, 1, 2].map((leg) => keptPays({ leg }))).toEqual([...RUN.commission.kept]);
    expect(keptPays({ twist: 'smoke', leg: SECOND })).toBe(RUN.commission.kept[SECOND] + TWIST.pays[SECOND]);
    expect(bravePays({ twist: 'smoke', leg: THIRD })).toBe(0);
    expect(bravePays({ twist: 'quarantine', leg: SECOND })).toBe(0);
  });

  it('have the stops before them promise no pay where there is none', () => {
    const call: Call = { aboard: 99, slept: false, letGo: false, sent: 0, dawns: 5, last: false, gifts: [], crew: [], uncharted: true, unpaid: true, seed: 1 };
    const said = (['anchorage', 'pilot'] as const).flatMap((stop) => choicesAt(stop, call).map((c) => c.text)).join(' ');
    expect(said).not.toMatch(/pay like any others|still pay/);
    // And a run that calls on its way to such a coast says so itself.
    const run = newRun(3);
    const ways = run.ways.map((places) => places.map((p) => ({ ...p, twist: 'quarantine' as const, roads: p.roads.map((x) => ({ ...x, stop: 'anchorage' as const })) })));
    expect(choicesOf({ ...run, ways, path: [0, 0], calls: ['anchorage'], stage: 'stop', accounts: [accountOf(on())] }).map((c) => c.text).join(' ')).toContain('no ship pays anything there');
  });
});

describe('the last night of a run', () => {
  it('is known from the first minute, and comes on the last night of the last coast and on no other', () => {
    for (const ways of years) {
      const all = ways.flatMap((places, leg) => places.flatMap((p) => p.nights.map((n, i) => ({ leg, i, last: n.last }))));
      expect(all.filter((x) => x.last)).toEqual([{ leg: FINAL, i: 2, last: lastOf({ ways }) }]);
    }
  });

  it('brings its own weather, and one great ship at most', () => {
    for (const ways of years) {
      const night = ways[FINAL]![0]!.nights[2]!;
      expect(night.weather).toBe(LAST[night.last!].weather);
      expect(night.ships.filter((c) => c.kind === 'liner').map((c) => c.count)).toEqual(night.last === 'ship' ? [1] : []);
    }
  });

  it('says what it does, with nothing left unfilled', () => {
    for (const x of [...Object.values(LASTS), ...Object.values(TWISTS)]) expect(x.text).not.toMatch(/undefined|NaN|\$\{/);
  });

  it('says in words what the numbers are', () => {
    // Shares that read badly as figures are written out, so they have to be changed by hand.
    expect([TWISTS.badOil.text, LASTS.dark.text].every((t) => t.includes('middle third'))).toBe(true);
    expect([TWIST.badOil.from, TWIST.badOil.to]).toEqual([1 / 3, 2 / 3]);
    expect(LASTS.ship.text).toContain('only a quarter as long');
    expect([SHIP.liner.keeps, SHIP.liner.speed < SHIP.freighter.speed]).toEqual([1 / 4, true]);
    expect([LASTS.storm.text.includes('At midnight'), LAST.storm.at]).toEqual([true, 0.5]);
  });

  const stands: [string, Leg][] = RUN_LEGS[FINAL]!.flatMap((c) => (['rough', 'uncharted'] as const).flatMap((water) => FLIPS.map((flip, i): [string, Leg] =>
    [`${c.chart.name}, ${water}, ${flip}`, drawLeg(c, FINAL, water, rng(i + 1), flip)])));
  const chart = (leg: Leg): ReturnType<typeof runCoast> => runCoast(leg, 150, [0, 0, 0], { seed: 1, gifts: [], crew: [], pledge: null });

  it.each(stands)('leaves nobody who is lost beyond the edge of the chart, and something at stake: %s', (_, leg) => {
    for (const last of LAST_IDS) {
      const map = chart(asLast(leg, last));
      const f = forecastNight(buildWorld(map), [], map.nights[2]!, { ...RULES, ...map.rules });
      expect(f.trouble, last).toBeGreaterThan(f.ships * 0.4);
      for (const l of f.lanes) for (const p of l.track) expect(p.x > -0.01 && p.x < WORLD_W + 0.01 && p.y > -0.01 && p.y < WORLD_H + 0.01, last).toBe(true);
    }
  });

  it.each(stands)('has nowhere for the Great Ship to strike that no light could reach: %s', (_, leg) => {
    const map = chart(asLast(leg, 'ship'));
    const w = buildWorld(map);
    const def = map.nights[2]!;
    const lane = def.ships.find((c) => c.kind === 'liner')!.lane;
    const rules = { ...RULES, ...map.rules };
    const { range } = shineOf('lamp', 'standard', def, rules);
    const sites = [...w.ground.keys()].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) })).filter((cell) => siteRefusal(w, [], 'lamp', cell, rules) === null).map((cell) => worksAt('lamp', cell));
    // Alone on the water, with nothing built: every place where she would come to grief.
    const { marks } = forecastNight(w, [], { ...def, ships: [{ lane, kind: 'liner', count: 1 }] }, rules).lanes[0]!;
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(sites.some((p) => Math.hypot(p.x - m.x, p.y - m.y) <= range && lineOfSight(p.x, p.y, m.x, m.y, w.occluders)), `${m.x.toFixed(0)}, ${m.y.toFixed(0)}`).toBe(true);
  });
});
