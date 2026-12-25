import { describe, expect, it } from 'vitest';
import type { BuildKind } from './types';
import { COLS, COST, DT, ENTRY_FIX, PILOT, ROWS, RUN, SHIP, TAU } from './tuning';
import { quote } from './build';
import { forecastNight } from './forecast';
import { CAMPAIGN } from './maps';
import { night as drawNight } from './maps/draw';
import { drawRoute, RUN_COASTS, runCoast, type Leg } from './maps/run';
import { rng } from './rng';
import {
  accountOf, chartOf, leaveCoast, newRun, nextCoast, resumeRun, saveRun, sentBy, stepRun, summaryOf, totalOf, type Run,
} from './run';
import { beginDay, hold, lightLamps, newSession, place, quoteAt, rehearse, release, type Session } from './session';
import { seaOf } from './night';
import { makeShip, sail } from './ships';
import { at, decline, json } from './testkit';
import { buildWorld, type World } from './world';

/** What the harbour sends each dawn of a run. */
const STIPEND = RUN.stipend + RUN.ease.dawn;

const LAST = RUN_COASTS.length - 1;

/** A run on which no ship ever sails: every night is over as soon as it falls. */
function quiet(seed = 1): Run {
  const { session: _, ...run } = newRun(seed);
  const route = run.route.map((l) => ({ ...l, nights: l.nights.map((n) => ({ ...n, ships: [] })) }));
  return { ...run, route, session: decline(newSession(chartOf({ ...run, route }), 1)) };
}
/** Dusk to the next thing that waits for the keeper. */
function night(run: Run, each?: (s: Session) => void): void {
  lightLamps(run.session);
  while (run.session.phase === 'dusk' || run.session.phase === 'night') {
    each?.(run.session);
    stepRun(run, DT);
  }
  decline(run.session);
}
/** On to the next morning, over a coast's end if need be. False when the run is over. */
function onward(run: Run): boolean {
  if (run.session.phase === 'dawn') beginDay(run.session);
  else if (run.stage !== 'over') return leaveCoast(run) && nextCoast(run);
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

describe('the coasts of a run', () => {
  const run = newRun(7);
  const charts = run.route.map((_, leg) => chartOf({ route: run.route, leg, accounts: [] }));

  const worlds = new Map<string, World>();
  /** Every coast of a year with its water. Two years that use the same lanes share one. */
  const waters = (seed: number): { leg: Leg; w: World }[] => {
    const route = drawRoute(rng(seed));
    return route.map((leg, i) => {
      const key = `${leg.coast} ${leg.lanes.join()}`;
      if (!worlds.has(key)) worlds.set(key, buildWorld(chartOf({ route, leg: i, accounts: [] })));
      return { leg, w: worlds.get(key)! };
    });
  };

  it('are four campaign charts in a fixed order, three nights each, under an id of their own', () => {
    expect(charts.map((m) => m.name)).toEqual(['Two Clocks', 'Yellow Fields', 'The Blind Side', 'The Equinox']);
    for (const [leg, m] of charts.entries()) {
      expect(m.nights).toHaveLength(3);
      expect(m.run).toEqual({ leg, from: run.route[leg]!.coast, seed: run.route[0]!.seed, gifts: [] });
      expect(CAMPAIGN.map((c) => c.id)).toContain(m.run!.from);
      expect(CAMPAIGN.map((c) => c.id)).not.toContain(m.id);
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
    for (const leg of run.route.keys()) {
      expect(newSession(chartOf({ ...run, leg })).rules).toMatchObject({ bonus: RUN.ease.ship, stipend: RUN.stipend + RUN.ease.dawn });
    }
    for (const m of CAMPAIGN) expect(newSession(m).rules).toMatchObject({ bonus: 0, stipend: m.stipend });
  });

  it('are drawn from the seed: the same year twice alike, another year not', () => {
    expect(newRun(7).route).toEqual(run.route);
    const years = Array.from({ length: 12 }, (_, i) => newRun(i).route);
    expect(new Set(years.map((r) => JSON.stringify(r))).size).toBe(12);
    // But never harder or easier for it: the same number of ships every year.
    const ships = (r: typeof run.route): number[] => r.flatMap((l) => l.nights.map((n) => n.ships.reduce((a, c) => a + c.count, 0)));
    for (const y of years) expect(ships(y)).toEqual(ships(run.route));
  });

  it('leave ships in danger every night, whatever the year, and only where they can be seen', () => {
    for (let seed = 0; seed < 40; seed++) {
      waters(seed).forEach(({ leg, w }) => leg.nights.forEach((def) => {
        const f = forecastNight(w, [], def, undefined, 4);
        expect(f.trouble, `${leg.coast}, year ${seed}`).toBeGreaterThan(f.ships / 2);
        for (const m of f.lanes.flatMap((l) => l.marks)) expect(Math.min(m.x, m.y, 1600 - m.x, 1000 - m.y)).toBeGreaterThan(20);
      }));
    }
  });

  it('never carry a lost ship off the chart, where no light could follow it, on any tide they may draw', () => {
    RUN_COASTS.forEach((c, leg) => {
      const lanes = c.chart.lanes.map((_, i) => i);
      const w = buildWorld(runCoast({ coast: c.chart.id, seed: 1, lanes, nights: run.route[leg]!.nights }, leg, 0, 0, { seed: 1, gifts: [] }));
      const tides = new Set(c.ways.flatMap((way) => way.tides));
      for (const tide of tides) for (const turn of [-1, -0.5, 0, 0.5, 1]) for (const plan of c.nights) {
        const sea = seaOf(drawNight(tide + turn * RUN.swing, plan.currentSpeed, plan.weather));
        const kinds = (['sloop', 'packet', 'freighter'] as const).filter((k) => k === 'sloop' || plan[`${k}s`] > 0);
        const sailed = new Set(c.ways.filter((way) => way.tides.includes(tide)).flatMap((way) => way.lanes.filter((_, i) => plan.ships[i]! > 0)));
        for (const lane of sailed) for (const kind of kinds) {
          const end = w.lanes[lane]!.length - PILOT;
          for (let s = ENTRY_FIX * SHIP[kind].speed; s < end; s += 30) {
            // Lost from here on, and never lit again.
            const ship = { ...makeShip(w, 1, kind, lane), s, fix: 0 };
            let out = 0;
            while (ship.state === 'sailing' && ship.s < end) {
              sail(w, sea, ship, 0.1);
              out = Math.max(out, -ship.x, -ship.y, ship.x - 1600, ship.y - 1000);
            }
            expect(out, `${c.chart.id}, ${plan.weather}, tide ${tide + turn * RUN.swing}, lane ${lane}, ${kind} lost at ${s}`).toBeLessThan(20);
          }
        }
      }
    });
  }, 60_000);

  it('are met another way in another year: other lanes, and a tide that never sits still', () => {
    const years = Array.from({ length: 60 }, (_, i) => drawRoute(rng(i)));
    RUN_COASTS.forEach((c, i) => {
      expect(new Set(years.map((y) => y[i]!.lanes.join())).size).toBe(c.ways.length);
      for (const y of years) {
        const dirs = y[i]!.nights.map((n) => n.currentDir);
        for (let n = 1; n < dirs.length; n++) expect(Math.cos(dirs[n]! - dirs[n - 1]!)).toBeLessThan(0.9999);
      }
    });
  });

  it('have meadow by the harbour: a field costs 13 or 14, six times over', () => {
    for (const m of charts) {
      const s = newSession({ ...m, startOil: 999 });
      for (let i = 0; i < 6; i++) {
        const costs = [...s.world.meadowCells].map((k) => ({ cell: at(k % COLS, Math.floor(k / COLS)) }))
          .map((o) => ({ ...o, q: quote(s.world, s.buildings, 999, 'field', o.cell) })).filter((o) => !o.q.refusal);
        const best = costs.sort((a, b) => a.q.cost - b.q.cost)[0]!;
        expect(best.q.cost).toBeLessThanOrEqual(14);
        place(s, 'field', best.cell);
      }
    }
  });
});

describe('fields on a run', () => {
  /** Every drop a keeper who saves nothing could spend, with this many fields planted on this day of this coast. */
  const spendable = (coast: number, day: number, count: number): number => {
    const run = quiet();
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
      if (!onward(run)) return sum;
    }
  };
  const brings = (coast: number, day: number, count: number): number => spendable(coast, day, count) - spendable(coast, day, 0);

  it('earn, over a cost of 14, exactly what was promised', () => {
    const earns = [0, 1, 2, 3].map((coast) => [0, 1].map((day) => brings(coast, day, 1) - 14));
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
    expect([0, 1, 3, 4, 5].map(sentBy)).toEqual([0, 2, 6, 7, 8]);
    for (let i = 0; i < 2; i++) { beginDay(run.session); night(run); }
    leaveCoast(run);
    nextCoast(run);
    const before = run.session.oil;
    night(run);
    expect(run.session.reports[0]).toMatchObject({ harvest: 0, stipend: STIPEND, sent: 8 });
    expect(run.session.oil).toBe(before + STIPEND + 8);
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
    expect(a!.commission).toEqual({ kept: 35, clean: 13, lanterns: 20 });
    expect(a).toMatchObject({ home: 16, clean: 13, lanterns: 4, unspent: STIPEND + 8, carried: STIPEND + 8 });
    expect(a!.income.commission).toBe(68);
    nextCoast(run);
    expect(run.session.oil).toBe(68 + STIPEND + 8);
    expect(run.session).toMatchObject({ lives: 5, buildings: [], phase: 'day', nightIndex: 0 });
  });

  it('carries all that the last dawn brought, and only so much of what was kept back', () => {
    const run = kept({ oil: 97 + STIPEND });
    leaveCoast(run);
    expect(run.accounts[0]).toMatchObject({ unspent: 97 + STIPEND, carried: STIPEND + RUN.carry });
    nextCoast(run);
    expect(run.session.oil).toBe(STIPEND + RUN.carry + 35 + 25);
  });

  it('never leaves a poor stay with nothing, nor lets a fine one run away', () => {
    const paid = (o: Parameters<typeof kept>[0]): number => { const run = kept(o); leaveCoast(run); return totalOf(run.accounts[0]!.commission); };
    const poor = paid({ home: 9, scraped: 4, lives: 1 });
    const fine = paid({ home: 21, lives: 5 });
    expect(poor).toBe(45);
    expect(fine).toBe(81);
  });

  it('can only be done once the coast is kept, and only once', () => {
    const run = quiet();
    expect([leaveCoast(run), nextCoast(run)]).toEqual([false, false]);
    night(run);
    expect(leaveCoast(run)).toBe(false);
    for (let i = 0; i < 2; i++) { beginDay(run.session); night(run); }
    expect(nextCoast(run)).toBe(false);
    expect([leaveCoast(run), leaveCoast(run)]).toEqual([true, false]);
    stepRun(run, DT);
    expect([run.stage, run.accounts.length]).toEqual(['leaving', 1]);
    expect([nextCoast(run), nextCoast(run)]).toEqual([true, false]);
    expect([run.stage, run.leg]).toEqual(['coast', 1]);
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
/** More oil than any run brings, so that what is tested is the run and not its balance. */
const PLENTY = 400;
/** Plays to the end. `pause` may put the run down and take it up again, at every step and stage. */
function play(run: Run, pause: (run: Run) => Run = (x) => x): { run: Run; stages: string[] } {
  const stages: string[] = [];
  for (;;) {
    stages.push(`${run.leg}.${run.session.nightIndex}`);
    decline(run.session);
    run.session.oil += PLENTY;
    if (run.session.nightIndex === 0) plant(run, 1);
    run = pause(run);
    build(run.session);
    lightLamps(run.session);
    while (run.session.phase === 'dusk' || run.session.phase === 'night') {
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
    if (!nextCoast(run)) return { run, stages };
  }
}

describe('a whole run', () => {
  it('goes four coasts and twelve nights to a win, its books in order', () => {
    const { run, stages } = play(newRun(2));
    expect(stages).toEqual([0, 1, 2, 3].flatMap((leg) => [0, 1, 2].map((n) => `${leg}.${n}`)));
    expect([run.stage, run.leg, run.accounts.length]).toEqual(['over', LAST, 4]);
    const sum = summaryOf(run);
    expect(sum).toMatchObject({ won: true, nights: 12 });
    const sailed = run.route.flatMap((l) => l.nights.flatMap((n) => n.ships)).reduce((n, c) => n + c.count, 0);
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
    expect([leaveCoast(run), nextCoast(run), JSON.stringify(run.accounts)]).toEqual([false, false, end]);
  }, 60_000);

  it('ends on the spot when a coast loses its last lantern', () => {
    const run = newRun(2);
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
    const through = play(newRun(6)).run;
    let calls = 0;
    const broken = play(newRun(6), (run) => {
      const pausedAtRest = run.session.phase !== 'night' && run.session.phase !== 'dusk';
      return pausedAtRest || calls++ % 1511 === 0 ? resumeRun(json(saveRun(run))) : run;
    }).run;
    expect(calls).toBeGreaterThan(1511 * 8);
    expect(JSON.stringify(saveRun(broken))).toBe(JSON.stringify(saveRun(through)));
  }, 120_000);

  it('refuses a damaged save rather than starting something else', () => {
    const good = saveRun(newRun(1));
    for (const bad of [{}, { ...good, session: {} }, { ...good, route: [] }]) expect(() => resumeRun(bad as typeof good)).toThrow();
  });

  it('keeps running books on the coast in play, without counting a commission it has not been paid', () => {
    const run = quiet();
    expect(accountOf(run)).toMatchObject({ nights: 0, unspent: RUN.startOil, carried: RUN.carry, commission: { kept: 35, clean: 0, lanterns: 25 } });
    night(run);
    expect(summaryOf(run)).toMatchObject({ won: false, nights: 1, income: { stipend: STIPEND, commission: 0 } });
    expect(COST.field).toBe(12); // what the promise of a field's return is reckoned from
  });
});
