// A sitting put down at any moment and taken up again must play on as if nothing had happened.
import { describe, expect, it } from 'vitest';
import type { BuildKind, LensKind, MapDef } from './types';
import { COLS, DT, ROWS, TAU } from './tuning';
import { CAMPAIGN, LONG_WATCH } from './maps';
import { challengeOf } from './deal';
import { drawLeg, RUN_LEGS, runCoast } from './maps/run';
import { chartOf, newRun } from './run';
import { rng } from './rng';
import {
  beginDay, hold, lightLamps, newSession, place, refundFor, release, remove, resumeSession, saveSession, setDark, setLens, step, takeBoon,
  type SavedSession, type Session,
} from './session';
import { at, building, coast, decline, json, until } from './testkit';
import { worksAt } from './world';

const { ways } = newRun(4);
/** Every coast a run might sail to, whichever way it takes. */
const legs = ways.flatMap((coasts, leg) => coasts.map((_, i) => chartOf({ ways, path: ways.map(() => i), leg, accounts: [], answers: [] })));
/** One hard night on each chart, with every tool to hand. */
const NIGHTS: [string, MapDef][] = [...CAMPAIGN, LONG_WATCH, ...legs].map((m) => [m.id, {
  ...m, startOil: 400, opensAtNight: false, preset: [], lives: 99, unlocks: ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'], nights: [m.nights.at(-1)!],
}]);

function furnish(s: Session, seed: number): void {
  const r = rng(seed);
  const set = (kind: BuildKind, count: number, lens: LensKind = 'standard'): void => {
    for (let tries = 0; tries < 9000 && count > 0; tries++) {
      const cell = at(Math.floor(r() * COLS), Math.floor(r() * ROWS));
      const p = worksAt(kind, cell);
      const near = s.def.ships.some((c) => s.world.lanes[c.lane]!.points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 260));
      const b = near ? place(s, kind, cell, r() * TAU) : null;
      if (!b) continue;
      if (lens !== 'standard') setLens(s, b.id, lens);
      count--;
    }
  };
  set('lamp', 2);
  set('lamp', 1, 'long');
  set('lamp', 1, 'twin');
  set('mirror', 3);
  set('buoy', 1);
  s.oil = 40;
}

/** A keeper who goes by the clock alone: four seconds on some ship, then three off. */
function steer(s: Session): void {
  const n = s.night;
  if (s.phase !== 'night' || !n) return;
  const ship = n.ships.find((x) => x.state === 'aground') ?? n.ships.find((x) => x.state === 'sailing');
  if (n.t % 7 < 4 && ship) hold(s, { x: ship.x, y: ship.y });
  else release(s);
}

const trace = (s: Session): string => {
  const n = s.night!;
  return [s.phase, n.oil, n.contact.size, n.events.length, ...n.emitters.map((e) => e.bearing + e.glow),
    ...n.ships.flatMap((x) => [x.id, x.state, x.x, x.y, x.fix, x.heading, x.groundT, x.refloatT])].join(' ');
};

const MUST_SEE = ['a lamp held', 'a lamp hurrying back', 'aground', 'in a beam'];

describe('a night put down and taken up again', () => {
  /** One night watched through, with the moments worth going back to. */
  const watch = (map: MapDef, seed: number) => {
    const s = decline(newSession(map, 12));
    furnish(s, seed);
    lightLamps(s);
    const moments = new Map<string, { step: number; saved: SavedSession }>();
    const keep = (why: string, i: number): void => { if (!moments.has(why)) moments.set(why, { step: i, saved: json(saveSession(s)) }); };
    const steps: string[] = [];
    while (s.phase === 'dusk' || s.phase === 'night') {
      const i = steps.length;
      const n = s.night!;
      if (i % 700 === 100) keep(`step ${i}`, i);
      if (s.phase === 'night') keep('nightfall', i);
      if (n.hold && n.oil % 1 > 0.1) keep('a lamp held', i);
      if (!n.hold && n.held > 0) keep('a lamp hurrying back', i);
      if (n.ships.some((x) => x.state === 'aground' && x.refloatT > 0)) keep('aground, half afloat', i);
      if (n.ships.some((x) => x.state === 'aground')) keep('aground', i);
      if (n.ships.some((x) => x.returning)) keep('regaining the lane', i);
      if (n.emitters.some((e) => e.kind === 'mirror' && e.on && e.glow < 0.9)) keep('a mirror catching light', i);
      if (n.contact.size > 0) keep('in a beam', i);
      steer(s);
      step(s, DT);
      steps.push(trace(s));
    }
    return { s, steps, moments };
  };

  it.each(NIGHTS)('goes on step for step as it would have: %s', (_, map) => {
    // Lamps are set down by chance, and now and then no ship meets one: then others are tried.
    let seed = 5;
    let night = watch(map, seed);
    while (seed < 40 && !MUST_SEE.every((why) => night.moments.has(why))) night = watch(map, ++seed);
    const { s, steps, moments } = night;
    const end = JSON.stringify(saveSession(s));
    for (const why of MUST_SEE) expect([...moments.keys()]).toContain(why);
    expect(moments.size).toBeGreaterThan(9);

    for (const [why, { step: from, saved }] of moments) {
      const t = resumeSession(map, saved);
      expect(JSON.stringify(saveSession(t)), why).toBe(JSON.stringify(saved));
      expect(t.forecast).toEqual(s.forecast);
      for (let i = from; i < steps.length; i++) {
        steer(t);
        step(t, DT);
        if (trace(t) !== steps[i]) throw new Error(`${why}: parted ways ${i - from} steps on`);
      }
      expect(JSON.stringify(saveSession(t)), why).toBe(end);
    }
  }, 60_000);

  it('has seen a mirror catch the light and a ship half afloat', () => {
    // The nights above are drawn by chance; this one is made so that both must happen.
    const map = coast({ startOil: 400, nights: [{ ships: [{ lane: 0, kind: 'sloop', count: 5 }], currentDir: Math.PI / 2, currentSpeed: 12, weather: 'clear' }], reefs: [{ x: 500, y: 585, r: 40 }] });
    const s = newSession(map, 3);
    // The mirror faces inland, or it would keep every ship off the rock.
    s.buildings.push(building('lamp', at(12, 7)), building('mirror', at(14, 6), -1.8));
    lightLamps(s);
    const saved: SavedSession[] = [];
    const seen = { glowing: false, afloat: false };
    while (s.phase !== 'won' && s.phase !== 'lost') {
      const n = s.night!;
      const glowing = n.emitters.some((e) => e.kind === 'mirror' && e.on && e.glow > 0.1 && e.glow < 0.9);
      const afloat = n.ships.some((x) => x.state === 'aground' && x.refloatT > 0.5);
      if ((glowing && !seen.glowing) || (afloat && !seen.afloat)) saved.push(json(saveSession(s)));
      seen.glowing ||= glowing;
      seen.afloat ||= afloat;
      steer(s);
      step(s, DT);
    }
    expect(seen).toEqual({ glowing: true, afloat: true });
    for (const x of saved) {
      const t = resumeSession(map, x);
      while (t.phase !== 'won' && t.phase !== 'lost') { steer(t); step(t, DT); }
      expect(JSON.stringify(saveSession(t))).toBe(JSON.stringify(saveSession(s)));
    }
  });
});

describe('a night with flat water put down and taken up again', () => {
  const oxbow = CAMPAIGN.find((m) => m.rules?.flat === 'company')!;
  const flatOf = (s: Session): string => JSON.stringify([s.night?.flat, s.night?.lure, s.night?.home, s.night?.scraped]);

  it.each([['the campaign', oxbow], ['a challenge', challengeOf(oxbow, 7)], ['another', challengeOf(oxbow, 12)]] as const)('goes on step for step in %s', (_, chart) => {
    const map = { ...chart, lives: 99, startOil: 300 };
    const s = newSession(map);
    for (const [col, row] of [[20, 10], [11, 15], [30, 20]] as const) expect(place(s, 'lamp', at(col, row), 1)).not.toBeNull();
    const seen = new Map<string, { step: number; saved: SavedSession }>();
    const steps: string[] = [];
    // Every other night the lamp it lies by is left dark, so that it lies in more places than one.
    const on = (x: Session): void => {
      if (x.phase === 'dawn') beginDay(x);
      else if (x.phase === 'day') {
        if (x.nightIndex % 2 === 1) setDark(x, x.buildings[1]!.id, true);
        lightLamps(x);
      } else {
        steer(x);
        step(x, DT);
      }
    };
    while (s.phase !== 'won') {
      const n = s.night;
      const keep = (why: string): void => { if (!seen.has(why)) seen.set(why, { step: steps.length, saved: json(saveSession(s)) }); };
      if (s.phase === 'dusk') keep(`dusk of night ${s.nightIndex + 1}`);
      if (s.phase === 'night' && n) {
        const away = Math.hypot(n.flat!.x - n.berth!.x, n.flat!.y - n.berth!.y) > 30;
        if (away && n.hold) keep('led by a light');
        if (away && n.lure && !n.hold) keep('after a ship that was shown her course');
        if (away && !n.lure && !n.hold) keep('on its way home');
        if (n.ships.some((x) => x.state === 'aground' && x.flat && (x.keptFor ?? 0) > 1)) keep('round a ship aground, with the boats on their way');
      }
      on(s);
      steps.push(flatOf(s));
    }
    expect([...seen.keys()].filter((why) => !why.startsWith('dusk')).sort()).toEqual(
      ['after a ship that was shown her course', 'led by a light', 'on its way home', 'round a ship aground, with the boats on their way']);
    const end = JSON.stringify(saveSession(s));
    for (const [why, { step: from, saved }] of seen) {
      const t = resumeSession(map, saved);
      expect(JSON.stringify(saveSession(t)), why).toBe(JSON.stringify(saved));
      for (let i = from; i < steps.length; i++) {
        on(t);
        if (flatOf(t) !== steps[i]) throw new Error(`${why}: parted ways ${i - from} steps on`);
      }
      expect(JSON.stringify(saveSession(t)), why).toBe(end);
    }
  }, 120_000);
});

describe('a day, a dawn and a last dawn put down and taken up again', () => {
  const again = (s: Session): Session => resumeSession(s.map, json(saveSession(s)));

  it('keeps what was built this morning refundable in full, and older things by half', () => {
    const s = newSession(coast(), 3);
    const old = place(s, 'lamp', at(34, 5))!;
    lightLamps(s);
    until(s, 'dawn');
    expect(again(s).phase).toBe('dawn');
    beginDay(s);
    const fresh = place(s, 'mirror', at(30, 5))!;
    const t = again(s);
    for (const b of [old, fresh]) expect(refundFor(t, t.buildings.find((x) => x.id === b.id)!)).toBe(refundFor(s, b));
    expect(t.forecast).toEqual(s.forecast);
    for (const x of [s, t]) { remove(x, fresh.id); place(x, 'lamp', at(25, 5), 2); lightLamps(x); until(x, 'dawn'); beginDay(x); }
    expect(saveSession(t)).toEqual(saveSession(s));
  });

  it('keeps gifts on offer, gifts taken and shoals risen', () => {
    const s = newSession(coast({ endless: true, lives: 99 }), 5);
    for (let i = 0; i < 3; i++) { lightLamps(s); until(s, 'dawn'); if (i < 2) beginDay(s); }
    const t = again(s);
    expect(t.boons).toEqual(s.boons);
    expect(t.boons).toHaveLength(2);
    for (const x of [s, t]) { takeBoon(x, x.boons[1]!); beginDay(x); }
    const u = again(t);
    expect(u.rules).toEqual(s.rules);
    expect(u.world.reefs).toEqual(s.world.reefs);
    expect(u.notice).toEqual(s.notice);
    expect(saveSession(u)).toEqual(saveSession(s));
  });

  it('goes on step for step over all three nights of a run\'s coast whose sands move', () => {
    RUN_LEGS.forEach((coasts, leg) => coasts.filter((c) => c.chart.shoals).forEach((c) => {
      const drawn = drawLeg(c, leg, leg % 2 === 0 ? 'rough' : 'uncharted', rng(leg));
      const map = { ...runCoast(drawn, 400, [], { seed: 1, gifts: [], crew: [], pledge: null }), lives: 99 };
      /** One step on, by night or into the next morning. */
      const on = (s: Session): void => {
        if (s.phase === 'dawn') beginDay(decline(s));
        else if (s.phase === 'day') lightLamps(s);
        else { steer(s); step(s, DT); }
      };
      const s = decline(newSession(map, drawn.seed));
      furnish(s, 3);
      const saves: SavedSession[] = [];
      for (let i = 0; s.phase !== 'won' && i < 200_000; i++) {
        if (s.phase === 'day' || s.phase === 'dawn' || i % 2503 === 1000) saves.push(json(saveSession(s)));
        on(s);
      }
      expect(s.phase).toBe('won');
      expect(s.shoals.map((x) => x.from)).toEqual([1, 2, 2]);
      // Put down before, between and after they rose, and in the dark each time.
      for (const risen of [0, 1, 3]) for (const phase of ['day', 'night']) {
        expect(saves.some((x) => x.shoals.length === risen && x.phase === phase), `${risen} by ${phase}`).toBe(true);
      }
      for (const saved of saves) {
        const t = resumeSession(map, saved);
        while (t.phase !== 'won') on(t);
        expect(JSON.stringify(saveSession(t))).toBe(JSON.stringify(saveSession(s)));
        expect(t.world.reefs).toEqual(s.world.reefs);
      }
    }));
  }, 120_000);

  it('shares nothing with the save it came from', () => {
    const s = newSession(coast(), 3);
    place(s, 'lamp', at(34, 5));
    lightLamps(s);
    until(s, 'night');
    for (let i = 0; i < 400; i++) step(s, DT);
    const saved = saveSession(s);
    const before = JSON.stringify(saved);
    const t = resumeSession(s.map, saved);
    until(t, 'dawn');
    until(s, 'dawn');
    beginDay(t);
    expect(JSON.stringify(saved)).toBe(before);
  });
});
