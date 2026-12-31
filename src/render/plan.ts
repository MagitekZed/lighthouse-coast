// Daytime, before anyone draws it: what the forecast says of each lane, what the light in
// hand would reach, and where the chosen tool can go.
import { shownPart, type View } from '../app/view';
import { BUCKET, type Forecast, type LaneForecast } from '../game/forecast';
import { siteRefusal } from '../game/build';
import type { Hour } from '../game/hours';
import { clockBearing, makeEmitters, partnersOf, type Shine } from '../game/light';
import { canFeed, canLight, withOneMore, type Session } from '../game/session';
import { earshotOf } from '../game/signals';
import type { Building, BuildKind, Emitter, Vec2 } from '../game/types';
import { cellCentre, LANE_STEP, type LanePath, type World } from '../game/world';
import { beamAngles, rayLength, stops, visibility } from './beams';
import { gradient, sample, type Field } from './field';
import { cellOf } from './track';

type Fate = 'solid' | 'lost' | 'ground';
/** Part of a lane along which ships fare the same. */
export interface Stretch { readonly fate: Fate; readonly path: readonly number[]; readonly known: number }

function stretches(lane: LanePath, l: LaneForecast): Stretch[] {
  const n = l.buckets.length;
  const fate = l.buckets.map((b): Fate => (b.known >= 0.96 ? 'solid' : 'lost'));
  l.buckets.forEach((b, i) => {
    if (b.ground > 0) for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) fate[k] = 'ground';
  });
  const runs: { fate: Fate; from: number; to: number; known: number }[] = [];
  for (let i = 0; i < n; i++) {
    const last = runs[runs.length - 1];
    if (last && last.fate === fate[i]) {
      last.to = i + 1;
      last.known = Math.min(last.known, l.buckets[i]!.known);
    } else runs.push({ fate: fate[i]!, from: i, to: i + 1, known: l.buckets[i]!.known });
  }
  return runs
    .map((r) => ({ fate: r.fate, known: r.known, path: laneSlice(lane, r.from * BUCKET, r.to * BUCKET) }))
    .filter((r) => r.path.length >= 4);
}

export function laneSlice(lane: LanePath, from: number, to: number): number[] {
  const out: number[] = [];
  const a = Math.max(0, Math.floor(from / LANE_STEP));
  const b = Math.min(lane.points.length - 1, Math.ceil(to / LANE_STEP));
  for (let i = a; i <= b; i++) out.push(lane.points[i]!.x, lane.points[i]!.y);
  return out;
}

/** Where the arrowheads sit that show which way ships run. */
export function laneArrows(lane: LanePath): { x: number; y: number; angle: number }[] {
  const out: { x: number; y: number; angle: number }[] = [];
  for (let i = 45; i < lane.points.length - 25; i += 62) {
    const p = lane.points[i]!;
    const q = lane.points[i + 2]!;
    out.push({ x: p.x, y: p.y, angle: Math.atan2(q.y - p.y, q.x - p.x) });
  }
  return out;
}

/** Where ships will strike tonight, printed a little to seaward so the rock itself stays in sight. */
export interface Cross {
  readonly x: number;
  readonly y: number;
  readonly share: number;
  /** The way to open water. */
  readonly away: number;
}
const SEAWARD = 9;
function crossAt(f: Field, { x, y, share }: LaneForecast['marks'][number]): Cross {
  const g = gradient(sample(f.reef, x, y) < sample(f.land, x, y) ? f.reef : f.land, x, y);
  return { x: x + g.x * SEAWARD, y: y + g.y * SEAWARD, share, away: Math.atan2(g.y, g.x) };
}

export interface LanePlan {
  readonly lane: LanePath;
  readonly whole: readonly number[];
  /** The way a lost ship drifts to the rocks, when some do. */
  readonly drift: readonly number[] | null;
  readonly stretches: readonly Stretch[];
  readonly crosses: readonly Cross[];
}
export const lanePlans = (w: World, f: Field, forecast: Pick<Forecast, 'lanes'>): LanePlan[] => forecast.lanes.map((l) => {
  const lane = w.lanes[l.lane]!;
  return {
    lane, crosses: l.marks.map((m) => crossAt(f, m)), stretches: stretches(lane, l), whole: laneSlice(lane, 0, lane.length),
    drift: l.track.length > 1 && l.marks.length > 0 ? l.track.flatMap((t) => [t.x, t.y]) : null,
  };
});

/** What the chart prints of one forecast. */
export interface Told { readonly lanes: readonly LanePlan[]; readonly crosses: readonly Cross[] }
/** Worked out once for each forecast, or part of one, for as long as anyone shows it. A forecast never changes: whatever is built brings another. */
export class PlanCache {
  private readonly known = new WeakMap<Pick<Forecast, 'lanes'>, Told>();
  get(w: World, f: Field, forecast: Pick<Forecast, 'lanes'>): Told {
    let told = this.known.get(forecast);
    if (!told) {
      const lanes = lanePlans(w, f, forecast);
      this.known.set(forecast, (told = { lanes, crosses: lanes.flatMap((l) => l.crosses) }));
    }
    return told;
  }
}

/** Outlines are only re-traced when the lamp, its reach or the weather changes. */
export class ReachCache {
  private readonly traced = new Map<string, number[]>();
  get(w: World, x: number, y: number, range: number): number[] {
    const key = `${w.map.id}|${x}|${y}|${range}`;
    let outline = this.traced.get(key);
    if (!outline) {
      // A lamp has two at most, by itself and in the hand, and each of those with a partner or without.
      if (this.traced.size >= 4) this.traced.clear();
      this.traced.set(key, (outline = visibility(x, y, 0, Math.PI, range, stops(range, w.occluders))));
    }
    return outline;
  }
}

/** The light in hand, or the one selected. */
export interface PlannedLight extends Omit<Shine, 'grasp'> {
  readonly x: number;
  readonly y: number;
  readonly bearings: readonly number[];
  /** Everything it could light if it faced that way; empty for a mirror, which cannot turn. */
  readonly outline: readonly number[];
  /** The same in the keeper's hand, and how far that is; null where it is no further. */
  readonly grasp: { readonly range: number; readonly outline: readonly number[] } | null;
  /** The lanterns it makes a matched pair with. */
  readonly partners: readonly Vec2[];
}
export type Plan =
  | { readonly kind: 'light'; readonly light: PlannedLight }
  /** `woken`: how far off it is heard once light strikes it, if that is any further. */
  | { readonly kind: 'buoy'; readonly x: number; readonly y: number; readonly woken: number };

/** Everything built, and what is being placed as it would stand, last. */
export function standing(s: Readonly<Session>, view: Readonly<View>): readonly Building[] {
  const g = view.ghost;
  return g && !g.quote.refusal ? withOneMore(s, g.kind, g.cell, g.facing, g.quote) : s.buildings;
}
/** Tonight as it would be with what is in hand. */
export const tonight = (s: Readonly<Session>, view: Readonly<View>): Forecast => view.ghost?.forecast ?? s.forecast;
/** The hour of the part of tonight that the chart shows; null for the whole of it, and on a night that is all of a piece. */
export const hourShown = (s: Readonly<Session>, view: Readonly<View>): Hour | null => shownPart(tonight(s, view), view)?.hour ?? null;
/** The lights tonight would begin with, or those of the hour shown: the night's own, so that nothing drawn by day can promise more. */
const lightsOf = (s: Readonly<Session>, all: readonly Building[], hour: Hour | null): Emitter[] => makeEmitters(all, s.def, s.rules, hour ?? undefined);
/** The same buildings, with those lamps unlit that are out in this hour. */
const burning = (all: readonly Building[], hour: Hour | null): readonly Building[] =>
  (hour?.failing.size ? all.map((b) => (hour.failing.get(b.id) === 'out' ? { ...b, fuelled: false } : b)) : all);

export function planInHand(s: Readonly<Session>, view: Readonly<View>, cache: ReachCache): Plan | null {
  const hour = hourShown(s, view);
  const all = burning(standing(s, view), hour);
  const it = all.find((x) => x.id === s.nextId) ?? all.find((x) => x.id === view.selected);
  if (!it || it.kind === 'field') return null;
  // In an hour in which it is out it lights nothing, wherever it points, and no more does one left dark.
  if (it.dark || hour?.failing.get(it.id) === 'out') return null;
  const { x, y } = it;
  const { rules } = s;
  if (it.kind === 'buoy') return { kind: 'buoy', x, y, woken: rules.wakes > 0 && canLight(s, x, y) ? earshotOf({ awake: rules.wakes }) : 0 };
  // A mirror no light can strike will never throw the light it seems to promise.
  if (it.kind === 'mirror' && !canFeed(s, x, y)) return null;
  const { kind, beams, halfArc, range, grasp } = lightsOf(s, all, hour).find((e) => e.id === it.id)!;
  const paired = new Set(partnersOf(it, all, rules).map((o) => o.id));
  return {
    kind: 'light',
    light: {
      beams, halfArc, range, x, y, bearings: beamAngles(it.facing, beams),
      outline: kind === 'lamp' ? cache.get(s.world, x, y, range) : [],
      grasp: grasp > range ? { range: grasp, outline: cache.get(s.world, x, y, grasp) } : null,
      partners: all.filter((o) => paired.has(o.id)),
    },
  };
}

/** One beam of a lamp turning by day. */
export interface Rehearsal { readonly x: number; readonly y: number; readonly angle: number; readonly far: number; readonly spin: 1 | -1 }
/** Every lamp turning as it will tonight, so lamps in step can be seen to be in step; but not one that is out in the hour shown, or left dark. */
export function rehearsal(s: Readonly<Session>, view: Readonly<View>): Rehearsal[] {
  // A lamp being placed is not turning yet, but it may already be the partner of one that is.
  const hour = hourShown(s, view);
  const all = standing(s, view);
  const out = (id: number): boolean => hour?.failing.get(id) === 'out' || Boolean(all.find((b) => b.id === id)?.dark);
  return lightsOf(s, all, hour).filter((e) => e.kind === 'lamp' && e.id !== s.nextId && !out(e.id)).flatMap(({ x, y, range, beams, bearing, spin }) => {
    const edge = stops(range, []);
    return beamAngles(clockBearing(bearing, s.clock, spin), beams).map((angle) =>
      ({ x, y, angle, far: edge.length > 0 ? rayLength(x, y, angle, range * 0.62, edge) : range * 0.62, spin }));
  });
}

/** The middle of every cell that would take the chosen tool. */
export function buildSpots(w: World, s: Readonly<Session>, tool: BuildKind): { x: number; y: number; water: boolean }[] {
  return w.ground.flatMap((_, k) => {
    const cell = cellOf(k);
    return siteRefusal(w, s.buildings, tool, cell, s.rules) ? [] : [{ ...cellCentre(cell), water: tool === 'buoy' }];
  });
}
