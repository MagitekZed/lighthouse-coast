import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UiSound, View } from '../app/view';
import type { GiftId } from '../game/gifts';
import { hold, lash, lightLamps, newSession, place, release, step, type Session } from '../game/session';
import { at, calm, coast, until } from '../game/testkit';
import { CAMPAIGN } from '../game/maps';
import { lastLight } from '../game/hours';
import { CALDER } from '../game/maps/calder';
import { DT, LAST } from '../game/tuning';
import type { LastId, SimEvent } from '../game/types';
import { Bed } from './Bed';
import { CoastAudio } from './CoastAudio';
import { fakeContext } from './testkit';

const SOUNDS: readonly UiSound[] = [
  'hover', 'press', 'place', 'refuse', 'remove', 'tick', 'solved', 'dusk', 'dawn', 'won', 'lost',
  'coin', 'lantern', 'cask',
];
const view: View = {
  screen: 'play', tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null,
  reach: null, paused: false, speed: 1,
  settings: { music: 1, effects: 1, reducedMotion: false, dimLight: false }, run: null, count: 0, unsaved: false,
};

function exercise(audio: CoastAudio): void {
  const s = newSession(CAMPAIGN[0]!);
  for (let i = 0; i < 1200; i++) {
    if (i === 400) hold(s, { x: 420, y: 560 });
    if (i === 600) release(s);
    step(s, DT);
    audio.events(s.night?.events.splice(0) ?? [], s);
    audio.update(s, view);
  }
  for (const sound of SOUNDS) audio.play(sound);
}

describe('CoastAudio without sound', () => {
  it('is inert before it is unlocked', () => {
    expect(() => exercise(new CoastAudio())).not.toThrow();
  });

  it('is inert when there is no WebAudio', () => {
    const audio = new CoastAudio();
    audio.unlock();
    audio.unlock();
    expect(() => exercise(audio)).not.toThrow();
  });

  it('is inert when the context cannot be opened', () => {
    const audio = new CoastAudio(() => {
      throw new Error('blocked');
    });
    expect(() => audio.unlock()).not.toThrow();
    expect(() => exercise(audio)).not.toThrow();
  });
});

describe('CoastAudio with a counted context', () => {
  beforeAll(() => { vi.stubGlobal('AudioParam', class {}); });
  afterAll(() => { vi.unstubAllGlobals(); });

  /** Plays the sound of a session for `seconds`, 30 frames a second. */
  const listen = (fake: ReturnType<typeof fakeContext>, audio: CoastAudio, s: ReturnType<typeof newSession>, seconds: number, v = view, busy = true): void => {
    for (let i = 0; i < seconds * 30; i++) {
      fake.advance(1 / 30);
      if (!v.paused) for (let k = 0; k < 2 * v.speed; k++) step(s, DT);
      if (busy && i % 240 === 30) hold(s, { x: 600, y: 560 });
      if (busy && i % 240 === 200) release(s);
      audio.events(s.night?.events.splice(0) ?? [], s);
      audio.update(s, v);
    }
  };
  const open = (): { fake: ReturnType<typeof fakeContext>; audio: CoastAudio } => {
    const fake = fakeContext();
    const audio = new CoastAudio(() => fake.ctx);
    audio.unlock();
    return { fake, audio };
  };

  it('leaves nothing sounding for ever but the sea, and frees every voice', () => {
    const { fake, audio } = open();
    const sea = fake.endless();
    listen(fake, audio, newSession(CAMPAIGN[1]!), 60, view, false);
    const s = newSession(CAMPAIGN[0]!);
    listen(fake, audio, s, 90, { ...view, speed: 3 });
    release(s);
    listen(fake, audio, s, 0.1, view, false);
    expect(fake.endless()).toBe(sea);
    expect(fake.most()).toBeGreaterThan(sea + 4);
    // Paused, the last voices run out and are let go.
    listen(fake, audio, s, 20, { ...view, paused: true }, false);
    expect(fake.connected()).toBe(sea);
  });

  const aboard = (...gifts: GiftId[]): Session => newSession(coast({ run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts, crew: [], pledge: null } }));
  /** How many sources one event starts. */
  const startedBy = (fake: ReturnType<typeof fakeContext>, audio: CoastAudio, s: Session, e: SimEvent): number => {
    const before = fake.started();
    audio.events([e], s);
    return fake.started() - before;
  };

  it('hears rope, cross bearings and a woken bell, and lets each go again', () => {
    const { fake, audio } = open();
    const s = aboard('lash', 'bearings', 'bells');
    place(s, 'lamp', at(10, 5), 1);
    place(s, 'lamp', at(16, 5), 2);
    lightLamps(s);
    until(s, 'night');
    listen(fake, audio, s, 14, view, false);
    const [ship] = s.night!.ships;
    hold(s, { x: 500, y: 400 });
    expect(lash(s)).toBe(true);
    s.night!.events.length = 0;
    expect(startedBy(fake, audio, s, { type: 'lash', emitter: s.buildings[0]!.id })).toBeGreaterThan(0);
    ship!.lamps = [s.buildings[0]!.id, s.buildings[1]!.id];
    const crossed = { type: 'crossed', ship: ship!.id, x: 500, y: 500 } as const;
    expect(startedBy(fake, audio, s, crossed)).toBeGreaterThan(0);
    // A fleet in the light of two lamps is not a peal.
    expect(startedBy(fake, audio, s, crossed)).toBe(0);
    expect(startedBy(fake, audio, s, { type: 'woken', x: 500, y: 500 })).toBeGreaterThan(0);
    const paused = { ...view, paused: true };
    listen(fake, audio, s, 20, paused, false);
    expect(fake.endless()).toBe(fake.connected());
  });

  it('hears a lamp left on its ship and the harbour\'s horn, once a turn, and lets each go again', () => {
    const { fake, audio } = open();
    const s = aboard('two', 'horn');
    place(s, 'lamp', at(10, 5), 1);
    lightLamps(s);
    until(s, 'night');
    const sounded: number[] = [];
    for (let i = 0; i < 20 * 60; i++) {
      step(s, DT);
      if (s.night!.events.some((e) => e.type === 'horn')) sounded.push(Math.round(s.night!.t));
      s.night!.events.length = 0;
    }
    expect(sounded).toEqual([8, 16]);
    listen(fake, audio, s, 1, view, false);
    expect(startedBy(fake, audio, s, { type: 'horn' })).toBeGreaterThan(0);
    expect(startedBy(fake, audio, s, { type: 'mind', emitter: s.buildings[0]!.id, ship: s.night!.ships[0]!.id })).toBeGreaterThan(0);
    listen(fake, audio, s, 20, { ...view, paused: true }, false);
    expect(fake.endless()).toBe(fake.connected());
  });

  it('is silent when a ship sails into the afterglow of a mirror, and not when it is struck', () => {
    const { fake, audio } = open();
    const s = aboard('afterglow');
    place(s, 'lamp', at(10, 5), 1);
    const m = place(s, 'mirror', at(16, 5), 1)!;
    lightLamps(s);
    until(s, 'night');
    listen(fake, audio, s, 14, view, false);
    const e = s.night!.emitters.find((x) => x.id === m.id)!;
    const flash = { type: 'flash', emitter: m.id, ship: s.night!.ships[0]!.id, x: 500, y: 500 } as const;
    Object.assign(e, { on: true, struck: false });
    expect(startedBy(fake, audio, s, flash)).toBe(0);
    e.struck = true;
    expect(startedBy(fake, audio, s, flash)).toBeGreaterThan(0);
  });

  it('hears a derelict come in sight, no other ship, and lets her go again', () => {
    const { fake, audio } = open();
    const s = newSession(coast({ nights: [calm({ ships: [{ lane: 0, kind: 'derelict', count: 1 }, { lane: 0, kind: 'sloop', count: 1 }] })] }));
    lightLamps(s);
    until(s, 'night');
    const heard: Record<string, number> = {};
    while (s.night!.ships.length < 2) {
      fake.advance(DT);
      step(s, DT);
      for (const e of s.night!.events.splice(0)) if (e.type === 'spawn') heard[s.night!.ships.find((x) => x.id === e.ship)!.kind] = startedBy(fake, audio, s, e);
      audio.update(s, view);
    }
    expect(heard['sloop']).toBe(0);
    expect(heard['derelict']).toBeGreaterThan(0);
    listen(fake, audio, s, 20, { ...view, paused: true }, false);
    expect(fake.endless()).toBe(fake.connected());
  });

  /** A last night, with some lamps lit, and nothing yet under way. */
  const lastNight = (last: LastId, lamps: number): Session => {
    const s = newSession(coast({ nights: [calm({ last, weather: LAST[last].weather, ships: [{ lane: 0, kind: 'sloop', count: 4 }, ...(last === 'ship' ? [{ lane: 0, kind: 'liner', count: 1 } as const] : [])] })] }));
    for (let i = 0; i < lamps; i++) place(s, 'lamp', at(4 + 6 * i, 5), 1 + i);
    lightLamps(s);
    until(s, 'night');
    return s;
  };
  const quietly = (fake: ReturnType<typeof fakeContext>, audio: CoastAudio, s: Session): void => {
    listen(fake, audio, s, 20, { ...view, paused: true }, false);
    expect(fake.endless()).toBe(fake.connected());
  };

  it('hears the tide turn, and keeps the heavier sea until dawn, also in a night taken up again', () => {
    const { fake, audio } = open();
    const sea = vi.spyOn(Bed.prototype, 'set');
    const heard = (): unknown => sea.mock.lastCall?.[0];
    const s = lastNight('storm', 1);
    const breaks = LAST.storm.at * lastLight(s.night!.def);
    listen(fake, audio, s, breaks - s.night!.t - 1, view, false);
    expect(heard()).toBe('gale');
    s.night!.events.length = 0;
    // It waits for the next frame, which knows whose four notes they are.
    expect(startedBy(fake, audio, s, { type: 'turned' })).toBe(0);
    const before = fake.started();
    audio.update(s, view);
    expect(fake.started() - before).toBeGreaterThan(8);
    listen(fake, audio, s, 3, view, false);
    expect(heard()).toBe('storm');
    quietly(fake, audio, s);

    const again = open();
    listen(again.fake, again.audio, s, 1, view, false);
    expect(heard()).toBe('storm');
    listen(again.fake, again.audio, s, 1, { ...view, screen: 'title' }, false);
    expect(heard()).toBe('clear');
    while (s.phase === 'night') listen(again.fake, again.audio, s, 1, view, false);
    listen(again.fake, again.audio, s, 1, view, false);
    expect(heard()).toBe('gale');
    sea.mockRestore();
  });

  it('hears each lamp that fails and each that comes back, and lets it go again', () => {
    const { fake, audio } = open();
    const s = lastNight('dark', 3);
    listen(fake, audio, s, 2, view, false);
    const emitter = s.buildings[0]!.id;
    for (const type of ['out', 'low', 'relit'] as const) expect(startedBy(fake, audio, s, { type, emitter }), type).toBeGreaterThan(0);
    quietly(fake, audio, s);
  });

  it('gives the last lamp of the Long Dark an octave under its note, and no other', () => {
    const struck = (dark: boolean): number => {
      const { fake, audio } = open();
      const s = lastNight('dark', 3);
      listen(fake, audio, s, 2, view, false);
      const ready = (): boolean => s.night!.ships.length > 0 && (!dark || s.night!.emitters.filter((e) => e.on).length === 1);
      for (let i = 0; i < 20_000 && !ready(); i++) step(s, DT);
      const [ship] = s.night!.ships;
      expect(ship).toBeDefined();
      s.night!.events.length = 0;
      const emitter = s.night!.emitters.find((e) => e.on)!.id;
      return startedBy(fake, audio, s, { type: 'flash', emitter, ship: ship!.id, x: 500, y: 500 });
    };
    expect(struck(true)).toBeGreaterThan(struck(false));
  });

  it('gives the Great Ship a horn, a grander homecoming and a stroke for every lantern', () => {
    const { fake, audio } = open();
    const s = lastNight('ship', 1);
    for (let i = 0; i < 20_000 && !(['liner', 'sloop'] as const).every((k) => s.night!.ships.some((x) => x.kind === k)); i++) step(s, DT);
    s.night!.events.length = 0;
    const id = (kind: string): number => s.night!.ships.find((x) => x.kind === kind)!.id;
    const [big, small] = [id('liner'), id('sloop')];
    const where = { x: 500, y: 500 };
    // Each on a clear second, so that none is held back as a repeat of the last.
    const next = (e: SimEvent): number => {
      fake.advance(12);
      audio.update(s, { ...view, paused: true });
      return startedBy(fake, audio, s, e);
    };
    expect(next({ type: 'spawn', ship: small, ...where })).toBe(0);
    expect(next({ type: 'spawn', ship: big, ...where })).toBeGreaterThan(0);
    const usual = next({ type: 'home', ship: small, ...where, pay: 1 });
    expect(next({ type: 'home', ship: big, ...where, pay: 1 })).toBeGreaterThan(2 * usual);
    const knell = next({ type: 'foundered', ship: small, ...where });
    expect(next({ type: 'foundered', ship: big, ...where })).toBe(LAST.ship.lanterns * knell);
    quietly(fake, audio, s);
  });

  it('leaves out a lamp by day where the chart shows the hours in which it is out', () => {
    const played = (part: number | null): number => {
      const { fake, audio } = open();
      const s = newSession(coast({ nights: [calm({ last: 'dark' })] }));
      for (let i = 0; i < 3; i++) place(s, 'lamp', at(4 + 6 * i, 5), 1 + i);
      expect(s.forecast.parts.length).toBe(3);
      const rung = vi.spyOn(audio as unknown as { allow: (key: string) => boolean }, 'allow');
      listen(fake, audio, s, 9, { ...view, part }, false);
      return new Set(rung.mock.calls.map(([key]) => key).filter((key) => key.startsWith('lamp '))).size;
    };
    expect([played(null), played(0), played(2)]).toEqual([3, 3, 1]);
  });

  it('hears bells ring to themselves where there is flat water, until it hushes them', () => {
    const { fake, audio } = open();
    const s = newSession(CALDER);
    lightLamps(s);
    until(s, 'night');
    // Nothing else is to sound: no ship, no note of a lamp finding one.
    const strokes = (flat: { x: number; y: number; r: number }): number => {
      let n = 0;
      Object.assign(s.night!, { ships: [], flat });
      for (let i = 0; i < 24 * 30; i++) {
        fake.advance(1 / 30);
        const before = fake.started();
        (audio as unknown as { swing: (g: unknown, n: unknown, now: number) => void }).swing((audio as unknown as { graph: unknown }).graph, s.night, fake.ctx.currentTime);
        if (fake.started() > before) n++;
      }
      return n;
    };
    const bell = s.buildings.find((b) => b.kind === 'buoy')!;
    expect(strokes({ x: 400, y: 400, r: 120 })).toBeGreaterThanOrEqual(5);
    expect(strokes({ x: bell.x + 200, y: bell.y, r: 120 })).toBe(0);
    s.night!.ships = [];
    hold(s, s.night!.flat!);
    listen(fake, audio, s, 4, view, false);
    release(s);
    listen(fake, audio, s, 20, { ...view, paused: true }, false);
    expect(fake.endless()).toBe(fake.connected());
  });

  it('begins no new phrase while paused', () => {
    const { fake, audio } = open();
    const s = newSession(CAMPAIGN[1]!);
    listen(fake, audio, s, 20, view, false);
    const paused = { ...view, paused: true };
    listen(fake, audio, s, 12, paused, false);
    const before = fake.started();
    listen(fake, audio, s, 60, paused, false);
    expect(fake.started()).toBe(before);
    listen(fake, audio, s, 30, view, false);
    expect(fake.started()).toBeGreaterThan(before);
  });
});
