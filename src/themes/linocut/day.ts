// Daytime: the forecast printed along the lanes, lamps rehearsing their turn, and
// whatever is being placed or aimed.
import { handleReach } from '../../app/view';
import { BUOY_RADIUS, CELL } from '../../game/tuning';
import type { LanePath, World } from '../../game/world';
import { visibility } from '../../render/beams';
import type { Ink } from '../../render/ink';
import { arcPoints, type Pen } from '../../render/Pen';
import { laneArrows, type LanePlan, type PlannedLight } from '../../render/plan';
import { INK } from './palette';

/** Arrowheads along a lane, showing which way ships run. */
export function chevrons(pen: Pen, lane: LanePath, tint: Ink, size: number, casing: Ink): void {
  const head = [9, 0, -7, 8, -3, 0, -7, -8];
  for (const p of laneArrows(lane)) {
    pen.stand(p.x, p.y, p.angle, size);
    pen.path(head, 5 / size, casing, 1, 1, true);
    pen.fill(head, tint);
  }
  pen.home();
}

export function forecast(pen: Pen, lanes: readonly LanePlan[], clock: number, alpha: number): void {
  pen.alpha(alpha);
  const wide = pen.stature;
  for (const l of lanes) {
    pen.path(l.whole, 15 * wide, INK.key);
    pen.path(l.whole, 11 * wide, INK.clear);
    if (l.drift) {
      pen.dash(l.drift, 8 * wide, INK.key, 5 * wide, 8 * wide);
      pen.dash(l.drift, 4.6 * wide, INK.red, 5 * wide, 8 * wide);
    }
    for (const { fate, path: p } of l.stretches) {
      if (fate === 'solid') pen.path(p, 5 * wide, INK.main);
      else if (fate === 'lost') {
        // A hazard tape: they cross this stretch blind, but they clear it.
        pen.path(p, 11 * wide, INK.yellow);
        pen.dash(p, 5 * wide, INK.main, 11 * wide, 10 * wide);
      } else {
        pen.path(p, 13 * wide, INK.red);
        for (let i = 2; i + 3 < p.length; i += 6) {
          const dx = p[i + 2]! - p[i]!;
          const dy = p[i + 3]! - p[i + 1]!;
          const n = (10 * wide) / (Math.hypot(dx, dy) || 1);
          const bar = [p[i]! - dy * n - dx, p[i + 1]! + dx * n - dy, p[i]! + dy * n + dx, p[i + 1]! - dx * n + dy];
          pen.path(bar, 8, INK.key);
          pen.path(bar, 4, INK.paper);
        }
      }
    }
    chevrons(pen, l.lane, INK.main, 1.05, INK.clear);
    for (const m of l.crosses) {
      const k = pen.stature;
      const beat = 0.5 + 0.5 * Math.sin(clock * 2.2);
      // Rays fly to seaward only: the teeth that do the damage must be seen beside the cross.
      for (let i = -4; i <= 4; i++) {
        const a = m.away + i * 0.36;
        const far = (21 + (6 + beat * 4) * (0.5 + (0.5 * ((i * 7 + 28) % 5)) / 4)) * k;
        pen.gouge(m.x + Math.cos(a) * far, m.y + Math.sin(a) * far, m.x + Math.cos(a) * 13 * k, m.y + Math.sin(a) * 13 * k, 7.5 * k, INK.red);
      }
      pen.disc(m.x, m.y, 16.5 * k, INK.key);
      pen.disc(m.x, m.y, 13.8 * k, INK.red);
      for (const s of [-1, 1]) pen.path([m.x - 6.4 * k, m.y - 6.4 * s * k, m.x + 6.4 * k, m.y + 6.4 * s * k], 5 * k, INK.paper);
    }
  }
  pen.alpha(1);
}

/** Outlines of what the lamp in hand could light; the light itself is cut by the shader. */
export function reach(_wash: Pen, pen: Pen, { x, y, outline: o, bearings, halfArc, range }: PlannedLight, w: World): void {
  if (o.length > 0) pen.dash([...o, o[0]!, o[1]!], 4, INK.key, 12, 9);
  for (const a of bearings) pen.path([x, y, ...visibility(x, y, a, halfArc, range, w.occluders)], 5, INK.key, 1, 1, true);
}
export const earshot = (wash: Pen, x: number, y: number): void => wash.disc(x, y, BUOY_RADIUS, INK.light);

export const spot = (pen: Pen, x: number, y: number, water: boolean): void =>
  pen.disc(x, y, water ? 2.4 : 4, water ? INK.key : INK.yellow, water ? 0.6 : 1);

const HANDLE = 70;
/** Drawn at its usual size, or larger where the chart is small. */
export function handle(pen: Pen, x: number, y: number, facing: number, strong: boolean, scale: number): void {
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

export function rehearse(pen: Pen, x: number, y: number, a: number, far: number): void {
  const c = Math.cos(a);
  const n = Math.sin(a);
  pen.gouge(x + c * far, y + n * far, x + c * 24, y + n * 24, 9, INK.key);
  pen.gouge(x + c * (far - 6), y + n * (far - 6), x + c * 26, y + n * 26, 5, INK.yellow);
}

const BRACKETS = { hover: [6, 3], selected: [8, 4.5], placing: [6, 4] } as const;
export function brackets(pen: Pen, x: number, y: number, why: keyof typeof BRACKETS): void {
  const [out, width] = BRACKETS[why];
  const h = CELL / 2 + out;
  pen.at(x, y);
  for (const [tint, grow] of [[INK.key, 4.5], [INK.yellow, 0]] as const) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) pen.path([sx * h, sy * (h - 11 - grow / 3), sx * h, sy * h, sx * (h - 11 - grow / 3), sy * h], width + grow, tint);
    }
  }
  pen.home();
}

export function refused(pen: Pen, x: number, y: number): void {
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
}
