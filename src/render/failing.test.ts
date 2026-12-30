import { angleDiff } from '../game/geometry';
import { hoursOf, lastLight } from '../game/hours';
import { drawLeg, asLast, planOf, RUN_LEGS, runCoast } from '../game/maps/run';
import { rng } from '../game/rng';
import { newSession, place, type Session } from '../game/session';
import { CELL, COLS, ROWS, WORLD_H, WORLD_W } from '../game/tuning';
import type { LastId, TwistId } from '../game/types';
import { cellCentre, cellsOf, offSquare, worksAt } from '../game/world';
import { clockSpot, isDue, spellsOf } from './failing';

/** The last morning on a coast whose lamps fail. */
function morning(what: { readonly twist?: TwistId; readonly last?: LastId }, lamps: number): Session {
  const leg = what.last ? RUN_LEGS.length - 1 : 2;
  const plan = RUN_LEGS[leg]![0]!;
  const plain = { ...drawLeg(planOf({ coast: plan.chart.id, leg }), leg, 'fair', rng(1), 'plain'), ...(what.twist && { twist: what.twist }) };
  const map = runCoast(what.last ? asLast(plain, what.last) : plain, 2000, [], { seed: 1, gifts: [], crew: [], pledge: null });
  const s = newSession({ ...map, nights: map.nights.slice(-1) });
  for (let k = 0; k < COLS * ROWS && s.buildings.length < lamps; k += 13) place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, k);
  expect(s.buildings).toHaveLength(lamps);
  return s;
}
const spells = (s: Session): ReturnType<typeof spellsOf> => spellsOf(hoursOf(s.world, s.buildings, s.def, s.rules), s.def);

describe('the clocks of lamps that fail', () => {
  it('say nothing on an ordinary night', () => {
    expect(spells(morning({}, 3)).size).toBe(0);
    expect(spells(morning({ last: 'storm' }, 3)).size).toBe(0);
  });

  it('show the one lamp that bad oil puts out, and when it is back', () => {
    const [spell, ...rest] = [...spells(morning({ twist: 'badOil' }, 3)).values()];
    expect(rest).toHaveLength(0);
    expect(spell!.how).toBe('out');
    expect(spell!.from).toBeGreaterThan(0);
    expect(spell!.to).toBeLessThan(1);
    expect(isDue(spell!, (spell!.from + spell!.to) / 2)).toBe(true);
    expect(isDue(spell!, spell!.to)).toBe(false);
  });

  it('show an only lamp as low', () => expect([...spells(morning({ last: 'dark' }, 1)).values()].map((x) => x.how)).toEqual(['low']));

  it('show every lamp of the Long Dark but the last as out from its hour until dawn, each at another', () => {
    const s = morning({ last: 'dark' }, 4);
    const all = [...spells(s).values()];
    expect(all).toHaveLength(3);
    for (const x of all) expect(x).toMatchObject({ how: 'out', to: 1 });
    expect(new Set(all.map((x) => x.from)).size).toBe(3);
    // Once it is out for good the tower says so by itself.
    for (const x of all) expect([isDue(x, x.from - 0.01), isDue(x, x.from)]).toEqual([true, false]);
    // And they are the very moments the night goes by.
    const from = hoursOf(s.world, s.buildings, s.def, s.rules).slice(1).map((h) => h.from / lastLight(s.def));
    expect(all.map((x) => x.from).sort()).toEqual(from.sort());
  });
});

describe('where a clock hangs', () => {
  const lamp = (col: number, row: number, facing = 0): Parameters<typeof clockSpot>[0] & { kind: 'lamp' } => ({ kind: 'lamp', cell: { col, row }, ...worksAt('lamp', { col, row }), facing });
  const R = 24;

  it('is beside the tower, clear of its brackets, on the chart, wherever it stands', () => {
    for (let col = 0; col < COLS; col++) {
      for (let row = 1; row < ROWS; row++) {
        const b = lamp(col, row);
        const p = clockSpot(b, 1, R, { built: [b] });
        expect(Math.abs(p.x - cellCentre(b.cell).x) - R).toBeGreaterThan(CELL / 2 + 8);
        expect(p.x - R).toBeGreaterThan(0);
        expect(p.x + R).toBeLessThan(WORLD_W);
        if (row > 1 && row < ROWS - 1) {
          expect(p.y - R).toBeGreaterThan(0);
          expect(p.y + R).toBeLessThan(WORLD_H);
        }
      }
    }
  });

  it('is off the light, and so off the ring that turns it, whichever way that points', () => {
    for (const beams of [1, 2]) {
      for (let a = 0; a < 6.28; a += 0.1) {
        const b = lamp(20, 12, a);
        const p = clockSpot(b, beams, R, { built: [b] });
        const way = Math.atan2(p.y - b.y, p.x - b.x);
        for (let k = 0; k < beams; k++) expect(Math.abs(angleDiff(a + k * Math.PI, way))).toBeGreaterThan(beams === 1 ? 0.6 : 0.4);
      }
    }
  });

  it('is off whatever else is built, where there is room', () => {
    const b = lamp(20, 12, Math.PI / 2);
    const others = [{ kind: 'field', cell: { col: 21, row: 12 } }, { kind: 'mirror', cell: { col: 19, row: 12 } }, { kind: 'lamp', cell: { col: 21, row: 11 } }] as const;
    const p = clockSpot(b, 1, 16, { built: [b, ...others] });
    for (const o of others) expect(Math.min(...cellsOf(o.kind, o.cell).map((c) => offSquare(c, p)))).toBeGreaterThan(16);
  });
});
