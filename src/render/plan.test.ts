import { CAMPAIGN } from '../game/maps';
import { newSession, place, quoteAt } from '../game/session';
import { CELL, COLS, ROWS } from '../game/tuning';
import { buildSpots } from './plan';

describe('the dots that show where a tool can go', () => {
  it.each(CAMPAIGN)('stand in every cell that would take it on $name, and in no other', (map) => {
    const s = newSession({ ...map, unlocks: ['lamp', 'mirror', 'buoy', 'field'], opensAtNight: false }, 7);
    s.oil = 9999;
    for (let k = 0, built = 0; k < COLS * ROWS && built < 3; k += 37) if (place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 0)) built++;
    for (const tool of ['lamp', 'mirror', 'buoy', 'field'] as const) {
      const dots = new Set(buildSpots(s.world, s, tool).map((p) => `${(p.x - CELL / 2) / CELL},${(p.y - CELL / 2) / CELL}`));
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        expect(dots.has(`${col},${row}`), `${tool} ${col},${row}`).toBe(quoteAt(s, tool, { col, row }).refusal === null);
      }
    }
  });
});
