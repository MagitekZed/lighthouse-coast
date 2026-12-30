import { describe, expect, it } from 'vitest';
import type { BuildKind, NightDef, ShipKind, WaterId } from './types';
import { COLS, DT, ENTRY_FIX, PILOT, ROWS, RUN, SHIP, STOP, TAU, TWIST } from './tuning';
import { quote } from './build';
import { flipName } from './flip';
import { forecastNight, isSettled, unchartedLanes } from './forecast';
import { CAMPAIGN, LONG_WATCH } from './maps';
import { night as drawNight, sail as convoy } from './maps/draw';
import { ABREAST, drawLeg, drawWays, nightsOf, planOf, RUN_LEGS, runCoast, type Leg, type RunCoast } from './maps/run';
import { rng } from './rng';
import { RULES, type Rules } from './rules';
import { rulesFor, withGift } from './gifts';
import {
  accountOf, aheadOf, answerStop, carriedFrom, chartOf, chooseCoast, choicesOf, crewOf, isSeen, isWithinReach, leaveCoast, legOf, newRun, resumeRun, saveRun, sentBy,
  stepRun, stopOf, summaryOf, totalOf, tradeOf, wake, type Run,
} from './run';
import { beginDay, hold, lightLamps, newSession, place, quoteAt, release, step, takeBoon, withOneMore, type Session } from './session';
import { STOP_IDS, type ChoiceId, type StopId } from './stops';
import { seaOf } from './hours';
import { makeShip, sail } from './ships';
import { at, decline, json } from './testkit';
import { buildWorld, type World } from './world';

/** What the harbour sends each dawn of a run. */
const STIPEND = RUN.stipend + RUN.ease.dawn;
const LAST = RUN_LEGS.length - 1;
const NO_TERMS = { seed: 1, gifts: [], crew: [], pledge: null } as const;

/** The same run with no ship on it, so that every night is over as soon as it falls, and with these stops on its roads: the quay, where nothing need be signed. */
function calm(run: Run, stopOn: (leg: number) => StopId = () => 'quay'): Run {
  const ways = run.ways.map((places, leg) => places.map((l) => ({
    ...l, roads: l.roads.map((x) => ({ ...x, stop: stopOn(leg) })),
    // A convoy of none, and not no convoy: the sea has to know which lanes are in use to raise a shoal beside one.
    nights: l.nights.map((n) => ({ ...n, ships: n.ships.map((x) => ({ ...x, count: 0 })) })),
  })));
  return { ...run, ways, session: newSession(chartOf({ ...run, ways }), run.session.seed) };
}
/** Such a run, on its first morning. */
function quiet(seed = 1, side = 0): Run {
  const run = calm(newRun(seed));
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
/** The kinds of water a leg may lie in. */
const watersOf = (leg: number): readonly WaterId[] => (leg < LAST ? ['fair', 'rough', 'uncharted'] : ['rough', 'uncharted']);
const legFor = (c: RunCoast, leg: number, seed: number, water = watersOf(leg)[0]!): Leg => drawLeg(c, leg, water, rng(seed), 'plain');
/** Every place on the map as a year has drawn it. */
const chartsOf = (ways: Run['ways']): ReturnType<typeof chartOf>[] =>
  ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));

/** Nothing is wrong; or else how much is, and the first of it. */
const nothing = (wrong: readonly string[]): void => { expect(wrong, `${wrong.length} wrong, the first of them ${wrong[0]}`).toEqual([]); };
/** How far inside the edge of the chart. */
const OFF = (m: { x: number; y: number }): number => Math.min(m.x, m.y, 1600 - m.x, 1000 - m.y);

type Plan = ReturnType<typeof nightsOf>[number];
/** Every year's weather that this water may bring to a coast. One number picks it, so a dozen of them find all there are. */
const plansOf = (c: RunCoast, leg: number, water: WaterId): Plan[][] => {
  const all = Array.from({ length: 12 }, (_, k) => nightsOf(c, leg, water, () => k / 12));
  return [...new Map(all.map((nights) => [JSON.stringify(nights), nights])).values()];
};
/** How hard the water runs on a night, wind and all. */
const force = ({ currentSpeed, weather }: Pick<Plan, 'currentSpeed' | 'weather'>): number => {
  const { currentX, currentY } = seaOf(drawNight(0, currentSpeed, weather));
  return Math.hypot(currentX, currentY);
};
/**
 * Every night of a coast in every way, on every bearing and in every water it may be drawn with, at the ends of the swing and between.
 * Where nothing is built, all that weather does is drive the water: nights on which it runs alike are looked at once.
 */
function eachSea(c: RunCoast, leg: number, see: (way: RunCoast['ways'][number], night: number, tide: number, plan: Plan) => void, turns = [-1, 0, 1]): void {
  const plans = watersOf(leg).flatMap((water) => plansOf(c, leg, water));
  c.nights.forEach((_, i) => {
    const alike = new Map(plans.map((nights) => [force(nights[i]!).toFixed(6), nights[i]!]));
    for (const plan of alike.values()) for (const way of c.ways) for (const tide of way.tides) for (const turn of turns) see(way, i, tide + turn * RUN.swing, plan);
  });
}
interface Water {
  readonly how: string;
  /** Share of its strength that the tide of each night runs at, and the rules it is sailed under. */
  readonly times: number;
  readonly rules: Rules;
}
/** What a gift, or an answer on the way to a coast, may make of the water there. Before the first coast there is nobody to ask. */
const madeOf = (leg: number): Water[] => {
  const siren = withGift(RULES, 'siren');
  const { neap, spring } = STOP.tide;
  return [
    { how: 'run harder by a gift', times: 1, rules: siren },
    ...(leg === 0 ? [] : [
      { how: 'at the neap', times: neap, rules: RULES },
      { how: 'on the spring tide', times: 1, rules: { ...RULES, current: spring } },
      { how: 'at the neap and run harder by a gift', times: neap, rules: siren },
    ]),
  ];
};

describe('the ways of a run', () => {
  const YEARS = Array.from({ length: 300 }, (_, seed) => drawWays(rng(seed)));
  /** Every route there is through one year's map, as the place it takes on each leg and the stops on the way. */
  const routesOf = (ways: Run['ways']): { path: number[]; stops: StopId[] }[] => {
    let routes = ways[0]!.map((_, i) => ({ path: [i], stops: [] as StopId[] }));
    for (const places of ways.slice(0, -1)) {
      routes = routes.flatMap(({ path, stops }) => places[path.at(-1)!]!.roads.map((x) => ({ path: [...path, x.to], stops: [...stops, x.stop] })));
    }
    return routes;
  };
  /** Where the roads between one leg and the next call, place by place. */
  const callsOf = (places: Run['ways'][number]): StopId[][] => places.map((l) => l.roads.map((x) => x.stop));

  it('stand three, four, three and one abreast, with two roads on from each place and some road to every one', () => {
    for (const ways of YEARS) {
      expect(ways.map((places) => places.length)).toEqual([3, 4, 3, 1]);
      ways.forEach((places, leg) => {
        const next = ways[leg + 1];
        for (const l of places) {
          expect(l.leg).toBe(leg);
          expect(RUN_LEGS[leg]).toContain(planOf(l));
          expect(l.roads).toHaveLength(next ? 2 : 0);
        }
        if (!next) return;
        const to = places.map((l) => l.roads.map((x) => x.to));
        expect([...new Set(to.flat())].sort()).toEqual(next.map((_, i) => i));
        // They really part, but for the last two, which only call at different stops.
        for (const ends of to) expect(new Set(ends).size).toBe(next.length > 1 ? 2 : 1);
      });
      expect(new Set(routesOf(ways).flatMap(({ path }) => path.map((i, leg) => `${leg}.${i}`))).size).toBe(11);
    }
  });

  it('come to no coast twice and call nowhere twice, by any route, and keep the last coast for the end', () => {
    for (const ways of YEARS) {
      for (const { path, stops } of routesOf(ways)) {
        expect(new Set(path.map((i, leg) => ways[leg]![i]!.coast)).size).toBe(4);
        expect(new Set(stops).size).toBe(3);
      }
      for (const places of ways) expect(new Set(places.map((l) => l.coast)).size).toBe(places.length);
      expect(ways.slice(0, -1).flat().map((l) => l.coast)).not.toContain(ways.at(-1)![0]!.coast);
    }
  });

  it('never lead on from a place into two of the same water, and end in rough or uncharted', () => {
    for (const ways of YEARS) {
      const waters = ways.map((places) => places.map((l) => l.water));
      ways.slice(0, 2).forEach((places, leg) => {
        for (const l of places) expect(new Set(l.roads.map((x) => waters[leg + 1]![x.to])).size).toBe(2);
      });
      expect(waters[0]!.filter((x) => x === 'fair')).toHaveLength(2);
      expect([...waters[2]!].sort()).toEqual(['fair', 'rough', 'uncharted']);
      for (const row of waters.slice(1, 3)) expect(new Set(row).size).toBe(3);
      expect(['rough', 'uncharted']).toContain(waters[3]![0]);
    }
    // No place on the map is known for its water.
    for (const [leg, places] of [3, 4, 3].entries()) for (let i = 0; i < places; i++) {
      for (const water of ['fair', 'rough', 'uncharted']) expect(YEARS.some((ways) => ways[leg]![i]!.water === water), `${water} at ${leg}.${i}`).toBe(true);
    }
    for (const water of ['rough', 'uncharted']) expect(YEARS.some((ways) => ways[3]![0]!.water === water)).toBe(true);
  });

  it('put every coast on every leg it is fit for, some year or other, and in every place abreast', () => {
    expect(RUN_LEGS.map((coasts) => coasts.length).every((n, leg) => n > ABREAST[leg]!)).toBe(true);
    for (const { name, leg, c } of COASTS) {
      for (let i = 0; i < ABREAST[leg]!; i++) {
        expect(YEARS.some((ways) => ways[leg]![i]!.coast === c.chart.id), `${name} at ${leg}.${i}`).toBe(true);
      }
    }
  });

  it('call at every stop somewhere, each between two legs only, and never at one stop by both roads from a place', () => {
    for (const ways of YEARS) {
      const legs = ways.slice(0, -1).map(callsOf);
      for (const stops of legs.flat()) expect(new Set(stops).size).toBe(2);
      const known = legs.map((stops) => [...new Set(stops.flat())]);
      expect(known.flat().sort()).toEqual([...STOP_IDS].sort());
      for (const [leg, stops] of legs.entries()) {
        // None is dealt again before all the others of its leg have been.
        const often = known[leg]!.map((id) => stops.flat().filter((x) => x === id).length);
        expect(Math.max(...often) - Math.min(...often)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('put any stop on any part of the way, but never the pilot before the last coast, who would have nothing left to tell', () => {
    for (const id of STOP_IDS) {
      const met = [0, 1, 2].map((leg) => YEARS.filter((ways) => callsOf(ways[leg]!).flat().includes(id)).length / YEARS.length);
      for (const [leg, share] of met.entries()) {
        if (id === 'pilot' && leg === 2) expect(share).toBe(0);
        else expect(share, `${id} after leg ${leg + 1}`).toBeGreaterThan(0.2);
      }
    }
  });

  it('are the same for the same seed, and for no other', () => {
    YEARS.slice(0, 20).forEach((ways, seed) => expect(newRun(seed).ways).toEqual(ways));
    expect(new Set(YEARS.map((ways) => JSON.stringify(ways))).size).toBe(YEARS.length);
  });

  it('never change in the sailing: choosing only ever settles which', () => {
    for (const side of [0, 1, 2]) {
      const run = quiet(5, side);
      const drawn = JSON.stringify(run.ways);
      const road = Math.min(side, 1);
      const path = [side];
      for (let leg = 0; leg < LAST; leg++) path.push(run.ways[leg]![path[leg]!]!.roads[road]!.to);
      const seen: string[] = [];
      do {
        if (run.session.nightIndex === 0) {
          seen.push(run.session.map.run!.from);
          expect(legOf(run, run.leg)).toBe(run.ways[run.leg]![path[run.leg]!]);
        }
        night(run);
      } while (onward(run, road));
      expect(seen).toEqual(path.map((i, leg) => run.ways[leg]![i]!.coast));
      expect(run.path).toEqual(path);
      expect(run.calls).toEqual(['quay', 'quay', 'quay']);
      expect(JSON.stringify(run.ways)).toBe(drawn);
    }
  });
});

describe('what the map of a run shows', () => {
  type Places = number[][];
  const placesOf = (run: Run, which: (leg: number, place: number) => boolean): Places =>
    run.ways.map((places, leg) => places.flatMap((_, i) => (which(leg, i) ? [i] : [])));
  const seen = (run: Run): Places => placesOf(run, (leg, i) => isSeen(run, leg, i));
  const reach = (run: Run): Places => placesOf(run, (leg, i) => isWithinReach(run, leg, i));
  const ALL: Places = [[0, 1, 2], [0, 1, 2, 3], [0, 1, 2], [0]];
  /** The places that roads lead to from these. */
  const beyond = (run: Run, leg: number, from: readonly number[]): number[] =>
    [...new Set(from.flatMap((i) => run.ways[leg]![i]!.roads.map((x) => x.to)))].sort();
  const keep = (run: Run): void => { for (let i = 0; i < 3; i++) { night(run); if (i < 2) beginDay(run.session); } };

  /** Sails on by one road after another, and looks at the map at every stage of the way. */
  function look(run: Run, first: number, roads: readonly number[], answers: readonly ChoiceId[], told = Infinity): void {
    const at = (stage: string): string => `${stage} on leg ${run.leg + 1}`;
    /** What there has been to choose between, leg by leg. */
    const met: Places = [[0, 1, 2], [], [], []];
    const check = (stage: string, shows = met): void => {
      expect(run.stage).toBe(stage);
      expect(seen(run), at(stage)).toEqual(run.answers.length > told ? ALL : shows);
      // Every place on the way so far, then all that its roads lead to.
      const there = run.path.map((i) => [i]);
      while (there.length < ALL.length) there.push(there.length === 0 ? ALL[0]! : beyond(run, there.length - 1, there.at(-1)!));
      expect(reach(run), at(stage)).toEqual(there);
      // Whatever there is to choose from can be seen and sailed to.
      for (const { to } of aheadOf(run)) {
        const leg = run.stage === 'setting-out' ? 0 : run.leg + 1;
        expect([isSeen(run, leg, to), isWithinReach(run, leg, to)]).toEqual([true, true]);
      }
      // And it says the same once it has been put down and taken up again.
      const again = resumeRun(json(saveRun(run)));
      expect([seen(again), reach(again)]).toEqual([seen(run), reach(run)]);
    };
    check('setting-out');
    chooseCoast(run, first);
    decline(run.session);
    for (let leg = 0; ; leg++) {
      check('coast');
      keep(run);
      // Kept, but not yet left.
      check('coast');
      leaveCoast(run);
      if (leg === LAST) break;
      met[leg + 1] = beyond(run, leg, [run.path[leg]!]);
      check('leaving');
      chooseCoast(run, roads[leg]!);
      check('stop');
      expect(answerStop(run, answers[leg]!)).toBe(true);
      decline(run.session);
    }
    check('over', ALL);
  }

  it('is the first three coasts, then the two ways on from each coast that is kept, and all of it only once the run is over', () => {
    for (let seed = 0; seed < 3; seed++) {
      for (const roads of [[0, 0, 0], [1, 0, 1], [0, 1, 0], [1, 1, 1]]) look(calm(newRun(seed)), seed % 3, roads, ['pass', 'pass', 'pass']);
    }
  });

  it('is everything from the moment the Old Pilot has been asked, and nothing more for his soundings or his money', () => {
    for (let seed = 0; seed < 2; seed++) for (const told of [0, 1]) {
      const answers = [0, 1, 2].map((leg): ChoiceId => (leg === told ? 'ask' : 'pass'));
      look(calm(newRun(seed), (leg) => (leg === told ? 'pilot' : 'quay')), seed % 3, [seed % 2, 1, 0], answers, told);
      look(calm(newRun(seed), (leg) => (leg === told ? 'pilot' : 'quay')), seed % 3, [seed % 2, 1, 0], answers.map((id) => (id === 'ask' ? 'log' : id)));
    }
  });

  it('is all there might have been, once a run is lost', () => {
    const run = quiet(3);
    expect(seen(run)).toEqual([[0, 1, 2], [], [], []]);
    run.session.phase = 'lost';
    stepRun(run, DT);
    expect([run.stage, seen(run)]).toEqual(['over', ALL]);
  });
});

describe('setting out, leaving and calling', () => {
  const kept = (run: Run): void => { for (let i = 0; i < 3; i++) { night(run); if (i < 2) beginDay(run.session); } };

  it('waits for the first coast to be chosen, and does nothing until then', () => {
    const run = newRun(4);
    const first = run.ways[0]!.map((leg, to) => ({ leg, to, stop: null }));
    expect([run.stage, aheadOf(run), stopOf(run), choicesOf(run), run.path]).toEqual(['setting-out', first, null, [], []]);
    const before = JSON.stringify(saveRun(run));
    for (let i = 0; i < 200; i++) stepRun(run, DT);
    expect([leaveCoast(run), answerStop(run, 'pass'), chooseCoast(run, 3), chooseCoast(run, -1), chooseCoast(run, NaN)]).toEqual([false, false, false, false, false]);
    expect(JSON.stringify(saveRun(run))).toBe(before);
    expect(chooseCoast(run, 1)).toBe(true);
    expect([run.stage, run.leg, run.path, run.calls, run.session.map.run!.from]).toEqual(['coast', 0, [1], [], run.ways[0]![1]!.coast]);
    expect([chooseCoast(run, 0), aheadOf(run)]).toEqual([false, []]);
  });

  it('goes leaving, stop and coast in that order, each once', () => {
    const run = quiet(1, 2);
    const [one, two] = run.ways[0]![2]!.roads.map((x) => x.to) as [number, number];
    kept(run);
    expect([chooseCoast(run, 0), answerStop(run, 'pass'), aheadOf(run), choicesOf(run)]).toEqual([false, false, [], []]);
    expect([leaveCoast(run), leaveCoast(run)]).toEqual([true, false]);
    const on = [one, two].map((to) => ({ leg: run.ways[1]![to], to, stop: 'quay' }));
    expect([run.stage, run.leg, aheadOf(run), stopOf(run), choicesOf(run)]).toEqual(['leaving', 0, on, null, []]);
    expect(answerStop(run, 'pass')).toBe(false);
    const session = run.session;
    expect([chooseCoast(run, 2), chooseCoast(run, 1), chooseCoast(run, 1)]).toEqual([false, true, false]);
    // Chosen, but not yet sailed to.
    expect([run.stage, run.leg, run.path, run.calls, stopOf(run), run.accounts.length]).toEqual(['stop', 0, [2, two], ['quay'], 'quay', 1]);
    expect(run.session).toBe(session);
    stepRun(run, DT);
    expect(leaveCoast(run)).toBe(false);
    for (const id of ['sleep', 'watch', 'sell', 'dress', 'row'] as const) expect(answerStop(run, id), id).toBe(false);
    expect([answerStop(run, 'pass'), answerStop(run, 'pass'), answerStop(run, 'back')]).toEqual([true, false, false]);
    expect([run.stage, run.leg, run.session.phase, run.session.map.run!.from, run.answers.length]).toEqual(['coast', 1, 'day', run.ways[1]![two]!.coast, 1]);
    expect([stopOf(run), choicesOf(run), leaveCoast(run)]).toEqual([null, [], false]);
  });

  it('ends after the last coast with nowhere to go', () => {
    const run = quiet();
    do night(run); while (onward(run));
    expect([run.stage, run.leg, aheadOf(run), stopOf(run), choicesOf(run)]).toEqual(['over', LAST, [], null, []]);
    expect([chooseCoast(run, 0), answerStop(run, 'pass'), leaveCoast(run)]).toEqual([false, false, false]);
    expect([run.path.length, run.calls.length, run.answers.length, run.accounts.length]).toEqual([4, 3, 3, 4]);
  });

  it('comes to the one last coast by either road, and calls where that road does', () => {
    for (const road of [0, 1]) {
      const drawn = newRun(8);
      const run = calm(drawn);
      // The roads of the third leg as they were drawn.
      const roads = drawn.ways[2]!.map((l) => l.roads);
      run.ways[2]!.forEach((l, i) => { Object.assign(l, { roads: roads[i] }); });
      chooseCoast(run, 1);
      decline(run.session);
      for (let leg = 0; leg < 2; leg++) { kept(run); sailOn(run); decline(run.session); }
      kept(run);
      leaveCoast(run);
      const ways = aheadOf(run);
      expect(ways.map((x) => [x.to, x.stop])).toEqual(roads[run.path[2]!]!.map((x) => [0, x.stop]));
      expect(ways[0]!.stop).not.toBe(ways[1]!.stop);
      chooseCoast(run, road);
      expect([stopOf(run), run.calls[2], run.path[3]]).toEqual([ways[road]!.stop, ways[road]!.stop, 0]);
      expect(choicesOf(run).every((c) => c.stop === ways[road]!.stop)).toBe(true);
    }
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
  const total = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

  it('are charts of the campaign and Watch Island, three nights each, under an id of their own', () => {
    const known = [...CAMPAIGN, LONG_WATCH].map((c) => c.id);
    charts.forEach((m, i) => {
      const { leg, c } = COASTS[i]!;
      expect(m.nights).toHaveLength(3);
      expect(m.name).toBe(c.chart.name);
      expect(m.run).toEqual({ leg, from: c.chart.id, water: watersOf(leg)[0], ...NO_TERMS });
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

  it('bring extra oil for each ship by the water she crosses, whatever is learnt of that water, and the campaign none', () => {
    for (const { c, leg } of COASTS) for (const water of watersOf(leg)) {
      const l = legFor(c, leg, 7, water);
      const bonus = RUN.ease.ship + { fair: 0, rough: 1, uncharted: 2 }[water];
      for (const rules of [{}, { uncharted: 'none' }] as const) {
        expect(rulesFor(runCoast(l, 0, [], NO_TERMS, { rules }), [], 0)).toMatchObject({ bonus, stipend: STIPEND });
      }
      const sail = l.nights.flatMap((n) => n.ships);
      const pay = sail.reduce((n, x) => n + x.count * (Math.ceil(SHIP[x.kind].pay * RUN.pay) + bonus), 0);
      expect(tradeOf(l)).toEqual({ ships: total(sail.map((x) => x.count)), oil: pay });
    }
    for (const m of CAMPAIGN) expect(newSession(m).rules).toMatchObject({ bonus: 0, stipend: m.stipend });
  });

  it('are all as busy and as rich as the others that may stand on their leg', () => {
    for (const coasts of RUN_LEGS) {
      const trade = coasts.map((c) => c.nights.map((n) => [total(n.ships), n.packets, n.freighters]));
      for (const t of trade) expect(t).toEqual(trade[0]);
    }
  });

  it('see the same ships in any water, though rough water brings worse weather', () => {
    for (const { c, leg, name } of COASTS) {
      for (const water of watersOf(leg)) for (const nights of plansOf(c, leg, water)) {
        const traffic = (plans: readonly Plan[]) => plans.map(({ ships, packets, freighters }) => ({ ships, packets, freighters }));
        expect(traffic(nights), `${name}, ${water}`).toEqual(traffic(c.nights));
        if (water === 'fair') expect(nights).toEqual(c.nights);
        if (water === 'rough' && leg < LAST) expect(nights.filter((n) => n.weather !== 'clear').length, name).toBeGreaterThan(1);
      }
      if (leg < LAST) expect(plansOf(c, leg, 'rough').length).toBeGreaterThan(1);
    }
  });

  it('are never harder or easier for the year: the same number of ships every time', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const l of drawWays(rng(seed)).flat()) expect(l.nights.map((n) => total(n.ships.filter((c) => c.kind !== 'liner').map((c) => c.count)))).toEqual(planOf(l).nights.map((n) => total(n.ships)));
    }
  });

  describe.each(COASTS)('$name as coast $no', ({ leg, c }) => {
    /** This coast in the first so many years, in any water it may have. */
    const years = (count: number): Leg[] => watersOf(leg).flatMap((water) => Array.from({ length: count }, (_, seed) => legFor(c, leg, seed, water)));

    it('is met another way in another year: other lanes, and a tide that never sits still', () => {
      expect(new Set(years(60).map((y) => y.lanes.join())).size).toBe(c.ways.length);
      // Each night draws a bearing the last one did not have, so there must be two.
      for (const way of c.ways) expect(new Set(way.tides).size).toBeGreaterThan(1);
      for (const y of years(60)) {
        const dirs = y.nights.map((n) => n.currentDir);
        for (let n = 1; n < dirs.length; n++) expect(Math.cos(dirs[n]! - dirs[n - 1]!)).toBeLessThan(0.9999);
      }
    });

    /**
     * What is wrong with a night on which nothing has been built: too few ships in danger, or some of it out of sight.
     * With no light on the water one ship speaks for all of her kind.
     */
    const faults = (w: World, def: NightDef, where: string, rules = RULES, least = 1 / 2, edge = 20): string[] => {
      const f = forecastNight(w, [], def, rules, 1);
      return [
        ...(f.trouble > f.ships * least ? [] : [`${where}: ${f.trouble.toFixed(1)} of ${f.ships} in danger`]),
        ...f.lanes.flatMap((l) => l.marks).filter((m) => !(OFF(m) > edge)).map((m) => `${where}: aground at ${m.x.toFixed()}, ${m.y.toFixed()}`),
      ];
    };
    /** The same for every sea this coast may draw, with a sloop for every ship. */
    const everySea = ({ how, times, rules }: Water, least?: number, edge?: number): string[] => {
      const wrong: string[] = [];
      eachSea(c, leg, (way, i, tide, plan) => {
        const ships = plan.ships.flatMap((count, l) => (count > 0 ? [convoy(l, 'sloop', count)] : []));
        const w = waterOf({ ...legFor(c, leg, 1), lanes: way.lanes });
        const where = `${how}, night ${i}, ${plan.weather} at ${plan.currentSpeed.toFixed(1)}, tide ${tide}, lanes ${way.lanes.join()}`;
        wrong.push(...faults(w, drawNight(tide, plan.currentSpeed * times, plan.weather, ...ships), where, rules, least, edge));
      });
      return wrong;
    };

    it('leaves ships in danger every night, whatever the year and the water, and only where they can be seen', () => {
      nothing(years(16).flatMap((y) => y.nights.flatMap((def, i) => faults(waterOf(y), def, `${y.water}, seed ${y.seed}, night ${i}`))));
    }, 60_000);

    it('leaves ships in danger in every way and on every tide it may be drawn with', () => {
      nothing(everySea({ how: 'as drawn', times: 1, rules: RULES }));
    }, 60_000);

    it.each(madeOf(leg))('leaves some ships in danger on any of its tides $how, and all of them on the chart', (water) => {
      nothing(everySea(water, 1 / 5, water.rules.current > 1 ? -1 : 20));
    }, 60_000);

    /** Every place where a ship of these kinds may be lost for good beyond the edge of the chart, on any tide this coast may draw. */
    const strays = ({ times, rules }: Water, kindsOn: (night: number, plan: Plan) => readonly ShipKind[]): string[] => {
      const lanes = c.chart.lanes.map((_, i) => i);
      // Every lane of the chart, and not only those one way opens.
      const w = buildWorld({ ...runCoast({ ...legFor(c, leg, 1), lanes: [] }, 0, [], NO_TERMS), lanes: lanes.map((i) => c.chart.lanes[i]!) });
      const sailed = new Set<string>();
      const gone: string[] = [];
      eachSea(c, leg, (way, i, tide, plan) => {
        const sea = seaOf(drawNight(tide, plan.currentSpeed * times, plan.weather), rules);
        for (const lane of way.lanes.filter((_l, k) => plan.ships[k]! > 0)) for (const kind of kindsOn(i, plan)) {
          const key = [sea.currentX.toFixed(6), sea.currentY.toFixed(6), lane, kind].join();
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
          if (worst.out >= 20) gone.push(`night ${i}, ${plan.weather} at ${plan.currentSpeed.toFixed(1)}, tide ${tide}, lane ${lane}, ${kind} lost at ${worst.s}: ${worst.out.toFixed()} off`);
        }
      // A bearing or two is all it takes, so the whole swing is looked at.
      }, Array.from({ length: 17 }, (_, k) => k / 8 - 1));
      expect(sailed.size).toBeGreaterThan(0);
      return gone;
    };

    // Harder water slackens at the edge of the chart, whatever drives it, so of that only the hardest is looked at.
    const swept = [{ how: 'as drawn', times: 1, rules: RULES }, ...madeOf(leg).filter(({ how, rules }) => rules.current === 1 || how === 'run harder by a gift')];
    it.each(swept)('never carries a lost ship off the chart, where no light could follow it, on any tide it may draw, $how', (water) => {
      nothing(strays(water, (i, plan) => (['sloop', 'packet', 'freighter', 'derelict'] as const).filter((k) =>
        (k === 'derelict' ? leg === LAST && i === c.nights.length - 1 : k === 'sloop' || plan[`${k}s`] > 0))));
    }, 240_000);

    // Whoever leads them in has not also waited for another tide: that is asked at another stop.
    it.runIf(leg > 0)('never carries off a ship that was led in from the anchorage either', () => {
      const { sloops, freighters } = STOP.convoy;
      nothing(strays({ how: 'as drawn', times: 1, rules: RULES }, (i) => [...(i === sloops.night ? ['sloop' as const] : []), ...(i === freighters.night ? ['freighter' as const] : [])]));
    }, 240_000);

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

describe('uncharted water on a run', () => {
  it('is each channel until ships have sailed it, the first night\'s among them, and none of any other water', () => {
    for (let seed = 0; seed < 12; seed++) for (const m of chartsOf(newRun(seed).ways)) {
      const nights = m.nights.map((def, i) => unchartedLanes(m, i, def, rulesFor(m, [], i)));
      if (m.run!.water !== 'uncharted') {
        expect(nights).toEqual([[], [], []]);
        continue;
      }
      expect(nights[0]).toEqual([...new Set(m.nights[0]!.ships.map((x) => x.lane))]);
      expect(nights[0]!.length).toBeGreaterThan(0);
      // Each lane once, and no lane left out.
      expect(nights.flat().sort()).toEqual(m.lanes.map((_, i) => i));
    }
  });

  it('is left out of what the chart says that morning, and charted by the next', () => {
    const { ways } = newRun(3);
    const map = chartsOf(ways).find((m) => m.run!.water === 'uncharted')!;
    const s = decline(newSession({ ...map, lives: 99 }));
    const count = (night: number): number => map.nights[night]!.ships.reduce((n, x) => n + x.count, 0);
    expect(s.forecast).toMatchObject({ lanes: [], trouble: 0, ships: 0, unknown: count(0) });
    expect(isSettled(s.forecast)).toBe(false);
    lightLamps(s);
    while (dark(s)) step(s, DT);
    decline(s);
    beginDay(s);
    const [first] = map.nights[0]!.ships;
    expect(s.forecast.uncharted).not.toContain(first!.lane);
    expect(s.forecast.lanes.map((l) => l.lane)).toContain(first!.lane);
    expect(s.forecast.ships + s.forecast.unknown).toBe(count(1));
  });

  it('is charted from the first night by the pilot\'s soundings, and pays no less for it', () => {
    const l = legFor(RUN_LEGS[1]![0]!, 1, 4, 'uncharted');
    const s = newSession(runCoast(l, 0, [], NO_TERMS, { rules: { uncharted: 'none' } }));
    expect([s.forecast.uncharted, s.forecast.unknown, s.rules.bonus]).toEqual([[], 0, RUN.ease.ship + RUN.waters.uncharted]);
    expect(s.forecast.trouble).toBeGreaterThan(0);
  });
});

describe('a coast whose sands move', () => {
  const MOVING = COASTS.filter(({ c }) => c.chart.shoals);
  /** Its three mornings, one after another, as if every night between them had gone by. */
  const mornings = (leg: Leg): Session => {
    const s = newSession(runCoast(leg, 0, [], NO_TERMS), leg.seed);
    for (let i = 1; i < 3; i++) {
      s.phase = 'dawn';
      decline(s);
      beginDay(s);
    }
    return s;
  };

  it('is The Shifting Bar, on every leg but the first, and brings its sands with it', () => {
    expect(MOVING.map(({ c, leg }) => [c.chart.id, leg])).toEqual([1, 2, 3].map((leg) => ['shifting-bar', leg]));
    for (const { c, leg } of COASTS) expect(runCoast(legFor(c, leg, 1), 0, [], NO_TERMS).shoals).toEqual(c.chart.shoals);
  });

  it.each(MOVING)('raises one shoal on the second morning and two on the third, beside a channel in use and never across it, on leg $no', ({ c, leg }) => {
    const met = new Set<string>();
    for (let seed = 0; seed < 12; seed++) {
      const water = watersOf(leg)[seed % watersOf(leg).length]!;
      const l = drawLeg(c, leg, water, rng(seed));
      const s = mornings(l);
      expect(s.shoals.map((x) => x.from), `seed ${seed}`).toEqual([1, 2, 2]);
      // They are rock like any other from then on.
      const drawn = buildWorld(s.map).reefs;
      expect(s.world.reefs).toHaveLength(drawn.length + 3);
      expect(s.notice?.night).toBe(2);
      for (const shoal of s.shoals) {
        const used = new Set(s.map.nights[shoal.from]!.ships.map((x) => x.lane));
        const away = (i: number): number => Math.min(...s.world.lanes[i]!.points.map((p) => Math.hypot(p.x - shoal.x, p.y - shoal.y)));
        expect(Math.min(...[...used].map(away))).toBeLessThan(shoal.r + 45);
        for (const i of s.world.lanes.keys()) expect(away(i)).toBeGreaterThan(shoal.r);
        expect(OFF(shoal)).toBeGreaterThan(20);
      }
      expect(mornings(l).shoals).toEqual(s.shoals);
      met.add(JSON.stringify(s.shoals));
    }
    expect(met.size).toBe(12);
  });

  it('keeps them through a save, and through a night that was only dreamt', () => {
    const { c } = MOVING[0]!;
    const drawn = newRun(5);
    const bar: Run['ways'][number][number] = { ...legFor(c, 1, 5, 'rough'), roads: drawn.ways[1]![0]!.roads };
    // Slack Water on the way there, and the same coast whichever road is taken.
    const run = calm({ ...drawn, ways: drawn.ways.map((places, leg) => (leg === 1 ? places.map(() => bar) : places)) }, () => 'slack');
    chooseCoast(run, 0);
    decline(run.session);
    for (let i = 0; i < 3; i++) { night(run); if (i < 2) beginDay(run.session); }
    expect(sailOn(run, 0, 'sleep')).toBe(true);
    const same = (a: Run, b: Run): void => {
      expect([a.session.shoals, a.session.world.reefs, a.session.forecast, a.session.notice]).toEqual([b.session.shoals, b.session.world.reefs, b.session.forecast, b.session.notice]);
    };
    for (let i = 1; i < 3; i++) {
      night(run);
      beginDay(run.session);
      expect(run.session.shoals).toHaveLength([0, 1, 3][i]!);
      same(resumeRun(json(saveRun(run))), run);
    }
    const before = json(run.session.shoals);
    lightLamps(run.session);
    for (let i = 0; i < 60; i++) stepRun(run, DT);
    same(resumeRun(json(saveRun(run))), run);
    while (dark(run.session)) stepRun(run, DT);
    expect(wake(run)).toBe(true);
    expect([run.session.phase, run.session.nightIndex, run.session.shoals]).toEqual(['day', 2, before]);
    same(resumeRun(json(saveRun(run))), run);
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
    expect(carriedFrom(run)).toEqual({ earned: STIPEND, saved: RUN.carry });
    chooseCoast(run, 1);
    answerStop(run, 'pass');
    expect(run.session.oil).toBe(STIPEND + RUN.carry + 30 + 25);
  });

  it('tells what the last night earned from what was saved, and never less than nothing of either', () => {
    for (const [oil, earned, saved] of [[STIPEND + 7, STIPEND, 7], [STIPEND, STIPEND, 0], [STIPEND - 2, STIPEND - 2, 0]] as const) {
      const run = kept({ oil });
      leaveCoast(run);
      expect(carriedFrom(run), String(oil)).toEqual({ earned, saved });
      expect(run.accounts[0]!.carried).toBe(oil);
    }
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
/** A plain keeper: tries sites at random and builds whichever leaves the fewest ships in trouble. This one knows uncharted water as well as any. */
function build(s: Session): void {
  const left = (buildings: Session['buildings']): number => forecastNight(s.world, buildings, s.def, s.rules).trouble;
  const r = rng(s.seed + s.nightIndex);
  const lanes = s.def.ships.map((c) => s.world.lanes[c.lane]!);
  for (let n = 0; n < 8 && left(s.buildings) > 0.2; n++) {
    let best: { kind: BuildKind; cell: ReturnType<typeof at>; facing: number; trouble: number } | null = null;
    for (let i = 0, tried = 0; i < 900 && tried < 40; i++) {
      const cell = at(Math.floor(r() * COLS), Math.floor(r() * ROWS));
      if (!lanes.some((l) => l.points.some((p) => Math.hypot(p.x - cell.col * 40, p.y - cell.row * 40) < 280))) continue;
      const facing = r() * TAU;
      if (quoteAt(s, 'lamp', cell).refusal) continue;
      tried++;
      const trouble = left(withOneMore(s, 'lamp', cell, facing));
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
  /** Takes the first gift that is held out, every time. */
  readonly gifts?: boolean;
}
/** Plays to the end. */
function play(run: Run, { pause = (x) => x, side = 0, gifts = false, likes = ['pass', 'sleep', 'guide', 'log', 'casks'] }: Keeping = {}): { run: Run; stages: string[] } {
  const stages: string[] = [];
  const accept = ({ session }: Run): void => { if (gifts && session.boons.length > 0) takeBoon(session, session.boons[0]!); else decline(session); };
  run = pause(run);
  chooseCoast(run, side);
  run = pause(run);
  for (;;) {
    stages.push(`${run.leg}.${run.session.nightIndex}`);
    accept(run);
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
      accept(run);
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

/** Four ways through the year that between them call at every stop, and what the keeper below answers there. */
const ANSWERED: [seed: number, side: number, answers: ChoiceId[]][] = [
  [2, 2, ['back', 'still', 'bell']], [3, 1, ['sloops', 'bell', 'spring']], [5, 0, ['ask', 'dress', 'sleep']], [6, 2, ['lantern', 'learn', 'swap']],
];

describe('a whole run', () => {
  it.each([0, 1, 2])('goes four coasts and twelve nights to a win, its books in order, by the way on side %i', (side) => {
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
    // In quarantine the harbour pays on arrival instead.
    const shut = run.accounts.filter((_, leg) => legOf(run, leg).twist === 'quarantine').length;
    expect(sum.income.stipend).toBe(STIPEND * (11 - 3 * shut) + TWIST.quarantine.advance * shut);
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

  /** What changes most, at every stop there is. */
  const STAKES = ['back', 'dress', 'row', 'sleep', 'sloops', 'spring', 'learn', 'swap', 'lantern', 'still', 'bell', 'ask'] as const;
  it.each(ANSWERED)('is the same run however often it is put down, and can never be drawn afresh: seed %i by side %i', (seed, side, answers) => {
    const through = play(newRun(seed), { likes: STAKES, side, gifts: true }).run;
    expect(through.answers.map((a) => a.choice)).toEqual(answers);
    let calls = 0;
    const broken = play(newRun(seed), { likes: STAKES, side, gifts: true, pause: (run) => {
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
    expect(RUN.cost.field).toBe(12); // what the promise of a field's return is reckoned from
  });
});
