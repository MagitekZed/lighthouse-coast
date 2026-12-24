import type { MapDef } from '../game/types';
import { cellCentre } from '../game/world';
import { COLS, ROWS, TAU } from '../game/tuning';
import { hash, rng } from '../game/rng';
import { forecastNight } from '../game/forecast';
import { lightLamps, newSession, place, quoteAt, step, type Session } from '../game/session';

/** The coast behind the title: a few well-placed lamps and an endless quiet night. */
export function attractSession(map: MapDef): Session {
  const s = newSession({
    ...map,
    startOil: 9999,
    opensAtNight: false,
    unlocks: ['lamp'],
    nights: map.nights.map((n) => ({ ...n, weather: 'clear' as const })),
  });
  const r = rng(hash(map.id));
  for (let n = 0; n < 4; n++) {
    let best: { col: number; row: number; facing: number; score: number } | null = null;
    for (let i = 0; i < 260 && (i < 60 || !best); i++) {
      const cell = { col: Math.floor(r() * COLS), row: 2 + Math.floor(r() * (ROWS - 4)) };
      if (quoteAt(s, 'lamp', cell).refusal) continue;
      const facing = r() * TAU;
      const c = cellCentre(cell);
      const trial = {
        id: -1, kind: 'lamp' as const, cell, ...c, facing, lens: 'standard' as const,
        path: [], jetty: false, paid: 0, builtOn: 0, fuelled: true,
      };
      const f = forecastNight(s.world, [...s.buildings, trial], s.def, s.mods.fixTime, 3);
      const known = f.lanes.reduce((a, l) => a + l.buckets.reduce((x, b) => x + b.known, 0), 0);
      const score = known - f.trouble * 10;
      if (!best || score > best.score) best = { ...cell, facing, score };
    }
    if (best) place(s, 'lamp', best, best.facing);
  }
  lightLamps(s);
  while (s.phase === 'dusk') step(s, 1 / 60);
  for (let i = 0; i < 60 * 14; i++) step(s, 1 / 60);
  if (s.night) s.night.events = [];
  return s;
}
