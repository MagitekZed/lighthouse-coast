import { describe, expect, it } from 'vitest';
import type { BuildKind, NightDef } from './types';
import { COLS, COST, DT, ENTRY_FIX, PILOT, ROWS, RUN, SHIP, TAU } from './tuning';
import { quote } from './build';
import { flipName } from './flip';
import { forecastNight } from './forecast';
import { CAMPAIGN, LONG_WATCH } from './maps';
import { night as drawNight, sail as convoy } from './maps/draw';
import { drawLeg, drawWays, ORDERS, planOf, RUN_LEGS, runCoast, type Leg, type RunCoast } from './maps/run';
import { rng } from './rng';
import { RULES } from './rules';
import { withGift } from './gifts';
import {
  accountOf, aheadOf, answerStop, chartOf, chooseCoast, choicesOf, crewOf, leaveCoast, legOf, newRun, resumeRun, saveRun, sentBy,
  stepRun, stopOf, summaryOf, totalOf, type Run,
} from './run';
import { beginDay, hold, lightLamps, newSession, place, quoteAt, rehearse, release, type Session } from './session';
import { STOP_IDS, type ChoiceId } from './stops';
import { seaOf } from './night';
import { makeShip, sail } from './ships';
import { at, decline, json } from './testkit';
import { buildWorld, type World } from './world';

/** What the harbour sends each dawn of a run. */
const STIPEND = RUN.stipend + RUN.ease.dawn;
const LAST = RUN_LEGS.length - 1;
const NO_TERMS = { seed: 1, gifts: [], crew: [], pledge: null } as const;

/** A run on which no ship ever sails: every night is over as soon as it falls. It calls only at the quay, where nothing need be signed. */
function quiet(seed = 1, side = 0): Run {
  const drawn = newRun(seed);
  const ways = drawn.ways.map((coasts) => coasts.map((l) => ({
    ...l, stop: l.stop && 'quay' as const, nights: l.nights.map((n) => ({ ...n, ships: [] })),
  })));
  const run: Run = { ...drawn, ways };
  chooseCoast(run, side);
  decline(run.session);
  return run;
}
/** Is a night still going on? One that never ends has something wrong with it. */
const dark = ({ phase, phaseT }: Session): boolean => {
  if (phaseT > 3000) throw new Error('this night never ends');
  return phase === 'dusk' || phase === 'night';
};
/** Dusk to the next thing that waits for the keeper. */
function night(run: Run, each?: (s: Session) => void): void {
  lightLamps(run.session);
  while (dark(run.session)) {
    each?.(run.session);
    stepRun(run, DT);
  }
  decline(run.session);
}
/** From a coast that is kept to the first morning on the next. False when the run is over. */
function sailOn(run: Run, side = 0, answer: ChoiceId = 'pass'): boolean {
  if (!leaveCoast(run)) return false;
  return chooseCoast(run, Math.min(side, aheadOf(run).length - 1)) && answerStop(run, answer);
}
/** On to the next morning, over a coast's end if need be. False when the run is over. */
function onward(run: Run, side = 0): boolean {
  if (run.session.phase === 'dawn') beginDay(run.session);
  else if (run.stage !== 'over') return sailOn(run, side);
  return run.stage !== 'over';
}
function plant(run: Run, count: number): number {
  let spent = 0;
  for (; count > 0; count--) {
    const s = run.session;
    const cheapest = [...s.world.meadowCells].map((k) => at(k % COLS, Math.floor(k / COLS)))
      .map((cell) => ({ cell, q: quoteAt(s, 'field', cell) })).filter((o) => !o.q.refusal).sort((a, b) => a.q.cost - b.q.cost)[0]!;
    spent += cheapest.q.cost;
    expect(place(s, 'field', cheapest.cell)).not.toBeNull();
  }
  return spent;
}

/** Every coast on every leg it may stand on. How its chart lies makes no odds to a coast without lamps: flip.test.ts sees to that. */
const COASTS = RUN_LEGS.flatMap((coasts, leg) => coasts.map((c) => ({ name: c.chart.name, no: leg + 1, leg, c })));
const legFor = (c: RunCoast, leg: number, seed: number): Leg => drawLeg(c, leg, null, rng(seed), 'plain');
/** Every side of every fork as a year has drawn it. */
const chartsOf = (ways: Run['ways']): ReturnType<typeof chartOf>[] =>
  ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));

/** Every night of a coast in every way and on every bearing it may be drawn with, at the ends of the swing and between. */
function eachSea(
  c: RunCoast, see: (way: RunCoast['ways'][number], night: number, tide: number, plan: RunCoast['nights'][number]) => void, turns = [-1, 0, 1],
): void {
  for (const way of c.ways) for (const tide of way.tides) for (const turn of turns) c.nights.forEach((plan, i) => see(way, i, tide + turn * RUN.swing, plan));
}

describe('the ways of a run', () => {
  const YEARS = Array.from({ length: 300 }, (_, seed) => drawWays(rng(seed)));

  it('fork three times and meet for the last coast, with every coast somewhere on them and none twice', () => {
    for (const ways of YEARS) {
      expect(ways.map((coasts) => coasts.length)).toEqual([2, 2, 2, 1]);
      expect(new Set(ways.flat().map((l) => l.coast)).size).toBe(7);
      ways.forEach((coasts, leg) => coasts.forEach((l) => {
        expect(l.leg).toBe(leg);
        expect(RUN_LEGS[leg]).toContain(planOf(l));
      }));
    }
  });

  it('put every coast on every leg it is fit for, some year or other, and on either side of a fork', () => {
    expect(RUN_LEGS.map((coasts) => coasts.length).slice(0, 3).every((n) => n >= 3)).toBe(true);
    expect(RUN_LEGS.at(-1)!.length).toBeGreaterThan(1);
    for (const { name, leg, c } of COASTS) {
      for (const side of leg < LAST ? [0, 1] : [0]) {
        expect(YEARS.some((ways) => ways[leg]![side]!.coast === c.chart.id), `${name} on leg ${leg + 1}, side ${side}`).toBe(true);
      }
    }
    expect(new Set(YEARS.map((ways) => ways.map((coasts) => coasts.map((l) => l.coast).sort().join()).join('|'))).size).toBe(ORDERS.length);
  });

  it('call nowhere before the first coast, at two different stops from every fork, and at every stop somewhere', () => {
    for (const ways of YEARS) {
      const [first, ...rest] = ways.map((coasts) => coasts.map((l) => l.stop));
      expect(first).toEqual([null, null]);
      for (const stops of rest) {
        for (const stop of stops) expect(STOP_IDS).toContain(stop);
        expect(new Set(stops).size).toBe(stops.length);
      }
      // One place more than there are stops, so that one of them lies there twice.
      expect(new Set(rest.flat()).size).toBe(STOP_IDS.length);
      expect(rest.flat()).toHaveLength(STOP_IDS.length + 1);
    }
    // Any of them may be the last, or the one that lies there twice, and as often as the others; and the last is no likelier to.
    const ends = YEARS.map((ways) => {
      const all = ways.flat().map((l) => l.stop);
      return { last: ways[3]![0]!.stop, twice: STOP_IDS.find((id) => all.filter((x) => x === id).length === 2) };
    });
    const share = (test: (e: (typeof ends)[number]) => boolean): number => ends.filter(test).length / ends.length;
    for (const often of [...STOP_IDS.flatMap((id) => [share((e) => e.last === id), share((e) => e.twice === id)]), share((e) => e.last === e.twice)]) {
      expect(Math.abs(often - 1 / STOP_IDS.length)).toBeLessThan(0.07);
    }
  });

  it('put every stop on every road, some year or other', () => {
    for (const [leg, side] of [[1, 0], [1, 1], [2, 0], [2, 1], [3, 0]] as const) {
      expect(new Set(YEARS.map((ways) => ways[leg]![side]!.stop)).size, `leg ${leg}, side ${side}`).toBe(STOP_IDS.length);
    }
  });

  it('are the same for the same seed, and for no other', () => {
    YEARS.slice(0, 20).forEach((ways, seed) => expect(newRun(seed).ways).toEqual(ways));
    expect(new Set(YEARS.map((ways) => JSON.stringify(ways))).size).toBe(YEARS.length);
  });

  it('never change in the sailing: choosing only ever settles which', () => {
    for (const side of [0, 1]) {
      const run = quiet(5, side);
      const drawn = JSON.stringify(run.ways);
      const seen: string[] = [];
      do {
        if (run.session.nightIndex === 0) {
          seen.push(run.session.map.run!.from);
          expect(legOf(run, run.leg)).toBe(run.ways[run.leg]![Math.min(side, run.ways[run.leg]!.length - 1)]);
        }
        night(run);
      } while (onward(run, side));
      expect(seen).toEqual(run.ways.map((coasts) => (coasts[side] ?? coasts[0]!).coast));
      expect(run.path).toEqual([side, side, side, 0]);
      expect(JSON.stringify(run.ways)).toBe(drawn);
    }
  });
});

describe('setting out, leaving and calling', () => {
  const kept = (run: Run): void => { for (let i = 0; i < 3; i++) { night(run); if (i < 2) beginDay(run.session); } };

  it('waits for the first coast to be chosen, and does nothing until then', () => {
    const run = newRun(4);
    expect([run.stage, aheadOf(run), stopOf(run), choicesOf(run), run.path]).toEqual(['setting-out', run.ways[0], null, [], []]);
    const before = JSON.stringify(saveRun(run));
    for (let i = 0; i < 200; i++) stepRun(run, DT);
    expect([leaveCoast(run), answerStop(run, 'pass'), chooseCoast(run, 2), chooseCoast(run, -1), chooseCoast(run, NaN)]).toEqual([false, false, false, false, false]);
    expect(JSON.stringify(saveRun(run))).toBe(before);
    expect(chooseCoast(run, 1)).toBe(true);
    expect([run.stage, run.leg, run.path, run.session.map.run!.from]).toEqual(['coast', 0, [1], run.ways[0]![1]!.coast]);
    expect([chooseCoast(run, 0), aheadOf(run)]).toEqual([false, []]);
  });

  it('goes leaving, stop and coast in that order, each once', () => {
    const run = quiet();
    kept(run);
    expect([chooseCoast(run, 0), answerStop(run, 'pass'), aheadOf(run), choicesOf(run)]).toEqual([false, false, [], []]);
    expect([leaveCoast(run), leaveCoast(run)]).toEqual([true, false]);
    expect([run.stage, run.leg, aheadOf(run), stopOf(run), choicesOf(run)]).toEqual(['leaving', 0, run.ways[1], null, []]);
    expect(answerStop(run, 'pass')).toBe(false);
    const session = run.session;
    expect([chooseCoast(run, 2), chooseCoast(run, 1), chooseCoast(run, 1)]).toEqual([false, true, false]);
    // Chosen, but not yet sailed to.
    expect([run.stage, run.leg, run.path, stopOf(run), run.accounts.length]).toEqual(['stop', 0, [0, 1], 'quay', 1]);
    expect(run.session).toBe(session);
    stepRun(run, DT);
    expect(leaveCoast(run)).toBe(false);
    for (const id of ['sleep', 'watch', 'sell', 'dress', 'row'] as const) expect(answerStop(run, id), id).toBe(false);
    expect([answerStop(run, 'pass'), answerStop(run, 'pass'), answerStop(run, 'back')]).toEqual([true, false, false]);
    expect([run.stage, run.leg, run.session.phase, run.session.map.run!.from, run.answers.length]).toEqual(['coast', 1, 'day', run.ways[1]![1]!.coast, 1]);
    expect([stopOf(run), choicesOf(run), leaveCoast(run)]).toEqual([null, [], false]);
  });

  it('ends after the last coast with nowhere to go', () => {
    const run = quiet();
    do night(run); while (onward(run));
    expect([run.stage, run.leg, aheadOf(run), stopOf(run), choicesOf(run)]).toEqual(['over', LAST, [], null, []]);
    expect([chooseCoast(run, 0), answerStop(run, 'pass'), leaveCoast(run)]).toEqual([false, false, false]);
    expect([run.path.length, run.answers.length, run.accounts.length]).toEqual([4, 3, 4]);
  });
});

describe('the coasts of a run', () => {
  const charts = COASTS.map(({ c, leg }) => runCoast(legFor(c, leg, 7), RUN.startOil, [], NO_TERMS));

  const worlds = new Map<string, World>();
  /** The water under a leg. Two years that use the same lanes share one. */
  const waterOf = (leg: Leg): World => {
    const key = `${leg.leg} ${leg.coast} ${leg.lanes.join()}`;
    if (!worlds.has(key)) worlds.set(key, buildWorld(runCoast(leg, 0, [], NO_TERMS)));
    return worlds.get(key)!;
  };
  const OFF = (m: { x: number; y: number }): number => Math.min(m.x, m.y, 1600 - m.x, 1000 - m.y);

  it('are charts of the campaign and Watch Island, three nights each, under an id of their own', () => {
    const known = [...CAMPAIGN, LONG_WATCH].map((c) => c.id);
    charts.forEach((m, i) => {
      const { leg, c } = COASTS[i]!;
      expect(m.nights).toHaveLength(3);
      expect(m.name).toBe(c.chart.name);
      expect(m.run).toEqual({ leg, from: c.chart.id, ...NO_TERMS });
      expect(m.endless).toBeFalsy();
      expect(m.lanes).toHaveLength(c.ways[0]!.lanes.length);
      expect(known).toContain(m.run!.from);
      expect(known).not.toContain(m.id);
      expect(planOf({ coast: m.run!.from, leg })).toBe(c);
    });
    const { ways } = newRun(7);
    for (const m of chartsOf(ways)) expect(m.run).toMatchObject({ seed: ways[0]![0]!.seed, gifts: [], crew: [], pledge: null });
    expect(() => planOf({ coast: 'nowhere', leg: 0 })).toThrow();
    expect(() => planOf({ coast: 'equinox', leg: 0 })).toThrow();
  });

  it('name no lane that no ship will sail', () => {
    for (let seed = 0; seed < 30; seed++) {
      for (const m of chartsOf(drawWays(rng(seed)))) {
        const lanes = planOf({ coast: m.run!.from, leg: m.run!.leg }).chart.lanes.map((l) => flipName(m.flip!, l.name));
        for (const l of m.labels) if (lanes.includes(l.text)) expect(m.lanes.map((x) => x.name)).toContain(l.text);
      }
    }
  });

  it('bring the run its own pay and tools, and none of the campaign\'s notes or lamps', () => {
    for (const m of charts) {
      expect(m).toMatchObject({ stipend: STIPEND, lives: 5, hints: [], unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'] });
      const s = newSession(m);
      expect([s.phase, s.buildings]).toEqual(['day', []]);
      expect(s.rules.pay).toBeLessThan(0.5);
    }
    // Rounded up ship by ship, pay is still under half of what the campaign gives.
    const pay = Object.values(SHIP).map((x) => Math.ceil(x.pay * RUN.pay));
    expect(pay.reduce((a, b) => a + b) / Object.values(SHIP).reduce((a, x) => a + x.pay, 0)).toBeLessThan(0.5);
  });

  it('bring the learner\'s extra oil for each ship and each dawn, and the campaign none', () => {
    for (const m of charts) expect(newSession(m).rules).toMatchObject({ bonus: RUN.ease.ship, stipend: RUN.stipend + RUN.ease.dawn });
    for (const m of CAMPAIGN) expect(newSession(m).rules).toMatchObject({ bonus: 0, stipend: m.stipend });
  });

  const total = (ships: readonly number[]): number => ships.reduce((a, b) => a + b, 0);
  it('are all as busy and as rich as the others that may stand on their leg', () => {
    for (const coasts of RUN_LEGS) {
      const trade = coasts.map((c) => c.nights.map((n) => [total(n.ships), n.packets, n.freighters]));
      for (const t of trade) expect(t).toEqual(trade[0]);
    }
  });

  it('are never harder or easier for the year: the same number of ships every time', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const l of drawWays(rng(seed)).flat()) expect(l.nights.map((n) => total(n.ships.map((c) => c.count)))).toEqual(planOf(l).nights.map((n) => total(n.ships)));
    }
  });

  describe.each(COASTS)('$name as coast $no', ({ leg, c }) => {
    /** This coast in the first so many years. */
    const years = (count: number): Leg[] => Array.from({ length: count }, (_, seed) => legFor(c, leg, seed));

    it('is met another way in another year: other lanes, and a tide that never sits still', () => {
      expect(new Set(years(60).map((y) => y.lanes.join())).size).toBe(c.ways.length);
      // Each night draws a bearing the last one did not have, so there must be two.
      for (const way of c.ways) expect(new Set(way.tides).size).toBeGreaterThan(1);
      for (const y of years(60)) {
        const dirs = y.nights.map((n) => n.currentDir);
        for (let n = 1; n < dirs.length; n++) expect(Math.cos(dirs[n]! - dirs[n - 1]!)).toBeLessThan(0.9999);
      }
    });

    /** What is wrong with a night on which nothing has been built: too few ships in danger, or some of it out of sight. */
    const faults = (w: World, def: NightDef, where: string): string[] => {
      const f = forecastNight(w, [], def, undefined, 4);
      return [
        ...(f.trouble > f.ships / 2 ? [] : [`${where}: ${f.trouble.toFixed(1)} of ${f.ships} in danger`]),
        ...f.lanes.flatMap((l) => l.marks).filter((m) => !(OFF(m) > 20)).map((m) => `${where}: aground at ${m.x.toFixed()}, ${m.y.toFixed()}`),
      ];
    };

    it('leaves ships in danger every night, whatever the year, and only where they can be seen', () => {
      expect(years(16).flatMap((y, seed) => y.nights.flatMap((def, i) => faults(waterOf(y), def, `year ${seed}, night ${i}`)))).toEqual([]);
    }, 60_000);

    it('leaves ships in danger in every way and on every tide it may be drawn with', () => {
      const wrong: string[] = [];
      eachSea(c, (way, i, tide, plan) => {
        const ships = plan.ships.flatMap((count, l) => (count > 0 ? [convoy(l, 'sloop', count)] : []));
        const w = waterOf({ ...legFor(c, leg, 1), lanes: way.lanes });
        wrong.push(...faults(w, drawNight(tide, plan.currentSpeed, plan.weather, ...ships), `night ${i}, tide ${tide}, lanes ${way.lanes.join()}`));
      });
      expect(wrong).toEqual([]);
    }, 60_000);

    it('leaves some ships in danger on any of its tides though the water runs harder by a gift, and all of them on the chart', () => {
      const wrong: string[] = [];
      eachSea(c, (way, i, tide, plan) => {
        const ships = plan.ships.flatMap((count, l) => (count > 0 ? [convoy(l, 'sloop', count)] : []));
        const f = forecastNight(waterOf({ ...legFor(c, leg, 1), lanes: way.lanes }), [], drawNight(tide, plan.currentSpeed, plan.weather, ...ships), withGift(RULES, 'siren'), 4);
        const where = `night ${i}, tide ${tide}, lanes ${way.lanes.join()}`;
        if (f.trouble < f.ships / 5) wrong.push(`${where}: ${f.trouble.toFixed(1)} of ${f.ships} in danger`);
        for (const m of f.lanes.flatMap((l) => l.marks)) if (OFF(m) < -1) wrong.push(`${where}: aground at ${m.x.toFixed()}, ${m.y.toFixed()}`);
      });
      expect(wrong).toEqual([]);
    }, 60_000);

    it.each([['', RULES], [', with the water run harder by a gift', withGift(RULES, 'siren')]] as const)('never carries a lost ship off the chart, where no light could follow it, on any tide it may draw%s', (_name, rules) => {
      const lanes = c.chart.lanes.map((_, i) => i);
      // Every lane of the chart, and not only those one way opens.
      const w = buildWorld({ ...runCoast({ ...legFor(c, leg, 1), lanes: [] }, 0, [], NO_TERMS), lanes: lanes.map((i) => c.chart.lanes[i]!) });
      const sailed = new Set<string>();
      const gone: string[] = [];
      eachSea(c, (way, i, tide, plan) => {
        const sea = seaOf(drawNight(tide, plan.currentSpeed, plan.weather), rules);
        const kinds = (['sloop', 'packet', 'freighter', 'derelict'] as const).filter((k) => (k === 'derelict' ? leg === LAST && i === c.nights.length - 1 : k === 'sloop' || plan[`${k}s`] > 0));
        for (const lane of way.lanes.filter((_l, k) => plan.ships[k]! > 0)) for (const kind of kinds) {
          const key = [tide, plan.currentSpeed, plan.weather, lane, kind].join();
          if (sailed.has(key)) continue;
          sailed.add(key);
          const end = w.lanes[lane]!.length - PILOT;
          let worst = { out: -Infinity, s: 0 };
          for (let s = ENTRY_FIX * SHIP[kind].speed; s < end; s += 10) {
            // Lost from here on, and never lit again.
            const ship = { ...makeShip(w, 1, kind, lane), s, fix: 0 };
            let out = 0;
            while (ship.state === 'sailing' && ship.s < end) {
              sail(w, sea, ship, 0.1);
              out = Math.max(out, -ship.x, -ship.y, ship.x - 1600, ship.y - 1000);
            }
            if (out > worst.out) worst = { out, s };
          }
          if (worst.out >= 20) gone.push(`${plan.weather} at ${plan.currentSpeed}, tide ${tide}, lane ${lane}, ${kind} lost at ${worst.s}: ${worst.out.toFixed()} off`);
        }
      // A bearing or two is all it takes, so the whole swing is looked at.
      }, Array.from({ length: 17 }, (_, k) => k / 8 - 1));
      expect(sailed.size).toBeGreaterThan(0);
      expect(gone).toEqual([]);
    }, 180_000);

    it('has meadow by the harbour: a field costs 13 or 14, six times over', () => {
      const s = newSession({ ...charts[COASTS.findIndex((x) => x.c === c)]!, startOil: 999 });
      const paid: number[] = [];
      for (let i = 0; i < 6; i++) {
        const costs = [...s.world.meadowCells].map((k) => ({ cell: at(k % COLS, Math.floor(k / COLS)) }))
          .map((o) => ({ ...o, q: quote(s.world, s.buildings, 999, 'field', o.cell) })).filter((o) => !o.q.refusal);
        const best = costs.sort((a, b) => a.q.cost - b.q.cost)[0]!;
        paid.push(best.q.cost);
        place(s, 'field', best.cell);
      }
      expect(Math.max(...paid), paid.join()).toBeLessThanOrEqual(14);
    });
  });
});

describe('fields on a run', () => {
  /** Every drop a keeper who saves nothing could spend, with this many fields planted on this day of this coast. */
  const spendable = (coast: number, day: number, count: number, side: number): number => {
    const run = quiet(1, side);
    let sum = 0;
    for (;;) {
      const s = run.session;
      sum += s.oil;
      if (run.leg === coast && s.nightIndex === day) {
        s.oil = 200;
        plant(run, count);
      }
      s.oil = 0;
      night(run);
      if (!onward(run, side)) return sum;
    }
  };
  const brings = (coast: number, day: number, count: number, side = 0): number => spendable(coast, day, count, side) - spendable(coast, day, 0, side);

  it.each([0, 1])('earn, over a cost of 14, exactly what was promised, whichever way is taken: %i', (side) => {
    const earns = [0, 1, 2, 3].map((coast) => [0, 1].map((day) => brings(coast, day, 1, side) - 14));
    expect(earns).toEqual([[14, 10], [8, 4], [2, -2], [-6, -10]]);
  });

  it('thin out after the third: barely worth it on the second coast, a loss on the third', () => {
    const fourth = [0, 1, 2].map((coast) => brings(coast, 0, 4) - brings(coast, 0, 3) - 14);
    expect(fourth).toEqual([3, 0, -3]);
  });

  it('pay nothing for standing side by side, and send less once left', () => {
    const run = quiet();
    run.session.oil += 200;
    plant(run, 5);
    night(run);
    expect(run.session.reports[0]).toMatchObject({ harvest: 4 * 3 + 3 * 2, sent: 0 });
    expect([0, 1, 3, 4, 5].map((n) => sentBy(n))).toEqual([0, 2, 6, 7, 8]);
    expect([0, 1, 3, 4, 5].map((n) => sentBy(n, ['growers']))).toEqual([0, 3, 9, 10, 11]);
    for (let i = 0; i < 2; i++) { beginDay(run.session); night(run); }
    sailOn(run);
    const before = run.session.oil;
    night(run);
    // Five fields have made growers of the crew.
    expect(crewOf(run)).toEqual(['growers']);
    expect(run.session.reports[0]).toMatchObject({ harvest: 0, stipend: STIPEND, sent: 11 });
    expect(run.session.oil).toBe(before + STIPEND + 11);
  });
});

describe('leaving a coast', () => {
  /** The first coast, kept with this record. */
  const kept = (over: { home?: number; scraped?: number; lives?: number; oil?: number }): Run => {
    const run = quiet();
    for (let i = 0; i < 3; i++) { night(run); if (i < 2) beginDay(run.session); }
    const s = run.session;
    s.reports[1] = { ...s.reports[1]!, home: over.home ?? 0, scraped: over.scraped ?? 0 };
    s.lives = over.lives ?? 5;
    s.oil = over.oil ?? 0;
    return run;
  };

  it('pays for the coast, for ships that never touched, and for lanterns still lit', () => {
    const run = kept({ home: 16, scraped: 3, lives: 4, oil: STIPEND + 8 });
    expect(leaveCoast(run)).toBe(true);
    const [a] = run.accounts;
    expect(a!.commission).toEqual({ kept: 30, clean: 13, lanterns: 20 });
    expect(a).toMatchObject({ home: 16, clean: 13, lanterns: 4, unspent: STIPEND + 8, carried: STIPEND + 8 });
    expect(a!.income.commission).toBe(63);
    chooseCoast(run, 0);
    answerStop(run, 'pass');
    expect(run.session.oil).toBe(63 + STIPEND + 8);
    expect(run.session).toMatchObject({ lives: 5, buildings: [], phase: 'day', nightIndex: 0 });
  });

  it('carries all that the last dawn brought, and only so much of what was kept back', () => {
    const run = kept({ oil: 97 + STIPEND });
    leaveCoast(run);
    expect(run.accounts[0]).toMatchObject({ unspent: 97 + STIPEND, carried: STIPEND + RUN.carry });
    chooseCoast(run, 1);
    answerStop(run, 'pass');
    expect(run.session.oil).toBe(STIPEND + RUN.carry + 30 + 25);
  });

  it('never leaves a poor stay with nothing, nor lets a fine one run away', () => {
    const paid = (o: Parameters<typeof kept>[0]): number => { const run = kept(o); leaveCoast(run); return totalOf(run.accounts[0]!.commission); };
    const poor = paid({ home: 9, scraped: 4, lives: 1 });
    const fine = paid({ home: 21, lives: 5 });
    expect(poor).toBe(40);
    expect(fine).toBe(76);
  });

  it('can only be done once the coast is kept, and only once', () => {
    const run = quiet();
    expect(leaveCoast(run)).toBe(false);
    night(run);
    expect(leaveCoast(run)).toBe(false);
    for (let i = 0; i < 2; i++) { beginDay(run.session); night(run); }
    expect([leaveCoast(run), leaveCoast(run)]).toEqual([true, false]);
    stepRun(run, DT);
    expect([run.stage, run.accounts.length]).toEqual(['leaving', 1]);
  });
});

// ── Whole runs ───────────────────────────────────────────────────────────────
/** A plain keeper: tries sites at random and builds whichever leaves the fewest ships in trouble. */
function build(s: Session): void {
  const r = rng(s.seed + s.nightIndex);
  const lanes = s.def.ships.map((c) => s.world.lanes[c.lane]!);
  for (let n = 0; n < 8 && s.forecast.trouble > 0.2; n++) {
    let best: { kind: BuildKind; cell: ReturnType<typeof at>; facing: number; trouble: number } | null = null;
    for (let i = 0, tried = 0; i < 900 && tried < 40; i++) {
      const cell = at(Math.floor(r() * COLS), Math.floor(r() * ROWS));
      if (!lanes.some((l) => l.points.some((p) => Math.hypot(p.x - cell.col * 40, p.y - cell.row * 40) < 280))) continue;
      const facing = r() * TAU;
      if (quoteAt(s, 'lamp', cell).refusal) continue;
      tried++;
      const { trouble } = rehearse(s, 'lamp', cell, facing);
      if (!best || trouble < best.trouble) best = { kind: 'lamp', cell, facing, trouble };
    }
    if (!best) return;
    place(s, best.kind, best.cell, best.facing);
  }
}
/** Holds a light on whatever is aground, else on whatever is lost. */
function tend(s: Session): void {
  const ship = s.night?.ships.find((x) => x.state === 'aground') ?? s.night?.ships.find((x) => x.state === 'sailing' && x.lostFor > 0);
  if (ship) hold(s, { x: ship.x, y: ship.y });
  else release(s);
}
/** More oil and lanterns than any run brings, so that what is tested is the run and not its balance. */
const PLENTY = 400;
const LANTERNS = 12;
interface Keeping {
  /** May put the run down and take it up again, at every step and stage. */
  readonly pause?: (run: Run) => Run;
  readonly side?: number;
  /** What it would rather answer, best first. */
  readonly likes?: readonly ChoiceId[];
}
/** Plays to the end. */
function play(run: Run, { pause = (x) => x, side = 0, likes = ['pass', 'sleep'] }: Keeping = {}): { run: Run; stages: string[] } {
  const stages: string[] = [];
  run = pause(run);
  chooseCoast(run, side);
  run = pause(run);
  for (;;) {
    stages.push(`${run.leg}.${run.session.nightIndex}`);
    decline(run.session);
    run.session.oil += PLENTY;
    run.session.lives = LANTERNS;
    if (run.session.nightIndex === 0) plant(run, 1);
    run = pause(run);
    build(run.session);
    lightLamps(run.session);
    while (dark(run.session)) {
      tend(run.session);
      stepRun(run, DT);
      run = pause(run);
    }
    if (run.stage === 'over') return { run, stages };
    if (run.session.phase !== 'won') {
      decline(run.session);
      beginDay(run.session);
      continue;
    }
    run = pause(run);
    leaveCoast(run);
    run = pause(run);
    if (run.stage === 'over') return { run, stages };
    chooseCoast(run, Math.min(side, aheadOf(run).length - 1));
    run = pause(run);
    const open = choicesOf(run).filter((c) => c.refusal === null).map((c) => c.choice);
    answerStop(run, likes.find((id) => open.includes(id)) ?? open.at(-1)!);
    run = pause(run);
  }
}

describe('a whole run', () => {
  it.each([0, 1])('goes four coasts and twelve nights to a win, its books in order, by the way on side %i', (side) => {
    const { run, stages } = play(newRun(2), { side });
    expect(stages).toEqual([0, 1, 2, 3].flatMap((leg) => [0, 1, 2].map((n) => `${leg}.${n}`)));
    expect([run.stage, run.leg, run.accounts.length]).toEqual(['over', LAST, 4]);
    const sum = summaryOf(run);
    expect(sum).toMatchObject({ won: true, nights: 12 });
    const sailed = run.ways.map((_, leg) => legOf(run, leg)).flatMap((l) => l.nights.flatMap((n) => n.ships)).reduce((n, c) => n + c.count, 0);
    expect(sum.home + sum.lost).toBe(sailed);
    expect(sum.home).toBeGreaterThan(sailed * 0.8);
    // One field on each coast: 4 a dawn while there and 2 after, for the eleven dawns that count.
    expect(sum.income.fields).toBe(4 * 11);
    expect(sum.income.sent).toBe(2 * (8 + 5 + 2));
    expect(sum.income.stipend).toBe(STIPEND * 11);
    expect(sum.income.commission).toBe(run.accounts.slice(0, LAST).reduce((n, a) => n + totalOf(a.commission), 0));
    expect(run.accounts[LAST]!.commission).toEqual({ kept: 0, clean: 0, lanterns: 0 });
    // Nothing moves once it is over.
    const end = JSON.stringify(run.accounts);
    for (let i = 0; i < 100; i++) stepRun(run, DT);
    expect([leaveCoast(run), chooseCoast(run, 0), JSON.stringify(run.accounts)]).toEqual([false, false, end]);
  }, 60_000);

  it('ends on the spot when a coast loses its last lantern', () => {
    const run = newRun(2);
    chooseCoast(run, 0);
    decline(run.session);
    let nights = 0;
    do { night(run); nights++; } while (onward(run));
    expect([run.stage, run.session.phase, run.leg]).toEqual(['over', 'lost', 0]);
    const sum = summaryOf(run);
    expect(sum).toMatchObject({ won: false, nights: nights - 1, lost: 5 });
    expect(run.accounts).toHaveLength(1);
    expect(run.accounts[0]).toMatchObject({ lanterns: 0, carried: 0, commission: { kept: 0, clean: 0, lanterns: 0 } });
  });

  it('is the same run however often it is put down, and can never be drawn afresh', () => {
    const likes = ['back', 'dress', 'row', 'sleep'] as const;
    const through = play(newRun(6), { likes, side: 1 }).run;
    expect(through.answers.map((a) => a.choice).filter((c) => c === 'pass' || c === 'watch')).toEqual([]);
    let calls = 0;
    const broken = play(newRun(6), { likes, side: 1, pause: (run) => {
      const pausedAtRest = run.session.phase !== 'night' && run.session.phase !== 'dusk';
      return pausedAtRest || calls++ % 1511 === 0 ? resumeRun(json(saveRun(run))) : run;
    } }).run;
    expect(calls).toBeGreaterThan(1511 * 8);
    expect(JSON.stringify(saveRun(broken))).toBe(JSON.stringify(saveRun(through)));
  }, 120_000);

  it('refuses a damaged save rather than starting something else', () => {
    const good = saveRun(newRun(1));
    for (const bad of [{}, { ...good, session: {} }, { ...good, ways: [] }]) expect(() => resumeRun(bad as typeof good)).toThrow();
  });

  it('keeps running books on the coast in play, without counting a commission it has not been paid', () => {
    const run = quiet();
    expect(accountOf(run)).toMatchObject({ nights: 0, unspent: RUN.startOil, carried: RUN.carry, commission: { kept: 30, clean: 0, lanterns: 25 } });
    night(run);
    expect(summaryOf(run)).toMatchObject({ won: false, nights: 1, income: { stipend: STIPEND, commission: 0 } });
    expect(COST.field).toBe(12); // what the promise of a field's return is reckoned from
  });
});
