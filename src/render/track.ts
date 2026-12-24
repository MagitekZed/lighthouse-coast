// The line that feeds a lamp: which way it leaves each cell, and how it is laid.
import { CELL, COLS, TAU } from '../game/tuning';
import type { Cell } from '../game/types';
import { cellIndex } from '../game/world';
import type { Ink } from './ink';
import type { Pen } from './Pen';

/** Cell -> directions the track leaves it in. */
export type TrackMap = Map<number, [number, number][]>;

export function trackMap(buildings: readonly { readonly path: readonly Cell[] }[]): TrackMap {
  const out: TrackMap = new Map();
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

/** Only the part of a path that is not laid already. */
export function freshTrack(path: readonly Cell[], laid: ReadonlySet<number>): TrackMap {
  const fresh = trackMap([{ path }]);
  for (const [k, dirs] of fresh) {
    const isNew = !laid.has(k);
    const keep = dirs.filter(([dx, dy]) => isNew || !laid.has(k + dx + dy * COLS));
    if (keep.length > 0) fresh.set(k, keep);
    else fresh.delete(k);
  }
  return fresh;
}

export const cellOf = (k: number): Cell => ({ col: k % COLS, row: Math.floor(k / COLS) });

export interface Gauge {
  readonly bed: number;
  readonly rail: number;
  /** Half the length of a tie, and its width. */
  readonly tie: number;
  readonly tieWidth: number;
}

/** Rails and ties, turning corners properly. */
export function layTrack(pen: Pen, cells: TrackMap, g: Gauge, bed: Ink, line: Ink, alpha = 1): void {
  for (const pass of [0, 1]) {
    for (const [key, dirs] of cells) {
      const c = cellOf(key);
      const x = (c.col + 0.5) * CELL;
      const y = (c.row + 0.5) * CELL;
      const h = CELL / 2;
      const [p, q] = dirs;
      const bend = dirs.length === 2 && p![0] * q![0] + p![1] * q![1] === 0;
      if (bend) {
        const cx = (p![0] + q![0]) * h;
        const cy = (p![1] + q![1]) * h;
        const from = Math.atan2(p![1] * h - cy, p![0] * h - cx);
        let to = Math.atan2(q![1] * h - cy, q![0] * h - cx);
        if (to - from > Math.PI) to -= TAU;
        if (from - to > Math.PI) to += TAU;
        if (pass === 0) pen.arc(x + cx, y + cy, h, g.bed, from, to, bed, alpha);
        else {
          pen.arc(x + cx, y + cy, h, g.rail, from, to, line, alpha);
          for (let i = 0; i < 3; i++) {
            const a = from + ((to - from) * (i + 0.5)) / 3;
            const ux = Math.cos(a);
            const uy = Math.sin(a);
            pen.line(x + cx + ux * (h - g.tie), y + cy + uy * (h - g.tie), x + cx + ux * (h + g.tie), y + cy + uy * (h + g.tie), g.tieWidth, line, alpha);
          }
        }
        continue;
      }
      for (const [dx, dy] of dirs) {
        if (pass === 0) pen.path([x, y, x + dx * h, y + dy * h], g.bed, bed, alpha);
        else {
          pen.path([x, y, x + dx * h, y + dy * h], g.rail, line, alpha);
          for (const t of [5, 15]) {
            const tx = x + dx * t;
            const ty = y + dy * t;
            pen.line(tx - dy * g.tie, ty - dx * g.tie, tx + dy * g.tie, ty + dx * g.tie, g.tieWidth, line, alpha);
          }
        }
      }
    }
  }
}
