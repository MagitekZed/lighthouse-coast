import { describe, expect, it } from 'vitest';
import { hazardDistance } from '../game/world';
import { newSession, step, type Session } from '../game/session';
import { firstLight } from '../game/maps/firstLight';
import { DT } from '../game/tuning';
import { HORIZON, pulseGap, pulseNote, strikesIn } from './danger';

/** A gale and no lamp: every ship meets the Kettle. */
const dark = (): Session => newSession({
  ...firstLight, preset: [],
  nights: [{ ships: [{ lane: 0, kind: 'sloop', count: 1 }], currentDir: Math.PI / 2, currentSpeed: 12, weather: 'gale' }],
});

describe('the warning', () => {
  it('starts only when rock is near, counts down truly, and falls silent in the light', () => {
    const s = dark();
    const heard: { t: number; left: number }[] = [];
    let struck = 0;
    for (let i = 0; i < 60 * 60 && !struck; i++) {
      step(s, DT);
      const ship = s.night?.ships[0];
      if (!ship) continue;
      if (ship.state === 'aground') struck = i * DT;
      const left = strikesIn(s.world, s.night!.sea, ship);
      if (left < Infinity) heard.push({ t: i * DT, left });
      if (ship.fix > 0) expect(left).toBe(Infinity);
    }
    expect(struck).toBeGreaterThan(0);
    expect(heard[0]!.left).toBeLessThanOrEqual(HORIZON);
    for (const h of heard) expect(Math.abs(h.t + h.left - struck)).toBeLessThan(0.35);
  });

  it('says nothing about a ship lost in open water', () => {
    const s = dark();
    while (!s.night?.ships[0]) step(s, DT);
    const adrift = { ...s.night.ships[0], fix: 0, lostFor: 3 };
    expect(hazardDistance(s.world, adrift.x, adrift.y)).toBeGreaterThan(100);
    expect(strikesIn(s.world, s.night.sea, adrift)).toBe(Infinity);
  });

  it('counts on flat water to hold a ship until she is off it', () => {
    const s = dark();
    let left = Infinity;
    while (left > 5) {
      step(s, DT);
      const ship = s.night?.ships[0];
      if (ship) left = strikesIn(s.world, s.night!.sea, ship);
    }
    const ship = s.night!.ships[0]!;
    expect(strikesIn(s.world, s.night!.sea, ship, { x: ship.x, y: ship.y, r: 60 })).toBeGreaterThan(left);
    expect(strikesIn(s.world, s.night!.sea, ship, { x: 40, y: 40, r: 60 })).toBe(left);
  });

  it('quickens and climbs, but its pulses never run together', () => {
    for (let left = HORIZON; left > 0.5; left -= 0.5) {
      expect(pulseGap(left - 0.5)).toBeLessThanOrEqual(pulseGap(left));
      expect(pulseNote(left - 0.5)).toBeGreaterThanOrEqual(pulseNote(left));
    }
    expect(pulseGap(0)).toBeGreaterThan(0.25);
    expect(pulseNote(0)).toBeGreaterThan(pulseNote(HORIZON));
  });
});
