import { describe, expect, it } from 'vitest';
import type { Building, ShipKind } from './types';
import { PERIOD } from './tuning';
import { forecastNight, isSettled, unchartedLanes } from './forecast';
import { CAMPAIGN } from './maps';
import { beginDay, lightLamps, newSession, place, rehearse, resumeSession, retryNight, saveSession, type Session } from './session';
import { buildWorld } from './world';
import { at, building, calm, coast, json, nightWith, reefAt, run, until } from './testkit';

const TIGHT = 14;
const tight = buildWorld(coast({ reefs: reefAt(TIGHT) }));
const wide = buildWorld(coast({ reefs: reefAt(60) }));
const lamp = (col: number, facing: number, lens: Building['lens'] = 'standard') => building('lamp', at(col, 7), facing, lens);
const trouble = (w: typeof tight, b: Building[], def = calm()) => forecastNight(w, b, def).trouble;

describe('the coast is a clock', () => {
  it('one lamp cannot hold a tight reef, whatever its phase, but is enough for a wide one', () => {
    for (let k = 0; k < 8; k++) {
      const one = [lamp(15, (k * Math.PI) / 4)];
      expect(trouble(tight, one)).toBeGreaterThan(0.2);
      expect(trouble(wide, one)).toBe(0);
    }
  });

  it('two lamps out of step hold it; two in step do nothing for each other', () => {
    for (let k = 0; k < 8; k++) {
      const f = (k * Math.PI) / 4;
      expect(trouble(tight, [lamp(15, f), lamp(17, f + Math.PI)])).toBe(0);
      expect(trouble(tight, [lamp(15, f), lamp(17, f)])).toBeGreaterThan(0.2);
    }
  });

  it('a twin lens fixes the rhythm alone', () => {
    expect(trouble(tight, [lamp(16, 1, 'twin')])).toBe(0);
  });
});

describe('forecast', () => {
  it('paints open water safe, dashed where the course is lost', () => {
    const f = forecastNight(buildWorld(coast()), [], calm());
    const { buckets, marks } = f.lanes[0]!;
    expect([f.trouble, marks.length, f.ships]).toEqual([0, 0, 4]);
    expect(buckets[2]!.known).toBe(1);
    expect(buckets[30]!.known).toBe(0);
    expect(buckets.every((b) => b.ground === 0)).toBe(true);
  });

  it('has a derelict off the rocks lose her course again sooner than another', () => {
    // As slow as each other, both strike the first; only one still knows her way past the second.
    const w = buildWorld(coast({ reefs: [{ x: 330, y: 570, r: 30 }, { x: 470, y: 565, r: 14 }] }));
    const strikes = (kind: ShipKind): number => forecastNight(w, [], calm({ ships: [{ lane: 0, kind, count: 1 }], currentSpeed: 14 })).lanes[0]!.marks.length;
    expect([strikes('freighter'), strikes('derelict')]).toEqual([1, 2]);
  });

  it('agrees with real nights', () => {
    const cases: [typeof tight, Building[]][] = [
      [tight, []],
      [tight, [lamp(15, 0)]],
      [tight, [lamp(15, 0), lamp(17, 1)]],
      [tight, [lamp(15, 2), lamp(17, 2 + Math.PI)]],
      [wide, [lamp(17, 3)]],
      [tight, [lamp(15, 1), building('mirror', at(19, 6), Math.PI / 2)]],
    ];
    const N = 32;
    // Feet on the shore, lanterns above it: what the forecast promises is what the night brings.
    expect(cases[1]![1][0]).toMatchObject({ cell: at(15, 7), x: 620, y: 260 });
    for (const [w, set] of cases) for (const kind of ['sloop', 'packet', 'freighter', 'derelict'] as const) {
      const def = calm({ ships: [{ lane: 0, kind, count: 1 }] });
      // One ship for each 32nd of a turn, nobody lending a hand.
      const arrivals = Array.from({ length: N }, (_, i) => ({ t: i * (PERIOD + PERIOD / N), lane: 0, kind }));
      const n = nightWith(set, def, arrivals);
      const struck = new Set<number>();
      run(w, n, set, Infinity, () => {
        for (const s of n.ships) if (s.scraped) struck.add(s.id);
        n.events = [];
      });
      expect(Math.abs(struck.size / N - forecastNight(w, set, def).trouble)).toBeLessThanOrEqual(1 / 16);
    }
  });

  it('knows the weather, the tide and the lamps left without oil', () => {
    const snare = buildWorld(coast({ reefs: [{ x: 500, y: 585, r: 40 }] }));
    const far = [building('lamp', at(10, 4), 1), building('lamp', at(12, 4), 1 + Math.PI)];
    expect(trouble(snare, far)).toBe(0);
    expect(trouble(snare, far, calm({ weather: 'fog' }))).toBe(4);
    expect(trouble(snare, far.map((b) => ({ ...b, fuelled: false })))).toBe(4);
    expect(trouble(snare, [], calm({ currentDir: -Math.PI / 2, currentSpeed: 4 }))).toBe(0);
    expect(trouble(snare, [building('buoy', at(9, 13))], calm({ weather: 'fog' }))).toBe(0);
  });

  it('leaves its inputs alone and repeats itself exactly', () => {
    const set = [lamp(15, 1), building('mirror', at(19, 6), 1), building('buoy', at(12, 13))];
    const before = JSON.stringify(set);
    expect(forecastNight(tight, set, calm())).toEqual(forecastNight(tight, set, calm()));
    expect(JSON.stringify(set)).toBe(before);
  });
});

describe('uncharted water', () => {
  /** Two Clocks on the morning that Orrin Sound opens. */
  const opening = (): Session => {
    const s = newSession({ ...CAMPAIGN[1]!, lives: 99, startOil: 400 });
    for (let night = 0; night < 2; night++) {
      expect(s.forecast).toMatchObject({ uncharted: [], unknown: 0 });
      lightLamps(s);
      until(s, 'dawn');
      beginDay(s);
    }
    return s;
  };
  /** The same night with no ship but those on charted water. */
  const known = (s: Session, more: Building[] = []) =>
    ({ ...forecastNight(s.world, [...s.buildings, ...more], { ...s.def, ships: s.def.ships.filter((c) => c.lane === 0) }, s.rules), uncharted: [1], unknown: 4 });

  it('is left out of all the chart says, of what stands, of what is on trial, and after a rest', () => {
    const s = opening();
    expect(s.forecast).toEqual(known(s));
    expect(s.forecast.ships).toBe(4);
    // North of Orrin, over the new channel and nothing else.
    const trial = rehearse(s, 'lamp', at(20, 7), 1);
    expect(trial).toEqual(known(s, [building('lamp', at(20, 7), 1)]));
    expect(trial.lanes.map((l) => l.lane)).toEqual([0]);
    place(s, 'lamp', at(20, 7), 1);
    expect(s.forecast).toEqual(trial);
    expect(resumeSession(s.map, json(saveSession(s))).forecast).toEqual(trial);
    expect(retryNight(s).forecast.uncharted).toEqual([1]);
    // Whoever asks for the truth still gets it.
    expect(forecastNight(s.world, [], s.def, s.rules).lanes.map((l) => l.lane)).toEqual([0, 1]);
  });

  it('is what the rules say it is: lanes that open later, every lane not sailed yet, or all of them every night', () => {
    /** So many ships down each lane, night by night. A convoy of none is nobody sailing. */
    const nights = [[2, 0, 1], [2, 3, 0], [1, 1, 1], [0, 1, 0, 4]].map((ships) => calm({ ships: ships.map((count, lane) => ({ lane, kind: 'sloop' as const, count })) }));
    const lanes = (uncharted: 'none' | 'new' | 'unsailed' | 'all'): number[][] => nights.map((def, i) => unchartedLanes({ nights }, i, def, { uncharted }));
    expect(lanes('none')).toEqual([[], [], [], []]);
    expect(lanes('new')).toEqual([[], [1], [], [3]]);
    expect(lanes('unsailed')).toEqual([[0, 2], [1], [], [3]]);
    expect(lanes('all')).toEqual([[0, 2], [0, 1], [0, 1, 2], [1, 3]]);
  });

  it('never lets the coast be called settled', () => {
    const safe = forecastNight(tight, [], calm({ currentSpeed: 0 }));
    expect(isSettled(safe)).toBe(true);
    expect(isSettled({ ...safe, uncharted: [1], unknown: 1 })).toBe(false);
  });
});
