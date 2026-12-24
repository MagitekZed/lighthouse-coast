// What may be built where, and what it costs. Pure: callers apply the result.
import type { BuildKind, Building, Cell } from './types';
import {
  COLS, COST, FIELD_NEIGHBOUR, FIELD_YIELD, JETTY_COST, LENS, MAX_BUOYS, MAX_LAMPS, TRACK_COST,
} from './tuning';
import { cellIndex, inBounds, type World } from './world';

export type Refusal =
  | 'water' | 'land' | 'ridge' | 'reef' | 'taken' | 'meadow' | 'harbour' | 'crowded' | 'too-many' | 'oil' | 'chart';

export const REFUSAL_TEXT: Readonly<Record<Refusal, string>> = {
  water: 'Needs dry land',
  land: 'Buoys float: place it on the water',
  ridge: 'Too steep to build on',
  reef: 'Too shallow here',
  taken: 'Something stands here already',
  meadow: 'Colza only grows on meadow',
  harbour: 'Keep the harbour clear',
  crowded: 'Too close to another lighthouse',
  'too-many': 'This coast has as many as it can take',
  oil: 'Not enough oil',
  chart: 'Off the chart',
};

export interface Quote {
  readonly cost: number;
  readonly path: readonly Cell[];
  readonly jetty: boolean;
  /** Track cells that do not exist yet. */
  readonly newTrack: number;
  readonly refusal: Refusal | null;
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Every cell that already carries track, plus the harbour. */
export function trackCells(w: World, buildings: readonly Building[]): Set<number> {
  const out = new Set<number>([cellIndex(w.map.harbour)]);
  for (const b of buildings) for (const c of b.path) out.add(cellIndex(c));
  return out;
}

/** Cheapest route from the harbour; existing track is free. Null if there is no way over land. */
export function route(w: World, buildings: readonly Building[], to: Cell): { path: Cell[]; fresh: number } | null {
  const laid = trackCells(w, buildings);
  const start = cellIndex(w.map.harbour);
  const goal = cellIndex(to);
  const dist = new Map<number, number>([[start, 0]]);
  const from = new Map<number, number>();
  const open: number[] = [start];
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist.get(open[i]!)! < dist.get(open[bi]!)!) bi = i;
    const cur = open.splice(bi, 1)[0]!;
    if (cur === goal) break;
    const col = cur % COLS;
    const row = Math.floor(cur / COLS);
    for (const [dc, dr] of NEIGHBOURS) {
      const c = { col: col + dc, row: row + dr };
      if (!inBounds(c)) continue;
      const k = cellIndex(c);
      if (w.ground[k] !== 'land' && k !== start) continue;
      const d = dist.get(cur)! + (laid.has(k) ? 0.001 : 1);
      if (d < (dist.get(k) ?? Infinity)) {
        if (!dist.has(k)) open.push(k);
        dist.set(k, d);
        from.set(k, cur);
      }
    }
  }
  if (!dist.has(goal)) return null;
  const path: Cell[] = [];
  for (let k: number | undefined = goal; k !== undefined; k = from.get(k)) {
    path.unshift({ col: k % COLS, row: Math.floor(k / COLS) });
  }
  return { path, fresh: path.filter((c) => !laid.has(cellIndex(c))).length };
}

export function quote(w: World, buildings: readonly Building[], oil: number, kind: BuildKind, cell: Cell): Quote {
  const no = (refusal: Refusal): Quote => ({ cost: COST[kind], path: [], jetty: false, newTrack: 0, refusal });
  if (!inBounds(cell)) return no('chart');
  const k = cellIndex(cell);
  const ground = w.ground[k]!;
  if (k === cellIndex(w.map.harbour)) return no('harbour');
  if (buildings.some((b) => cellIndex(b.cell) === k)) return no('taken');
  if (ground === 'reef') return no('reef');
  if (ground === 'ridge') return no('ridge');
  if (kind === 'buoy') {
    if (ground !== 'water') return no('land');
    if (buildings.filter((b) => b.kind === 'buoy').length >= MAX_BUOYS) return no('too-many');
    return { cost: COST.buoy, path: [], jetty: false, newTrack: 0, refusal: oil < COST.buoy ? 'oil' : null };
  }
  if (ground !== 'land') return no('water');
  if (kind === 'field' && !w.meadowCells.has(k)) return no('meadow');
  if (kind === 'lamp') {
    const lamps = buildings.filter((b) => b.kind === 'lamp');
    if (lamps.length >= MAX_LAMPS) return no('too-many');
    if (lamps.some((b) => Math.max(Math.abs(b.cell.col - cell.col), Math.abs(b.cell.row - cell.row)) < 2)) {
      return no('crowded');
    }
  }
  const r = route(w, buildings, cell);
  const cost = COST[kind] + (r ? r.fresh * TRACK_COST : JETTY_COST);
  return { cost, path: r?.path ?? [], jetty: !r, newTrack: r?.fresh ?? 0, refusal: oil < cost ? 'oil' : null };
}

export function fieldYield(buildings: readonly Building[], field: Building): number {
  const near = buildings.filter(
    (b) => b.kind === 'field' && Math.abs(b.cell.col - field.cell.col) + Math.abs(b.cell.row - field.cell.row) === 1,
  ).length;
  return FIELD_YIELD + FIELD_NEIGHBOUR * Math.min(2, near);
}

export const harvest = (buildings: readonly Building[]): number =>
  buildings.reduce((sum, b) => sum + (b.kind === 'field' ? fieldYield(buildings, b) : 0), 0);

export const upkeep = (buildings: readonly Building[]): number =>
  buildings.reduce((sum, b) => sum + (b.kind === 'lamp' ? LENS[b.lens].upkeep : 0), 0);
