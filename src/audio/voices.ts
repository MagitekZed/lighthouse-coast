// One-shot voices. Each builds its nodes, plays once and is freed by Graph.sweep.
import type { Bus, Graph, Voice } from './Graph';
import type { Tone } from './phrases';
import { hz } from './theory';

/** Struck glass: a sine whose bright FM edge dies long before the tone does. */
export function glass(g: Graph, t: number, note: number, pan: number, level: number, bright = false, matters = false): void {
  const v = g.voice('effects', pan, t, matters);
  if (!v) return;
  g.air.add(note, t, 3.4);
  const f = hz(note);
  const carrier = v.osc('sine', f, v.strike(level * Math.min(1, Math.sqrt(400 / f)), 0.006, 2.4));
  const edge = v.gain(0, carrier.frequency);
  edge.gain.setValueAtTime(f * (bright ? 1.1 : 1.6), t);
  edge.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.5);
  v.osc('sine', f * (bright ? 5.4 : 3.5), edge);
  v.finish(t + 2.45);
}

/** Warm rounded note: plucks, arrivals and chimes. */
export function mellow(
  g: Graph, t: number, note: number, pan: number, level: number, decay: number, bus: Bus = 'effects', matters = false,
): void {
  const v = g.voice(bus, pan, t, matters);
  if (!v) return;
  g.air.add(note, t, decay + 0.3);
  const f = hz(note);
  const amp = v.strike(level, 0.012, decay);
  v.osc('sine', f, amp);
  v.osc('triangle', f * 2, v.strike(0.16, 0.012, decay * 0.4, amp));
  v.finish(t + decay + 0.05);
}

export function horn(g: Graph, t: number, pan: number): void {
  const v = g.voice('effects', pan, t, true);
  if (!v) return;
  // Its overtones ring on E and A.
  for (const n of [45, 57, 64]) g.air.add(n, t, 2.4);
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(0.17, t + 0.3);
  amp.gain.setValueAtTime(0.17, t + 1.1);
  amp.gain.setTargetAtTime(0, t + 1.1, 0.22);
  const tone = v.filter('lowpass', 170, 0.5, amp);
  tone.frequency.setTargetAtTime(560, t, 0.25);
  tone.frequency.setTargetAtTime(200, t + 1.1, 0.2);
  v.osc('sawtooth', hz(45), tone);
  v.osc('sawtooth', hz(45) * 1.004, tone);
  v.finish(t + 2.6);
}

/** The harbour's own horn, far off and low: the first note of the mode, with its octave over it. It asks for nothing. */
export function harbourHorn(g: Graph, t: number, pan: number): void {
  const v = g.voice('effects', pan, t);
  if (!v) return;
  for (const n of [38, 50]) g.air.add(n, t, 2.4);
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(0.085, t + 0.45);
  amp.gain.setTargetAtTime(0, t + 1.2, 0.34);
  const tone = v.filter('lowpass', 240, 0.4, amp);
  v.osc('sawtooth', hz(38), v.gain(0.5, tone));
  v.osc('triangle', hz(50), tone);
  v.osc('triangle', hz(50) * 1.003, v.gain(0.5, tone));
  v.finish(t + 3);
}

/** The Great Ship's own horn: four notes from one deep throat, slow to open and slow to close. Lower and rounder than a ship aground. */
export function linerHorn(g: Graph, t: number, pan: number, notes: readonly number[], level: number): void {
  const v = g.voice('effects', pan, t, true);
  if (!v) return;
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + 0.6);
  amp.gain.setTargetAtTime(level * 0.75, t + 0.6, 0.6);
  amp.gain.setTargetAtTime(0, t + 2.2, 0.36);
  const tone = v.filter('lowpass', 140, 0.4, amp);
  tone.frequency.setTargetAtTime(460, t, 0.4);
  tone.frequency.setTargetAtTime(170, t + 2.1, 0.3);
  notes.forEach((n, i) => {
    g.air.add(n, t, 3.2);
    const part = v.gain([0.6, 0.45, 0.4, 0.25][i] ?? 0.2, tone);
    for (const cents of [-3, 3]) v.osc(i < 2 ? 'sawtooth' : 'triangle', hz(n), part).detune.value = cents;
  });
  v.finish(t + 4.4);
}

/** One great wave under everything: it gathers, breaks and draws back. */
export function surge(g: Graph, t: number, level: number): void {
  const v = g.voice('effects', 0, t, true);
  if (!v) return;
  const length = 5.6;
  const rise = (peak: number, curve: Float32Array<ArrayBuffer>): GainNode => {
    const env = v.gain(0, v.gain(peak));
    env.gain.setValueCurveAtTime(curve, t, length);
    return env;
  };
  const water = v.filter('lowpass', 130, 0.5, rise(level, LATE));
  water.frequency.setValueAtTime(130, t);
  water.frequency.exponentialRampToValueAtTime(900, t + length * 0.6);
  water.frequency.exponentialRampToValueAtTime(200, t + length);
  v.hiss(water);
  // The first note of the mode, felt more than heard.
  for (const [note, part] of [[38, 0.3], [50, 0.12]] as const) {
    g.air.add(note, t, length);
    v.osc('sine', hz(note), rise(level * part, SLOW));
  }
  v.finish(t + length + 0.05);
}

function bell(
  g: Graph, bus: Bus, t: number, pan: number, note: number, level: number, matters: boolean,
  partials: readonly (readonly [ratio: number, amp: number, decay: number])[],
): void {
  const v = g.voice(bus, pan, t, matters);
  if (!v) return;
  for (const [ratio, amp, decay] of partials) {
    v.osc('sine', hz(note) * ratio, v.strike(level * amp, 0.008, decay));
  }
  v.finish(t + Math.max(...partials.map((p) => p[2])) + 0.05);
}

export const knell = (g: Graph, t: number, pan: number, note = 50): void =>
  bell(g, 'knell', t, pan, note, 0.17, true, [[0.5, 0.5, 8], [1, 1, 7], [1.19, 0.5, 5], [1.5, 0.3, 4], [2, 0.4, 3], [2.66, 0.18, 1.6]]);

/** `level`: 1 when it tells a ship her course, less when it only rings to itself. */
export const buoyBell = (g: Graph, t: number, pan: number, level = 1): void =>
  bell(g, 'effects', t, pan, 69, 0.07 * level, false, [[1, 1, 2.4], [2.76, 0.35, 1.2], [5.4, 0.1, 0.4]]);
/** The same bell close by: fuller below, and more of the clapper in it. */
export const wokenBell = (g: Graph, t: number, pan: number): void =>
  bell(g, 'effects', t, pan, 69, 0.1, false, [[0.5, 0.45, 2.8], [1, 1, 2.6], [2.76, 0.5, 1.4], [5.4, 0.24, 0.6]]);

/** Rope drawn tight: three short creaks, each higher, and the knot pulled home. */
export function rope(g: Graph, t: number, pan: number): void {
  const v = g.voice('effects', pan, t);
  if (!v) return;
  const creak = v.filter('bandpass', 520, 5);
  const pulls = v.gain(0, creak);
  [0, 0.09, 0.17].forEach((at, i) => {
    pulls.gain.setValueAtTime(0, t + at);
    pulls.gain.linearRampToValueAtTime(0.16, t + at + 0.035);
    pulls.gain.linearRampToValueAtTime(0, t + at + 0.075);
    creak.frequency.setValueAtTime(520 + 190 * i, t + at);
  });
  v.hiss(pulls);
  v.osc('triangle', hz(55), v.strike(0.12, 0.004, 0.22, v.out, t + 0.24), t + 0.24);
  v.finish(t + 0.5);
}

/** A ship comes in sight with nobody aboard: her timbers, and the notes of a homecoming the wrong way round, each sinking as it dies. */
export function adrift(g: Graph, t: number, pan: number, notes: readonly number[]): void {
  const v = g.voice('effects', pan, t, true);
  if (!v) return;
  const timber = v.filter('bandpass', 190, 8);
  const sway = v.gain(0, timber);
  for (const at of [0, 1.7]) {
    sway.gain.setValueAtTime(0, t + at);
    sway.gain.linearRampToValueAtTime(0.42, t + at + 0.5);
    sway.gain.linearRampToValueAtTime(0, t + at + 1.3);
    timber.frequency.setValueAtTime(190, t + at);
    timber.frequency.linearRampToValueAtTime(270, t + at + 1.3);
  }
  v.hiss(sway);
  notes.forEach((note, i) => {
    const at = t + 0.5 + i * 1.25;
    g.air.add(note, at, 2.6);
    const amp = v.strike(0.045, 0.09, 2.6, v.out, at);
    // A little apart, so that they beat; and by the end they are neither one note nor the next.
    for (const cents of [-7, 7]) {
      const tone = v.osc('sine', hz(note), amp, at);
      tone.detune.setValueAtTime(cents, at);
      tone.detune.linearRampToValueAtTime(cents - 60, at + 2.6);
    }
  });
  v.finish(t + 0.5 + (notes.length - 1) * 1.25 + 2.7);
}

/** A knuckle on wood. */
export function knock(g: Graph, t: number, freq: number, level: number): void {
  const v = g.voice('ui', 0, t);
  if (!v) return;
  const body = v.osc('triangle', freq, v.strike(level, 0.003, 0.16));
  body.frequency.setValueAtTime(freq, t);
  body.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.09);
  v.hiss(v.filter('lowpass', 1100, 0.5, v.strike(level * 0.5, 0.002, 0.04)));
  v.finish(t + 0.2);
}

/** A tiny escapement click. */
export function click(g: Graph, t: number, freq: number, level: number, bus: Bus = 'ui'): void {
  const v = g.voice(bus, 0, t);
  if (!v) return;
  v.osc('sine', freq, v.strike(level, 0.002, 0.045));
  v.finish(t + 0.06);
}

/** Water or air moving past: noise swept from one tone to another. */
export function wash(g: Graph, t: number, pan: number, level: number, from: number, to: number, length: number): void {
  const v = g.voice('effects', pan, t);
  if (!v) return;
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + length * 0.4);
  amp.gain.linearRampToValueAtTime(0, t + length);
  const tone = v.filter('lowpass', from, 0.5, amp);
  tone.frequency.setValueAtTime(from, t);
  tone.frequency.exponentialRampToValueAtTime(to, t + length);
  v.hiss(tone);
  v.finish(t + length + 0.02);
}

/** A hull knocking on wood somewhere out in the dark. Short, so that pulses stay apart. */
export function pulse(g: Graph, t: number, note: number, pan: number, level: number): Voice | null {
  const v = g.voice('effects', pan, t, true);
  if (!v) return null;
  g.air.add(note, t, 0.8);
  const f = hz(note);
  v.osc('sine', f, v.strike(level, 0.014, 0.42));
  v.osc('triangle', f * 2, v.strike(level * 0.3, 0.01, 0.2));
  v.osc('sine', f * 4, v.strike(level * 0.16, 0.006, 0.09));
  v.finish(t + 0.45);
  return v;
}

// ── Music ────────────────────────────────────────────────────────────────────
/** From nothing up to one at `rise` of the way, and all the way back to nothing. */
function arch(rise: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(65);
  for (let i = 0; i < curve.length; i++) {
    const k = i / 64;
    curve[i] = k < rise ? Math.sin((k / rise) * Math.PI / 2) ** 2 : Math.cos(((k - rise) / (1 - rise)) * Math.PI / 2) ** 2.6;
  }
  return curve;
}
const SLOW = arch(0.38);
const BREATH = arch(0.2);
const LATE = arch(0.6);

/** Seconds for which a note lingers in the reverb. */
const TAIL = 0.6;

/** Would this note, on top of what is already ringing, become a drone? */
export const drones = (g: Graph, t: number, note: number, length: number): boolean =>
  Math.max(g.air.held(note, t), g.air.held(note + 12, t)) + length + TAIL > 7;

/** One note of a phrase. Every timbre dies away by itself within `length`. */
export function sing(g: Graph, t: number, { note, length, level, pan, timbre }: Tone): void {
  const v = g.voice('music', pan, t);
  if (!v) return;
  // The first overtone is loud enough to be a note of its own.
  g.air.add(note, t, length + TAIL);
  g.air.add(note + 12, t, length);
  const f = hz(note);
  // High notes carry further than low ones.
  const loud = level * Math.min(1.3, Math.sqrt(300 / f)) * 1.4;
  const shaped = (peak: number, curve: Float32Array<ArrayBuffer>, dest: AudioNode = v.out): GainNode => {
    const env = v.gain(0, v.gain(peak, dest));
    env.gain.setValueCurveAtTime(curve, t, length);
    return env;
  };
  const chorus = (type: OscillatorType, cents: number, dest: AudioNode): void => {
    for (const d of [-cents, cents]) v.osc(type, f, dest).detune.value = d;
  };
  const opening = (from: number, to: number, dest: AudioNode, rise: number): BiquadFilterNode => {
    const tone = v.filter('lowpass', from, 0.4, dest);
    tone.frequency.setValueAtTime(from, t);
    tone.frequency.linearRampToValueAtTime(to, t + length * rise);
    tone.frequency.linearRampToValueAtTime(from, t + length);
    return tone;
  };
  switch (timbre) {
    case 'felt': {
      const amp = v.strike(0.085 * loud, 0.014, length);
      v.osc('sine', f, amp);
      v.osc('triangle', f * 2, v.strike(0.18, 0.012, length * 0.35, amp));
      break;
    }
    case 'harp': {
      const tone = v.filter('lowpass', f * 6, 0.6, v.strike(0.09 * loud, 0.004, length));
      tone.frequency.setValueAtTime(f * 6, t);
      tone.frequency.setTargetAtTime(f * 1.4, t, 0.22);
      chorus('triangle', 3, v.gain(0.5, tone));
      break;
    }
    case 'reed':
      chorus('sawtooth', 5, opening(f * 1.3, f * 3.6, shaped(0.026 * loud, BREATH), 0.3));
      break;
    case 'whistle': {
      const amp = shaped(0.055 * loud, BREATH);
      const body = v.osc('sine', f, amp);
      body.detune.setValueAtTime(-35, t);
      body.detune.linearRampToValueAtTime(0, t + 0.14);
      // The player's breath starts to tremble only once the note is settled.
      const tremble = v.gain(0, body.detune);
      tremble.gain.setValueAtTime(0, t + length * 0.3);
      tremble.gain.linearRampToValueAtTime(11, t + length * 0.6);
      v.osc('sine', 4.7, tremble);
      v.osc('sine', f * 2, v.gain(0.13, amp));
      v.hiss(v.filter('bandpass', f * 2, 3, v.gain(0.3, amp)));
      break;
    }
    case 'bow':
      chorus('triangle', 6, opening(f, f * 4.5, shaped(0.034 * loud, SLOW), 0.45));
      break;
    case 'air':
      chorus('sine', 3, shaped(0.034 * loud, SLOW));
      v.osc('sine', f * 2, shaped(0.012 * loud, LATE));
      v.osc('sine', f * 3, shaped(0.005 * loud, SLOW));
      break;
  }
  v.finish(t + length + 0.05);
}

// ── The keeper's hand ────────────────────────────────────────────────────────
const HOLD = 0.55;
/** After the first warmth: which note is touched next, and how many seconds later. */
const TOUCHES: readonly (readonly [part: 'low' | 'note' | 'sus' | 'high', wait: number])[] =
  [['sus', 4.5], ['low', 5], ['high', 4], ['note', 5.5], ['sus', 6], ['high', 4.5], ['low', 5.5]];

export interface HoldTone {
  /** Called every frame: a long hold is touched now and then, never droned. */
  tend(now: number): void;
  /** Quieten while paused. */
  hush(on: boolean, now: number): void;
  resolve(now: number): void;
}

/** A warm suspended pair that fades by itself, over a breath of burning oil that stays. */
export function holdTone(
  g: Graph, t: number, pan: number, notes: { note: number; sus: number; third: number },
): HoldTone | null {
  const v = g.voice('effects', pan, t, true);
  if (!v) return null;
  const breath = v.gain(0);
  breath.gain.setTargetAtTime(HOLD, t, 0.09);
  v.hiss(v.filter('bandpass', 3600, 0.7, v.gain(0.022, breath)));

  const pitch = { low: notes.note - 12, note: notes.note, sus: notes.sus, high: notes.note + 12 };
  let ringing: Voice[] = [];
  const touch = (at: number, note: number, level: number, length: number, matters = false): void => {
    const w = !matters && drones(g, at, note, length) ? null : g.voice('effects', pan, at, matters);
    if (!w) return;
    g.air.add(note, at, length);
    const f = hz(note);
    const amp = w.gain(0);
    amp.gain.setTargetAtTime(level, at, 0.07);
    amp.gain.setTargetAtTime(0, at + 0.5, length / 7);
    w.osc('triangle', f, w.filter('lowpass', 950, 0.4, amp));
    w.finish(at + length);
    ringing = [...ringing.filter((x) => x.end > at), w];
  };
  touch(t, pitch.note, 0.05, 3.6, true);
  touch(t, pitch.low, 0.026, 3.6);
  touch(t + 0.02, pitch.sus, 0.022, 3.2);

  let quiet = false;
  let count = 0;
  let next = t + TOUCHES[0]![1];
  return {
    tend(now) {
      if (quiet || now < next) return;
      touch(now, pitch[TOUCHES[count % TOUCHES.length]![0]], 0.026, 2.6);
      count++;
      next = now + TOUCHES[count % TOUCHES.length]![1];
    },
    hush(on, now) {
      if (on === quiet) return;
      quiet = on;
      next = Math.max(next, now + 1);
      breath.gain.setTargetAtTime(on ? HOLD * 0.15 : HOLD, now, 0.2);
    },
    resolve(now) {
      for (const w of ringing) if (w.end > now) w.cut(now);
      touch(now, pitch.note, 0.036, 2.2, true);
      touch(now + 0.06, notes.third, 0.034, 2.4, true);
      breath.gain.cancelScheduledValues(now);
      breath.gain.setTargetAtTime(0, now + 0.12, 0.3);
      v.finish(now + 2.4);
    },
  };
}
