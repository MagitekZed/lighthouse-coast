// Daytime: the forecast printed along the lanes, lamps rehearsing their turn, and
// whatever is being placed or aimed.
import { handleReach } from '../../app/view';
import { BUOY_RADIUS, CELL, TAU } from '../../game/tuning';
import type { Vec2 } from '../../game/types';
import type { LanePath, World } from '../../game/world';
import { stops, visibility } from '../../render/beams';
import { ringOnSheet, type Call } from '../../render/lay';
import { arcPoints, type Pen } from '../../render/Pen';
import { laneArrows, type LanePlan, type PlannedLight, type Rehearsal } from '../../render/plan';
import type { Route } from '../../render/print';
import { INK } from './palette';

/** Small arrowheads along a lane, showing which way ships run. */
export function chevrons(pen: Pen, lane: LanePath, alpha: number): void {
  for (const p of laneArrows(lane)) {
    pen.stand(p.x, p.y, p.angle);
    pen.path([-5, -4.6, 2.5, 0, -5, 4.6], 1.5, INK.main, alpha);
  }
  pen.home();
}

export function forecast(pen: Pen, lanes: readonly LanePlan[], clock: number, alpha: number): void {
  const wide = pen.stature;
  for (const l of lanes) {
    pen.path(l.whole, 7 * wide, INK.casing, alpha * 0.8);
    if (l.drift) pen.dash(l.drift, 1.3 * wide, INK.danger, 2.2, 5.4, alpha * 0.6);
    for (const { fate, path: p, known } of l.stretches) {
      if (fate === 'solid') pen.path(p, 1.9 * wide, INK.main, alpha);
      else if (fate === 'lost') pen.dash(p, 2.6 * wide, INK.lost, 9, 7, alpha * (0.72 + 0.28 * (1 - known)));
      else {
        pen.path(p, 3 * wide, INK.danger, alpha);
        for (let i = 2; i + 3 < p.length; i += 4) {
          const dx = p[i + 2]! - p[i]!;
          const dy = p[i + 3]! - p[i + 1]!;
          const n = (6.2 * wide) / (Math.hypot(dx, dy) || 1);
          pen.line(p[i]! - dy * n, p[i + 1]! + dx * n, p[i]! + dy * n, p[i + 1]! - dx * n, 1.8, INK.danger, alpha);
        }
      }
    }
    chevrons(pen, l.lane, alpha * 0.8);
    for (const m of l.crosses) {
      const k = pen.stature;
      const beat = 0.5 + 0.5 * Math.sin(clock * 2.2);
      pen.ring(m.x, m.y, (10 + beat * 1.2) * k, 2 * k, INK.danger, alpha);
      pen.disc(m.x, m.y, 9 * k, INK.paper, alpha * 0.9);
      for (const s of [-1, 1]) pen.line(m.x - 4 * k, m.y - 4 * s * k, m.x + 4 * k, m.y + 4 * s * k, 2.4 * k, INK.danger, alpha);
    }
  }
}

/** Two hairlines with nothing between them: a track no one has surveyed. */
export function unseen(pen: Pen, lanes: readonly Route[], alpha: number): void {
  const wide = pen.stature;
  for (const { lane, path } of lanes) {
    pen.path(path, 7.4 * wide, INK.main, alpha * 0.85);
    pen.path(path, 5 * wide, INK.paper, alpha);
    chevrons(pen, lane, alpha);
  }
}

/** A transparent wash, so reefs and coast stay fully inked under what the lamp in hand could light. */
export function reach(wash: Pen, pen: Pen, { x, y, outline: o, grasp: g, bearings, halfArc, range }: PlannedLight, w: World): void {
  if (g) {
    const dots = (p: readonly number[]): void => pen.dash([...p, p[0]!, p[1]!], 2 * pen.stature, INK.magenta, 2, 6, 0.8);
    dots(g.outline);
    for (const a of bearings) dots([x, y, ...visibility(x, y, a, halfArc, g.range, stops(g.range, w.occluders))]);
  }
  if (o.length > 0) {
    wash.fill([x, y, ...o], INK.light);
    pen.dash([...o, o[0]!, o[1]!], 1.5, INK.magenta, 7, 5, 0.75);
  }
  for (const a of bearings) {
    const p = [x, y, ...visibility(x, y, a, halfArc, range, stops(range, w.occluders))];
    wash.fill(p, INK.blush);
    pen.path(p, 1.5, INK.magenta, 0.9, 0.9, true);
  }
}
export function earshot(wash: Pen, pen: Pen, x: number, y: number, woken: number): void {
  wash.disc(x, y, BUOY_RADIUS, INK.light);
  if (woken > 0) pen.dash(arcPoints(x, y, woken, 0, TAU), 1.5, INK.magenta, 7, 5, 0.75);
}

/** The limit of audibility, as a dashed ring. When the horn sounds, a ring goes out to it and it brightens. */
export function horn(pen: Pen, { x, y }: Vec2, earshot: number, { out, loud }: Call): void {
  const k = pen.stature;
  for (const p of ringOnSheet(x, y, earshot)) {
    pen.dash(p, 1.5 * k, INK.magenta, 9 * k, 5 * k, 0.75);
    if (loud > 0) pen.path(p, (1.5 + 2.2 * loud) * k, INK.main, loud);
  }
  if (out === null) return;
  for (const [back, width] of [[0, 2.6], [16, 1.6], [30, 1]] as const) {
    const r = earshot * out - back;
    if (r > 30) for (const p of ringOnSheet(x, y, r)) pen.path(p, width * k, INK.main, 0.95 - 0.4 * out);
  }
}

export const spot = (pen: Pen, x: number, y: number, water: boolean): void =>
  pen.disc(x, y, water ? 1.6 : 2.3, INK.magenta, water ? 0.4 : 0.6);

/** Pencilled round, as a correction to the chart. */
export const risen = (pen: Pen, x: number, y: number, r: number): void =>
  pen.dash(arcPoints(x, y, r + 11 * pen.stature, 0, TAU), 2 * pen.stature, INK.magenta, 6, 4);

const HANDLE = 70;
/** Drawn at its usual size, or larger where the chart is small. */
export function handle(pen: Pen, x: number, y: number, facing: number, strong: boolean, scale: number): void {
  const k = handleReach(scale) / HANDLE;
  pen.at(x, y, facing, k);
  pen.path([14 / k, 0, HANDLE - 7, 0], 1.6 * k, INK.magenta);
  for (const s of [-1, 1]) {
    pen.path(arcPoints(0, 0, HANDLE, s * 0.15, s * 0.42), 1.8 * k, INK.magenta);
    const a = s * 0.44;
    const hx = Math.cos(a) * HANDLE;
    const hy = Math.sin(a) * HANDLE;
    const t = a + (s * Math.PI) / 2;
    pen.path([
      hx + Math.cos(t + 2.6) * 6.5, hy + Math.sin(t + 2.6) * 6.5, hx, hy,
      hx + Math.cos(t - 2.6) * 6.5, hy + Math.sin(t - 2.6) * 6.5,
    ], 1.8 * k, INK.magenta);
  }
  pen.disc(HANDLE, 0, (strong ? 8.6 : 7.4) * k, INK.magenta);
  pen.disc(HANDLE, 0, (strong ? 3 : 5.2) * k, INK.paper);
  pen.home();
}

/** A curved arrow over the light. */
export function turning(pen: Pen, x: number, y: number, spin: 1 | -1): void {
  const r = 20;
  const end = -Math.PI / 2 + spin * 1;
  pen.stand(x, y);
  const arc = arcPoints(0, 0, r, -Math.PI / 2 - spin * 1, end);
  pen.path(arc, 4.6, INK.paper, 0.8);
  pen.path(arc, 1.6, INK.magenta);
  pen.stand(x + Math.cos(end) * r * pen.stature, y + Math.sin(end) * r * pen.stature, end + (spin * Math.PI) / 2);
  pen.fill([5.5, 0, -4.5, -4.6, -2.4, 0, -4.5, 4.6], INK.magenta);
  pen.home();
}

/** A ruled line from light to light, with the sign for opposite bearings at its middle. */
export function pair(pen: Pen, a: Vec2, b: Vec2): void {
  const line = [a.x, a.y, b.x, b.y];
  pen.path(line, 5 * pen.stature, INK.paper, 0.7);
  pen.path(line, 1.6 * pen.stature, INK.magenta);
  pen.stand((a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x));
  for (const s of [-1, 1]) pen.fill([s * 1.6, 0, s * 11, -4.6, s * 11, 4.6], INK.magenta);
  pen.home();
}

export function rehearse(pen: Pen, { x, y, angle: a, far, spin }: Rehearsal): void {
  const c = Math.cos(a);
  const n = Math.sin(a);
  pen.path([x + c * 13, y + n * 13, x + c * far, y + n * far], 1.5, INK.magenta, 0.85, 0);
  pen.path(arcPoints(x, y, 62, a - spin * 0.62, a), 1.4, INK.magenta, 0, 0.7);
}

const BRACKETS = { hover: [1, 1.5, 0.75], selected: [2, 2.2, 1], placing: [1, 1.8, 1] } as const;
export function brackets(pen: Pen, x: number, y: number, why: keyof typeof BRACKETS): void {
  const [out, width, alpha] = BRACKETS[why];
  const h = CELL / 2 + out;
  pen.at(x, y);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) pen.path([sx * h, sy * (h - 8), sx * h, sy * h, sx * (h - 8), sy * h], width, INK.magenta, alpha);
  }
  pen.home();
}

export function refused(pen: Pen, x: number, y: number): void {
  const h = CELL / 2 - 1;
  pen.at(x, y);
  pen.fill([-h, -h, h, -h, h, h, -h, h], INK.paper, 0.45);
  for (let i = -h + 6; i < h * 3; i += 7.6) {
    const a = Math.max(-h, i - 2 * h);
    const b = Math.min(h, i);
    if (b > a) pen.line(a, i - a - h, b, i - b - h, 1.4, INK.danger, 0.75);
  }
  pen.path([-h, -h, h, -h, h, h, -h, h], 2, INK.danger, 1, 1, true);
  pen.home();
}
