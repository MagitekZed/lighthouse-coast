// Pure music theory and timing: no AudioContext here, so all of it is tested headless.
import { PERIOD, TAU, WORLD_W } from '../game/tuning';

/** 60 bpm, so one turn of a lamp is one bar of eight beats. */
export const BEAT = PERIOD / 8;
/** Events wait for the next eighth of a beat at most. */
export const GRID = BEAT / 8;
/** Lateness, in grid steps, that still counts as on the grid. */
const ON_TIME = 0.06;

export const D4 = 62;
export const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PENTATONIC = [0, 3, 5, 7, 10];
const LANE_OCTAVE = [0, 1, -1];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mod = (a: number, n: number): number => ((a % n) + n) % n;

export const pitchClass = (note: number): number => mod(note, 12);

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** D minor pentatonic counted from the D above middle C. */
export const pentatonic = (step: number): number =>
  D4 + 12 * Math.floor(step / 5) + PENTATONIC[mod(step, 5)]!;

/** Step by build order, octave by the ship's lane. A tenth lamp is as high as it goes. */
export const lampNote = (order: number, lane: number): number =>
  pentatonic(mod(order, 10)) + 12 * LANE_OCTAVE[mod(lane, LANE_OCTAVE.length)]!;

/** A lamp that fails: its own note, and the two it falls to. Lit again, it climbs back the same way. */
export function failNotes(order: number): readonly [own: number, below: number, last: number] {
  const step = mod(order, 10);
  return [pentatonic(step), pentatonic(step - 1), pentatonic(step - 2)];
}

/** The Great Ship: the chord of her horn, on F; and the same chord climbing, when she is home. */
export const LINER = { horn: [41, 48, 53, 57], home: [53, 60, 65, 69, 72, 77] } as const;

/** A held lamp: its note, a suspension above it, and the third that resolves it. */
export function holdNotes(order: number): { note: number; sus: number; third: number } {
  const step = mod(order, 5);
  const note = pentatonic(step);
  const degree = DORIAN.indexOf(note - D4) + 2;
  return { note, sus: pentatonic(step + 2), third: D4 + 12 * Math.floor(degree / 7) + DORIAN[degree % 7]! };
}

/** Two lamps agreeing, struck as one: a third or a fourth, above the notes lamps and ships use. */
export function crossNotes(order: number): readonly [number, number] {
  const step = mod(order, 5);
  return [pentatonic(step) + 12, pentatonic(step + 2) + 12];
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

/** Which notes are in the air and since when, so that nothing adds up to a drone. */
export class Air {
  private readonly notes = new Map<number, { since: number; until: number }>();

  add(note: number, t: number, length: number): void {
    const old = this.notes.get(note);
    const joined = old && old.until > t ? old : { since: t, until: t };
    this.notes.set(note, { since: Math.min(joined.since, t), until: Math.max(joined.until, t + length) });
  }

  /** Seconds for which this note will have sounded without a break at `t`. */
  held(note: number, t: number): number {
    const n = this.notes.get(note);
    return n && n.until > t ? Math.max(0, t - n.since) : 0;
  }
}
