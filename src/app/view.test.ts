import { cellCentre, worksAt } from '../game/world';
import { CAMPAIGN } from '../game/maps';
import { isOpen, offBuilding, type Progress } from './view';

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

it('opens the coast after one that is kept, and never shuts one that was reached before others came between', () => {
  const [a, , c] = CAMPAIGN.map((m) => m.id) as [string, string, string];
  const open = (p: Partial<Progress>): number[] =>
    CAMPAIGN.flatMap((_, i) => (isOpen({ unlocked: 0, marks: {}, underway: {}, ...p } as Progress, i) ? [i] : []));
  const kept = { kept: true, allHome: false, clockwork: false, steadyHand: false };
  expect(open({})).toEqual([0]);
  expect(open({ marks: { [a]: kept } })).toEqual([0, 1]);
  expect(open({ marks: { [c]: kept } })).toEqual([0, 2, 3]);
  expect(open({ underway: { [c]: 2 } })).toEqual([0, 2]);
  expect(open({ unlocked: 2 })).toEqual([0, 1, 2]);
});
