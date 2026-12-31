// The one sound that never stops: the sea.
import type { Weather } from '../game/types';
import { Fader, type Graph } from './Graph';

/** `storm` is a gale that has broken: the Great Storm, from the turn of the tide to dawn. */
type Sky = Weather | 'storm';
const SEA: Readonly<Record<Sky, { level: number; tone: number; foam: number }>> = {
  clear: { level: 0.2, tone: 480, foam: 0.03 },
  fog: { level: 0.16, tone: 230, foam: 0.004 },
  gale: { level: 0.36, tone: 760, foam: 0.075 },
  storm: { level: 0.5, tone: 980, foam: 0.12 },
};

/** What is left of the sea over flat water. */
const HUSH = 0.45;

export class Bed {
  private readonly fade: Record<'level' | 'tone' | 'foam', Fader>;

  constructor(g: Graph) {
    const { ctx } = g;
    const gain = (value: number, to: AudioNode | AudioParam): GainNode => {
      const n = ctx.createGain();
      n.gain.value = value;
      if (to instanceof AudioParam) n.connect(to);
      else n.connect(to);
      return n;
    };
    const filter = (type: BiquadFilterType, freq: number, to: AudioNode): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = 0.4;
      f.connect(to);
      return f;
    };

    const noise = g.noiseSource();
    const level = gain(0, g.sea);
    // Nothing below 40 Hz is heard; it would only push the limiter.
    const swell = gain(0.7, filter('highpass', 40, level));
    const tone = filter('lowpass', 480, swell);
    noise.connect(tone);
    const foam = gain(0, g.sea);
    const foamSwell = gain(0.5, foam);
    noise.connect(filter('bandpass', 2100, foamSwell));
    // Two slow waves that never quite line up.
    for (const [freq, depth] of [[0.083, 0.24], [0.131, 0.14]] as const) {
      const wave = ctx.createOscillator();
      wave.frequency.value = freq;
      wave.connect(gain(depth, swell.gain));
      wave.connect(gain(depth, foamSwell.gain));
      wave.start();
    }

    this.fade = {
      level: new Fader(level.gain, 1.5),
      tone: new Fader(tone.frequency, 1.5),
      foam: new Fader(foam.gain, 1.5),
    };
  }

  /** `hush`: the light in hand is on flat water, and the sea falls quiet with it. */
  set(weather: Sky, night: boolean, now: number, hush = false): void {
    const sea = SEA[weather];
    this.fade.level.to(sea.level * (hush ? HUSH : night ? 1 : 0.75), now);
    this.fade.tone.to(sea.tone, now);
    this.fade.foam.to(hush ? 0 : sea.foam, now);
  }
}
