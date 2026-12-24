// Daytime: the forecast printed along the lanes, lamps rehearsing their turn, and
// whatever is being placed or aimed.
import { trackCells } from '../game/build';
import { handleReach, type View } from '../app/view';
import { BUCKET, type Forecast, type LaneForecast } from '../game/forecast';
import { clockBearing, rangeFactor } from '../game/light';
import { reachedByLamp, type Session } from '../game/session';
import { BUOY_RADIUS, CELL, COLS, LENS, MIRROR, WORLD_H } from '../game/tuning';
import type { Building, BuildKind, LensKind, Vec2 } from '../game/types';
import { cellIndex, LANE_STEP, type LanePath, type World } from '../game/world';
import { beamAngles, visibility } from './beams';
import type { Field } from './field';
import { INK, type Ink } from './palette';
import { arcPoints, type Pen } from './Pen';
import { buoy, colza, jetty, lighthouse, mirror, track } from './symbols';

type Fate = 'solid' | 'lost' | 'ground';
interface Stretch { fate: Fate; from: number; to: number; known: number }

function stretches(l: LaneForecast): Stretch[] {
  const n = l.buckets.length;
  const fate = l.buckets.map((b): Fate => (b.known >= 0.96 ? 'solid' : 'lost'));
  l.buckets.forEach((b, i) => {
    if (b.ground > 0) for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) fate[k] = 'ground';
  });
  const out: Stretch[] = [];
  for (let i = 0; i < n; i++) {
    const last = out[out.length - 1];
    if (last && last.fate === fate[i]) {
      last.to = i + 1;
      last.known = Math.min(last.known, l.buckets[i]!.known);
    } else out.push({ fate: fate[i]!, from: i, to: i + 1, known: l.buckets[i]!.known });
  }
  return out;
}

export function laneSlice(lane: LanePath, from: number, to: number): number[] {
  const out: number[] = [];
  const a = Math.max(0, Math.floor(from / LANE_STEP));
  const b = Math.min(lane.points.length - 1, Math.ceil(to / LANE_STEP));
  for (let i = a; i <= b; i++) out.push(lane.points[i]!.x, lane.points[i]!.y);
  return out;
}

/** Arrowheads along a lane, showing which way ships run. */
export function chevrons(pen: Pen, lane: LanePath, tint: Ink, size: number, casing: Ink | null = null): void {
  for (let i = 45; i < lane.points.length - 25; i += 62) {
    const p = lane.points[i]!;
    const q = lane.points[i + 2]!;
    pen.at(p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), size);
    const head = [9, 0, -7, 8, -3, 0, -7, -8];
    if (casing) pen.path(head, 5 / size, casing, 1, 1, true);
    pen.fill(head, tint);
  }
  pen.home();
}

/** `share` is in whole percent. */
export interface ShareNote { x: number; y: number; share: number }

export function drawForecast(pen: Pen, w: World, forecast: Forecast, clock: number, alpha: number, notes: ShareNote[]): void {
  pen.alpha(alpha);
  for (const l of forecast.lanes) {
    const lane = w.lanes[l.lane]!;
    const whole = laneSlice(lane, 0, lane.length);
    pen.path(whole, 15, INK.key);
    pen.path(whole, 11, INK.clear);
    if (l.track.length > 1 && l.marks.length > 0) {
      const p: number[] = [];
      for (const t of l.track) p.push(t.x, t.y);
      pen.dash(p, 8, INK.key, 5, 8);
      pen.dash(p, 4.6, INK.red, 5, 8);
    }
    for (const s of stretches(l)) {
      const p = laneSlice(lane, s.from * BUCKET, s.to * BUCKET);
      if (p.length < 4) continue;
      if (s.fate === 'solid') pen.path(p, 5, INK.main);
      else if (s.fate === 'lost') {
        // A hazard tape: they cross this stretch blind, but they clear it.
        pen.path(p, 11, INK.yellow);
        pen.dash(p, 5, INK.main, 11, 10);
      } else {
        pen.path(p, 13, INK.red);
        for (let i = 2; i + 3 < p.length; i += 6) {
          const dx = p[i + 2]! - p[i]!;
          const dy = p[i + 3]! - p[i + 1]!;
          const n = 10 / (Math.hypot(dx, dy) || 1);
          const bar = [p[i]! - dy * n - dx, p[i + 1]! + dx * n - dy, p[i]! + dy * n + dx, p[i + 1]! - dx * n + dy];
          pen.path(bar, 8, INK.key);
          pen.path(bar, 4, INK.paper);
        }
      }
    }
    chevrons(pen, lane, INK.main, 1.05, INK.clear);
    for (const m of l.marks) {
      const beat = 0.5 + 0.5 * Math.sin(clock * 2.2);
      pen.burst(m.x, m.y, 17, 31 + beat * 4, 18, 7.5, INK.red, (i) => 0.55 + (0.45 * ((i * 7) % 5)) / 4);
      pen.disc(m.x, m.y, 20, INK.key);
      pen.disc(m.x, m.y, 17, INK.red);
      for (const k of [-1, 1]) pen.path([m.x - 8, m.y - 8 * k, m.x + 8, m.y + 8 * k], 6, INK.paper);
      notes.push({ x: m.x, y: m.y, share: Math.max(5, Math.round(m.share * 20) * 5) });
    }
  }
  pen.alpha(1);
}

/** Track laid so far, as cell -> directions it leaves in. */
export function trackMap(buildings: readonly { path: Building['path'] }[]): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>();
  const join = (a: number, dx: number, dy: number): void => {
    const d = out.get(a) ?? [];
    if (!d.some((v) => v[0] === dx && v[1] === dy)) d.push([dx, dy]);
    out.set(a, d);
  };
  for (const b of buildings) {
    for (let i = 1; i < b.path.length; i++) {
      const p = b.path[i - 1]!;
      const q = b.path[i]!;
      join(cellIndex(p), q.col - p.col, q.row - p.row);
      join(cellIndex(q), p.col - q.col, p.row - q.row);
    }
  }
  return out;
}
export const cellOf = (k: number): { col: number; row: number } => ({ col: k % COLS, row: Math.floor(k / COLS) });

interface Lens { beams: number; halfArc: number; range: number }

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

function drawReach(pen: Pen, w: World, cache: ReachCache, x: number, y: number, facing: number, spec: Lens, whole: boolean): void {
  if (whole) {
    const p = cache.get(w, x, y, spec.range);
    pen.dash([...p, p[0]!, p[1]!], 4, INK.key, 12, 9);
  }
  for (const a of beamAngles(facing, spec.beams)) {
    const p = [x, y, ...visibility(x, y, a, spec.halfArc, spec.range, w.occluders)];
    pen.path(p, 5, INK.key, 1, 1, true);
  }
}

/** The light in hand, for the shader to cut into the day chart. */
export interface Preview { x: number; y: number; halfArc: number; range: number; beams: readonly number[]; outline: readonly number[] }
export function preview(s: Readonly<Session>, view: Readonly<View>, cache: ReachCache): Preview | null {
  const g = view.ghost;
  const b = s.buildings.find((x) => x.id === view.selected);
  const it = g && !g.quote.refusal ? { ...g, lens: 'standard' as LensKind } : b;
  if (!it || (it.kind !== 'lamp' && it.kind !== 'mirror') || (it.kind === 'mirror' && !reachedByLamp(s, it.x, it.y))) return null;
  const spec = specOf(it.kind, it.lens, rangeFactor(s.def));
  return {
    x: it.x, y: it.y, halfArc: spec.halfArc, range: spec.range, beams: beamAngles(it.facing, spec.beams),
    outline: it.kind === 'lamp' ? cache.get(s.world, it.x, it.y, spec.range) : [],
  };
}

const HANDLE = 70;
/** Drawn at its usual size, or larger where the chart is small. */
function drawHandle(pen: Pen, x: number, y: number, facing: number, strong: boolean, scale: number): void {
  const k = handleReach(scale) / HANDLE;
  pen.at(x, y, facing, k);
  const heads = [-1, 1].map((s) => {
    const a = s * 0.5;
    const hx = Math.cos(a) * HANDLE;
    const hy = Math.sin(a) * HANDLE;
    const t = a + (s * Math.PI) / 2;
    return [hx + Math.cos(t) * 11, hy + Math.sin(t) * 11, hx + Math.cos(t + 2.2) * 8, hy + Math.sin(t + 2.2) * 8, hx + Math.cos(t - 2.2) * 8, hy + Math.sin(t - 2.2) * 8];
  });
  for (const [tint, grow] of [[INK.key, 5], [INK.yellow, 0]] as const) {
    for (const s of [-1, 1]) pen.path(arcPoints(0, 0, HANDLE, s * 0.2, s * 0.5), (4 + grow) * k, tint);
    for (const h of heads) {
      if (grow) pen.path(h, grow * k, tint, 1, 1, true);
      pen.fill(h, tint);
    }
    pen.disc(HANDLE, 0, ((strong ? 11 : 9.5) + grow / 2) * k, tint);
  }
  pen.disc(HANDLE, 0, (strong ? 3 : 4.6) * k, INK.key);
  pen.home();
}

const specOf = (kind: BuildKind, lens: LensKind, factor: number): Lens => {
  const s = kind === 'mirror' ? { beams: 1, ...MIRROR } : LENS[lens];
  return { beams: s.beams, halfArc: s.halfArc, range: s.range * factor };
};

/** Every lamp turning as it will tonight, so lamps in step can be seen to be in step. */
export function drawRehearsal(pen: Pen, s: Readonly<Session>): void {
  const fog = rangeFactor(s.def);
  for (const b of s.buildings) {
    if (b.kind !== 'lamp') continue;
    const spec = specOf('lamp', b.lens, fog);
    for (const a of beamAngles(clockBearing(b.facing, s.clock), spec.beams)) {
      const c = Math.cos(a);
      const n = Math.sin(a);
      const far = spec.range * 0.62;
      pen.gouge(b.x + c * far, b.y + n * far, b.x + c * 24, b.y + n * 24, 9, INK.key);
      pen.gouge(b.x + c * (far - 6), b.y + n * (far - 6), b.x + c * 26, b.y + n * 26, 5, INK.yellow);
    }
  }
}

/** Towers on the last row stand taller than the chart is deep: those are drawn over its frame. */
export function drawBuildings(under: Pen, over: Pen, f: Field, s: Readonly<Session>, view: Readonly<View>, glow: (id: number) => { bearing: number; glow: number } | null): void {
  const night = s.phase !== 'day';
  const moving = !view.settings.reducedMotion;
  track(under, trackMap(s.buildings), cellOf, INK.key, INK.track);
  for (const b of s.buildings) if (b.kind === 'field') colza(under, b.x, b.y);
  // Nearer things stand in front.
  for (const b of [...s.buildings].sort((p, q) => p.y - q.y)) {
    const pen = b.y > WORLD_H - 60 ? over : under;
    if (b.jetty) jetty(pen, f, b.x, b.y);
    const live = night ? glow(b.id) : null;
    if (b.kind === 'lamp') lighthouse(pen, b.x, b.y, live?.bearing ?? b.facing, b.lens, b.fuelled, 1, live && b.fuelled ? live.glow : 0, moving ? s.clock + (s.night?.t ?? 0) : 0);
    else if (b.kind === 'mirror') mirror(pen, b.x, b.y, b.facing, flareOf(s, b, night ? live?.glow ?? 0 : 0.3));
    else if (b.kind === 'buoy') buoy(pen, b.x, b.y, s.clock, moving);
  }
}

/** A mirror no lamp can strike is furniture: no flare, and no wedge of light it will never throw. */
const flareOf = (s: Readonly<Session>, at: Vec2, glow: number): number | null => (reachedByLamp(s, at.x, at.y) ? glow : null);

function brackets(pen: Pen, x: number, y: number, h: number, width: number): void {
  pen.at(x, y);
  for (const [tint, grow] of [[INK.key, 4.5], [INK.yellow, 0]] as const) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) pen.path([sx * h, sy * (h - 11 - grow / 3), sx * h, sy * h, sx * (h - 11 - grow / 3), sy * h], width + grow, tint);
    }
  }
  pen.home();
}

/** Outlines of what the lamp in hand could light; the light itself is cut by the shader. */
export function drawReaches(wash: Pen, pen: Pen, w: World, s: Readonly<Session>, view: Readonly<View>, cache: ReachCache): void {
  const fog = rangeFactor(s.def);
  const g = view.ghost;
  const b = s.buildings.find((x) => x.id === view.selected);
  if (g && !g.quote.refusal) {
    if (g.kind === 'buoy') wash.disc(g.x, g.y, BUOY_RADIUS, INK.light);
    else if (g.kind === 'lamp' || (g.kind === 'mirror' && reachedByLamp(s, g.x, g.y))) drawReach(pen, w, cache, g.x, g.y, g.facing, specOf(g.kind, 'standard', fog), g.kind === 'lamp');
  } else if (b?.kind === 'buoy') wash.disc(b.x, b.y, BUOY_RADIUS, INK.light);
  else if (b?.kind === 'lamp' || (b?.kind === 'mirror' && reachedByLamp(s, b.x, b.y))) {
    drawReach(pen, w, cache, b.x, b.y, b.facing, specOf(b.kind, b.lens, fog), b.kind === 'lamp');
  }
}

export function drawSelection(pen: Pen, s: Readonly<Session>, view: Readonly<View>, scale: number): void {
  const hover = s.buildings.find((b) => b.id === view.hover && b.id !== view.selected);
  if (hover) brackets(pen, hover.x, hover.y, CELL / 2 + 6, 3);
  const b = s.buildings.find((x) => x.id === view.selected);
  if (!b) return;
  if (s.phase === 'day' && (b.kind === 'lamp' || b.kind === 'mirror')) drawHandle(pen, b.x, b.y, b.facing, view.aiming, scale);
  brackets(pen, b.x, b.y, CELL / 2 + 8, 4.5);
}

const WANTS: Readonly<Record<BuildKind, 'land' | 'water' | 'meadow'>> = {
  lamp: 'land', mirror: 'land', buoy: 'water', field: 'meadow',
};

/** Dots on every cell that would take the chosen tool. */
export function drawBuildDots(pen: Pen, w: World, s: Readonly<Session>, tool: BuildKind): void {
  const taken = new Set(s.buildings.map((b) => cellIndex(b.cell)));
  taken.add(cellIndex(w.map.harbour));
  const lamps = s.buildings.filter((b) => b.kind === 'lamp');
  const want = WANTS[tool];
  w.ground.forEach((g, k) => {
    if (taken.has(k) || (want === 'water' ? g !== 'water' : g !== 'land')) return;
    if (want === 'meadow' && !w.meadowCells.has(k)) return;
    const c = cellOf(k);
    if (tool === 'lamp' && lamps.some((b) => Math.max(Math.abs(b.cell.col - c.col), Math.abs(b.cell.row - c.row)) < 2)) return;
    pen.disc((c.col + 0.5) * CELL, (c.row + 0.5) * CELL, want === 'water' ? 2.4 : 4, want === 'water' ? INK.key : INK.yellow, want === 'water' ? 0.6 : 1);
  });
}

export function drawGhost(pen: Pen, w: World, f: Field, s: Readonly<Session>, view: Readonly<View>, scale: number): void {
  const g = view.ghost;
  if (!g) return;
  const { x, y } = g;
  if (g.quote.refusal) {
    const h = CELL / 2 - 1;
    pen.at(x, y);
    pen.fill([-h, -h, h, -h, h, h, -h, h], INK.paper);
    for (let i = -h + 6; i < h * 3; i += 7.6) {
      const a = Math.max(-h, i - 2 * h);
      const b = Math.min(h, i);
      if (b > a) pen.line(a, i - a - h, b, i - b - h, 3.4, INK.danger);
    }
    pen.path([-h, -h, h, -h, h, h, -h, h], 7, INK.key, 1, 1, true);
    pen.path([-h, -h, h, -h, h, h, -h, h], 4, INK.danger, 1, 1, true);
    pen.home();
    return;
  }
  const laid = trackCells(w, s.buildings);
  const fresh = trackMap([{ path: g.quote.path }]);
  for (const [k, dirs] of fresh) {
    const isNew = !laid.has(k);
    const keep = dirs.filter(([dx, dy]) => isNew || !laid.has(k + dx + dy * COLS));
    if (keep.length > 0) fresh.set(k, keep);
    else fresh.delete(k);
  }
  track(pen, fresh, cellOf, INK.key, INK.yellow);
  if (g.quote.jetty) jetty(pen, f, x, y, 0.85);

  if (g.aiming && (g.kind === 'lamp' || g.kind === 'mirror')) drawHandle(pen, x, y, g.facing, true, scale);
  if (g.kind === 'lamp') lighthouse(pen, x, y, g.facing, 'standard', true, 0.9);
  else if (g.kind === 'mirror') mirror(pen, x, y, g.facing, flareOf(s, g, 0.4), 0.9);
  else if (g.kind === 'buoy') buoy(pen, x, y, s.clock, false, 0.9);
  else colza(pen, x, y, 0.85);
  brackets(pen, x, y, CELL / 2 + 6, 4);
}
