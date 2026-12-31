// The bots and flat water: their quick table must see it as the game does, and they must know which lamp it is best left by.
import { companyOf, liesAt } from '../src/game/flat';
import { CALDER } from '../src/game/maps/calder';
import { rng } from '../src/game/rng';
import { beginDay, lightLamps, newSession, place, setDark, setFacing, step, type Session } from '../src/game/session';
import { until } from '../src/game/testkit';
import { DT, TAU } from '../src/game/tuning';
import type { MapDef } from '../src/game/types';
import { Hand, work } from './bots';
import { Chart, keepCompany, sites, standingNow, type Style } from './planner';

/** Seven nights alike, on which mirrors cannot be had to light the far side of flat water. */
const LONG: MapDef = { ...CALDER, nights: Array.from({ length: 7 }, () => CALDER.nights[1]!), startOil: 70, lives: 99, unlocks: ['lamp'] };
const KEEN: Style = { kinds: ['lamp'], maxLamps: 10, reserve: 6, thrift: 0.006, clockwork: 1, tries: 1 };
const overnight = (s: Session): void => { lightLamps(s); until(s, 'dawn'); beginDay(s); };

describe('bots where there is flat water', () => {
  it('reckon with it in their table about as the forecast does', () => {
    const r = rng(6);
    let off = 0;
    const tries = 40;
    for (let k = 0; k < tries; k++) {
      const s = newSession({ ...CALDER, startOil: 300 });
      s.def = CALDER.nights[k % 4]!;
      const cells = sites(s, 'lamp', 420);
      for (let i = 0; i < k % 3; i++) place(s, 'lamp', cells[Math.floor(r() * cells.length)]!, r() * TAU);
      for (const b of s.buildings) if (b.kind === 'lamp') {
        setFacing(s, b.id, r() * TAU);
        if (r() < 0.3) setDark(s, b.id, true);
      }
      off += Math.abs(new Chart(s.world, s.def, s.rules, 0).judge(standingNow(s)).trouble - s.forecast.trouble) / tries;
    }
    expect(off).toBeLessThan(0.45);
  });

  it('move it out of the way where that pays, by a new lamp and by leaving older ones dark', () => {
    const s = newSession(LONG, 5);
    const at = JSON.stringify(liesAt(s.world, s.buildings, 'company'));
    const old = s.buildings.map((b) => b.id);
    const dark: number[] = [];
    for (let night = 0; night < 3; night++) {
      keepCompany(s, KEEN);
      dark.push(...s.buildings.flatMap((b) => (b.dark ? [b.id] : [])));
      if (night < 2) overnight(s);
    }
    const by = companyOf(s.buildings, 'company')!;
    expect(old).not.toContain(by.id);
    expect(old).toEqual(expect.arrayContaining(dark.slice(0, 1)));
    expect(JSON.stringify(liesAt(s.world, s.buildings, 'company'))).not.toBe(at);
    expect(s.forecast.trouble).toBeLessThan(0.1);
  });

  it('leave the company as it is on the last night, when nothing tonight speaks against it', () => {
    const s = newSession({ ...LONG, nights: LONG.nights.slice(0, 1) }, 5);
    work(s, 'builder', rng(5), 0.006);
    const built = s.buildings.length;
    const { trouble } = s.forecast;
    keepCompany(s, KEEN);
    expect(s.buildings).toHaveLength(built);
    expect(s.forecast.trouble).toBeLessThanOrEqual(trouble + 0.4);
  });

  it('keep the coast that the rule is tried on, by building and by hand', () => {
    for (const bot of ['builder', 'hands'] as const) {
      const s = newSession(CALDER, 2);
      const r = rng(2);
      while (s.phase === 'day') {
        work(s, bot, r, 0.006);
        lightLamps(s);
        const hand = bot === 'hands' ? new Hand(r) : null;
        until(s, 'night');
        while ((s.phase as string) === 'night') {
          hand?.act(s);
          step(s, DT);
        }
        if ((s.phase as string) === 'dawn') beginDay(s);
      }
      expect(s.phase).toBe('won');
    }
  }, 60_000);
});
