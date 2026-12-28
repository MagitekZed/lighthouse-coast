import { describe, expect, it } from 'vitest';
import type { View } from '../app/view';
import type { GiftId } from '../game/gifts';
import { hold, newSession, place, step, lightLamps, type Session } from '../game/session';
import { at, coast, until } from '../game/testkit';
import { DT, FIX_TIME, GIFT, LENS, SHIP } from '../game/tuning';
import type { SimEvent } from '../game/types';
import { bearingsFrom, courseLine, Effects, handPose } from './sailing';

const night = (gifts: readonly GiftId[], ...lamps: [col: number, facing: number][]): Session => {
  const s = newSession(coast({ run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts, crew: [], pledge: null } }));
  for (const [col, facing] of lamps) place(s, 'lamp', at(col, 5), facing);
  lightLamps(s);
  until(s, 'night');
  return s;
};
const pointing = (x: number, y: number, s: Session): View => ({
  pointer: { x, y }, reach: { emitter: s.night!.emitters[0]!, clear: true },
} as unknown as View);

describe('cross bearings', () => {
  /** The first ship to take them, at the step it does. */
  const crossing = (): { s: Session; event: SimEvent & { type: 'crossed' } } => {
    const s = night(['bearings'], [10, 1.2], [18, 1.9]);
    for (let i = 0; i < 6000; i++) {
      step(s, DT);
      const event = s.night!.events.splice(0).find((e) => e.type === 'crossed');
      if (event?.type === 'crossed') return { s, event };
    }
    throw new Error('no ship was ever lit by both');
  };

  it('are drawn toward the two lamps that gave them', () => {
    const { s, event } = crossing();
    const ship = s.night!.ships.find((x) => x.id === event.ship)!;
    const effects = new Effects({ crossed: 1, home: 1 }, {});
    effects.add([event], s.night);
    expect(effects.live[0]!.toward).toEqual(s.buildings.map((b) => Math.atan2(b.y - ship.y, b.x - ship.x)));
    expect(bearingsFrom(s.night, 999)).toEqual([]);
  });

  it('are not the only thing worth a word: pay is, but only where there is any', () => {
    const effects = new Effects({ home: 1 }, {});
    for (const pay of [4, 0]) effects.add([{ type: 'home', ship: 1, x: 0, y: 0, pay }], null);
    expect(effects.live.map((e) => e.text)).toEqual(['+4', '']);
  });

  it('double the water a ship is drawn as knowing', () => {
    const { s, event } = crossing();
    const ship = s.night!.ships.find((x) => x.id === event.ship)!;
    const p = courseLine(s.world, { ship, x: ship.x, y: ship.y, heading: 0 });
    expect(ship.fix).toBeCloseTo(FIX_TIME * GIFT.crossFix, 1);
    expect(p.at(-2)! - ship.x).toBeCloseTo(SHIP[ship.kind].speed * ship.fix, 0);
  });
});

describe('the keeper\'s hand', () => {
  it('reaches as far before a lamp is taken as it will when it is held', () => {
    const s = night(['glass'], [10, 1.2]);
    const [e] = s.night!.emitters;
    const p = { x: e!.x + LENS.standard.range * 1.5, y: e!.y + 90 };
    const before = handPose(s.world, s.night!, pointing(p.x, p.y, s))!;
    hold(s, p);
    const held = handPose(s.world, s.night!, pointing(p.x, p.y, s))!;
    expect(before.lamp!.far).toBeCloseTo(Math.hypot(p.x - e!.x, p.y - e!.y));
    expect(held).toEqual({ ...before, holding: true });
  });
});
