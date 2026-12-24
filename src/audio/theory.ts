// Pure music theory and timing: no AudioContext here, so all of it is tested headless.
import { PERIOD, TAU, WORLD_W } from '../game/tuning';

/** 60 bpm, so one turn of a lamp is one bar of eight beats. */
export const BEAT = PERIOD / 8;
/** Events wait for the next eighth of a beat at most. */
export const GRID = BEAT / 8;
/** Lateness, in grid steps, that still counts as on the grid. */
const ON_TIME = 0.06;

const D4 = 62;
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PENTATONIC = [0, 3, 5, 7, 10];
const LANE_OCTAVE = [0, 1, -1];

/** Four bars each: Dm, G over D, C, Am. */
export const CHORDS = [[50, 57, 65], [50, 59, 67], [48, 55, 64], [45, 60, 64]] as const;
export const CHORD_BEATS = 32;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mod = (a: number, n: number): number => ((a % n) + n) % n;

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** D minor pentatonic counted from the D above middle C. */
export const pentatonic = (step: number): number =>
  D4 + 12 * Math.floor(step / 5) + PENTATONIC[mod(step, 5)]!;

/** Step by build order, octave by the ship's lane. A tenth lamp is as high as it goes. */
export const lampNote = (order: number, lane: number): number =>
  pentatonic(mod(order, 10)) + 12 * LANE_OCTAVE[mod(lane, LANE_OCTAVE.length)]!;

/** A held lamp: its note, a suspension above it, and the third that resolves it. */
export function holdNotes(order: number): { note: number; sus: number; third: number } {
  const step = mod(order, 5);
  const note = pentatonic(step);
  const degree = DORIAN.indexOf(note - D4) + 2;
  return { note, sus: pentatonic(step + 2), third: D4 + 12 * Math.floor(degree / 7) + DORIAN[degree % 7]! };
}

/** Two rising notes, higher with each ship brought safely home in a row. */
export function homeNotes(streak: number): readonly [number, number] {
  const step = clamp(streak, 1, 8) - 1;
  return [pentatonic(step), pentatonic(step + 2)];
}

/** The next grid line at or after `now`; an event just past a line plays at once. */
export function quantise(now: number, origin: number): number {
  const k = (now - origin) / GRID;
  const line = k - Math.floor(k) < ON_TIME ? Math.floor(k) : Math.ceil(k);
  return Math.max(now, origin + line * GRID);
}

export const panAt = (x: number): number => clamp((x / WORLD_W) * 2 - 1, -1, 1) * 0.7;

/** Did the clock hand sweep past `facing` in (from, to]? */
export function handPassed(from: number, to: number, facing: number): boolean {
  if (to <= from) return false;
  const at = (mod(facing, TAU) / TAU) * PERIOD;
  return Math.floor((to - at) / PERIOD) > Math.floor((from - at) / PERIOD);
}

/** 0..1: how worrying a lost ship is. Open water forgives, so nearness to rock matters most. */
export function worry(lostFor: number, hazard: number): number {
  if (lostFor <= 0) return 0;
  return Math.min(1, lostFor / 4) * (0.3 + 0.7 * clamp(1 - (hazard - 6) / 110, 0, 1));
}
