// Daytime, before anyone draws it: what the forecast says of each lane, what the light in
// hand would reach, and where the chosen tool can go.
import type { View } from '../app/view';
import { BUCKET, type Forecast, type LaneForecast } from '../game/forecast';
import { siteRefusal } from '../game/build';
import { clockBearing, rangeFactor } from '../game/light';
import { reachedByLamp, type Session } from '../game/session';
import { LENS, MIRROR } from '../game/tuning';
import type { BuildKind, LensKind } from '../game/types';
import { cellCentre, LANE_STEP, type LanePath, type World } from '../game/world';
import { beamAngles, visibility } from './beams';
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
export const lanePlans = (w: World, f: Field, forecast: Forecast): LanePlan[] => forecast.lanes.map((l) => {
  const lane = w.lanes[l.lane]!;
  return {
    lane, crosses: l.marks.map((m) => crossAt(f, m)), stretches: stretches(lane, l), whole: laneSlice(lane, 0, lane.length),
    drift: l.track.length > 1 && l.marks.length > 0 ? l.track.flatMap((t) => [t.x, t.y]) : null,
  };
});

export interface Lens { readonly beams: number; readonly halfArc: number; readonly range: number }
const specOf = (kind: BuildKind, lens: LensKind, factor: number): Lens => {
  const s = kind === 'mirror' ? { beams: 1, ...MIRROR } : LENS[lens];
  return { beams: s.beams, halfArc: s.halfArc, range: s.range * factor };
};

/** Outlines are only re-traced when the lamp, its lens or the weather changes. */
export class ReachCache {
  private key = '';
  private outline: number[] = [];
  get(w: World, x: number, y: number, range: number): number[] {
    const key = `${w.map.id}|${x}|${y}|${range}`;
    if (key !== this.key) {
      this.key = key;
      this.outline = visibility(x, y, 0, Math.PI, range, w.occluders);
    }
    return this.outline;
  }
}

/** The light in hand, or the one selected. */
export interface PlannedLight extends Lens {
  readonly x: number;
  readonly y: number;
  readonly bearings: readonly number[];
  /** Everything it could light if it faced that way; empty for a mirror, which cannot turn. */
  readonly outline: readonly number[];
}
export type Plan = { readonly kind: 'light'; readonly light: PlannedLight } | { readonly kind: 'buoy'; readonly x: number; readonly y: number };

export function planInHand(s: Readonly<Session>, view: Readonly<View>, cache: ReachCache): Plan | null {
  const g = view.ghost;
  const it = g && !g.quote.refusal ? { ...g, lens: 'standard' as LensKind } : s.buildings.find((x) => x.id === view.selected);
  if (!it || it.kind === 'field') return null;
  if (it.kind === 'buoy') return { kind: 'buoy', x: it.x, y: it.y };
  // A mirror no lamp can strike will never throw the light it seems to promise.
  if (it.kind === 'mirror' && !reachedByLamp(s, it.x, it.y)) return null;
  const spec = specOf(it.kind, it.lens, rangeFactor(s.def));
  return {
    kind: 'light',
    light: {
      ...spec, x: it.x, y: it.y, bearings: beamAngles(it.facing, spec.beams),
      outline: it.kind === 'lamp' ? cache.get(s.world, it.x, it.y, spec.range) : [],
    },
  };
}

/** Every lamp turning as it will tonight, so lamps in step can be seen to be in step. */
export function rehearsal(s: Readonly<Session>): { x: number; y: number; angle: number; far: number }[] {
  const fog = rangeFactor(s.def);
  return s.buildings.filter((b) => b.kind === 'lamp').flatMap((b) => {
    const spec = specOf('lamp', b.lens, fog);
    return beamAngles(clockBearing(b.facing, s.clock), spec.beams).map((angle) => ({ x: b.x, y: b.y, angle, far: spec.range * 0.62 }));
  });
}

/** The middle of every cell that would take the chosen tool. */
export function buildSpots(w: World, s: Readonly<Session>, tool: BuildKind): { x: number; y: number; water: boolean }[] {
  return w.ground.flatMap((_, k) => {
    const cell = cellOf(k);
    return siteRefusal(w, s.buildings, tool, cell) ? [] : [{ ...cellCentre(cell), water: tool === 'buoy' }];
  });
}
