import { describe, expect, it } from 'vitest';
import type { View } from '../app/view';
import { beginDay, hold, lightLamps, newSession, setDark, step, withOneMore } from '../game/session';
import { berthOf } from '../game/flat';
import { firstLight } from '../game/maps/firstLight';
import { CALDER } from '../game/maps/calder';
import type { Building } from '../game/types';
import { at, until } from '../game/testkit';
import { DT, FLAT } from '../game/tuning';
import { Calm, wouldLie } from './calm';

const looking = (over: Partial<View> = {}): View => ({ ghost: null, selected: null, ...over }) as View;
const plain = looking();
const spot = (p: { x: number; y: number } | null): object | null => p && { x: p.x, y: p.y };

describe('flat water as it is shown', () => {
  it('is nowhere on a coast without any', () => {
    const s = newSession(firstLight);
    const c = new Calm();
    for (let i = 0; i < 300; i++) {
      step(s, DT);
      c.update(s, plain, DT, false);
      expect([...c.now]).toEqual([0, 0, 0, 0]);
    }
    expect(wouldLie(s, looking({ selected: s.buildings[0]!.id }))).toBeNull();
  });

  it('is by night exactly where the rule has it, held or not', () => {
    const s = newSession(CALDER);
    const c = new Calm();
    lightLamps(s);
    until(s, 'night');
    for (let i = 0; i < 400; i++) {
      hold(s, { x: 560, y: 480 });
      step(s, DT);
      c.update(s, plain, DT, false);
      expect(c.now[0]).toBeCloseTo(s.night!.flat!.x, 3);
    }
    expect(c.now[0]).toBeGreaterThan(420);
    expect(c.now[3]).toBe(1);
  });

  it('goes once the night is over to where the next day has it', () => {
    const s = newSession(CALDER);
    const [a, b] = s.buildings.filter((x) => x.kind === 'lamp') as [Building, Building];
    setDark(s, a.id, true);
    lightLamps(s);
    until(s, 'dawn');
    const c = new Calm();
    for (let i = 0; i < 60 * 6; i++) {
      step(s, DT);
      c.update(s, plain, DT, false);
    }
    const there = berthOf(s.world, b)!;
    expect(c.now[0]).toBeCloseTo(there.x, 0);
    beginDay(s);
    expect(s.buildings.map((x) => x.nights)).toEqual([0, 1, undefined]);
    c.update(s, plain, DT, false);
    expect(c.now[0]).toBeCloseTo(there.x, 0);
  });

  it('goes to the next lamp where one is left dark, and fades where they all are', () => {
    const s = newSession(CALDER);
    const c = new Calm();
    c.update(s, plain, DT, false);
    const [a, b] = s.buildings.filter((x) => x.kind === 'lamp') as [Building, Building];
    const from = c.now[0]!;
    setDark(s, a.id, true);
    c.update(s, plain, DT, false);
    expect(c.now[0]).toBeGreaterThan(from);
    expect(c.now[3]).toBe(1);
    setDark(s, b.id, true);
    c.update(s, plain, DT, false);
    expect(c.now[3]).toBeLessThan(1);
    for (let i = 0; i < 60; i++) c.update(s, plain, DT, false);
    expect(c.now[3]).toBe(0);
  });

  it('is marked by day where it would lie by the lamp in hand, or with the one selected put out or lit', () => {
    const s = newSession(CALDER);
    const [a, b] = s.buildings.filter((x) => x.kind === 'lamp') as [Building, Building];
    const [byA, byB] = [spot(berthOf(s.world, a)), spot(berthOf(s.world, b))];
    expect(wouldLie(s, plain)).toBeNull();
    expect(wouldLie(s, looking({ selected: a.id }))).toEqual(byB);
    expect(wouldLie(s, looking({ selected: b.id }))).toEqual(byB);
    expect(wouldLie(s, looking({ selected: s.buildings[2]!.id }))).toBeNull();
    setDark(s, a.id, true);
    expect(wouldLie(s, looking({ selected: a.id }))).toEqual(byA);
    expect(wouldLie(s, looking({ selected: b.id }))).toBeNull();
    setDark(s, a.id, false);
    const ghost = { kind: 'lamp', cell: at(15, 23), facing: 0, quote: { refusal: null, cost: 0 } } as unknown as NonNullable<View['ghost']>;
    const third = withOneMore(s, 'lamp', ghost.cell, 0, ghost.quote).at(-1)!;
    expect(wouldLie(s, looking({ ghost, selected: a.id }))).toEqual(spot(berthOf(s.world, third)));
  });

  it('shows the place it might lie as well, by day and only for as long as there is one', () => {
    const s = newSession(CALDER);
    const c = new Calm();
    const a = s.buildings.find((x) => x.kind === 'lamp')!;
    c.update(s, plain, DT, false);
    expect(c.other[3]).toBe(0);
    for (let i = 0; i < 60; i++) c.update(s, looking({ selected: a.id }), DT, false);
    const there = wouldLie(s, looking({ selected: a.id }))!;
    expect([c.other[0], c.other[1], c.other[2]]).toEqual([there.x, there.y, FLAT.radius]);
    expect(c.other[3]).toBeCloseTo(1, 1);
    // It fades where it was, and leaves flat water itself alone.
    c.update(s, plain, DT, false);
    expect(c.other[0]).toBe(there.x);
    expect(c.other[3]).toBeLessThan(1);
    expect(c.now[3]).toBe(1);
    lightLamps(s);
    until(s, 'night');
    for (let i = 0; i < 120; i++) c.update(s, looking({ selected: a.id }), DT, false);
    expect(c.other[3]).toBe(0);
  });
});
