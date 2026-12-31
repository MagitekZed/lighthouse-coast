import { describe, expect, it } from 'vitest';
import type { View } from '../app/view';
import type { GiftId } from '../game/gifts';
import { hold, newSession, place, step, lightLamps, type Session } from '../game/session';
import { at, coast, until } from '../game/testkit';
import { makeShip } from '../game/ships';
import { DT, FIX_TIME, FLAT, GIFT, LENS, SHIP } from '../game/tuning';
import type { SimEvent } from '../game/types';
import { bakeField, sample } from './field';
import { bearingsFrom, besideMark, boatsFor, courseLine, driftLine, Effects, handPose } from './sailing';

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

it('raises no alarm for a ship that strikes on flat water', () => {
  const s = night([], [10, 1.2]);
  for (const flat of [false, true]) {
    s.night!.ships = [{ ...makeShip(s.world, 7, 'sloop', 0), state: 'aground', flat }];
    const effects = new Effects({ aground: 1 }, { aground: 'Aground!' });
    effects.add([{ type: 'aground', ship: 7, x: 5, y: 6 }], s.night);
    expect(effects.live.map((e) => e.text)).toEqual(flat ? [] : ['Aground!']);
  }
});

describe('what becomes of the Great Ship', () => {
  /** A night with her and a sloop on it, both just in or just lost. */
  const told = (kind: 'liner' | 'sloop', type: 'home' | 'foundered', still = false): Effects => {
    const s = night([], [10, 1.2]);
    s.night!.ships = [makeShip(s.world, 7, kind, 0)];
    const effects = new Effects({ home: 1, foundered: 1, greatHome: 4, greatLost: 5 }, { foundered: 'Lost', greatHome: 'In!', greatLost: 'Gone' });
    effects.still = still;
    effects.add([type === 'home' ? { type, ship: 7, x: 5, y: 6, pay: 50 } : { type, ship: 7, x: 5, y: 6 }], s.night);
    return effects;
  };

  it('has marks, words and a time of its own', () => {
    expect(told('liner', 'home').live[0]).toMatchObject({ type: 'greatHome', text: 'In!\n+50', x: 5, y: 6 });
    expect(told('liner', 'foundered').live[0]).toMatchObject({ type: 'greatLost', text: 'Gone' });
    expect(told('sloop', 'home').live[0]).toMatchObject({ type: 'home', text: '+50' });
    expect(told('sloop', 'foundered').live[0]).toMatchObject({ type: 'foundered', text: 'Lost' });
    const effects = told('liner', 'home');
    effects.run(2);
    expect(effects.live).toHaveLength(1);
    expect(effects.progress(effects.live[0]!)).toBeCloseTo(0.5);
  });

  it('is told to a print with whether anything may move', () => {
    expect(told('liner', 'home').live[0]!.still).toBe(false);
    expect(told('liner', 'home', true).live[0]!.still).toBe(true);
  });

  it('is written over her mark, or under it where the panels or the end of the chart are in the way', () => {
    // At y = 400 on a chart drawn half size whose top is 170 down the page.
    const page = (y: number): { x: number; y: number; scale: number } => ({ x: 0, y: 170 + y / 2, scale: 0.5 });
    expect(besideMark(page(400), 400, 60, 'Home!\n+50', 30)).toBeLessThan(170 + 200 - 30 - 30);
    expect(besideMark(page(120), 120, 60, 'Home!\n+50', 30)).toBeGreaterThan(170 + 60 + 30 + 30);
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

it('takes a lost ship nowhere while she is on flat water', () => {
  const s = night([]);
  until(s, 'night');
  while (s.night!.ships.length === 0) step(s, DT);
  const ship = { ...s.night!.ships[0]!, fix: 0, s: 400, x: 400, y: 500 };
  const drawn = (flat: { x: number; y: number; r: number } | null): number[] => driftLine(s.world, { ...s.night!, flat }, { ship, x: ship.x, y: ship.y, heading: 0 });
  expect(drawn(null).at(-1)).toBeGreaterThan(530);
  expect(drawn({ x: 460, y: 500, r: 120 }).at(-1)).toBeCloseTo(500);
  // Past its edge the tide has her again.
  const out = drawn({ x: 330, y: 500, r: 120 });
  expect(out.at(-1)).toBeGreaterThan(505);
  expect(out.at(-1)).toBeLessThan(drawn(null).at(-1)!);
});

describe('boats for a ship that flat water keeps aground', () => {
  const s = night([]);
  while (s.night!.ships.length === 0) step(s, DT);
  const { land } = bakeField(s.world);
  const coming = (over: object, near = 30, far = 80): ReturnType<typeof boatsFor> => {
    const ship = { ...s.night!.ships[0]!, state: 'aground' as const, flat: true, x: 400, y: 500, ...over };
    return boatsFor(s.world, land, { ship, x: ship.x, y: ship.y, heading: 0 }, near, far);
  };
  const off = (b: { x: number; y: number }): number => Math.hypot(b.x - 400, b.y - 500);

  it('come for no other', () => {
    expect(coming({ flat: false })).toBeNull();
    expect(coming({ state: 'sailing' })).toBeNull();
    expect(coming({ keptFor: undefined })!.left).toBe(1);
  });

  it('are beside her just when the time they need is up', () => {
    const [early, late, there] = [0, FLAT.boats * 0.75, FLAT.boats].map((keptFor) => coming({ keptFor })!);
    expect(early!.boats).toHaveLength(2);
    expect(late!.left).toBeCloseTo(0.25);
    for (const i of [0, 1]) {
      expect(off(early!.boats[i]!)).toBeGreaterThan(off(late!.boats[i]!));
      expect(off(there!.boats[i]!)).toBeCloseTo(30);
    }
  });

  it('row on water, however near the shore she lies', () => {
    for (let y = 100; y < 960; y += 40) for (let x = 100; x < 1500; x += 100) {
      if (sample(land, x, y) < 60) continue;
      for (const b of coming({ x, y, keptFor: 0 })!.boats) expect(sample(land, b.x, b.y), `${x},${y}`).toBeGreaterThan(0);
    }
  });
});
