import { cellCentre, worksAt } from '../game/world';
import { offBuilding } from './view';

describe('taking hold of a building', () => {
  const lamp = { kind: 'lamp', cell: { col: 10, row: 10 } } as const;
  const mirror = { kind: 'mirror', cell: { col: 11, row: 9 } } as const;

  it('finds a tower by its foot, by its lantern and between them', () => {
    const foot = cellCentre(lamp.cell);
    const light = worksAt('lamp', lamp.cell);
    for (const p of [foot, light, { x: foot.x + 19, y: foot.y + 19 }, { x: foot.x - 19, y: (foot.y + light.y) / 2 }]) {
      expect(offBuilding(lamp, p)).toBe(0);
    }
    expect(offBuilding(lamp, { x: foot.x, y: foot.y + 30 })).toBe(10);
  });

  it('leaves a neighbour its own ground', () => {
    const p = cellCentre(mirror.cell);
    for (const dx of [-19, 0, 19]) expect(offBuilding(mirror, { x: p.x + dx, y: p.y })).toBeLessThan(offBuilding(lamp, { x: p.x + dx, y: p.y }));
  });
});
