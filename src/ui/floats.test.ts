import { forecastNight } from '../game/forecast';
import { GIFTS } from '../game/gifts';
import { RULES } from '../game/rules';
import { at, building, coast } from '../game/testkit';
import type { NightDef } from '../game/types';
import { buildWorld } from '../game/world';
import { briefText } from './floats';
import { failText } from './tonight';

const def: NightDef = { ships: [{ lane: 0, kind: 'sloop', count: 10 }], currentDir: Math.PI / 2, currentSpeed: 12, weather: 'clear', last: 'dark' };
const world = buildWorld(coast());
const lamps = [building('lamp', at(8, 6), 1), building('lamp', at(20, 7), 2), building('lamp', at(30, 6), 3)];

it('tells of a lamp on a short phone only what concerns tonight, in one short sentence', () => {
  const said = (built: typeof lamps): (string | null)[] => {
    const f = forecastNight(world, built, def, RULES);
    return built.map((b) => briefText({ rules: RULES, buildings: built }, b, failText(b, f, def)));
  };
  for (const t of said(lamps)) expect(t).toMatch(/^(Goes out|Burns until dawn)[^.,]*\.$/);
  expect(said([lamps[0]!])).toEqual(['Burns low for the middle third of the night.']);
});

it('leaves out how a pair is made, but not that there is one', () => {
  const rules = { ...RULES, ...GIFTS.pair.rules };
  const [a, b] = [building('lamp', at(10, 5), 1), building('lamp', at(20, 5), 1 + Math.PI)];
  expect(briefText({ rules, buildings: [a] }, a, null)).toBeNull();
  expect(briefText({ rules, buildings: [a, b] }, a, null)).toBe('Matched with another lighthouse.');
  expect(briefText({ rules: { ...rules, turningReach: 0.7 }, buildings: [a, b] }, a, null)).toBe('Reaches 30% less while it turns by itself.');
  expect(briefText({ rules, buildings: [a] }, building('field', at(10, 5), 0), null)).toBeNull();
});
