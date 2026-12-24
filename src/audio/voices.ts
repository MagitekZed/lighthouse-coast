// One-shot voices. Each builds its nodes, plays once and is freed by Graph.sweep.
import type { Bus, Graph } from './Graph';
import { hz } from './theory';

/** Struck glass: a sine whose bright FM edge dies long before the tone does. */
export function glass(g: Graph, t: number, note: number, pan: number, level: number, bright = false): void {
  const v = g.voice('effects', pan, t);
  if (!v) return;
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
  const f = hz(note);
  const amp = v.strike(level, 0.012, decay);
  v.osc('sine', f, amp);
  v.osc('triangle', f * 2, v.strike(0.16, 0.012, decay * 0.4, amp));
  v.finish(t + decay + 0.05);
}

export function horn(g: Graph, t: number, pan: number): void {
  const v = g.voice('effects', pan, t, true);
  if (!v) return;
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

export const knell = (g: Graph, t: number, pan: number): void =>
  bell(g, 'knell', t, pan, 50, 0.17, true, [[0.5, 0.5, 8], [1, 1, 7], [1.19, 0.5, 5], [1.5, 0.3, 4], [2, 0.4, 3], [2.66, 0.18, 1.6]]);

export const buoyBell = (g: Graph, t: number, pan: number): void =>
  bell(g, 'effects', t, pan, 69, 0.07, false, [[1, 1, 2.4], [2.76, 0.35, 1.2], [5.4, 0.1, 0.4]]);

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

const HOLD = 0.55;

export interface HoldTone {
  /** Quieten while paused. */
  hush(on: boolean, now: number): void;
  resolve(now: number): void;
}

/** The keeper's hand: a warm suspended pair over a breath of burning oil. */
export function holdTone(
  g: Graph, t: number, pan: number, notes: { note: number; sus: number; third: number },
): HoldTone | null {
  const v = g.voice('effects', pan, t, true);
  if (!v) return null;
  const amp = v.gain(0);
  amp.gain.setTargetAtTime(HOLD, t, 0.09);
  const warm = v.filter('lowpass', 950, 0.4, amp);
  v.osc('triangle', hz(notes.note), v.gain(0.075, warm));
  v.osc('sine', hz(notes.note - 12), v.gain(0.045, warm));
  const upper = v.osc('triangle', hz(notes.sus), v.gain(0.03, warm));
  v.hiss(v.filter('bandpass', 3600, 0.7, v.gain(0.022, amp)));
  let quiet = false;
  return {
    hush(on, now) {
      if (on === quiet) return;
      quiet = on;
      amp.gain.setTargetAtTime(on ? HOLD * 0.15 : HOLD, now, 0.2);
    },
    resolve(now) {
      upper.frequency.setTargetAtTime(hz(notes.third), now, 0.03);
      amp.gain.cancelScheduledValues(now);
      amp.gain.setTargetAtTime(0, now + 0.12, 0.3);
      v.finish(now + 2.4);
    },
  };
}
