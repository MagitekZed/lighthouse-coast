import { newSession, place, quoteAt, withOneMore } from '../game/session';
import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { FLIPS } from '../game/flip';
import { drawLeg, RUN_LEGS, runCoast } from '../game/maps/run';
import { rng } from '../game/rng';
import { buildWorld, cellCentre, type World } from '../game/world';
import type { MapLabel } from '../game/types';
import { bakeField, sample } from './field';
import { waysOut } from './landing';
import { laneDistance } from './lay';
import { boxOf, Names, townOf, type Lettering, type Name } from './names';

/** About as wide as either print sets its names. */
const cut = (least: number): Lettering => ({
  size: (l: MapLabel, scale) => Math.max(l.size ?? 20, least / scale),
  measure: (l, size) => ({ hw: l.text.length * size * 0.34 + 4, hh: size * 0.4 + 4 }),
  stands: { lamp: [26, 38, 22], mirror: [21, 21, 21], buoy: [19, 37, 20], field: [21, 21, 21] }, tallest: 1.5,
});
const laid = (w: World, scale = 0.9): Names => {
  const names = new Names(cut(11));
  names.lay(w, bakeField(w), scale);
  return names;
};
/** Points round the edge of a name. */
const rim = (n: Name): [number, number][] => [-1, -0.5, 0, 0.5, 1].flatMap((u) => [-1, 1].map((v): [number, number] => {
  const c = Math.cos(n.angle);
  const s = Math.sin(n.angle);
  return [n.x + u * n.hw * c - v * n.hh * s, n.y + u * n.hw * s + v * n.hh * c];
}));

/** Each coast of a run as it lies in some years, on the last leg it may stand on. */
const TURNED = [...new Map(RUN_LEGS.flatMap((coasts, leg) => coasts.map((c) => [c.chart.id, { c, leg }] as const))).values()].flatMap(({ c, leg }) => FLIPS.map((flip) => {
  const map = runCoast(drawLeg(c, leg, 'rough', rng(1), flip), 0, [], { seed: 1, gifts: [], crew: [], pledge: null });
  return { ...map, name: `${map.name}, ${flip}` };
}));

describe.each([...CAMPAIGN, LONG_WATCH, ...TURNED])('names on $name', (map) => {
  const w = buildWorld(map);
  const f = bakeField(w);

  it('are all printed, wholly ashore or wholly afloat, and clear of rock, ridge and lane', () => {
    for (const n of laid(w).all) {
      const at = `${n.label.text} ${Math.round(n.x)},${Math.round(n.y)}`;
      expect(n.hidden, at).toBe(false);
      const land = rim(n).map(([x, y]) => sample(f.land, x, y));
      expect(land.every((d) => d < -4) || land.every((d) => d > 8), at).toBe(true);
      // One for water comes ashore only where its place is close under the shore, and then stays beside it.
      if (n.label.kind === 'water' && land[0]! < 0) {
        expect(sample(f.land, n.label.x, n.label.y), at).toBeLessThan(28);
        expect(Math.hypot(n.x - n.label.x, n.y - n.label.y), at).toBeLessThan(100);
      }
      for (const [x, y] of rim(n)) {
        expect(sample(f.ridge, x, y), at).toBeGreaterThan(8);
        expect(sample(f.reef, x, y), at).toBeGreaterThan(6);
        expect(laneDistance(w, x, y), at).toBeGreaterThan(8);
      }
    }
  });

  it('do not touch each other', () => {
    const all = laid(w).all;
    for (const a of all) for (const b of all) {
      if (a === b) continue;
      const [p, q] = [boxOf(a), boxOf(b)];
      expect(Math.abs(a.x - b.x) > p.hw + q.hw || Math.abs(a.y - b.y) > p.hh + q.hh, `${a.label.text} / ${b.label.text}`).toBe(true);
    }
  });

  it('move only when something is built on them, and then off it', () => {
    const s = newSession({ ...map, unlocks: ['lamp'], opensAtNight: false }, 3);
    s.oil = 9999;
    const names = laid(s.world);
    names.settle(s);
    for (let col = 1, k = 0; col < 40 && k < 8; col += 3) {
      for (let row = 1; row < 24 && k < 8; row += 4) {
        const before = names.all.map((n) => ({ ...n }));
        const b = place(s, 'lamp', { col, row }, 0);
        if (!b) continue;
        k++;
        names.settle(s);
        names.all.forEach((n, i) => {
          const hit = Math.abs(n.x - b.x) < boxOf(n).hw + 26 && n.y + n.hh > b.y - 38 && n.y - n.hh < cellCentre(b.cell).y + 22;
          expect(!n.hidden && hit, `${n.label.text} under a tower`).toBe(false);
          const old = before[i]!;
          const near = (c: { x: number; y: number }): boolean => Math.abs(old.x - c.x) < boxOf(old).hw + 40 && Math.abs(old.y - c.y) < boxOf(old).hh + 90;
          const touched = near(b) || [...b.path, ...waysOut(s.world, f, s.buildings).flatMap((x) => x.path)].some((c) => near({ x: c.col * 40 + 20, y: c.row * 40 + 20 })) || b.jetty;
          if (!touched) expect([n.x, n.y], n.label.text).toEqual([old.x, old.y]);
        });
      }
    }
  });
});

describe('panels over the chart', () => {
  // As the stores and the dial lie on a laptop.
  const panels = [{ x: 0, y: 0, w: 290, h: 130, always: true }, { x: 1090, y: 0, w: 510, h: 110, always: true }, { x: 1400, y: 800, w: 200, h: 200, always: true }];
  it.each([...CAMPAIGN, LONG_WATCH, ...TURNED])('hide no name that is printed on $name', (map) => {
    const w = buildWorld(map);
    const names = new Names(cut(11));
    names.lay(w, bakeField(w), 0.64, 11, panels);
    for (const n of names.all) {
      const { hw, hh } = boxOf(n);
      const under = panels.some((p) => n.x + hw > p.x && n.x - hw < p.x + p.w && n.y + hh > p.y && n.y - hh < p.y + p.h);
      expect(!n.hidden && under, n.label.text).toBe(false);
    }
    expect(names.all.filter((n) => n.hidden).length).toBeLessThan(2);
  });
});

describe('a chart the size of a phone', () => {
  it.each([...CAMPAIGN, LONG_WATCH, ...TURNED])('prints fewer names on $name, near their places and clear of danger', (map) => {
    const s = newSession({ ...map, opensAtNight: false }, 3);
    const names = new Names(cut(11.5));
    names.lay(s.world, bakeField(s.world), 0.244);
    names.settle(s);
    const shown = names.all.filter((n) => !n.hidden);
    expect(shown.length).toBeGreaterThanOrEqual(3);
    for (const n of shown) {
      expect(Math.hypot(n.x - n.label.x, n.y - n.label.y), n.label.text).toBeLessThanOrEqual(170);
      for (const l of s.forecast.lanes) for (const m of l.marks) expect(Math.abs(n.x - m.x) > boxOf(n).hw || Math.abs(n.y - m.y) > boxOf(n).hh, n.label.text).toBe(true);
      for (const o of shown) {
        if (o === n || Math.abs(o.x - n.x) > boxOf(o).hw + boxOf(n).hw) continue;
        expect(Math.abs(o.y - n.y) - boxOf(o).hh - boxOf(n).hh, `${n.label.text} / ${o.label.text}`).toBeGreaterThan(0.6 * n.size);
      }
    }
  });
});

describe('the rocks a note speaks of', () => {
  const rocks = CAMPAIGN.find((m) => m.id === 'oxbow')!;
  it.each([0.234, 0.244, 0.39, 0.66, 0.9])('are named on The Oxbow at %s of its size, or the note points at them', (scale) => {
    const w = buildWorld(rocks);
    const names = laid(w, scale).all;
    for (const name of ['The Hurdles', 'The Milkmaids', 'The Goads', 'The Byre']) {
      if (!names.find((n) => n.label.text === name)!.hidden) continue;
      for (const h of rocks.hints) if (h.text.includes(name.slice(4))) expect(h.at, h.text).toBeDefined();
      expect(name).toBe('The Hurdles');
    }
  });
});

describe('the name of a town', () => {
  it.each(CAMPAIGN)('stays beside it on $name, whatever is built there', (map) => {
    const s = newSession({ ...map, opensAtNight: false }, 3);
    s.oil = 9999;
    const town = townOf(s.world);
    if (!town) return;
    const { x, y } = s.world.harbour;
    const f = bakeField(s.world);
    for (const [col, row] of [-3, -1, 1, 3, 5].flatMap((c) => [-3, -2, -1, 0, 1, 2].map((r) => [map.harbour.col + c, map.harbour.row + r] as const))) {
      const quote = quoteAt(s, 'lamp', { col, row });
      if (quote.refusal) continue;
      const names = new Names(cut(11));
      names.lay(s.world, f, 0.9);
      names.settle(s);
      names.settle({ buildings: withOneMore(s, 'lamp', { col, row }, 0, quote), forecast: s.forecast });
      const n = names.all.find((a) => a.label === town)!;
      const { hw, hh } = boxOf(n);
      const at = `${town.text} with a lamp at ${col},${row}`;
      expect(n.hidden, at).toBe(false);
      expect(Math.hypot(Math.max(0, Math.abs(n.x - x) - hw), Math.max(0, Math.abs(n.y - y) - hh)), at).toBeLessThanOrEqual(170);
      for (const o of names.all) if (o !== n && !o.hidden) {
        const b = boxOf(o);
        expect(Math.abs(o.x - n.x) - b.hw - hw > 10 || Math.abs(o.y - n.y) - b.hh - hh > 6, `${at}: ${o.label.text}`).toBe(true);
      }
    }
  });
});

describe('a new reef', () => {
  it('moves only the name it rises under', () => {
    const w = buildWorld(LONG_WATCH);
    const names = laid(w);
    const before = names.all.map((n) => ({ ...n }));
    const target = before.find((n) => n.label.text === 'Southerly')!;
    const next = buildWorld(LONG_WATCH, [{ x: target.x + 10, y: target.y, r: 16 }]);
    names.lay(next, bakeField(next), 0.9);
    for (const [i, n] of names.all.entries()) {
      const stays = n.x === before[i]!.x && n.y === before[i]!.y;
      expect(stays, n.label.text).toBe(n.label !== target.label);
    }
  });
});
