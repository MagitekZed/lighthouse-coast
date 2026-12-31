// How soon will a lost ship strike? Asked of the sailing rule itself, so the warning is never wrong.
import type { Ship } from '../game/types';
import { inFlat, type Flat } from '../game/flat';
import { sail, type Sea } from '../game/ships';
import type { World } from '../game/world';

/** Seconds ahead that the warning looks. */
export const HORIZON = 7;
const STEP = 0.1;
/** Low and hollow far off, an octave or so higher at the rock. */
const RISE = [52, 53, 55, 57, 59, 60, 62, 65];

/** Seconds until this ship grounds if no light finds it, and flat water stays where it is; Infinity if not within the horizon. */
export function strikesIn(w: World, sea: Sea, ship: Readonly<Ship>, flat: Flat | null = null): number {
  if (ship.state !== 'sailing' || ship.fix > 0) return Infinity;
  const ghost: Ship = { ...ship, lit: false, heard: false, called: false };
  for (let t = STEP; t <= HORIZON; t += STEP) {
    ghost.flat = inFlat(flat, ghost);
    sail(w, sea, ghost, STEP);
    if (ghost.state === 'aground') return t;
    if (ghost.state !== 'sailing' || ghost.fix > 0) return Infinity;
  }
  return Infinity;
}

/** Real seconds between pulses, by the real seconds left. */
export const pulseGap = (left: number): number => Math.max(0.28, Math.min(1.4, 0.2 + left * 0.18));

export const pulseNote = (left: number): number =>
  RISE[Math.max(0, Math.min(RISE.length - 1, Math.floor((1 - left / HORIZON) * RISE.length)))]!;
