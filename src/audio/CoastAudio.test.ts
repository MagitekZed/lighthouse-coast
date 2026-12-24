import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UiSound, View } from '../app/view';
import { hold, newSession, release, step } from '../game/session';
import { CAMPAIGN } from '../game/maps';
import { DT } from '../game/tuning';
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
