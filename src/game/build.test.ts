import { describe, expect, it } from 'vitest';
import type { Building, BuildKind, LensKind, MapDef } from './types';
import { COLS, COST, JETTY_COST, LENS, MAX_BUOYS, MAX_LAMPS, SHELF } from './tuning';
import { fieldYield, footingAt, harvest, quote, siteRefusal, REFUSAL_TEXT, route, trackPrice, upkeep } from './build';
import { RULES } from './rules';
import { signedDistance } from './geometry';
import { buildWorld, cellAt, cellCentre, cellIndex, mooringAt, type World } from './world';
import { rng } from './rng';
import { lensPrice, newSession, place, refundFor, remove, setLens, type Session } from './session';
import { at, building, coast } from './testkit';

const w = buildWorld(coast({
  reefs: [{ x: 620, y: 620, r: 40 }],
  land: [...coast().land, [{ x: 200, y: 800 }, { x: 420, y: 800 }, { x: 420, y: 960 }, { x: 200, y: 960 }]],
  ridges: [[{ x: 900, y: 40 }, { x: 1100, y: 40 }, { x: 1100, y: 160 }, { x: 900, y: 160 }]],
}));

describe('what may be built where', () => {
  it('refuses with the reason', () => {
    const why = (kind: BuildKind, col: number, row: number, has: Building[] = [], oil = 999) =>
      quote(w, has, oil, kind, at(col, row)).refusal;
    expect(why('lamp', 10, 12)).toBe('water');
    expect(why('lamp', 25, 2)).toBe('ridge');
    expect(why('buoy', 15, 15)).toBe('reef');
    expect(why('buoy', 10, 3)).toBe('land');
    expect(why('buoy', 10, 12)).toBeNull();
    expect(why('lamp', 39, 5)).toBe('harbour');
    expect(why('lamp', 40, 5)).toBe('chart');
    expect(why('lamp', 5, -1)).toBe('chart');
    expect(why('field', 5, 3)).toBe('meadow');
    expect(why('field', 12, 3)).toBeNull();
    const bells = Array.from({ length: MAX_BUOYS }, (_, i) => building('buoy', at(2 + i, 18)));
    expect(why('buoy', 10, 12, bells.slice(1))).toBeNull();
    expect(why('buoy', 10, 12, bells)).toBe('too-many');
    const lamp = building('lamp', at(12, 3));
    expect(why('field', 12, 3, [lamp])).toBe('taken');
    expect(why('lamp', 13, 4, [lamp])).toBe('crowded');
    expect(why('lamp', 14, 3, [lamp])).toBeNull();
    expect(why('lamp', 14, 3, [], 20)).toBe('oil');
    const many = Array.from({ length: MAX_LAMPS }, (_, i) => building('lamp', at(i * 2, 1)));
    expect(why('lamp', 30, 5, many)).toBe('too-many');
  });

  it('builds a lighthouse by its foot and refuses where its lantern could not shine', () => {
    const why = (kind: BuildKind, col: number, row: number, has: Building[] = []) => quote(w, has, 999, kind, at(col, row)).refusal;
    expect(why('lamp', 12, 0)).toBe('top');
    expect(why('lamp', 12, 1)).toBeNull();
    expect(why('lamp', 24, 4)).toBe('shadow'); // low ground, but the ridge ends just above it
    expect(why('mirror', 24, 4)).toBeNull();
    expect(why('lamp', 24, 5)).toBeNull();
    expect(why('lamp', 39, 6)).toBe('harbour');
    expect(why('mirror', 39, 6)).toBeNull();
    // The islet's north shore: the foot is dry and the lantern hangs over the water.
    expect(w.ground[19 * 40 + 7]).toBe('water');
    expect(why('lamp', 7, 20)).toBeNull();
    expect(why('lamp', 7, 19)).toBe('water');
    for (const r of ['top', 'shadow', 'overhead'] as const) expect(REFUSAL_TEXT[r].length).toBeLessThan(40);
  });

  it('gives a lighthouse both its cells, and no other building more than one', () => {
    const why = (kind: BuildKind, col: number, row: number, has: Building[]) => quote(w, has, 999, kind, at(col, row)).refusal;
    const lamp = building('lamp', at(12, 4));
    for (const kind of ['mirror', 'field'] as const) {
      expect(why(kind, 12, 4, [lamp])).toBe('taken');
      expect(why(kind, 12, 3, [lamp])).toBe('taken');
      expect(why(kind, 12, 2, [lamp])).toBeNull();
      expect(why(kind, 13, 3, [lamp])).toBeNull();
    }
    expect(why('lamp', 12, 3, [lamp])).toBe('taken');
    expect(why('lamp', 12, 5, [lamp])).toBe('crowded');
    expect(why('lamp', 12, 6, [lamp])).toBeNull();
    // The other way about: what is there already keeps a lantern out of its cell.
    for (const kind of ['mirror', 'field'] as const) {
      const small = building(kind, at(12, 3));
      expect(why('lamp', 12, 4, [small])).toBe('overhead');
      expect(why('lamp', 12, 3, [small])).toBe('taken');
      expect(why('lamp', 12, 2, [small])).toBeNull();
    }
    const shore = building('lamp', at(7, 20));
    expect(why('buoy', 7, 19, [shore])).toBe('taken');
    expect(why('buoy', 8, 19, [shore])).toBeNull();
    expect(why('lamp', 7, 20, [building('buoy', at(7, 19))])).toBe('overhead');
  });

  it('lets track pass behind a lighthouse', () => {
    const s = newSession(coast());
    const lamp = place(s, 'lamp', at(20, 5))!;
    const other = place(s, 'mirror', at(12, 4))!;
    expect(route(s.world, [lamp], at(12, 4))!.path).toEqual(other.path);
    // Hem the lantern's cell in with ridges so that the only way west runs through it.
    const pass = buildWorld(coast({ ridges: [
      [{ x: 500, y: -10 }, { x: 560, y: -10 }, { x: 560, y: 120 }, { x: 500, y: 120 }],
      [{ x: 500, y: 160 }, { x: 560, y: 160 }, { x: 560, y: 300 }, { x: 500, y: 300 }],
    ] }));
    const tower = building('lamp', at(14, 4));
    const q = quote(pass, [tower], 999, 'mirror', at(8, 3));
    expect(q.refusal).toBeNull();
    expect(q.path).toContainEqual(at(14, 3));
  });

  it('prices track by distance, reuses what is laid, and bridges to islets by jetty', () => {
    const q = quote(w, [], 999, 'lamp', at(34, 5));
    expect(q).toMatchObject({ newTrack: 5, cost: COST.lamp + 4, jetty: false });
    expect(q.path[0]).toEqual(at(39, 5));
    expect(q.path.at(-1)).toEqual(at(34, 5));
    const laid = { ...building('lamp', at(34, 5)), path: q.path };
    expect(quote(w, [laid], 999, 'mirror', at(32, 5))).toMatchObject({ newTrack: 2, cost: COST.mirror + 2 });
    expect(quote(w, [], 999, 'lamp', at(7, 21))).toMatchObject({ jetty: true, path: [], cost: COST.lamp + JETTY_COST });
    const round = route(w, [], at(20, 2))!; // the ridge is in the way
    expect(round.path.every((c) => w.ground[c.row * 40 + c.col] === 'land')).toBe(true);
  });

  it('charges three quarters of an oil a square, in whole oil, and never less for going further', () => {
    const prices = Array.from({ length: 41 }, (_, n) => trackPrice(n));
    expect(prices.slice(0, 13)).toEqual([0, 1, 2, 2, 3, 4, 5, 5, 6, 7, 8, 8, 9]);
    prices.forEach((p, n) => {
      expect(Math.abs(p - n * 0.75)).toBeLessThanOrEqual(0.5);
      if (n > 0) expect(p).toBeGreaterThanOrEqual(prices[n - 1]!);
    });
    expect(JETTY_COST).toBe(Math.round(10 * 0.75));
  });

  it('counts harvest and upkeep', () => {
    const f = [at(12, 3), at(13, 3), at(14, 3), at(18, 3)].map((c) => building('field', c));
    expect(f.map((b) => fieldYield(f, b, RULES))).toEqual([4, 5, 4, 3]);
    expect(harvest([...f, building('lamp', at(12, 2))], RULES)).toBe(16);
    const lamps = (['standard', 'twin', 'long'] as const).map((l, i) => building('lamp', at(i * 3, 1), 0, l));
    expect(upkeep(lamps)).toBe(2 + 4 + 3);
  });
});

/** Let a night pass without playing it. */
const tomorrow = (s: Session): Session => newSession(s.map, s.seed, {
  ...s.dayStart, nightIndex: s.nightIndex + 1, oil: s.oil, buildings: structuredClone(s.buildings), nextId: s.nextId,
});
const fresh = () => newSession(coast());
const total = (s: Session) => s.oil + s.buildings.reduce((a, b) => a + b.paid, 0);

describe('water shallow enough for a bell', () => {
  /** The same coast as in the other tests, but with depths like those of a real one. */
  const sea = (over: Partial<MapDef> = {}, shoals: MapDef['reefs'] = []): World => {
    const { shelf: _all, ...map } = coast();
    return buildWorld({ ...map, ...over }, shoals);
  };
  const bell = (x: World, col: number, row: number) => quote(x, [], 999, 'buoy', at(col, row)).refusal;
  const BANK = { x: 620, y: 700, r: 50 };
  const ROCK = { x: 620, y: 700, r: 30 };
  /** Every cell of open water, and how far it is from the shore. */
  const water = (x: World) => x.ground.flatMap((g, k) => {
    const cell = at(k % COLS, Math.floor(k / COLS));
    const c = cellCentre(cell);
    return g === 'water' ? [{ cell, off: Math.min(...x.land.map((p) => signedDistance(c.x, c.y, p))) }] : [];
  });

  it.each([['the usual shelf', undefined], ['a narrow shelf', 25], ['a broad shelf', 170]] as const)('lies along the shore and nowhere else: %s', (_, own) => {
    const x = sea(own === undefined ? {} : { shelf: own });
    const shelf = own ?? SHELF;
    // The rule reads the distance off a grid, so just at the edge it may be a unit or two out.
    const sure = water(x).filter(({ off }) => Math.abs(off - shelf) > 3);
    for (const { cell, off } of sure) expect(bell(x, cell.col, cell.row), `${cell.col},${cell.row}`).toBe(off < shelf ? null : 'deep');
    expect(sure.filter(({ off }) => off < shelf).length).toBeGreaterThan(10);
    expect(sure.filter(({ off }) => off > shelf).length).toBeGreaterThan(100);
  });

  it('lies on a bank too, however far out, and is no danger to a ship there', () => {
    const [plain, x] = [sea(), sea({ banks: [BANK] })];
    expect([bell(plain, 15, 17), bell(x, 15, 17), bell(x, 16, 17), bell(x, 17, 17)]).toEqual(['deep', null, null, 'deep']);
    // Nothing that wants dry land can stand on it.
    expect(quote(x, [], 999, 'lamp', at(15, 17)).refusal).toBe('water');
    expect(x.ground).toEqual(plain.ground);
    expect(x.hazard).toEqual(plain.hazard);
  });

  it('is not made by rock, on the first day or risen overnight', () => {
    const plain = sea();
    const inshore = { x: 700, y: 345, r: 20 };
    for (const x of [sea({ reefs: [ROCK, inshore] }), sea({}, [ROCK, inshore])]) {
      expect(bell(x, 15, 17)).toBe('reef');
      for (const [col, row] of [[13, 17], [17, 17], [15, 15], [15, 19]] as const) expect(bell(x, col, row)).toBe('deep');
      // All that rock does is take away the water it stands in.
      expect([...x.shallows]).toEqual([...plain.shallows].filter((k) => x.ground[k] === 'water'));
      expect(x.shallows.size).toBeLessThan(plain.shallows.size);
    }
    // Rock on a bank leaves the rest of the bank as it was.
    const both = sea({ reefs: [{ ...ROCK, r: 10 }], banks: [{ ...BANK, r: 90 }] });
    expect([bell(both, 15, 17), bell(both, 16, 17), both.shallows.has(cellIndex(at(14, 17)))]).toEqual(['reef', null, true]);
  });

  it('is found beside the square pointed at, where that one is deep but the water under the pointer is not', () => {
    const x = sea({ reefs: [{ x: 640, y: 740, r: 14 }], banks: [BANK] });
    // Its own square wherever that is shallow, and wherever the pointer is not over the shallows.
    expect([mooringAt(x, { x: 601, y: 719 }), mooringAt(x, { x: 700, y: 700 })]).toEqual([at(15, 17), at(17, 17)]);
    // One corner of the bank lies in a deep square, between two that are shallow.
    expect([bell(x, 14, 16), bell(x, 15, 16), bell(x, 14, 17)]).toEqual(['deep', null, null]);
    expect(mooringAt(x, { x: 590, y: 664 })).toEqual(at(15, 16));
    expect(mooringAt(x, { x: 584, y: 672 })).toEqual(at(14, 17));
    // Over the rock itself there is no water to point at.
    expect(mooringAt(x, { x: 640, y: 742 })).toEqual(at(16, 18));
    // Never further than one square off, and always somewhere a bell may lie.
    for (let y = 640; y < 760; y += 7) for (let px = 560; px < 680; px += 7) {
      const to = mooringAt(x, { x: px, y });
      const own = cellAt(px, y);
      expect(Math.max(Math.abs(to.col - own.col), Math.abs(to.row - own.row))).toBeLessThanOrEqual(1);
      if (to.col !== own.col || to.row !== own.row) expect(bell(x, to.col, to.row)).toBeNull();
    }
    // And on dry land it stays where it is, for that is another mistake.
    const [k] = x.ground.flatMap((g, i) => (g === 'land' ? [i] : []));
    const dry = at(k! % COLS, Math.floor(k! / COLS));
    expect(mooringAt(x, cellCentre(dry))).toEqual(dry);
  });
});

describe('putting something down beside the square that would take it', () => {
  // Low ground begins below y = 160 here, under the high ground from x = 900 to 1100.
  const steep = at(25, 3);
  it('finds the nearest that will do, within reach of the pointer', () => {
    expect([siteRefusal(w, [], 'mirror', steep), siteRefusal(w, [], 'mirror', at(25, 4))]).toEqual(['ridge', null]);
    expect(footingAt(w, [], 'mirror', { x: 1020, y: 155 }, 9)).toEqual(at(25, 4));
    // Further off than that the high ground is what was meant.
    expect(footingAt(w, [], 'mirror', { x: 1020, y: 145 }, 9)).toEqual(steep);
    expect(footingAt(w, [], 'mirror', { x: 1020, y: 145 }, 30)).toEqual(at(25, 4));
  });
  it('leaves the pointer where it is over any other kind of mistake, or over a square that will do', () => {
    expect(footingAt(w, [], 'mirror', { x: 1020, y: 165 }, 30)).toEqual(at(25, 4));
    // Dry land that is taken, and dry land that is no meadow.
    const there = [building('mirror', at(25, 4))];
    expect(footingAt(w, there, 'mirror', { x: 1020, y: 165 }, 30)).toEqual(at(25, 4));
    expect(footingAt(w, [], 'field', { x: 1020, y: 165 }, 30)).toEqual(at(25, 4));
    // The square beside it is taken, so there is nothing to help with.
    expect(siteRefusal(w, there, 'mirror', footingAt(w, there, 'mirror', { x: 1020, y: 159 }, 1))).toBe('ridge');
  });
});

describe('fields that thin out', () => {
  it('yield in full up to a number, less after it, and pass that place on when one is dug up', () => {
    const rules = { ...RULES, field: { yields: 4, neighbour: 0, full: 3, beyond: 3, sells: false } };
    const f = [12, 13, 14, 15, 16].map((c) => building('field', at(c, 3)));
    const all = [building('lamp', at(12, 2)), ...f];
    expect(f.map((b) => fieldYield(all, b, rules))).toEqual([4, 4, 4, 3, 3]);
    expect(harvest(all, rules)).toBe(18);
    expect(harvest(all.filter((b) => b !== f[0]), rules)).toBe(15);
  });
});

describe('refunds', () => {
  it('give nothing for a field of an earlier day where the rules say so, and never pay for track still in use', () => {
    const map = coast({ rules: { field: { yields: 4, neighbour: 0, full: 3, beyond: 3, sells: false } } });
    let s = newSession(map);
    place(s, 'lamp', at(30, 5));
    const field = place(s, 'field', at(18, 4))!;
    expect(refundFor(s, field)).toBe(field.paid);
    s = tomorrow(s);
    place(s, 'lamp', at(12, 5));
    const before = total(s);
    const old = s.buildings.find((b) => b.kind === 'field')!;
    expect(refundFor(s, old)).toBe(0);
    // The older lamp hands its share of the track down; nothing can be made of that either.
    remove(s, s.buildings[0]!.id);
    remove(s, old.id);
    expect(total(s)).toBeLessThan(before);
    const paid = s.oil;
    const lamp = s.buildings[0]!;
    remove(s, lamp.id);
    expect(s.oil - paid).toBe(lamp.paid);
    expect(s.buildings).toHaveLength(0);
  });

  it('give everything back the same day and half later', () => {
    let s = fresh();
    const b = place(s, 'lamp', at(34, 5))!;
    expect(s.oil).toBe(200 - 24);
    remove(s, b.id);
    expect(s.oil).toBe(200);
    place(s, 'lamp', at(34, 5));
    s = tomorrow(s);
    expect(refundFor(s, s.buildings[0]!)).toBe(12);
    remove(s, s.buildings[0]!.id);
    expect(s.oil).toBe(176 + 12);
  });

  it('never let track outlive the building that paid for it', () => {
    const s = fresh();
    const far = place(s, 'lamp', at(29, 5))!; // 20 + 8 for ten squares of track
    const near = place(s, 'mirror', at(30, 5))!; // on the lamp's track
    expect(s.oil).toBe(200 - 28 - COST.mirror);
    remove(s, far.id);
    expect(s.oil).toBe(200 - COST.mirror - 7); // nine of the ten squares still carry the mirror
    expect(near.paid).toBe(COST.mirror + 7);
    remove(s, near.id);
    expect(s.oil).toBe(200);
  });

  it('keep the books straight whatever order a day is undone in', () => {
    const spots: [BuildKind, number, number][] = [['lamp', 29, 5], ['mirror', 30, 5], ['lamp', 25, 5], ['mirror', 27, 6], ['lamp', 33, 3]];
    for (let turn = 0; turn < 10; turn++) {
      const s = fresh();
      const made = spots.map(([k, c, r]) => place(s, k, at(c, r))!.id);
      setLens(s, made[2]!, 'twin');
      made.sort((a, b) => ((a * 7 + turn * 3) % 11) - ((b * 7 + turn * 3) % 11) || (turn % 2 ? a - b : b - a));
      for (const id of made) {
        remove(s, id);
        expect(total(s)).toBe(200);
      }
      expect(s.oil).toBe(200);
    }
  });

  it('give the morning back whatever order a day is undone in, however track is shared with older things', () => {
    const r = rng(4);
    for (let turn = 0; turn < 40; turn++) {
      let s = fresh();
      const wander = (n: number): void => {
        for (let i = 0; i < n; i++) place(s, r() < 0.5 ? 'lamp' : 'mirror', at(24 + Math.floor(r() * 15), 1 + Math.floor(r() * 6)));
      };
      wander(2);
      s = tomorrow(s);
      const morning = [s.oil, s.buildings.map((b) => b.paid)];
      wander(5);
      const today = s.buildings.filter((b) => b.builtOn === s.nightIndex);
      expect(today.length).toBeGreaterThan(1);
      while (today.length > 0) remove(s, today.splice(Math.floor(r() * today.length), 1)[0]!.id);
      expect([s.oil, s.buildings.map((b) => b.paid)]).toEqual(morning);
    }
  });

  it('cannot launder old spending through a new building', () => {
    let s = fresh();
    place(s, 'lamp', at(29, 5)); // 28
    s = tomorrow(s);
    const start = s.oil;
    const m = place(s, 'mirror', at(30, 5))!;
    remove(s, 1);
    remove(s, m.id);
    expect(s.oil).toBe(start + 14);
  });
});

describe('lenses', () => {
  const lenses: LensKind[] = ['standard', 'twin', 'long'];

  it('cost their price, and trying them out is free until nightfall', () => {
    let s = fresh();
    const b = place(s, 'lamp', at(34, 5))!;
    const oil = s.oil;
    for (const l of ['twin', 'long', 'standard', 'long'] as const) setLens(s, b.id, l);
    expect(s.oil).toBe(oil - LENS.long.cost);
    setLens(s, b.id, 'standard');
    expect(s.oil).toBe(oil);

    // The same holds for a lens bought on a later day, removal included.
    s = tomorrow(s);
    const old = s.buildings[0]!;
    setLens(s, old.id, 'twin');
    expect(refundFor(s, old)).toBe(LENS.twin.cost + 12);
    setLens(s, old.id, 'standard');
    expect([s.oil, old.paid]).toEqual([oil, 24]);
  });

  it('sell for half once they have burned a night, and never for a profit', () => {
    let s = fresh();
    setLens(s, place(s, 'lamp', at(34, 5))!.id, 'twin');
    s = tomorrow(s);
    const b = s.buildings[0]!;
    const start = s.oil;
    expect(lensPrice(s, b, 'standard')).toBe(-7);
    setLens(s, b.id, 'standard');
    expect(lensPrice(s, b, 'twin')).toBe(7);
    for (let i = 0; i < 30; i++) {
      setLens(s, b.id, lenses[(i * 7 + (i >> 2)) % 3]!);
      expect(s.oil).toBeLessThanOrEqual(start + 7);
      expect(s.oil + refundFor(s, b)).toBeLessThanOrEqual(start + 19);
    }
    setLens(s, b.id, 'twin');
    expect([s.oil, b.paid]).toEqual([start, 38]);
  });

  it('that came with the coast cannot be sold for oil', () => {
    const s = newSession(coast({ preset: [{ kind: 'lamp', cell: at(34, 5), lens: 'twin' }] }));
    const b = s.buildings[0]!;
    expect(refundFor(s, b)).toBe(0);
    setLens(s, b.id, 'standard');
    expect([s.oil, b.paid]).toEqual([200, 0]);
    setLens(s, b.id, 'twin');
    expect([s.oil, b.paid]).toEqual([200, 0]);
  });
});
