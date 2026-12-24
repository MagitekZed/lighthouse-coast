import { describe, expect, it } from 'vitest';
import type { UiSound, View } from '../app/view';
import { hold, newSession, release, step } from '../game/session';
import { CAMPAIGN } from '../game/maps';
import { DT } from '../game/tuning';
import { CoastAudio } from './CoastAudio';

const SOUNDS: readonly UiSound[] = [
  'hover', 'press', 'place', 'refuse', 'remove', 'tick', 'solved', 'dusk', 'dawn', 'won', 'lost',
];
const view: View = {
  screen: 'play', tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null,
  reach: null, paused: false, speed: 1,
  settings: { music: 1, effects: 1, reducedMotion: false, dimLight: false },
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
