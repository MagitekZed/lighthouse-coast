// Small purpose-made coasts for the tests, so campaign maps can change freely.
import type { Building, BuildKind, Cell, LensKind, MapDef, NightDef } from './types';
import { DT } from './tuning';
import { worksAt, type World } from './world';
import { makeNight, nightOver, stepNight, type Arrival, type Night } from './night';
import { step, type Phase, type Session } from './session';

export const calm = (over: Partial<NightDef> = {}): NightDef => ({
  ships: [{ lane: 0, kind: 'sloop', count: 4 }],
  currentDir: Math.PI / 2, currentSpeed: 12, weather: 'clear', ...over,
});

/**
 * Land along the north edge (y < 300) and round the harbour in the east; one lane
 * straight along y = 500; open water to the south. The current sets south.
 */
export const coast = (over: Partial<MapDef> = {}): MapDef => ({
  id: 'test', name: 'Test', blurb: '',
  land: [
    [{ x: -10, y: -10 }, { x: 1610, y: -10 }, { x: 1610, y: 700 }, { x: 1530, y: 700 }, { x: 1500, y: 300 }, { x: -10, y: 300 }],
  ],
  ridges: [], meadows: [[{ x: 400, y: 40 }, { x: 800, y: 40 }, { x: 800, y: 200 }, { x: 400, y: 200 }]],
  // Shallow all over, so that a bell may be laid wherever a test wants one.
  reefs: [], shelf: 2000, harbour: { col: 39, row: 5 },
  lanes: [{ name: 'Lane', points: [{ x: 0, y: 500 }, { x: 750, y: 500 }, { x: 1480, y: 500 }] }],
  nights: [calm(), calm(), calm()],
  startOil: 200, stipend: 10, lives: 5, unlocks: ['lamp', 'mirror', 'buoy', 'field', 'twin', 'long'],
  steadyLamps: 2, labels: [], hints: [], ...over,
});

/** A reef whose edge lies `gap` units south of the lane at x = 760. */
export const reefAt = (gap: number) => [{ x: 760, y: 500 + gap + 30, r: 30 }];

export const at = (col: number, row: number): Cell => ({ col, row });

let ids = 0;
export function building(kind: BuildKind, cell: Cell, facing = 0, lens: LensKind = 'standard'): Building {
  return {
    id: ++ids, kind, cell, ...worksAt(kind, cell), facing, lens,
    path: [], jetty: false, paid: 0, builtOn: 0, fuelled: true,
  };
}

export const nightWith = (
  buildings: readonly Building[], def: NightDef, arrivals: readonly Arrival[], oil = 100,
): Night => ({ ...makeNight(buildings, def, { seed: 1, oil }), arrivals });

/** Step a night to its end, or for `seconds`. */
export function run(w: World, n: Night, buildings: readonly Building[], seconds = Infinity, each?: () => void): void {
  for (let i = 0; i < Math.min(seconds / DT, 200_000) && !nightOver(n); i++) {
    stepNight(w, n, buildings, DT);
    each?.();
  }
}

/** Set aside a gift on offer without taking one, where a test is about something else. */
export function decline<T extends { boons: unknown[] }>(s: T): T {
  s.boons = [];
  return s;
}

export const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Step a session until it reaches one of these phases. */
export function until(s: Session, ...phases: Phase[]): void {
  for (let i = 0; i < 200_000 && !phases.includes(s.phase); i++) step(s, DT);
  if (!phases.includes(s.phase)) throw new Error(`stuck in ${s.phase}`);
}
