import { expect, it } from 'vitest';
import { flipChart } from '../game/flip';
import { CAMPAIGN, LONG_WATCH } from '../game/maps';
import { CELL, COLS, WORLD_H, WORLD_W } from '../game/tuning';
import type { MapDef } from '../game/types';
import { buildWorld, cellCentre } from '../game/world';
import { bakeField, sample } from './field';

const turned = (map: MapDef): MapDef => ({ ...map, ...flipChart('round', map), id: `${map.id}-round`, name: `${map.name}, turned over` });

it.each([...CAMPAIGN, LONG_WATCH].flatMap((map) => [map, turned(map)]))('draws the shallows of $name where a bell can be moored', (map) => {
  const w = buildWorld(map);
  const { shoal } = bakeField(w);
  let near = 0;
  w.ground.forEach((g, k) => {
    if (g !== 'water') return;
    const { x, y } = cellCentre({ col: k % COLS, row: Math.floor(k / COLS) });
    const out = sample(shoal, x, y);
    // Rule and picture read the distance off grids of their own, so just at the edge they may part by a hair. At the
    // rim of the chart it may be a little more: the rule still counts a shore that lies off it, which is never drawn.
    const rim = Math.min(x, y, WORLD_W - x, WORLD_H - y) < CELL;
    if (Math.abs(out) < (rim ? 10 : 1)) near++;
    else expect(w.shallows.has(k), `${x}, ${y}, ${out.toFixed(1)} from the edge`).toBe(out < 0);
  });
  expect(near).toBeLessThan(15);
});
