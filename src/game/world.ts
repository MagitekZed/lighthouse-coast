import type { BuildKind, Cell, Edge, MapDef, Polygon, Reef, Vec2 } from './types';
import { CELL, COLS, LANTERN_UP, ROWS, WORLD_H, WORLD_W } from './tuning';
import { flipPoints } from './flip';
import { edgesOf, inAny, naturalise, smoothPath, stampDistance } from './geometry';

/** A lane resampled at even spacing, with tangents. */
export interface LanePath {
  readonly name: string;
  readonly opens: number;
  readonly length: number;
  readonly points: readonly Vec2[];
}

export const LANE_STEP = 4;
const FIELD_STEP = 8;
const FIELD_W = WORLD_W / FIELD_STEP + 1;
const FIELD_H = WORLD_H / FIELD_STEP + 1;

export type Ground = 'water' | 'reef' | 'land' | 'ridge';

/** Everything derived once from a map. Immutable during play. */
export interface World {
  readonly map: MapDef;
  /** Naturalised outlines: the shapes to draw, collide with and cast shadows from. */
  readonly land: readonly Polygon[];
  readonly ridges: readonly Polygon[];
  readonly meadows: readonly Polygon[];
  readonly reefs: readonly Reef[];
  /** Ridge edges: the only thing that blocks light. */
  readonly occluders: readonly Edge[];
  readonly lanes: readonly LanePath[];
  readonly ground: readonly Ground[];
  readonly meadowCells: ReadonlySet<number>;
  readonly harbour: Vec2;
  /** Signed distance to the nearest land or reef, sampled on a coarse grid. */
  readonly hazard: Float32Array;
}

export const cellIndex = (c: Cell): number => c.row * COLS + c.col;
export const inBounds = (c: Cell): boolean => c.col >= 0 && c.row >= 0 && c.col < COLS && c.row < ROWS;
export const cellCentre = (c: Cell): Vec2 => ({ x: (c.col + 0.5) * CELL, y: (c.row + 0.5) * CELL });
/** The cells a building fills: a tower has its foot in the first and its lantern in the last. */
export const cellsOf = (kind: BuildKind, foot: Cell): readonly Cell[] =>
  (kind === 'lamp' ? [foot, { col: foot.col, row: foot.row - LANTERN_UP }] : [foot]);
/** Where a building does its work: a lamp's light leaves from its lantern, not its foot. */
export const worksAt = (kind: BuildKind, foot: Cell): Vec2 => cellCentre(cellsOf(kind, foot).at(-1)!);
export const cellAt = (x: number, y: number): Cell => ({ col: Math.floor(x / CELL), row: Math.floor(y / CELL) });

function buildLane(def: MapDef['lanes'][number]): LanePath {
  const raw = smoothPath(def.points);
  const points: Vec2[] = [];
  let carry = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i]!;
    const b = raw[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    let d = carry;
    for (; d <= len; d += LANE_STEP) {
      points.push({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len });
    }
    carry = d - len;
  }
  return { name: def.name, opens: def.opens ?? 0, points, length: (points.length - 1) * LANE_STEP };
}

/** Position on a lane at distance s (clamped). */
export function laneAt(lane: LanePath, s: number): Vec2 {
  const f = Math.max(0, Math.min(lane.points.length - 1.0001, s / LANE_STEP));
  const i = Math.floor(f);
  const a = lane.points[i]!;
  const b = lane.points[i + 1]!;
  const t = f - i;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function laneHeading(lane: LanePath, s: number): number {
  const a = laneAt(lane, s - 10);
  const b = laneAt(lane, s + 10);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export function hazardDistance(w: World, x: number, y: number): number {
  const fx = Math.max(0, Math.min(FIELD_W - 1.001, x / FIELD_STEP));
  const fy = Math.max(0, Math.min(FIELD_H - 1.001, y / FIELD_STEP));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const h = w.hazard;
  const k = j * FIELD_W + i;
  return (
    (h[k]! * (1 - u) + h[k + 1]! * u) * (1 - v) + (h[k + FIELD_W]! * (1 - u) + h[k + FIELD_W + 1]! * u) * v
  );
}

/** The outlines of a map, naturalised. They are roughened as they were drawn and turned over afterwards, so a turned chart is an exact mirror image. */
export function outlinesOf({ land, ridges, meadows, flip = 'plain' }: Pick<MapDef, 'land' | 'ridges' | 'meadows' | 'flip'>): Pick<World, 'land' | 'ridges' | 'meadows'> {
  const rough = (ps: readonly Polygon[], k: number): Polygon[] =>
    ps.map((p) => flipPoints(flip, naturalise(flipPoints(flip, p), k, WORLD_W, WORLD_H)));
  return { land: rough(land, 0.42), ridges: rough(ridges, 0.3), meadows: rough(meadows, 0.3) };
}

export function buildWorld(map: MapDef, shoals: readonly Reef[] = []): World {
  const reefs = [...map.reefs, ...shoals];
  const { land, ridges, meadows } = outlinesOf(map);

  const hazard = new Float32Array(FIELD_W * FIELD_H).fill(WORLD_W + WORLD_H);
  for (const p of land) stampDistance(hazard, FIELD_W, FIELD_STEP, p);
  for (const r of reefs) {
    for (let k = 0; k < hazard.length; k++) {
      const x = (k % FIELD_W) * FIELD_STEP - r.x;
      const y = Math.floor(k / FIELD_W) * FIELD_STEP - r.y;
      hazard[k] = Math.min(hazard[k]!, Math.sqrt(x * x + y * y) - r.r);
    }
  }

  const ground: Ground[] = [];
  const meadowCells = new Set<number>();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const { x, y } = cellCentre({ col, row });
      let g: Ground = 'water';
      if (inAny(x, y, ridges)) g = 'ridge';
      else if (inAny(x, y, land)) g = 'land';
      else if (reefs.some((r) => Math.hypot(x - r.x, y - r.y) < r.r + 12)) g = 'reef';
      ground.push(g);
      if (g === 'land' && inAny(x, y, meadows)) meadowCells.add(row * COLS + col);
    }
  }

  return {
    map,
    land,
    ridges,
    meadows,
    reefs,
    occluders: edgesOf(ridges),
    lanes: map.lanes.map(buildLane),
    ground,
    meadowCells,
    harbour: cellCentre(map.harbour),
    hazard,
  };
}
