// The authoritative rule for what is lit. The renderer draws the same emitters
// against the same occluders; if the picture ever disagrees, this file wins.
import type { Building, BuildKind, Edge, Emitter, LensKind, NightDef } from './types';
import { FOG_RANGE, LENS, MIRROR, OMEGA, TAU } from './tuning';
import { lineOfSight } from './geometry';

/** Where the clockwork puts a lamp at time t: its facing at nightfall, turned. */
export const clockBearing = (facing: number, t: number): number => facing + OMEGA * t;

export const rangeFactor = (night: NightDef): number => (night.weather === 'fog' ? FOG_RANGE : 1);

/** Beams at one moment, packed flat because the forecast asks about them a million times. */
export interface Beams {
  /** STRIDE numbers a beam: x, y, range squared, cosine of the half arc, direction x, y. */
  readonly data: Float64Array;
  /** Per beam, the ridge edges that could come between it and a ship. */
  readonly occluders: readonly (readonly Edge[])[];
  /** Per beam, which of the emitters throws it. */
  readonly from: readonly number[];
}
const STRIDE = 6;

export function packBeams(emitters: readonly Emitter[], occluders: (e: Emitter) => readonly Edge[]): Beams {
  const data: number[] = [];
  const blocks: (readonly Edge[])[] = [];
  const from: number[] = [];
  emitters.forEach((e, i) => {
    if (!e.on) return;
    for (let k = 0; k < e.beams; k++) {
      const a = e.bearing + (k * TAU) / e.beams;
      data.push(e.x, e.y, e.range * e.range, Math.cos(e.halfArc), Math.cos(a), Math.sin(a));
      blocks.push(occluders(e));
      from.push(i);
    }
  });
  return { data: Float64Array.from(data), occluders: blocks, from };
}

/** Is this point in any of the beams, with nothing in the way? `by` collects every emitter it is lit by. */
export function litBy(beams: Beams, x: number, y: number, by?: number[]): boolean {
  const d = beams.data;
  let lit = false;
  for (let i = 0, k = 0; i < d.length; i += STRIDE, k++) {
    const dx = x - d[i]!;
    const dy = y - d[i + 1]!;
    const d2 = dx * dx + dy * dy;
    if (d2 > d[i + 2]!) continue;
    if (dx * d[i + 4]! + dy * d[i + 5]! < d[i + 3]! * Math.sqrt(d2)) continue;
    if (!lineOfSight(d[i]!, d[i + 1]!, x, y, beams.occluders[k]!)) continue;
    if (!by) return true;
    lit = true;
    if (by.at(-1) !== beams.from[k]) by.push(beams.from[k]!);
  }
  return lit;
}

export const inBeam = (e: Emitter, x: number, y: number): boolean =>
  litBy(packBeams([{ ...e, on: true }], () => []), x, y);

export const lights = (e: Emitter, x: number, y: number, occluders: readonly Edge[]): boolean =>
  litBy(packBeams([e], () => occluders), x, y);

export interface Shine {
  readonly beams: number;
  readonly halfArc: number;
  readonly range: number;
}
/** What a lamp or a mirror throws tonight. */
export function shineOf(kind: BuildKind, lens: LensKind, night: NightDef): Shine {
  const spec = kind === 'lamp' ? LENS[lens] : { beams: 1, ...MIRROR };
  return { beams: spec.beams, halfArc: spec.halfArc, range: spec.range * rangeFactor(night) };
}

/** Lamps first, then mirrors: the order updateMirrors relies on. */
export function makeEmitters(buildings: readonly Building[], night: NightDef): Emitter[] {
  const lamps: Emitter[] = [];
  const mirrors: Emitter[] = [];
  for (const b of buildings) {
    if (b.kind !== 'lamp' && b.kind !== 'mirror') continue;
    (b.kind === 'lamp' ? lamps : mirrors).push({
      id: b.id,
      kind: b.kind,
      x: b.x,
      y: b.y,
      bearing: b.facing,
      prevBearing: b.facing,
      ...shineOf(b.kind, b.lens, night),
      on: b.kind === 'lamp' && b.fuelled,
      glow: 0,
      held: false,
    });
  }
  return [...lamps, ...mirrors];
}

/** A mirror throws light for exactly as long as a lamp strikes it. Mirrors do not chain. */
export function updateMirrors(emitters: readonly Emitter[], occluders: readonly Edge[], dt: number): void {
  const lamps = emitters.some((e) => e.kind === 'mirror') ? packBeams(emitters.filter((e) => e.kind === 'lamp'), () => occluders) : null;
  for (const m of emitters) {
    if (lamps && m.kind === 'mirror') m.on = litBy(lamps, m.x, m.y);
    const rate = m.kind === 'mirror' ? 7 : 2.5;
    m.glow += ((m.on ? 1 : 0) - m.glow) * Math.min(1, rate * dt);
  }
}
