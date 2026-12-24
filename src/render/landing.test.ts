import { quote } from '../game/build';
import { CAMPAIGN } from '../game/maps';
import { quoteAt, newSession, place } from '../game/session';
import { CELL } from '../game/tuning';
import { buildWorld, cellCentre, cellIndex } from '../game/world';
import { bakeField } from './field';
import { waysOut } from './landing';
import { seaward } from './lay';

const haar = CAMPAIGN.find((m) => m.id === 'haar')!;

describe('the way out to sea', () => {
  const s = newSession(haar, 7);
  s.oil = 9999;
  const w = buildWorld(haar);
  const f = bakeField(w);
  for (const k of [...w.meadowCells].slice(2, 6)) place(s, 'field', { col: k % 40, row: Math.floor(k / 40) }, 0);

  it('is shared by fields side by side, with one short jetty at the shore', () => {
    expect(s.buildings.filter((b) => b.jetty)).toHaveLength(4);
    const ways = waysOut(w, f, s.buildings);
    expect(ways).toHaveLength(4);
    const jetties = ways.flatMap((x) => (x.shore ? [x.shore] : []));
    expect(jetties).toHaveLength(1);
    expect(seaward(f, jetties[0]!.x, jetties[0]!.y).reach).toBeLessThan(CELL * 1.7);
  });

  it('runs over dry land in whole steps, from every building that needs one', () => {
    for (const map of CAMPAIGN) {
      const t = newSession(map, 7);
      t.oil = 9999;
      const world = buildWorld(map);
      const field = bakeField(world);
      let placed = 0;
      for (let row = 1; row < 25; row += 3) for (let col = 1; col < 40; col += 3) {
        if (placed < 6 && quoteAt(t, 'lamp', { col, row }).jetty && place(t, 'lamp', { col, row }, 0)) placed++;
      }
      waysOut(world, field, t.buildings).forEach(({ path }, i) => {
        expect(path[0]).toEqual(t.buildings.filter((b) => b.jetty)[i]!.cell);
        path.forEach((c, n) => {
          expect(world.ground[cellIndex(c)]).toBe('land');
          if (n > 0) expect(Math.hypot(cellCentre(c).x - cellCentre(path[n - 1]!).x, cellCentre(c).y - cellCentre(path[n - 1]!).y)).toBe(CELL);
        });
      });
    }
  });

  it('goes round to the side rather than hide a jetty behind its own tower', () => {
    const map = CAMPAIGN[0]!;
    const world = buildWorld(map);
    const field = bakeField(world);
    let jetties = 0;
    for (let k = 0; k < world.ground.length; k++) {
      const cell = { col: k % 40, row: Math.floor(k / 40) };
      const q = quote(world, [], Infinity, 'lamp', cell);
      if (q.refusal || !q.jetty) continue;
      const { x, y } = waysOut(world, field, [{ kind: 'lamp', cell, jetty: true }])[0]!.shore!;
      const { angle, reach } = seaward(field, x, y);
      const foot = cellCentre(cell);
      const north = foot.y - y - Math.sin(angle) * reach;
      if (north > CELL / 4 && north < CELL * 2) expect(Math.abs(x + Math.cos(angle) * reach - foot.x)).toBeGreaterThan(CELL / 2);
      jetties++;
    }
    expect(jetties).toBeGreaterThan(20);
  });
});
