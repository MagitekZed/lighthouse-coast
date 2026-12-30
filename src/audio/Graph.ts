// The mixing desk: buses, reverb, limiter, and the bookkeeping that frees every voice.
import { Air } from './theory';

export type Bus = 'music' | 'effects' | 'ui' | 'knell';

const MAX_VOICES = 24;
/** The music may never crowd out what the coast has to say. */
const MAX_WITH_MUSIC = 16;
/** How much of each bus reaches the reverb. The knell rings dry so that it can bypass the duck. */
const SEND: Readonly<Record<Bus, number>> = { music: 0.7, effects: 0.65, ui: 0.08, knell: 0 };

/** Moves a parameter smoothly, touching it only when the target really changes. */
export class Fader {
  private last = NaN;
  constructor(private readonly param: AudioParam, private readonly tau: number) {}
  to(value: number, now: number): void {
    if (Math.abs(value - this.last) <= 0.01 * Math.abs(this.last)) return;
    this.last = value;
    this.param.cancelScheduledValues(now);
    this.param.setTargetAtTime(value, now, this.tau);
  }
}

/** One sounding event: every node it owns stops and disconnects together. */
export class Voice {
  readonly out: GainNode;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  end = Infinity;
  cutShort = false;

  constructor(
    private readonly ctx: BaseAudioContext, private readonly noise: AudioBuffer,
    dest: AudioNode, pan: number, readonly t: number,
  ) {
    const panner = this.own(ctx.createStereoPanner(), dest);
    panner.pan.value = pan;
    this.out = this.gain(1, panner);
  }

  private own<T extends AudioNode>(node: T, dest: AudioNode | AudioParam): T {
    if (dest instanceof AudioParam) node.connect(dest);
    else node.connect(dest);
    this.nodes.push(node);
    return node;
  }

  gain(value: number, dest: AudioNode | AudioParam = this.out): GainNode {
    const g = this.own(this.ctx.createGain(), dest);
    g.gain.value = value;
    return g;
  }

  filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode = this.out): BiquadFilterNode {
    const f = this.own(this.ctx.createBiquadFilter(), dest);
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  osc(type: OscillatorType, freq: number, dest: AudioNode | AudioParam, at = this.t): OscillatorNode {
    const o = this.own(this.ctx.createOscillator(), dest);
    o.type = type;
    o.frequency.value = freq;
    o.start(at);
    this.sources.push(o);
    return o;
  }

  hiss(dest: AudioNode, at = this.t): void {
    const n = this.own(this.ctx.createBufferSource(), dest);
    n.buffer = this.noise;
    n.loop = true;
    n.start(at, Math.random() * this.noise.duration);
    this.sources.push(n);
  }

  /** Quick rise, then a fall of 60 dB over `decay` seconds. Returns when it is silent. */
  strike(peak: number, attack: number, decay: number, dest: AudioNode = this.out, at = this.t): GainNode {
    const g = this.gain(0, dest);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(peak * 0.001, at + attack + decay);
    return g;
  }

  finish(at: number): void {
    this.end = at;
    for (const s of this.sources) s.stop(at);
  }

  cut(now: number): void {
    this.cutShort = true;
    this.out.gain.setTargetAtTime(0, now, 0.02);
    this.finish(Math.min(this.end, now + 0.15));
  }

  free(): void {
    for (const n of this.nodes) n.disconnect();
  }
}

export class Graph {
  readonly sea: GainNode;
  readonly air = new Air();
  private readonly bus: Readonly<Record<Bus, GainNode>>;
  private readonly duckGain: GainNode;
  private readonly noise: AudioBuffer;
  private readonly volumes: { music: Fader; effects: readonly Fader[] };
  private voices: Voice[] = [];
  /** Until when everything is held down. */
  private ducked = 0;

  constructor(readonly ctx: BaseAudioContext) {
    this.noise = noiseLoop(ctx);
    const gain = (value: number, ...to: AudioNode[]): GainNode => {
      const g = ctx.createGain();
      g.gain.value = value;
      for (const n of to) g.connect(n);
      return g;
    };

    // Compressor first; the shaper is a ceiling for the few ms its attack lets through.
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = softCeiling();
    ceiling.connect(ctx.destination);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    limiter.connect(gain(0.7, ceiling));

    this.duckGain = gain(1, limiter);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx);
    reverb.connect(this.duckGain);
    // Low notes would turn the reverb to mud.
    const thin = ctx.createBiquadFilter();
    thin.type = 'highpass';
    thin.frequency.value = 160;
    thin.connect(reverb);

    const make = (b: Bus): GainNode => gain(0, b === 'knell' ? limiter : this.duckGain, gain(SEND[b], thin));
    this.bus = { music: make('music'), effects: make('effects'), ui: make('ui'), knell: make('knell') };
    this.sea = gain(0, limiter);
    const { music, effects, ui, knell } = this.bus;
    this.volumes = {
      music: new Fader(music.gain, 0.15),
      effects: [effects, ui, knell, this.sea].map((n) => new Fader(n.gain, 0.15)),
    };
  }

  get music(): AudioNode { return this.bus.music; }
  get effects(): AudioNode { return this.bus.effects; }
  /** Voices sounding now, for the cap and for leak checks. */
  get count(): number { return this.voices.filter((v) => !v.cutShort).length; }

  setVolumes(music: number, effects: number, now: number): void {
    this.volumes.music.to(music, now);
    for (const f of this.volumes.effects) f.to(effects, now);
  }

  /** Everything but the sea and the knell falls away, and returns after `length`. */
  duck(t: number, length: number): void {
    const p = this.duckGain.gain;
    // A second loss may not cut short the silence of a graver one.
    this.ducked = Math.max(this.ducked, t + length);
    p.cancelScheduledValues(t);
    p.setTargetAtTime(0.1, t, 0.12);
    p.setTargetAtTime(1, this.ducked, 1);
  }

  /** At the cap, ornaments are dropped and anything that `matters` takes the oldest voice. */
  voice(bus: Bus, pan: number, t: number, matters = false): Voice | null {
    if (bus === 'music' && this.count >= MAX_WITH_MUSIC) return null;
    if (this.count >= MAX_VOICES) {
      if (!matters) return null;
      this.voices.find((v) => !v.cutShort && v.end < Infinity)?.cut(this.ctx.currentTime);
    }
    const v = new Voice(this.ctx, this.noise, this.bus[bus], pan, t);
    this.voices.push(v);
    return v;
  }

  /** A looping noise source for the sea bed. */
  noiseSource(): AudioBufferSourceNode {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    n.start();
    return n;
  }

  /** Free finished voices. Polled, so nothing depends on `ended` events arriving. */
  sweep(now: number): void {
    if (!this.voices.some((v) => v.end < now)) return;
    this.voices = this.voices.filter((v) => {
      if (v.end >= now) return true;
      v.free();
      return false;
    });
  }
}

/** Pink-ish stereo noise whose tail is folded into its head, so that the loop has no seam. */
function noiseLoop(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const n = Math.floor(rate * 7);
  const fade = Math.floor(rate * 0.5);
  const buffer = ctx.createBuffer(2, n, rate);
  for (let c = 0; c < 2; c++) {
    const raw = new Float32Array(n + fade);
    let a = 0;
    let b = 0;
    let d = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099;
      b = 0.963 * b + w * 0.2965;
      d = 0.57 * d + w * 1.0527;
      raw[i] = (a + b + d + w * 0.1848) * 0.12;
    }
    const data = buffer.getChannelData(c);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / fade);
      data[i] = raw[i]! * Math.sqrt(k) + (k < 1 ? raw[n + i]! * Math.sqrt(1 - k) : 0);
      mean += data[i]! / n;
    }
    for (let i = 0; i < n; i++) data[i]! -= mean;
  }
  return buffer;
}

/** A dark, still room: decaying noise that dulls as it fades. */
function impulse(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 2.6);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      y += (Math.random() * 2 - 1 - y) * (0.5 - 0.42 * k);
      data[i] = y * Math.exp(-6.2 * k) * Math.min(1, i / 400);
    }
  }
  return buffer;
}

/** Straight up to 0.7, then bending so that nothing passes 0.95. */
function softCeiling(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1;
    const a = Math.abs(x);
    curve[i] = a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  }
  return curve;
}
