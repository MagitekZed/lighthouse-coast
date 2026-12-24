// Daytime: the forecast printed along the lanes, lamps rehearsing their turn, and
// whatever is being placed or aimed.
import { trackCells } from '../game/build';
import { handleReach, type View } from '../app/view';
import { BUCKET, type Forecast, type LaneForecast } from '../game/forecast';
import { clockBearing, rangeFactor } from '../game/light';
import { reachedByLamp, type Session } from '../game/session';
import { BUOY_RADIUS, CELL, COLS, LENS, MIRROR } from '../game/tuning';
import type { Building, BuildKind, LensKind, Vec2 } from '../game/types';
import { cellIndex, LANE_STEP, type LanePath, type World } from '../game/world';
import { beamAngles, visibility } from './beams';
import type { Field } from './field';
import { INK, paint } from './palette';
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

/** Small arrowheads along a lane, showing which way ships run. */
export function chevrons(pen: Pen, lane: LanePath, alpha: number): void {
  for (let i = 45; i < lane.points.length - 25; i += 62) {
    const p = lane.points[i]!;
    const q = lane.points[i + 2]!;
    pen.at(p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x));
    pen.path([-6, -5.4, 3.5, 0, -6, 5.4], 4.4, INK.cordShade, alpha * 0.8);
    pen.path([-6, -5.4, 3.5, 0, -6, 5.4], 2.1, INK.cord, alpha);
  }
  pen.home();
}

/** `share` is in whole percent. */
export interface ShareNote { x: number; y: number; share: number }

export function drawForecast(pen: Pen, w: World, forecast: Forecast, clock: number, alpha: number, notes: ShareNote[]): void {
  for (const l of forecast.lanes) {
    const lane = w.lanes[l.lane]!;
    // The cord lies on the water and throws a little shadow.
    const whole = laneSlice(lane, 0, lane.length);
    pen.path(whole.map((v) => v + 1.6), 6.4, INK.cordShade, alpha * 0.62);
    if (l.track.length > 1 && l.marks.length > 0) {
      const p: number[] = [];
      for (const t of l.track) p.push(t.x, t.y);
      pen.dash(p, 3.6, INK.cordShade, 3.4, 6, alpha * 0.5);
      pen.dash(p, 2, INK.casing, 3.4, 6, alpha * 0.85);
    }
    for (const s of stretches(l)) {
      const p = laneSlice(lane, s.from * BUCKET, s.to * BUCKET);
      if (p.length < 4) continue;
      if (s.fate === 'solid') pen.path(p, 3.2, INK.cord, alpha);
      else if (s.fate === 'lost') pen.dash(p, 4, INK.lost, 11, 9, alpha * (0.85 + 0.15 * (1 - s.known)));
      else {
        pen.path(p, 8, INK.casing, alpha);
        for (const pass of [0, 1])
        for (let i = 2; i + 3 < p.length; i += 6) {
          const dx = p[i + 2]! - p[i]!;
          const dy = p[i + 3]! - p[i + 1]!;
          const n = (pass === 0 ? 9 : 7.6) / (Math.hypot(dx, dy) || 1);
          pen.line(p[i]! - dy * n, p[i + 1]! + dx * n, p[i]! + dy * n, p[i + 1]! - dx * n, pass === 0 ? 5.4 : 2.9, pass === 0 ? INK.casing : INK.danger, alpha);
        }
        pen.path(p, 4.2, INK.danger, alpha);
      }
    }
    chevrons(pen, lane, alpha * 0.8);
    for (const m of l.marks) {
      const beat = 0.5 + 0.5 * Math.sin(clock * 2.2);
      // A red enamel pin stuck in the place itself.
      pen.ring(m.x, m.y, 15 + beat * 7, 2.2, INK.danger, alpha * (1 - beat) * 0.9);
      pen.soft(m.x + 3, m.y + 5, m.x + 7, m.y + 8, 14, INK.shadowSea, alpha);
      pen.disc(m.x, m.y, 13, INK.casing, alpha);
      pen.disc(m.x, m.y, 11, INK.danger, alpha);
      pen.line(m.x - 4.4, m.y - 4.4, m.x + 4.4, m.y + 4.4, 3.4, INK.white, alpha);
      pen.line(m.x - 4.4, m.y + 4.4, m.x + 4.4, m.y - 4.4, 3.4, INK.white, alpha);
      notes.push({ x: m.x, y: m.y, share: Math.max(5, Math.round(m.share * 20) * 5) });
    }
  }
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

function drawReach(wash: Pen, pen: Pen, w: World, cache: ReachCache, x: number, y: number, facing: number, spec: Lens, whole: boolean): void {
  if (whole) {
    const p = cache.get(w, x, y, spec.range);
    wash.fill([x, y, ...p], INK.light);
    pen.dash([...p, p[0]!, p[1]!], 3.6, INK.seat, 9, 7, 0.6);
    pen.dash([...p, p[0]!, p[1]!], 2, INK.aim, 9, 7, 0.95);
  }
  for (const a of beamAngles(facing, spec.beams)) {
    const p = [x, y, ...visibility(x, y, a, spec.halfArc, spec.range, w.occluders)];
    wash.fill(p, INK.wedge);
    cased(pen, p, 2, 1, true);
  }
}

/** Brass on a dark seat, so the keeper's marks hold on sand, grass and water alike. */
function cased(pen: Pen, p: readonly number[], width: number, alpha = 1, closed = false, seat = 2.6): void {
  pen.path(p, width + seat, INK.seat, alpha * 0.75, alpha * 0.75, closed);
  pen.path(p, width, INK.aim, alpha, alpha, closed);
}

const HANDLE = 70;
/** Drawn at its usual size, or larger where the chart is small. */
function drawHandle(pen: Pen, x: number, y: number, facing: number, strong: boolean, scale: number): void {
  const k = handleReach(scale) / HANDLE;
  pen.at(x, y, facing, k);
  cased(pen, [14 / k, 0, HANDLE - 7, 0], 2.2 * k);
  for (const s of [-1, 1]) {
    cased(pen, arcPoints(0, 0, HANDLE, s * 0.17, s * 0.42), 2.4 * k);
    const a = s * 0.44;
    const hx = Math.cos(a) * HANDLE;
    const hy = Math.sin(a) * HANDLE;
    const t = a + (s * Math.PI) / 2;
    cased(pen, [
      hx + Math.cos(t + 2.6) * 6.5, hy + Math.sin(t + 2.6) * 6.5, hx, hy,
      hx + Math.cos(t - 2.6) * 6.5, hy + Math.sin(t - 2.6) * 6.5,
    ], 2.4 * k);
  }
  pen.disc(HANDLE, 0, (strong ? 11.4 : 10) * k, INK.seat);
  pen.disc(HANDLE, 0, (strong ? 9.4 : 8) * k, INK.gold);
  pen.disc(HANDLE, 0, (strong ? 3 : 4.6) * k, INK.paper);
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
      const line = [b.x + c * 13, b.y + n * 13, b.x + c * far, b.y + n * far];
      pen.path(line, 4.2, INK.seat, 0.4, 0);
      pen.path(line, 2.2, INK.aim, 0.95, 0);
      pen.path(arcPoints(b.x, b.y, 62, a - 0.62, a), 2, INK.aim, 0, 0.9);
    }
  }
}

const BALLAST = paint(0xb79a6c);
const RAIL = paint(0xf0e6d2, 1, 1.6);

export const drawTracks = (pen: Pen, s: Readonly<Session>): void => track(pen, trackMap(s.buildings), cellOf, BALLAST, RAIL);

export function drawBuildings(pen: Pen, f: Field, s: Readonly<Session>, view: Readonly<View>, glow: (id: number) => { bearing: number; glow: number } | null): void {
  const night = s.phase !== 'day';
  const moving = !view.settings.reducedMotion;
  for (const b of s.buildings) if (b.kind === 'field') colza(pen, b.x, b.y);
  for (const b of [...s.buildings].sort((p, q) => p.y - q.y)) {
    if (b.jetty) jetty(pen, f, b.x, b.y);
    const live = night ? glow(b.id) : null;
    if (b.kind === 'lamp') lighthouse(pen, b.x, b.y, live?.bearing ?? b.facing, b.lens, b.fuelled, 1, undefined, moving ? s.clock : 0, s.phase === 'day');
    else if (b.kind === 'mirror') mirror(pen, b.x, b.y, b.facing, flareOf(s, b, night ? live?.glow ?? 0 : 0.3));
    else if (b.kind === 'buoy') buoy(pen, b.x, b.y, s.clock, moving);
  }
}

/** A mirror no lamp can strike is furniture: no flare, and no wedge of light it will never throw. */
const flareOf = (s: Readonly<Session>, at: Vec2, glow: number): number | null => (reachedByLamp(s, at.x, at.y) ? glow : null);

function brackets(pen: Pen, x: number, y: number, h: number, width: number, alpha = 1): void {
  pen.at(x, y);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      pen.path([sx * h, sy * (h - 8), sx * h, sy * h, sx * (h - 8), sy * h], width + 2.6, INK.seat, alpha);
      pen.path([sx * h, sy * (h - 8), sx * h, sy * h, sx * (h - 8), sy * h], width, INK.aim, alpha);
    }
  }
  pen.home();
}

/** What the lamp in hand could light: a transparent wash, so reefs and coast stay fully inked. */
export function drawReaches(wash: Pen, pen: Pen, w: World, s: Readonly<Session>, view: Readonly<View>, cache: ReachCache): void {
  const fog = rangeFactor(s.def);
  const g = view.ghost;
  const b = s.buildings.find((x) => x.id === view.selected);
  if (g && !g.quote.refusal) {
    if (g.kind === 'buoy') wash.disc(g.x, g.y, BUOY_RADIUS, INK.light);
    else if (g.kind === 'lamp' || (g.kind === 'mirror' && reachedByLamp(s, g.x, g.y))) drawReach(wash, pen, w, cache, g.x, g.y, g.facing, specOf(g.kind, 'standard', fog), g.kind === 'lamp');
  } else if (b?.kind === 'buoy') wash.disc(b.x, b.y, BUOY_RADIUS, INK.light);
  else if (b?.kind === 'lamp' || (b?.kind === 'mirror' && reachedByLamp(s, b.x, b.y))) {
    drawReach(wash, pen, w, cache, b.x, b.y, b.facing, specOf(b.kind, b.lens, fog), b.kind === 'lamp');
  }
}

export function drawSelection(pen: Pen, s: Readonly<Session>, view: Readonly<View>, scale: number): void {
  const hover = s.buildings.find((b) => b.id === view.hover && b.id !== view.selected);
  if (hover) brackets(pen, hover.x, hover.y + 5, CELL / 2 + 8, 2, 0.8);
  const b = s.buildings.find((x) => x.id === view.selected);
  if (!b) return;
  if (s.phase === 'day' && (b.kind === 'lamp' || b.kind === 'mirror')) drawHandle(pen, b.x, b.y, b.facing, view.aiming, scale);
  brackets(pen, b.x, b.y + 5, CELL / 2 + 9, 2.8);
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
    // Peg holes, drilled where the piece will fit.
    const x = (c.col + 0.5) * CELL;
    const y = (c.row + 0.5) * CELL;
    pen.disc(x, y, want === 'water' ? 2.6 : 3.8, INK.pegRim);
    pen.disc(x, y - 0.4, want === 'water' ? 1.6 : 2.6, INK.peg);
  });
}

export function drawGhost(pen: Pen, w: World, f: Field, s: Readonly<Session>, view: Readonly<View>, scale: number): void {
  const g = view.ghost;
  if (!g) return;
  const { x, y } = g;
  if (g.quote.refusal) {
    const h = CELL / 2 - 1;
    pen.at(x, y);
    pen.fill([-h, -h, h, -h, h, h, -h, h], INK.paper, 0.6);
    for (let i = -h + 6; i < h * 3; i += 7.6) {
      const a = Math.max(-h, i - 2 * h);
      const b = Math.min(h, i);
      if (b > a) pen.line(a, i - a - h, b, i - b - h, 1.4, INK.danger, 0.75);
    }
    pen.path([-h, -h, h, -h, h, h, -h, h], 2, INK.danger, 1, 1, true);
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
  track(pen, fresh, cellOf, INK.seat, INK.aim, 0.95);
  if (g.quote.jetty) jetty(pen, f, x, y, 0.85);

  if (g.aiming && (g.kind === 'lamp' || g.kind === 'mirror')) drawHandle(pen, x, y, g.facing, true, scale);
  if (g.kind === 'lamp') lighthouse(pen, x, y, g.facing, 'standard', true, 0.9);
  else if (g.kind === 'mirror') mirror(pen, x, y, g.facing, flareOf(s, g, 0.4), 0.9);
  else if (g.kind === 'buoy') buoy(pen, x, y, s.clock, false, 0.9);
  else colza(pen, x, y, 0.85);
  brackets(pen, x, y, CELL / 2 + 1, 1.8);
}
