import { describe, expect, it } from 'vitest';
import type { Bank, MapDef, NightDef } from '../types';
import { CAMPAIGN, LONG_WATCH, mapById } from './index';
import { challengeOf } from '../deal';
import { night, sail } from './draw';
import { inFlat, liesAt } from '../flat';
import { drawLeg, nightsOf, RUN_LEGS, runCoast, type RunCoast } from './run';
import { inAny, inPolygon, lineOfSight, signedDistance } from '../geometry';
import { CALDER } from './calder';
import { quote, siteRefusal } from '../build';
import { endlessNight } from '../endless';
import { forecastNight, unchartedLanes } from '../forecast';
import { rng } from '../rng';
import { rulesFor } from '../gifts';
import { newSession, place, reachedByLamp, refundFor, rehearse, setDark, type Session } from '../session';
import { building } from '../testkit';
import { BUOY_RADIUS, CELL, COLS, FOG_RANGE, JETTY_COST, LENS, MIRROR, PILOT, TAU, WORLD_H, WORLD_W } from '../tuning';
import { buildWorld, cellAt, cellCentre, cellIndex, hazardDistance, inBounds, LANE_STEP, worksAt } from '../world';

const ALL = [...CAMPAIGN, LONG_WATCH];
/** With the one that tests of flat water are written on. */
const CHARTS = [...ALL, CALDER];
/** The ways of a coast that sail the same lanes, in whatever order they open. */
const byLanes = ({ ways }: RunCoast): RunCoast['ways'][] => {
  const of = (way: RunCoast['ways'][number]): string => [...way.lanes].sort().join();
  return [...new Set(ways.map(of))].map((set) => ways.filter((way) => of(way) === set));
};
/** Each night as it may come in any water that a leg may lie in, and no two alike. One number picks the weather, so a dozen find all there is. */
const plansOf = (c: RunCoast, leg: number): ReturnType<typeof nightsOf>[] => {
  const waters = leg === RUN_LEGS.length - 1 ? ['rough', 'uncharted'] as const : ['fair', 'rough', 'uncharted'] as const;
  const years = waters.flatMap((water) => Array.from({ length: 12 }, (_, k) => nightsOf(c, leg, water, () => k / 12)));
  return c.nights.map((_, i) => [...new Map(years.map((nights) => [JSON.stringify(nights[i]), nights[i]!])).values()]);
};
/** Every coast of a run on every leg it may stand on, by every way it may be drawn: on the first night's tides here, and on all of them below. */
const RUNS = RUN_LEGS.flatMap((coasts, leg) => coasts.flatMap((c) => byLanes(c).map((ways) => {
  const { lanes, tides } = ways[0]!;
  const plans = plansOf(c, leg);
  const sea = (way: RunCoast['ways'][number], tide: number, i: number, { ships, currentSpeed, weather } = plans[i]![0]!): NightDef => {
    return night(tide, currentSpeed, weather, ...ships.flatMap((count, k) => (count > 0 ? [sail(lanes.indexOf(way.lanes[k]!), 'sloop', count)] : [])));
  };
  const drawn = { ...drawLeg(c, leg, 'rough', rng(1), 'plain'), lanes, nights: c.nights.map((_, i) => sea(ways[0]!, tides[i % tides.length]!, i)) };
  return {
    name: `Run, leg ${leg + 1}: ${c.chart.name} by lanes ${lanes.join(', ')}`,
    map: runCoast(drawn, 0, [], { seed: 1, gifts: [], crew: [], pledge: null }),
    seas: ways.flatMap((way) => way.tides.flatMap((tide) => plans.flatMap((nights, i) => nights.map((plan) => sea(way, tide, i, plan))))),
  };
})));
/** Circles that overlap are one bank. */
const banksOf = (circles: readonly Bank[]): Bank[][] => circles.reduce<Bank[][]>((all, b) => {
  const near = all.filter((bank) => bank.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r));
  return [...all.filter((bank) => !near.includes(bank)), [...near.flat(), b]];
}, []);
/** Rough width of a letter against its size, enough to keep a label on its own ground. */
const LETTER = 0.42;
/** What the interface covers by day in a 1440 x 900 window: left, top, right, bottom. */
const PANELS = [
  [15, 15, 170, 95], [1145, 15, 1585, 75], [15, 855, 445, 985], [735, 865, 1410, 985], [1425, 825, 1585, 985],
] as const;

describe('the set', () => {
  it('has eleven coasts and Watch Island, each findable by id', () => {
    expect(CAMPAIGN).toHaveLength(11);
    expect(new Set(ALL.map((m) => m.id)).size).toBe(12);
    for (const m of ALL) expect(mapById(m.id)).toBe(m);
  });

  it('has flat water on The Oxbow alone, and none on a run, where that coast is never met', () => {
    expect(ALL.filter((m) => rulesFor(m, [], 0).flat !== 'none').map((m) => m.id)).toEqual(['oxbow']);
    for (const { map } of RUNS) expect([rulesFor(map, [], 0).flat, map.run!.from === 'oxbow']).toEqual(['none', false]);
  });

  it('never takes a tool away, and only the last map is endless', () => {
    for (let i = 1; i < ALL.length; i++) {
      for (const u of ALL[i - 1]!.unlocks) expect(ALL[i]!.unlocks).toContain(u);
    }
    expect(ALL.filter((m) => m.endless)).toEqual([LONG_WATCH]);
    expect(CAMPAIGN.map((m) => m.nights.length)).toEqual([3, 3, 4, 5, 5, 5, 5, 6, 6, 5, 5]);
  });
});

describe.each([...CHARTS.map((map) => ({ name: map.name, map, seas: map.nights })), ...RUNS])('$name', ({ map, seas }) => {
  const w = buildWorld(map);
  const land = w.ground.flatMap((g, k) => (g === 'land' ? [{ col: k % 40, row: Math.floor(k / 40) }] : []));

  it('has its harbour on land, with every lane ending in the water beside it', () => {
    expect(w.ground[cellIndex(map.harbour)]).toBe('land');
    for (const lane of w.lanes) {
      const end = lane.points[lane.points.length - 1]!;
      expect(Math.hypot(end.x - w.harbour.x, end.y - w.harbour.y)).toBeLessThan(90);
      expect(hazardDistance(w, end.x, end.y)).toBeGreaterThan(6);
    }
  });

  it('starts lanes at the chart edge and keeps them clear of rock', () => {
    for (const lane of w.lanes) {
      const start = lane.points[0]!;
      expect(Math.min(start.x, start.y, WORLD_W - start.x, WORLD_H - start.y)).toBeLessThanOrEqual(1);
      const open = lane.points.slice(0, -Math.ceil(PILOT / LANE_STEP));
      expect(Math.min(...open.map((p) => hazardDistance(w, p.x, p.y)))).toBeGreaterThanOrEqual(14);
    }
  });

  it('prices every low site by track or by jetty', () => {
    // Routes cost the most to work out, so sample the land rather than sweep it.
    for (const cell of land.filter((_, i) => i % 9 === 0 || map.preset?.length)) {
      if (cellIndex(cell) === cellIndex(map.harbour)) continue;
      const q = quote(w, [], Infinity, 'mirror', cell);
      expect(q.refusal).toBeNull();
      if (q.jetty) expect(q.cost).toBeGreaterThanOrEqual(JETTY_COST);
      else expect(q.path.length).toBeGreaterThan(1);
    }
  });

  it('takes a lighthouse on low land unless its lantern would be hidden, off the chart or over the harbour', () => {
    let legal = 0;
    for (const { col, row } of land) {
      if (cellIndex({ col, row }) === cellIndex(map.harbour)) continue;
      const above = { col, row: row - 1 };
      const why = row === 0 ? 'top' : cellIndex(above) === cellIndex(map.harbour) ? 'harbour'
        : w.ground[cellIndex(above)] === 'ridge' ? 'shadow' : null;
      expect(siteRefusal(w, [], 'lamp', { col, row })).toBe(why);
      if (!why) legal++;
    }
    expect(legal).toBeGreaterThan(200);
    // Nor can any legal lantern be walled in on every side.
    for (const { x, y } of land.filter((c) => !siteRefusal(w, [], 'lamp', c)).map((c) => worksAt('lamp', c))) {
      expect(inAny(x, y, w.ridges)).toBe(false);
    }
  });

  it('keeps ridges and meadows inside the land', () => {
    for (const ridge of w.ridges) {
      const home = w.land.find((p) => inPolygon(ridge[0]!.x, ridge[0]!.y, p))!;
      expect(home).toBeDefined();
      for (const p of ridge) expect(signedDistance(p.x, p.y, home)).toBeLessThan(0);
    }
    for (const m of map.meadows) for (const p of m) expect(inAny(p.x, p.y, w.land)).toBe(true);
    if (map.unlocks.includes('field')) expect(w.meadowCells.size).toBeGreaterThanOrEqual(8);
  });

  it('has meadow near enough to plant in the first two days', () => {
    if (map.endless || !map.unlocks.includes('field')) return;
    const costs = [...w.meadowCells].map((k) => quote(w, [], Infinity, 'field', { col: k % COLS, row: Math.floor(k / COLS) }))
      .filter((q) => !q.refusal).map((q) => q.cost);
    expect(Math.min(...costs)).toBeLessThanOrEqual(11);
  });

  it('keeps reefs off the land', () => {
    for (const r of map.reefs) expect(inAny(r.x, r.y, w.land)).toBe(false);
  });

  it('has sandbanks out at sea wherever there are bells to moor, with room for one on each', () => {
    const banks = banksOf(map.banks ?? []);
    if (map.unlocks.includes('buoy')) expect(banks.length).toBeGreaterThan(0);
    for (const bank of banks) {
      const on = [...w.shallows].map((k) => cellCentre({ col: k % COLS, row: Math.floor(k / COLS) })).filter((c) => bank.some((b) => Math.hypot(c.x - b.x, c.y - b.y) <= b.r));
      expect(on.length, `room on the bank at ${bank[0]!.x}, ${bank[0]!.y}`).toBeGreaterThan(0);
      for (const b of bank) {
        const ashore = b.r - Math.min(...w.land.map((p) => signedDistance(b.x, b.y, p)));
        expect(ashore, `how far the bank at ${b.x}, ${b.y} runs up the land`).toBeLessThan(CELL / 2);
      }
    }
  });

  it('has legal presets', () => {
    for (const p of map.preset ?? []) {
      expect(inBounds(p.cell)).toBe(true);
      expect(quote(w, [], Infinity, p.kind, p.cell).refusal).toBeNull();
    }
    if (map.opensAtNight) expect(map.preset?.length).toBeGreaterThan(0);
  });

  it('points at ground a lighthouse can take when it says to build one', () => {
    for (const h of map.hints) if (/Build a lighthouse/.test(h.text)) {
      const cell = cellAt(h.at!.x, h.at!.y);
      expect(siteRefusal(w, [], 'lamp', cell)).toBeNull();
      // And it does some good there, however it is aimed.
      const def = map.nights[h.night]!;
      const kept = newSession(map).buildings;
      const alone = forecastNight(w, kept, def).trouble;
      for (const facing of [0, 2, 4]) expect(forecastNight(w, [...kept, building('lamp', cell, facing)], def).trouble).toBeLessThan(alone / 2);
    }
  });

  it('points at water where a bell can lie, and be heard from a channel in use, when it says that one needs the shallows', () => {
    for (const h of map.hints) if (/bell.*shallow/i.test(h.text)) {
      const cell = cellAt(h.at!.x, h.at!.y);
      expect(siteRefusal(w, [], 'buoy', cell)).toBeNull();
      const c = cellCentre(cell);
      const near = map.nights[h.night]!.ships.flatMap((s) => w.lanes[s.lane]!.points).map((p) => Math.hypot(p.x - c.x, p.y - c.y));
      expect(Math.min(...near)).toBeLessThan(BUOY_RADIUS);
    }
  });

  it('sends ships only down open lanes, more of them as the nights go by', () => {
    const count = (i: number): number => map.nights[i]!.ships.reduce((n, c) => n + c.count, 0);
    map.nights.forEach((n, i) => {
      for (const c of n.ships) expect(w.lanes[c.lane]!.opens).toBeLessThanOrEqual(i);
      if (i > 0) expect(count(i)).toBeGreaterThan(count(i - 1));
    });
    map.lanes.forEach((_, li) => {
      if (!map.endless) expect(map.nights.some((n) => n.ships.some((c) => c.lane === li))).toBe(true);
    });
  });

  it('puts hints on real nights and inside the chart', () => {
    for (const h of map.hints) {
      if (!map.endless) expect(h.night).toBeLessThan(map.nights.length);
      expect(h.text.length).toBeLessThanOrEqual(90);
      expect(h.text).not.toMatch(/[\u2013\u2014!]/);
      if (h.when !== 'aground') expect(map.opensAtNight && h.night === 0 && h.when !== 'night').toBeFalsy();
      if (h.at) expect(h.at.x > 0 && h.at.y > 0 && h.at.x < WORLD_W && h.at.y < WORLD_H).toBe(true);
    }
    // A second note for the same moment waits until the first is dismissed; a third would never be read. One that asks for something to be built makes way by itself.
    const moments = map.hints.filter((h) => !h.until).map((h) => `${h.night} ${h.when}`);
    for (const m of moments) expect(moments.filter((x) => x === m).length).toBeLessThanOrEqual(2);
  });

  it('sets labels on their own ground', () => {
    for (const l of map.labels) {
      const half = (l.text.length * (l.size ?? 22) * LETTER) / 2;
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        const x = l.x + Math.cos(l.angle ?? 0) * half * t;
        const y = l.y + Math.sin(l.angle ?? 0) * half * t;
        expect(`${l.text}: ${inAny(x, y, w.land) ? 'land' : 'water'}`).toBe(`${l.text}: ${l.kind}`);
      }
    }
  });

  it('keeps names and the points of notes out from under the panels', () => {
    const under = (x: number, y: number, hw = 0, hh = 0): boolean =>
      PANELS.some(([x0, y0, x1, y1]) => x + hw > x0 && x - hw < x1 && y + hh > y0 && y - hh < y1);
    for (const l of map.labels) {
      const size = l.size ?? 22;
      // Land names are drawn in spaced capitals.
      const half = l.text.length * size * (l.kind === 'land' ? 0.36 : 0.25);
      if (!l.angle) expect(`${l.text} ${under(l.x, l.y, half, size / 2)}`).toBe(`${l.text} false`);
    }
    for (const h of map.hints) if (h.at) expect(`${h.text} ${under(h.at.x, h.at.y)}`).toBe(`${h.text} false`);
  });

  it('grounds ships only where they can be seen, however little is built', () => {
    const nights = map.endless ? Array.from({ length: 16 }, (_, i) => map.nights[i] ?? endlessNight(map, 7, i)) : seas;
    const r = rng(11);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
    const feet = land.filter((c) => !siteRefusal(w, [], 'lamp', c));
    const buoyed = w.ground.flatMap((g, k) => {
      const cell = { col: k % 40, row: Math.floor(k / 40) };
      const c = cellCentre(cell);
      return g === 'water' && w.lanes.some((l) => l.points.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 60)) ? [cell] : [];
    });
    for (const def of nights) {
      for (let n = 0; n < 16; n++) {
        const built = Array.from({ length: n % 4 }, () => (map.unlocks.includes('buoy') && r() < 0.5
          ? building('buoy', pick(buoyed))
          : building('lamp', pick(feet), r() * TAU, map.unlocks.includes('long') && r() < 0.5 ? 'long' : 'standard')));
        for (const lane of forecastNight(w, built, def, undefined, 6).lanes) {
          for (const m of lane.marks) expect(Math.min(m.x, m.y, WORLD_W - m.x, WORLD_H - m.y)).toBeGreaterThan(20);
        }
      }
    }
  });
});

it('teaches bells on the first coast that has them, where one bell does the most good', () => {
  const first = CAMPAIGN.find((m) => m.unlocks.includes('buoy'))!;
  // The first note of each moment, for a second waits until that one is put away.
  const said = (night: number, when: string) => first.hints.find((h) => h.night === night && h.when === when)!;
  expect(said(0, 'day').text).toMatch(/begin with a light.* bell/);
  expect(said(0, 'placed').text).toMatch(/only .*shallow/);
  const { text, at } = said(1, 'today');
  expect(text).toMatch(/bell .*course/);
  // Beside the lighthouse that does most on the first night, which the fog leaves blind.
  const light = { col: 16, row: 11 };
  expect(rehearse(newSession(first), 'lamp', light, 0).trouble).toBeLessThan(1);
  const s = newSession({ ...first, nights: first.nights.slice(1), startOil: 99 });
  place(s, 'lamp', light, 0);
  const alone = s.forecast.trouble;
  expect(alone).toBeGreaterThan(3);
  expect(rehearse(s, 'buoy', cellAt(at!.x, at!.y), 0).trouble).toBeLessThan(1);
});

it('says of the shallows that they do no harm, once a newcomer has built', () => {
  const said = CAMPAIGN[0]!.hints.find((h) => h.night === 1 && h.when === 'today')!;
  expect(said.text).toMatch(/shallow.* no harm/);
  expect(buildWorld(CAMPAIGN[0]!).shallows.has(cellIndex(cellAt(said.at!.x, said.at!.y)))).toBe(true);
});

describe('The Long Gallery', () => {
  const map = mapById('long-gallery')!;
  const w = buildWorld(map);
  const ledges = { first: { col: 25, row: 14 }, second: { col: 18, row: 7 } };
  const built = (s: Session): Session => {
    place(s, 'lamp', { col: 32, row: 15 }, 4.05);
    place(s, 'mirror', ledges.first, -2.64);
    place(s, 'mirror', ledges.second, 2.05);
    return s;
  };

  it('lets one lamp light all three reaches on the first night, for the oil there is, because mirrors light mirrors there', () => {
    const s = built(newSession(map));
    expect(s.buildings).toHaveLength(3);
    expect(s.oil).toBeGreaterThan(5);
    expect(s.forecast.trouble).toBeLessThan(0.5);
    expect(built(newSession({ ...map, rules: { ...map.rules, chain: false } })).forecast.trouble).toBeGreaterThan(0.8);
  });

  it('has ledges at both bends with room for a mirror and none for a tower, and each in sight of the other', () => {
    for (const cell of Object.values(ledges)) {
      expect(siteRefusal(w, [], 'mirror', cell)).toBeNull();
      expect(siteRefusal(w, [], 'lamp', cell)).toBe('shadow');
      // The notes of the first day point at them.
      expect(map.hints.some((h) => h.night === 0 && h.at && cellIndex(cellAt(h.at.x, h.at.y)) === cellIndex(cell))).toBe(true);
    }
    const [a, b] = [cellCentre(ledges.first), cellCentre(ledges.second)];
    const apart = Math.hypot(a.x - b.x, a.y - b.y);
    expect(lineOfSight(a.x, a.y, b.x, b.y, w.occluders)).toBe(true);
    expect(apart).toBeLessThan(MIRROR.range);
    // What is said on the last day, when there is fog.
    expect(apart).toBeGreaterThan(MIRROR.range * FOG_RANGE);
  });

  it('leads a newcomer from the lamp to the mirrors, one note making way for the next', () => {
    const notes = map.hints.filter((h) => h.night === 0 && h.when !== 'night');
    expect(notes.map((h) => h.until)).toEqual(['lamp', 'mirror', undefined]);
    // The first points at a square from which one lamp and two mirrors do for the night.
    const { x, y } = notes[0]!.at!;
    expect(cellAt(x, y)).toEqual({ col: 32, row: 15 });
  });

  it('says true in the fog: a lamp on the shore the note points at still strikes the second ledge, and the first ledge does not', () => {
    const { at } = map.hints.find((h) => h.night === 4)!;
    const foot = cellAt(at!.x, at!.y);
    expect(siteRefusal(w, [], 'lamp', foot)).toBeNull();
    const [lamp, ledge] = [worksAt('lamp', foot), cellCentre(ledges.second)];
    expect(Math.hypot(lamp.x - ledge.x, lamp.y - ledge.y)).toBeLessThan(LENS.standard.range * FOG_RANGE);
    expect(lineOfSight(lamp.x, lamp.y, ledge.x, ledge.y, w.occluders)).toBe(true);
  });

  it('has nowhere for a tower that would light the second reach by itself', () => {
    const reach = w.lanes[0]!.points.filter((p) => p.x > 780 && p.x < 950 && p.y > 440 && p.y < 650);
    expect(reach.length).toBeGreaterThan(20);
    const seen = w.ground.flatMap((_, k) => {
      const cell = { col: k % COLS, row: Math.floor(k / COLS) };
      if (siteRefusal(w, [], 'lamp', cell)) return [];
      const { x, y } = worksAt('lamp', cell);
      const lit = reach.filter((p) => Math.hypot(p.x - x, p.y - y) < LENS.standard.range && lineOfSight(x, y, p.x, p.y, w.occluders));
      return lit.length > (reach.length * 2) / 3 ? [`${cell.col},${cell.row}`] : [];
    });
    expect(seen).toEqual([]);
  });

  it('is deep right up to the cliffs, so that bells lie on the sand or nowhere', () => {
    const on = [...w.shallows].map((k) => cellCentre({ col: k % COLS, row: Math.floor(k / COLS) }));
    expect(on.length).toBeGreaterThan(0);
    for (const c of on) expect(map.banks!.some((b) => Math.hypot(c.x - b.x, c.y - b.y) <= b.r)).toBe(true);
  });
});

describe('The Oxbow', () => {
  const map = mapById('oxbow')!;
  /** The same coast with the rule off. */
  const plain: MapDef = { ...map, rules: { ...map.rules, flat: 'none' } };
  const w = buildWorld(map);
  const [hill, pool, far] = newSession(map).buildings;
  const old = [hill!, pool!, far!];
  const lies = (dark: readonly number[]) => liesAt(w, old.map((b) => ({ ...b, dark: dark.includes(b.id) })), 'company')!;
  const crossed = (dark: readonly number[]): string[] => {
    const flat = lies(dark);
    return w.lanes.filter((l) => l.points.some((p) => inFlat(flat, p))).map((l) => l.name);
  };
  const covers = (dark: readonly number[], rocks: readonly number[]): boolean => {
    const flat = lies(dark);
    return rocks.every((i) => inFlat(flat, map.reefs[i]!));
  };
  /** What is left in trouble on a night, on charted water or not, with these plain lamps besides the old ones and every lamp that burns aimed as well as may be. */
  const left = (chart: MapDef, night: number, lamps: readonly (readonly [number, number])[], dark: readonly number[] = []): number => {
    const s = newSession({ ...chart, startOil: 900, rules: { ...chart.rules, uncharted: 'none' } });
    s.nightIndex = night;
    s.def = chart.nights[night]!;
    for (const [col, row] of lamps) expect(place(s, 'lamp', { col, row }, 0)).not.toBeNull();
    s.buildings.forEach((b, i) => { b.nights = chart.preset![i] ? (chart.preset![i].nights ?? 0) + night : 0; });
    for (const id of dark) setDark(s, id, true);
    const trouble = (): number => forecastNight(s.world, s.buildings, s.def, s.rules, 4).trouble;
    let best = trouble();
    for (let pass = 0; pass < 2; pass++) for (const b of s.buildings) for (let k = 0; k < 12 && !b.dark && best > 0.05; k++) {
      const was = b.facing;
      b.facing = (k * TAU) / 12;
      const now = trouble();
      if (now < best - 1e-6) best = now;
      else b.facing = was;
    }
    return best;
  };

  it('opens with flat water in the pool, where the first notes point and no ship sails yet', () => {
    expect(crossed([])).toEqual(['The Back Water']);
    expect(map.nights.map((n) => n.ships.some((c) => map.lanes[c.lane]!.name === 'The Back Water'))).toEqual([false, true, true, true, true]);
    const told = map.hints.filter((h) => h.night === 0 && h.at && /flat/.test(h.text));
    expect(told).toHaveLength(2);
    for (const h of told) expect(inFlat(lies([]), h.at!)).toBe(true);
  });

  it('sends it over the Milkmaids when the lamp above the pool is left dark, and over the first Goads when the one on the far side is too', () => {
    expect(crossed([pool!.id])).toEqual(['The Halter']);
    expect(covers([pool!.id], [5, 6, 7])).toBe(true);
    expect(crossed([pool!.id, far!.id])).toEqual(['The Halter']);
    expect(covers([pool!.id, far!.id], [8, 9])).toBe(true);
    // Those two have burned longer than the lamp on the hill, so putting that out alone moves nothing.
    expect(lies([hill!.id])).toEqual(lies([]));
  });

  it('gives a reason to move it on the second night, for nothing: over the Milkmaids it does more good than none at all', () => {
    const there = left(map, 1, [[22, 10]], [pool!.id]);
    expect(there).toBeLessThan(left(map, 1, [[22, 10]]) - 1);
    expect(there).toBeLessThan(left(plain, 1, [[22, 10]]) - 1);
  }, 60_000);

  it('has another best place for it on the fourth night, and which one goes by what was built', () => {
    const both = [pool!.id, far!.id];
    const south = [[20, 10], [12, 16], [30, 20]] as const;
    expect(left(map, 3, south, both)).toBeLessThan(left(map, 3, south) - 1);
    const north = [[18, 10], [12, 10], [29, 14]] as const;
    expect(left(map, 3, north, [pool!.id])).toBeLessThan(left(map, 3, north, both));
  }, 60_000);

  it('cannot be settled by two lamps in its first days, with the rule or without', () => {
    for (const m of [map, plain]) for (const pair of [[[14, 10], [29, 19]], [[18, 10], [31, 19]], [[20, 10], [11, 15]], [[23, 9], [16, 10]]] as const) {
      for (const night of [2, 3]) expect(left(m, night, pair), `${pair.join(' and ')} on night ${night + 1}`).toBeGreaterThan(1.8);
    }
  }, 120_000);

  it('still presses in the gale whoever has three good lamps, and far more where flat water was left before the Goads', () => {
    const three = [[21, 9], [11, 15], [29, 20]] as const;
    const best = left(map, 4, three, [pool!.id]);
    expect(best).toBeGreaterThan(2.5);
    expect(left(map, 4, three, [pool!.id, far!.id])).toBeGreaterThan(best + 1);
  }, 60_000);

  it('has nowhere on the hill for one plain lamp to see most of the water on both sides of it', () => {
    const { points } = w.lanes[0]!;
    const north = points.filter((p) => p.x > 560 && p.x < 860 && p.y < 400);
    const south = points.filter((p) => p.x > 520 && p.x < 800 && p.y > 600);
    const both = w.ground.flatMap((_, k) => {
      const cell = { col: k % COLS, row: Math.floor(k / COLS) };
      if (cell.col > 21 || siteRefusal(w, [], 'lamp', cell)) return [];
      const { x, y } = worksAt('lamp', cell);
      const seen = (reach: typeof north): boolean => reach.filter((p) => Math.hypot(p.x - x, p.y - y) < LENS.standard.range && lineOfSight(x, y, p.x, p.y, w.occluders)).length > (reach.length * 2) / 3;
      return seen(north) && seen(south) ? [`${cell.col},${cell.row}`] : [];
    });
    expect(both).toEqual([]);
  });
});

describe('a field of the campaign', () => {
  it.each(CAMPAIGN.filter((m) => m.unlocks.includes('field')).flatMap((m) => [m, challengeOf(m, 1)]))('$id: can be taken back the same day, and brings nothing the next', (map) => {
    const s = newSession(map);
    s.oil = 500;
    const at = [...s.world.meadowCells].map((k) => ({ col: k % COLS, row: Math.floor(k / COLS) }));
    expect(at.some((cell) => place(s, 'field', cell))).toBe(true);
    const field = s.buildings.find((b) => b.kind === 'field')!;
    expect(refundFor(s, field)).toBe(field.paid);
    const next = newSession(map, s.seed, { ...s.dayStart, nightIndex: 1, buildings: s.buildings });
    expect(refundFor(next, next.buildings.find((b) => b.kind === 'field')!)).toBe(0);
  });

  it('is sold on Watch Island as it always was', () => {
    expect(rulesFor(LONG_WATCH, [], 0).field.sells).toBe(true);
  });
});

describe('uncharted water', () => {
  it('is each channel of the campaign on the first night that ships sail it, but for a coast\'s first night', () => {
    const nights = CAMPAIGN.map((map) => [map.id, map.nights.flatMap((def, i) => {
      const lanes = unchartedLanes(map, i, def, rulesFor(map, [], i));
      return lanes.length > 0 ? [`${i + 1}: ${lanes.map((l) => map.lanes[l]!.name).join()}`] : [];
    })]);
    expect(Object.fromEntries(nights)).toEqual({
      'first-light': [], 'two-clocks': ['3: Orrin Sound'], 'blind-side': [],
      'yellow-fields': ['3: Herring Road', '5: Sleeper Road'], 'stepping-stones': ['3: Back Sound', '5: The Stride'],
      haar: ['3: The Haaf', '5: Selkie Gut'], 'old-station': ['5: The Old Deep'],
      'shifting-bar': ['3: Eller Gat', '5: The Swin'], equinox: ['2: South About'], 'long-gallery': ['4: The Back Stair'], oxbow: ['2: The Back Water'],
    });
  });

  it('is announced the morning before, in the first thing the coast says', () => {
    for (const map of CAMPAIGN) map.nights.forEach((def, i) => {
      for (const lane of unchartedLanes(map, i, def, rulesFor(map, [], i))) {
        expect(map.hints.find((h) => h.night === i - 1 && h.when === 'day')!.text).toContain(`${map.lanes[lane]!.name} opens tomorrow`);
      }
    });
  });

  it('is nowhere on Watch Island, nor on a run in any other water', () => {
    for (const map of [LONG_WATCH, ...RUNS.map((r) => r.map)]) for (let i = 0; i < 12; i++) {
      const def = map.nights[i] ?? (map.endless ? endlessNight(map, 7, i) : null);
      const rules = rulesFor(map, [], i);
      expect(rules.uncharted).toBe('none');
      if (def) expect(unchartedLanes(map, i, def, rules)).toEqual([]);
    }
  });
});

it('opens the long watch one lane at a time, whichever way the tide runs', () => {
  expect(LONG_WATCH.lanes.map((l) => l.opens ?? 0)).toEqual([0, 1, 7, 11]);
  const w = buildWorld(LONG_WATCH);
  for (let i = 3; i < 20; i++) {
    const n = endlessNight(LONG_WATCH, 7, i);
    for (const c of n.ships) expect(w.lanes[c.lane]!.opens).toBeLessThanOrEqual(i);
  }
  expect(cellCentre(LONG_WATCH.harbour)).toEqual(w.harbour);
});

it('never lets one lucky buoy empty the first nights of the long watch', () => {
  const w = buildWorld(LONG_WATCH);
  for (let k = 0; k < w.ground.length; k++) {
    const buoy = building('buoy', { col: k % 40, row: Math.floor(k / 40) });
    if (w.ground[k] !== 'water' || !w.lanes.slice(0, 2).some((l) => l.points.some((p) => Math.hypot(p.x - buoy.x, p.y - buoy.y) < 100))) continue;
    const left = LONG_WATCH.nights.map((def) => forecastNight(w, [buoy], def, undefined, 4).trouble);
    expect(Math.max(...left)).toBeGreaterThanOrEqual(1);
  }
});

it('opens the first coast with a lamp that can answer the hand', () => {
  const map = CAMPAIGN[0]!;
  const s = newSession(map);
  const [lamp] = s.buildings;
  expect(s.buildings).toHaveLength(1);
  expect(s.world.ground[cellIndex(lamp!.cell)]).toBe('land');
  expect({ x: lamp!.x, y: lamp!.y }).toEqual(worksAt('lamp', lamp!.cell));
  const [marks] = s.forecast.lanes.map((l) => l.marks);
  expect(marks!.length).toBeGreaterThan(0);
  for (const m of marks!) expect(reachedByLamp(s, m.x, m.y)).toBe(true);
  // The first note stands where the lamp's reach begins.
  const at = map.hints.find((h) => h.night === 0 && h.when === 'night')!.at!;
  expect(reachedByLamp(s, at.x, at.y)).toBe(true);
});
