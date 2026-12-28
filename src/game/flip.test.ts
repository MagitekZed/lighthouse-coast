import { FLIPS, flipBearing, flipCell, flipName, flipPoint } from './flip';
import { forecastNight } from './forecast';
import { CAMPAIGN, LONG_WATCH } from './maps';
import { night, sail as convoy } from './maps/draw';
import { drawLeg, drawWays, planOf, RUN_LEGS, runCoast, type RunCoast } from './maps/run';
import { rng } from './rng';
import { quote, siteRefusal } from './build';
import { newRun, resumeRun, saveRun } from './run';
import { newSession } from './session';
import { building, json } from './testkit';
import { COLS, PILOT, ROWS } from './tuning';
import type { Flip, MapDef } from './types';
import { buildWorld, cellIndex, hazardDistance, LANE_STEP, worksAt, type World } from './world';

const NO_TERMS = { seed: 1, gifts: [], crew: [], pledge: null } as const;
const TURNED = FLIPS.filter((f) => f !== 'plain');
/** One leg of each coast is enough: how it lies does not hang on what sails there. */
const COASTS = [...new Map(RUN_LEGS.flatMap((cs, leg) => cs.map((c) => [c.chart.id, { name: c.chart.name, c, leg }] as const))).values()];
const chart = (c: RunCoast, leg: number, flip: Flip): MapDef => runCoast(drawLeg(c, leg, 'rough', rng(5), flip), 500, [], NO_TERMS);
const all = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
/** Every cell of the chart with the one it changes places with. */
const cells = (flip: Flip) => all(COLS * ROWS).map((k) => {
  const cell = { col: k % COLS, row: Math.floor(k / COLS) };
  return { k, cell, other: flipCell(flip, cell) };
});

describe('turning a chart over', () => {
  it.each(FLIPS)('undoes itself: %s', (flip) => {
    expect(flipPoint(flip, flipPoint(flip, { x: 230, y: 771 }))).toEqual({ x: 230, y: 771 });
    expect(flipCell(flip, flipCell(flip, { col: 3, row: 22 }))).toEqual({ col: 3, row: 22 });
    for (const a of [0, 1, 2.5, -2]) {
      const twice = flipBearing(flip, flipBearing(flip, a));
      expect(Math.cos(twice - a)).toBeCloseTo(1, 9);
      // A bearing goes where the point it leads to goes.
      const [from, to] = [{ x: 800, y: 500 }, { x: 800 + Math.cos(a), y: 500 + Math.sin(a) }].map((p) => flipPoint(flip, p)) as [{ x: number; y: number }, { x: number; y: number }];
      expect(Math.cos(flipBearing(flip, a) - Math.atan2(to.y - from.y, to.x - from.x))).toBeCloseTo(1, 9);
    }
  });

  it('calls everything by the side it now lies on', () => {
    expect(TURNED.map((f) => flipName(f, 'North About'))).toEqual(['North About', 'South About', 'South About']);
    expect(TURNED.map((f) => flipName(f, 'Easterly'))).toEqual(['Westerly', 'Easterly', 'Westerly']);
    expect(TURNED.map((f) => flipName(f, 'Eastern Reach'))).toEqual(['Western Reach', 'Eastern Reach', 'Western Reach']);
    expect(flipName('round', 'a gale from the south-west')).toBe('a gale from the north-east');
    // Only a word that begins with one names a side.
    for (const text of ['The Beast', 'Feasting Sands']) expect(flipName('round', text)).toBe(text);
  });

  it('is not for the campaign or for Watch Island', () => {
    for (const m of [...CAMPAIGN, LONG_WATCH]) expect(m.flip).toBeUndefined();
  });
});

describe.each(COASTS)('$name turned over', ({ c, leg }) => {
  const plain = buildWorld(chart(c, leg, 'plain'));

  describe.each(TURNED)('%s', (flip) => {
    const map = chart(c, leg, flip);
    const w = buildWorld(map);

    it('is the exact mirror of the plain chart: outlines, ground, rock, shadow and lanes', () => {
      for (const { k, other } of cells(flip)) {
        expect(w.ground[cellIndex(other)]).toBe(plain.ground[k]);
        expect(w.meadowCells.has(cellIndex(other))).toBe(plain.meadowCells.has(k));
      }
      const same = (a: readonly { x: number; y: number }[], b: readonly { x: number; y: number }[]): void => {
        expect(b).toHaveLength(a.length);
        const off = a.map((p, i) => { const q = flipPoint(flip, p); return Math.hypot(q.x - b[i]!.x, q.y - b[i]!.y); });
        expect(Math.max(...off)).toBeLessThan(1e-6);
      };
      for (const what of ['land', 'ridges', 'meadows'] as const) plain[what].forEach((p, i) => same(p, w[what][i]!));
      plain.lanes.forEach((l, i) => same(l.points, w.lanes[i]!.points));
      same(plain.reefs, w.reefs);
      expect(w.occluders).toHaveLength(plain.occluders.length);
      const r = rng(1);
      for (let i = 0; i < 400; i++) {
        const p = { x: r() * 1600, y: r() * 1000 };
        const q = flipPoint(flip, p);
        expect(hazardDistance(w, q.x, q.y)).toBeCloseTo(hazardDistance(plain, p.x, p.y), 2);
      }
    });

    it('carries lost ships onto the same rocks, by the same tide seen in the mirror', () => {
      const plan = planOf({ coast: c.chart.id, leg });
      const lanes = plain.lanes.map((_, i) => convoy(i, 'sloop', 2));
      for (const tide of plan.ways[0]!.tides) {
        const { currentSpeed, weather } = plan.nights[2]!;
        const def = night(tide, currentSpeed, weather, ...lanes);
        const [a, b] = [forecastNight(plain, [], def), forecastNight(w, [], { ...def, currentDir: flipBearing(flip, def.currentDir) })];
        expect(b.trouble).toBeCloseTo(a.trouble, 6);
        // Where two of them come down between the same two moments of the forecast, which is written first may differ.
        a.lanes.forEach((l, i) => l.marks.forEach((m) => {
          const q = flipPoint(flip, m);
          expect(Math.min(...b.lanes[i]!.marks.map((o) => Math.hypot(o.x - q.x, o.y - q.y)))).toBeLessThan(6);
        }));
      }
    });

    it('stands lighthouses upright, lantern to the north, with room enough beside a harbour that works', () => {
      expect(map.harbour).toEqual(flipCell(flip, c.chart.harbour));
      expect(w.ground[cellIndex(map.harbour)]).toBe('land');
      for (const lane of w.lanes) {
        const end = lane.points.at(-1)!;
        expect(Math.hypot(end.x - w.harbour.x, end.y - w.harbour.y)).toBeLessThan(90);
        expect(Math.min(...lane.points.slice(0, -Math.ceil(PILOT / LANE_STEP)).map((p) => hazardDistance(w, p.x, p.y)))).toBeGreaterThanOrEqual(14);
      }
      const sites = (x: World): { col: number; row: number }[] => cells('plain').map(({ cell }) => cell).filter((cell) => !siteRefusal(x, [], 'lamp', cell));
      const here = sites(w);
      expect(here.length).toBeGreaterThan(sites(plain).length * 0.95);
      for (const foot of here.filter((_, i) => i % 25 === 0)) {
        expect(worksAt('lamp', foot).y).toBe(foot.row * 40 - 20);
        const q = quote(w, [], 999, 'lamp', foot);
        expect(q.refusal).toBeNull();
      }
    });

    it('asks as much for a road or a jetty as it did', () => {
      const land = cells(flip).filter(({ k, cell }) => plain.ground[k] === 'land' && cellIndex(cell) !== cellIndex(plain.map.harbour));
      for (const { cell, other } of land.filter((_, i) => i % 23 === 0)) {
        const [a, b] = [quote(plain, [], 999, 'mirror', cell), quote(w, [], 999, 'mirror', other)];
        expect([b.cost, b.jetty, b.refusal]).toEqual([a.cost, a.jetty, a.refusal]);
      }
    });

    it('keeps its names upright and on their own ground', () => {
      const was = plain.map.labels;
      map.labels.forEach((l, i) => {
        expect({ x: l.x, y: l.y }).toEqual((({ x, y }) => ({ x, y }))(flipPoint(flip, was[i]!)));
        expect(Math.abs(l.angle ?? 0)).toBeLessThanOrEqual(Math.PI / 2);
        expect([l.kind, l.size]).toEqual([was[i]!.kind, was[i]!.size]);
        // Written along the water it names, which runs the other way across a mirror. Either end may come first.
        expect(Math.abs(Math.cos((l.angle ?? 0) - flipBearing(flip, was[i]!.angle ?? 0)))).toBeCloseTo(1, 9);
      });
      expect(new Set(map.labels.map((l) => l.text)).size).toBe(map.labels.length);
      // No name says north of something that lies to the south.
      const side = (text: string, x: number, y: number): boolean => [
        [/\bnorth/i, y < 500], [/\bsouth/i, y > 500], [/\bwest/i, x < 800], [/\beast/i, x > 800],
      ].every(([word, there]) => !(word as RegExp).test(text) || there);
      for (const l of map.labels) expect(`${l.text} ${side(l.text, l.x, l.y)}`).toBe(`${l.text} true`);
      for (const l of map.lanes) expect(`${l.name} ${side(l.name, l.points[0]!.x, l.points[0]!.y)}`).toBe(`${l.name} true`);
    });
  });

  it('is shallow in the same places, cell for cell, on every leg it may stand on', () => {
    RUN_LEGS.forEach((coasts, k) => coasts.filter((x) => x.chart.id === c.chart.id).forEach((x) => {
      const was = buildWorld(chart(x, k, 'plain')).shallows;
      expect(was.size).toBeGreaterThan(0);
      for (const flip of TURNED) {
        const now = buildWorld(chart(x, k, flip)).shallows;
        expect([...now].sort((a, b) => a - b), `${flip} on leg ${k}`).toEqual(cells(flip).filter(({ k: from }) => was.has(from)).map(({ other }) => cellIndex(other)).sort((a, b) => a - b));
      }
    }));
  });

  it('is never taken for the same coast lying another way, or standing on another leg', () => {
    const ids = RUN_LEGS.flatMap((cs, k) => cs.filter((x) => x.chart.id === c.chart.id).flatMap((x) => FLIPS.map((flip) => chart(x, k, flip).id)));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length % FLIPS.length).toBe(0);
  });
});

describe('a run on turned charts', () => {
  it('draws every flip about as often as any other, on every leg', () => {
    const years = all(400).map((seed) => drawWays(rng(seed)));
    for (const leg of [0, 1, 2, 3]) {
      const lies = years.flatMap((ways) => ways[leg]!.map((l) => l.flip));
      for (const f of FLIPS) expect(lies.filter((x) => x === f).length / lies.length, `${f} on leg ${leg}`).toBeGreaterThan(0.18);
    }
  });

  it('is saved lying as it lay', () => {
    for (let seed = 0; seed < 8; seed++) {
      const run = newRun(seed);
      const again = resumeRun(json(saveRun(run)));
      expect(again.session.map).toEqual(run.session.map);
      expect(again.session.world.land).toEqual(run.session.world.land);
      expect(again.session.forecast).toEqual(run.session.forecast);
    }
  });

  it('is heard as far by its bells', () => {
    const c = COASTS.find((x) => x.c.chart.id === 'two-clocks')!;
    const left = (flip: Flip): number => {
      const map = chart(c.c, c.leg, flip);
      const s = newSession(map);
      const def = night(200, 20, 'clear', convoy(0, 'sloop', 6));
      return forecastNight(s.world, [building('buoy', flipCell(flip, { col: 23, row: 12 }))], { ...def, currentDir: flipBearing(flip, def.currentDir) }).trouble;
    };
    for (const flip of TURNED) expect(left(flip)).toBeCloseTo(left('plain'), 6);
  });
});
