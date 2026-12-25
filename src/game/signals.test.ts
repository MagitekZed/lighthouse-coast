import { describe, expect, it } from 'vitest';
import { BUOY_RADIUS } from './tuning';
import { makeEmitters } from './light';
import { makeShip } from './ships';
import { bellsOf, signalsNow, tell } from './signals';
import { at, building, calm, coast } from './testkit';
import { buildWorld } from './world';

const SOUTH = Math.PI / 2;
const w = buildWorld(coast());
/** A ship on the lane, 780 along: due south of the lamps below. */
const ship = () => ({ ...makeShip(w, 1, 'sloop', 0), x: 780, y: 500 });

describe('what a ship can steer by', () => {
  it('names every light that falls on it, once each, in the order they are listed', () => {
    const set = [
      building('mirror', at(19, 6), SOUTH), building('lamp', at(19, 4), SOUTH), building('lamp', at(24, 5), 0),
      building('lamp', at(18, 5), SOUTH, 'twin'),
    ];
    const emitters = makeEmitters(set, calm());
    const now = signalsNow(w, emitters, [], 1);
    const by: number[] = [];
    const s = ship();
    tell(now, s, by);
    expect(by.map((i) => emitters[i]!.id)).toEqual([set[1]!.id, set[3]!.id, set[0]!.id]);
    expect([s.lit, s.heard]).toEqual([true, false]);
    // Without the list the answer is the same, only quicker.
    s.lit = false;
    tell(now, s);
    expect(s.lit).toBe(true);
  });

  it('hears a bell exactly as far as it carries, and forgets it again', () => {
    const bell = building('buoy', at(19, 13));
    const now = signalsNow(w, [], bellsOf([bell, building('lamp', at(3, 3))]), 1);
    const s = ship();
    s.x = bell.x + BUOY_RADIUS;
    s.y = bell.y;
    tell(now, s);
    expect([s.lit, s.heard]).toEqual([false, true]);
    s.x += 0.01;
    tell(now, s);
    expect(s.heard).toBe(false);
  });
});
