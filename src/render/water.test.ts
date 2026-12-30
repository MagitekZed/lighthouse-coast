import { knowHours, makeNight, resumeNight, saveNight } from '../game/night';
import { hoursOf } from '../game/hours';
import { lightLamps, newSession, type Session } from '../game/session';
import { calm, coast, json, until } from '../game/testkit';
import { Water } from './water';

const FRAME = 1 / 60;
/** The Great Storm, just before midnight or after it. */
function stormy(after: number): Session {
  const s = newSession(coast({ nights: [calm({ last: 'storm', weather: 'gale' })] }));
  lightLamps(s);
  until(s, 'night');
  s.night!.t = hoursOf(s.world, s.buildings, s.def, s.rules)[1]!.from + after;
  knowHours(s.world, s.night!, s.buildings);
  return s;
}

describe('the water on the chart', () => {
  it('is seen to turn, and the storm to break, when that happens on the chart', () => {
    const s = stormy(-1);
    const water = new Water();
    water.flow(s, null, FRAME, false);
    const { y, speed } = water;
    expect([water.turn, water.storm]).toEqual([1, 0]);
    s.night!.t += 2;
    knowHours(s.world, s.night!, s.buildings);
    water.flow(s, null, FRAME, false);
    expect(water.y).toBeCloseTo(-y);
    expect(water.turn).toBeLessThan(0.1);
    expect(water.storm).toBeLessThan(0.1);
    // It gathers speed as it comes, and nothing moves while the night is paused.
    expect(water.speed).toBeGreaterThan(speed);
    const { turn } = water;
    water.flow(s, null, 0, false);
    expect(water.turn).toBe(turn);
    for (let i = 0; i < 600; i++) water.flow(s, null, FRAME, false);
    expect([water.turn, water.storm]).toEqual([1, 1]);
    expect(water.speed).toBeCloseTo(Math.hypot(s.night!.sea.currentX, s.night!.sea.currentY));
  });

  it('has turned already, in a storm at its height, on a night taken up again after midnight and still paused', () => {
    const s = stormy(5);
    s.night = resumeNight(json(saveNight(s.night!)), s.def, s.rules);
    knowHours(s.world, s.night, s.buildings);
    const before = makeNight([], s.def, { seed: 1, oil: 0, rules: s.rules }).sea;
    const water = new Water();
    water.flow(s, null, 0, false);
    expect([water.turn, water.storm]).toEqual([1, 1]);
    expect(Math.sign(water.y)).toBe(-Math.sign(before.currentY));
    // And the same after a look at another coast.
    water.flow(newSession(coast()), null, 1, false);
    water.leave();
    water.flow(s, null, 0, false);
    expect([water.turn, water.storm]).toEqual([1, 1]);
  });

  it('never turns between one night and the next, however they run', () => {
    const s = newSession(coast({ nights: [calm(), calm({ currentDir: -Math.PI / 2 })] }));
    const water = new Water();
    water.flow(s, null, FRAME, false);
    s.def = s.map.nights[1]!;
    water.flow(s, null, FRAME, false);
    expect(water.turn).toBe(1);
  });

  it('is turned at once for those who asked for less motion, and by day it is quick', () => {
    const s = newSession(coast({ nights: [calm({ last: 'storm', weather: 'gale' })] }));
    const [first, second] = hoursOf(s.world, s.buildings, s.def, s.rules) as [ReturnType<typeof hoursOf>[number], ReturnType<typeof hoursOf>[number]];
    const [quick, calmly] = [new Water(), new Water()];
    for (const w of [quick, calmly]) w.flow(s, first, FRAME, false);
    calmly.flow(s, second, FRAME, true);
    expect(calmly.turn).toBe(1);
    quick.flow(s, second, FRAME, false);
    expect(quick.turn).toBeLessThan(1);
    for (let i = 0; i < 60; i++) quick.flow(s, second, FRAME, false);
    expect(quick.turn).toBe(1);
    // By day the storm is only foretold.
    expect(quick.storm).toBe(0);
  });
});
