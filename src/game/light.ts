// The authoritative rule for what is lit. The renderer draws the same emitters
// against the same occluders; if the picture ever disagrees, this file wins.
import type { Building, BuildKind, Edge, Emitter, LensKind, NightDef } from './types';
import { FOG_RANGE, GIFT, LENS, MIRROR, OMEGA, TAU, TWIST } from './tuning';
import { angleDiff, lineOfSight } from './geometry';
import { RULES, type Rules } from './rules';
import { feeders } from './build';
import type { Hour } from './hours';

export const spinOf = (b: Pick<Building, 'counter'>): 1 | -1 => (b.counter ? -1 : 1);
/** Where the clockwork puts a lamp at time t: its facing at nightfall, turned. */
export const clockBearing = (facing: number, t: number, spin: 1 | -1 = 1): number => facing + spin * OMEGA * t;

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

export function packBeams(
  emitters: readonly Emitter[], occluders: (e: Emitter) => readonly Edge[], throwing: (e: Emitter) => boolean = (e) => e.on,
): Beams {
  const data: number[] = [];
  const blocks: (readonly Edge[])[] = [];
  const from: number[] = [];
  emitters.forEach((e, i) => {
    if (!throwing(e)) return;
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
  /** How far it reaches by itself, and in the keeper's hand. */
  readonly range: number;
  readonly grasp: number;
}
/** What a lamp or a mirror throws tonight. `paired`: another lamp faces exactly the other way. */
export function shineOf(kind: BuildKind, lens: LensKind, night: NightDef, rules: Rules = RULES, paired = false): Shine {
  if (kind !== 'lamp') {
    const range = MIRROR.range * rangeFactor(night) * rules.mirrorReach;
    return { beams: 1, halfArc: MIRROR.halfArc, range, grasp: range };
  }
  const { beams, halfArc, range } = LENS[lens];
  // One great light has no further to go in the hand.
  if (rules.greatLight) return { beams, halfArc, range: GIFT.greatReach * rules.turningReach, grasp: GIFT.greatReach };
  const full = range * rangeFactor(night) * rules.lampReach * (paired ? rules.pairReach : 1);
  return { beams, halfArc, range: full * rules.turningReach, grasp: full * rules.heldReach };
}

type Light = Pick<Building, 'id' | 'kind' | 'lens' | 'facing' | 'counter' | 'fuelled'>;
/** Every facing at which one of `a`'s beams points exactly the other way from one of `b`'s. */
const against = (a: Light, b: Light): number[] => {
  // Beams stand evenly round a lens, one or two of them, so the lens with more decides how often two sets fall in line.
  const beams = Math.max(LENS[a.lens].beams, LENS[b.lens].beams);
  return Array.from({ length: beams }, (_, i) => b.facing + Math.PI + (i * TAU) / beams);
};
const opposite = (a: Light, b: Light): boolean => against(a, b).some((f) => Math.abs(angleDiff(a.facing, f)) <= GIFT.pairSlack);
/** The burning lamps this one could be matched with, whichever way it faces now. */
const matchable = (b: Light, all: readonly Light[], rules: Rules): readonly Light[] =>
  (rules.pairReach === 1 || b.kind !== 'lamp' || !b.fuelled ? []
    : all.filter((o) => o.id !== b.id && o.kind === 'lamp' && o.fuelled && spinOf(o) === spinOf(b)));
/** The facings that would make a matched pair of this lamp and another. */
export const matchesFor = (b: Light, all: readonly Light[], rules: Rules): number[] => matchable(b, all, rules).flatMap((o) => against(b, o));
/**
 * The burning lamps that make a matched pair with this one, where the rules know of such pairs. It
 * is the clockwork that pairs them, set by day: taking one in hand at night does not part them.
 */
export const partnersOf = (b: Light, all: readonly Light[], rules: Rules): readonly Light[] =>
  matchable(b, all, rules).filter((o) => opposite(b, o));

/** What this one throws tonight, standing among the others. */
export const shineAmong = (b: Light, all: readonly Light[], night: NightDef, rules: Rules): Shine =>
  shineOf(b.kind, b.lens, night, rules, partnersOf(b, all, rules).length > 0);

/** A lamp that burns low reaches half as far, and the great light no further than a long lens would. */
export const lowReach = ({ range, grasp, ...shine }: Shine, night: NightDef, rules: Rules): Shine => {
  const most = rules.greatLight ? LENS.long.range * rangeFactor(night) : Infinity;
  return { ...shine, range: Math.min(most, range * TWIST.badOil.low), grasp: Math.min(most, grasp * TWIST.badOil.low) };
};

/** Lamps first, then mirrors: the order updateMirrors relies on. As they are at nightfall, or in this hour of the night. */
export function makeEmitters(all: readonly Building[], night: NightDef, rules: Rules = RULES, hour?: Pick<Hour, 'failing' | 'reach'>): Emitter[] {
  const buildings = hour?.failing.size ? all.map((b) => (hour.failing.get(b.id) === 'out' ? { ...b, fuelled: false } : b)) : all;
  const lamps: Emitter[] = [];
  const mirrors: Emitter[] = [];
  for (const b of buildings) {
    if (b.kind !== 'lamp' && b.kind !== 'mirror') continue;
    const full = shineAmong(b, buildings, night, rules);
    const { range, grasp, ...shine } = hour?.failing.get(b.id) === 'low' ? lowReach(full, night, rules) : full;
    const reach = b.kind === 'lamp' ? hour?.reach ?? 1 : 1;
    (b.kind === 'lamp' ? lamps : mirrors).push({
      id: b.id,
      kind: b.kind,
      x: b.x,
      y: b.y,
      bearing: b.facing,
      prevBearing: b.facing,
      ...shine,
      range: range * reach,
      reach: range * reach,
      grasp: grasp * reach,
      spin: spinOf(b),
      on: b.kind === 'lamp' && b.fuelled,
      struck: false,
      ember: 0,
      glow: 0,
      held: false,
      free: b.kind === 'lamp' ? rules.freeHold : 0,
      fed: feeders(buildings, b, rules).length > 0,
    });
  }
  return [...lamps, ...mirrors];
}

/** Light thrown by a burning lamp, or by a mirror that one is feeding: the kind that refloats ships and is passed on. */
export const isLive = (e: Emitter): boolean => (e.kind === 'lamp' ? e.on : e.struck);
/** The afterglow of a mirror nothing strikes any more. */
export const isFaint = (e: Emitter): boolean => e.on && !isLive(e);

/** How brightly a mirror glows as its afterglow begins and as it ends. */
const EMBER = { from: 0.75, to: 0.3 };

/**
 * A mirror throws light for exactly as long as a lamp strikes it, unless the rules say more. They are
 * traced afresh from the lamps every time, so two that face each other cannot keep each other alight.
 */
export function updateMirrors(emitters: readonly Emitter[], occluders: readonly Edge[], dt: number, rules: Rules = RULES): void {
  const mirrors = emitters.filter((e) => e.kind === 'mirror');
  for (const m of mirrors) m.struck = false;
  let sources = mirrors.length > 0 ? emitters.filter((e) => e.kind === 'lamp') : [];
  while (sources.length > 0) {
    const beams = packBeams(sources, () => occluders, isLive);
    const caught = mirrors.filter((m) => !m.struck && litBy(beams, m.x, m.y));
    for (const m of caught) m.struck = true;
    sources = rules.chain ? caught : [];
  }
  for (const m of mirrors) {
    m.ember = m.struck ? rules.afterglow : Math.max(0, m.ember - dt);
    m.on = m.struck || m.ember > 0;
  }
  for (const e of emitters) {
    const rate = e.kind === 'mirror' ? 7 : 2.5;
    const want = !e.on ? 0 : isFaint(e) ? EMBER.to + (EMBER.from - EMBER.to) * (e.ember / rules.afterglow) : 1;
    e.glow += (want - e.glow) * Math.min(1, rate * dt);
  }
}
