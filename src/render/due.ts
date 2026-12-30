// The Great Ship by day: where, beside the mouth of the channel she will come in by, there is room to print her.
import type { Box, Panel } from '../app/view';
import type { Forecast } from '../game/forecast';
import { CELL, WORLD_H, WORLD_W } from '../game/tuning';
import type { Building, NightDef, Vec2 } from '../game/types';
import { cellCentre, cellsOf, LANE_STEP, laneAt, laneHeading, type LanePath, type World } from '../game/world';
import { sample, type Field } from './field';
import { boxOf, type Name } from './names';

/** Half the width and height of her mark, in world units. */
export type DueSize = (heading: number) => readonly [side: number, high: number];
/** Her mark: its middle, the place on the channel it belongs to, and the way she will be sailing there. */
export interface Due extends Vec2 { readonly at: Vec2; readonly heading: number }

/** The lane she sails tonight, or none. It is known even where its water is uncharted: only how she fares there is not. */
export function hersOf(w: World, def: Pick<NightDef, 'ships'>): LanePath | null {
  const her = def.ships.find((c) => c.kind === 'liner' && c.count > 0);
  return (her && w.lanes[her.lane]) ?? null;
}

export interface DueRoom {
  /** What ships strike tonight as things stand, and how far each cross reaches. */
  readonly crosses: readonly Vec2[];
  readonly cross: number;
  /** Between the middle of the lane and her mark. */
  readonly gap: number;
  /** How much of the chart's edge is out of sight. */
  readonly rim: number;
  readonly names: readonly Name[];
  readonly rose: (Vec2 & { readonly r: number }) | null;
  readonly built: readonly Pick<Building, 'kind' | 'cell' | 'x' | 'y' | 'facing'>[];
  readonly panels: readonly Panel[];
}

/** How far in from where ships appear she may stand and still be at the mouth. */
const MOUTH = 420;
const STEP = 12;
/** About where the rays lie that show which way a lamp points, out from its lantern. */
const RAYS = [44, 78] as const;
/** How much further than need be from the lane, if there is no room beside it. */
const OFF = [0, 24, 48] as const;

/** Do a mark this large at `p` and something this far out from `q` meet? */
const meets = (p: Vec2, [hw, hh]: readonly [number, number], q: Vec2, x: number, y = x): boolean => Math.abs(p.x - q.x) < hw + x && Math.abs(p.y - q.y) < hh + y;
const covers = (p: Vec2, [hw, hh]: readonly [number, number], b: Box): boolean => p.x + hw > b.x && p.x - hw < b.x + b.w && p.y + hh > b.y && p.y - hh < b.y + b.h;

export function dueSpot(w: World, f: Field, lane: LanePath, size: DueSize, room: DueRoom): Due {
  let best: Due | null = null;
  let least = Infinity;
  const edge = room.rim + 12;
  for (let s = 0; s <= Math.min(MOUTH, lane.length / 2); s += STEP) {
    const at = laneAt(lane, s);
    const heading = laneHeading(lane, s);
    const half = size(heading);
    const [nx, ny] = [-Math.sin(heading), Math.cos(heading)];
    for (const side of [-1, 1]) for (const off of OFF) {
      const out = side * (Math.abs(nx) * half[0] + Math.abs(ny) * half[1] + room.gap + off);
      const p = { x: at.x + nx * out, y: at.y + ny * out };
      const over = Math.max(0, half[0] + edge - p.x, p.x + half[0] + edge - WORLD_W, half[1] + edge - p.y, p.y + half[1] + edge - WORLD_H);
      let cost = s * 0.12 + off * 0.4 + (over > 0 ? 1000 + over : 0);
      if (cost >= least) continue;
      for (const b of room.panels) if (covers(p, half, b)) cost += b.always ? 150 : 90;
      if (room.crosses.some((c) => meets(p, half, c, room.cross))) cost += 100;
      if (room.names.some((n) => !n.hidden && meets(p, half, n, boxOf(n).hw + 4, boxOf(n).hh + 4))) cost += 80;
      if (room.rose && meets(p, half, room.rose, room.rose.r)) cost += 60;
      for (const b of room.built) if (cellsOf(b.kind, b.cell).some((c) => meets(p, half, cellCentre(c), CELL / 2 + 6))) cost += 90;
      for (const b of room.built) {
        if (b.kind === 'lamp' && RAYS.some((r) => meets(p, half, { x: b.x + Math.cos(b.facing) * r, y: b.y + Math.sin(b.facing) * r }, 8))) cost += 45;
      }
      // Beside another channel she would be read as sailing that one.
      const near = (l: LanePath): number => {
        let d = Infinity;
        for (let i = 0; i < l.points.length; i += 16 / LANE_STEP) d = Math.min(d, Math.hypot(l.points[i]!.x - p.x, l.points[i]!.y - p.y));
        return d;
      };
      const own = near(lane);
      for (const l of w.lanes) if (l !== lane && near(l) < own * 1.6) cost += 70;
      for (const l of w.lanes) for (let i = 0; i < l.points.length; i += 16 / LANE_STEP) if (meets(p, half, l.points[i]!, 2)) { cost += 60; break; }
      // Best on open water, off the rocks.
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
        const [x, y] = [p.x + i * half[0], p.y + j * half[1]];
        if (sample(f.reef, x, y) < 6) cost += 5;
        if (sample(f.land, x, y) < 6) cost += 4;
      }
      if (cost < least) [least, best] = [cost, { ...p, at, heading }];
    }
  }
  return best!;
}

/** Finds her place again only when something she keeps off has changed. */
export class DueCache {
  private key = '';
  private forecast: Forecast | null = null;
  private due: Due | null = null;
  /** `forecast`: tonight as things stand. She hangs still while something is only tried, or the parts of a night are looked through. */
  get(w: World, f: Field, lane: LanePath, size: DueSize, forecast: Forecast, room: DueRoom): Due {
    const key = `${w.map.id} ${lane.name} ${room.gap} ${room.rim} ${room.panels.map((p) => `${p.x},${p.y},${p.w}`).join(' ')} ${room.names.map((n) => `${n.x},${n.y},${n.hidden}`).join(' ')}`;
    if (!this.due || forecast !== this.forecast || key !== this.key) {
      this.forecast = forecast;
      this.key = key;
      this.due = dueSpot(w, f, lane, size, room);
    }
    return this.due;
  }
}
