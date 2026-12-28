import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UiSound, View } from '../app/view';
import type { GiftId } from '../game/gifts';
import { hold, lash, lightLamps, newSession, place, release, step, type Session } from '../game/session';
import { at, calm, coast, until } from '../game/testkit';
import { CAMPAIGN } from '../game/maps';
import { DT } from '../game/tuning';
import type { SimEvent } from '../game/types';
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
