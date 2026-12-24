// The sounds that never stop: the sea, the pad and the single drift drone.
import type { Weather } from '../game/types';
import { Fader, type Graph } from './Graph';
import { CHORDS, hz } from './theory';

export interface Mood {
  readonly night: boolean;
  readonly weather: Weather;
  /** Share of ships that know their course. */
  readonly known: number;
  /** 0..1, the worst lost ship. */
  readonly worry: number;
}

const DETUNE = [-5, 4, 7];
const DRONE_NOTE = 38;
const SEA: Readonly<Record<Weather, { level: number; tone: number; foam: number }>> = {
  clear: { level: 0.2, tone: 480, foam: 0.03 },
  fog: { level: 0.16, tone: 230, foam: 0.004 },
  gale: { level: 0.36, tone: 760, foam: 0.075 },
};

export class Bed {
  private readonly pad: readonly { osc: OscillatorNode; gain: GainNode }[];
  private readonly fade: Record<'seaLevel' | 'seaTone' | 'foam' | 'padLevel' | 'padTone' | 'droneLevel' | 'droneTone' | 'droneBeat', Fader>;
  private chord = 0;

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
    const osc = (type: OscillatorType, freq: number, to: AudioNode): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.connect(to);
      o.start();
      return o;
    };

    const noise = g.noiseSource();
    const seaLevel = gain(0, g.sea);
    // Nothing below 40 Hz is heard; it would only push the limiter.
    const swell = gain(0.7, filter('highpass', 40, seaLevel));
    const seaTone = filter('lowpass', 480, swell);
    noise.connect(seaTone);
    const foam = gain(0, g.sea);
    const foamSwell = gain(0.5, foam);
    noise.connect(filter('bandpass', 2100, foamSwell));
    // Two slow waves that never quite line up.
    for (const [freq, depth] of [[0.083, 0.24], [0.131, 0.14]] as const) {
      osc('sine', freq, gain(depth, swell.gain)).connect(gain(depth, foamSwell.gain));
    }

    const padLevel = gain(0, g.music);
    const padTone = filter('lowpass', 500, padLevel);
    this.pad = CHORDS[0].map((note, i) => {
      const own = gain(1, padTone);
      const o = osc('triangle', hz(note), own);
      o.detune.value = DETUNE[i]!;
      return { osc: o, gain: own };
    });

    const droneLevel = gain(0, g.effects);
    const droneTone = filter('lowpass', 200, droneLevel);
    osc('sawtooth', hz(DRONE_NOTE), droneTone);
    const second = osc('sawtooth', hz(DRONE_NOTE), droneTone);

    this.fade = {
      seaLevel: new Fader(seaLevel.gain, 1.5),
      seaTone: new Fader(seaTone.frequency, 1.5),
      foam: new Fader(foam.gain, 1.5),
      padLevel: new Fader(padLevel.gain, 1.5),
      padTone: new Fader(padTone.frequency, 1.2),
      droneLevel: new Fader(droneLevel.gain, 0.5),
      droneTone: new Fader(droneTone.frequency, 0.5),
      droneBeat: new Fader(second.detune, 0.5),
    };
  }

  set(m: Mood, now: number): void {
    const sea = SEA[m.weather];
    const f = this.fade;
    f.seaLevel.to(sea.level * (m.night ? 1 : 0.75), now);
    f.seaTone.to(sea.tone, now);
    f.foam.to(sea.foam, now);
    f.padLevel.to(m.night ? 0.034 : 0.022, now);
    f.padTone.to(m.night ? 320 + 1000 * m.known : 900, now);
    f.droneLevel.to(0.085 * m.worry, now);
    f.droneTone.to(180 + 520 * m.worry, now);
    f.droneBeat.to(6 + 34 * m.worry, now);
  }

  /** One voice after another dips, moves and returns, so that the change is a tide and not a cut. */
  nextChord(t: number): void {
    this.chord = (this.chord + 1) % CHORDS.length;
    this.pad.forEach(({ osc, gain }, i) => {
      const at = t + i * 1.1;
      gain.gain.cancelScheduledValues(t);
      osc.frequency.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, at, 0.35);
      osc.frequency.setValueAtTime(hz(CHORDS[this.chord]![i]!), at + 2);
      gain.gain.setTargetAtTime(1, at + 2, 0.9);
    });
  }
}
