// What may be built where, and what it costs. Pure: callers apply the result.
import type { BuildKind, Building, Cell, Vec2 } from './types';
import {
  COLS, JETTY_COST, LENS, MAX_LAMPS, TRACK_COST,
} from './tuning';
import { RULES, type Rules } from './rules';
import { cellAt, cellIndex, cellsOf, inBounds, offSquare, type World } from './world';

export type Refusal =
  | 'water' | 'land' | 'ridge' | 'reef' | 'deep' | 'taken' | 'meadow' | 'harbour' | 'crowded' | 'too-many' | 'oil' | 'chart'
  // The foot may stand here, but the lantern above it may not.
  | 'top' | 'shadow' | 'overhead'
  | 'only';

export const REFUSAL_TEXT: Readonly<Record<Refusal, string>> = {
  water: 'Needs dry land',
  land: 'Buoys float: place it on the water',
  ridge: 'Too steep to build on',
  reef: 'Rocks are in the way',
  deep: 'Buoys need shallow water',
  taken: 'Something stands here already',
  meadow: 'Colza only grows on meadow',
  harbour: 'Keep the harbour clear',
  crowded: 'Too close to another lighthouse',
  'too-many': 'This coast has as many as it can take',
  oil: 'Not enough oil',
  chart: 'Off the chart',
  top: 'Too close to the top of the chart',
  shadow: 'High ground would block its light',
  overhead: 'No room above for the lantern',
  only: 'The great light stands alone',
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

const filled = (buildings: readonly Building[], k: number): boolean =>
  buildings.some((b) => cellsOf(b.kind, b.cell).some((c) => cellIndex(c) === k));

/** Why a tower with its foot here could not hold up a working lantern; null if it could. */
function lanternRefusal(w: World, others: readonly Building[], foot: Cell): Refusal | null {
  const top = cellsOf('lamp', foot).at(-1)!;
  if (!inBounds(top)) return 'top';
  const k = cellIndex(top);
  if (k === cellIndex(w.map.harbour)) return 'harbour';
  if (w.ground[k] === 'ridge') return 'shadow';
  return filled(others, k) ? 'overhead' : null;
}

/** Why this may not stand here, whatever oil there is; null if it may. */
export function siteRefusal(w: World, buildings: readonly Building[], kind: BuildKind, cell: Cell, rules: Rules = RULES): Refusal | null {
  if (!inBounds(cell)) return 'chart';
  const k = cellIndex(cell);
  const ground = w.ground[k]!;
  if (k === cellIndex(w.map.harbour)) return 'harbour';
  if (filled(buildings, k)) return 'taken';
  if (ground === 'reef') return 'reef';
  if (ground === 'ridge') return 'ridge';
  if (kind === 'buoy') {
    if (ground !== 'water') return 'land';
    if (!w.shallows.has(k)) return 'deep';
    return buildings.filter((b) => b.kind === 'buoy').length >= rules.mostBuoys ? 'too-many' : null;
  }
  if (ground !== 'land') return 'water';
  if (kind === 'field' && !w.meadowCells.has(k)) return 'meadow';
  if (kind !== 'lamp') return null;
  const lamps = buildings.filter((b) => b.kind === 'lamp');
  if (rules.greatLight && lamps.length > 0) return 'only';
  if (lamps.length >= MAX_LAMPS) return 'too-many';
  if (lamps.some((b) => Math.max(Math.abs(b.cell.col - cell.col), Math.abs(b.cell.row - cell.row)) < 2)) {
    return 'crowded';
  }
  return lanternRefusal(w, buildings, cell);
}

/**
 * The square something that wants dry land goes in when this is the point meant, give or take `slack`. A square is dry or steep if its
 * middle is, so a ledge drawn under the pointer may lie in a square that is not one: then it is the nearest beside it, within reach, that will do.
 */
export function footingAt(w: World, buildings: readonly Building[], kind: BuildKind, p: Vec2, slack: number, rules: Rules = RULES): Cell {
  const cell = cellAt(p.x, p.y);
  const why = siteRefusal(w, buildings, kind, cell, rules);
  if (why !== 'water' && why !== 'ridge') return cell;
  return [-1, 0, 1].flatMap((row) => [-1, 0, 1].map((col) => ({ col: cell.col + col, row: cell.row + row })))
    .filter((c) => offSquare(c, p) <= slack && siteRefusal(w, buildings, kind, c, rules) === null).sort((a, b) => offSquare(a, p) - offSquare(b, p))[0] ?? cell;
}

/** Oil for this many new squares of track. */
export const trackPrice = (squares: number): number => Math.round(squares * TRACK_COST);

/** What one of these costs before its track. The crew may lay the first bell for nothing. */
export const basePrice = (buildings: readonly Building[], kind: BuildKind, rules: Rules = RULES): number =>
  (kind === 'buoy' && rules.firstBuoy && !buildings.some((b) => b.kind === 'buoy') ? 0 : rules.cost[kind]);

/** Does this need a way over land to it? */
export const needsTrack = (kind: BuildKind, { mirrorTrack }: Pick<Rules, 'mirrorTrack'> = RULES): boolean =>
  kind !== 'buoy' && (kind !== 'mirror' || mirrorTrack);

export function quote(
  w: World, buildings: readonly Building[], oil: number, kind: BuildKind, cell: Cell, rules: Rules = RULES,
): Quote {
  const refusal = siteRefusal(w, buildings, kind, cell, rules);
  const base = basePrice(buildings, kind, rules);
  if (refusal || !needsTrack(kind, rules)) {
    return { cost: base, path: [], jetty: false, newTrack: 0, refusal: refusal ?? (oil < base ? 'oil' : null) };
  }
  const r = route(w, buildings, cell);
  const cost = base + (r ? trackPrice(r.fresh) : JETTY_COST);
  return { cost, path: r?.path ?? [], jetty: !r, newTrack: r?.fresh ?? 0, refusal: oil < cost ? 'oil' : null };
}

/** Oil a dawn from this field. The first ones built are the first ones counted. */
export function fieldYield(buildings: readonly Building[], field: Building, { field: rule }: Rules): number {
  const fields = buildings.filter((b) => b.kind === 'field');
  if (fields.indexOf(field) >= rule.full) return rule.beyond;
  const near = fields.filter(
    (b) => Math.abs(b.cell.col - field.cell.col) + Math.abs(b.cell.row - field.cell.row) === 1,
  ).length;
  return rule.yields + rule.neighbour * Math.min(2, near);
}

export const harvest = (buildings: readonly Building[], rules: Rules): number =>
  buildings.reduce((sum, b) => sum + (b.kind === 'field' ? fieldYield(buildings, b, rules) : 0), 0);

type Standing = Pick<Building, 'kind' | 'cell'>;
/** The fields that feed this lighthouse: those in the eight squares round its foot, where the rules let them. */
export const feeders = <T extends Standing>(buildings: readonly T[], b: Standing, { fieldLights }: Pick<Rules, 'fieldLights'>): T[] =>
  (!fieldLights || b.kind !== 'lamp' ? [] : buildings.filter((f) => f.kind === 'field'
    && Math.max(Math.abs(f.cell.col - b.cell.col), Math.abs(f.cell.row - b.cell.row)) === 1));

/** Oil a night that this one burns. */
export const burnOf = <T extends Standing>(buildings: readonly T[], b: Standing & Pick<Building, 'lens'>, rules: Rules): number =>
  (b.kind !== 'lamp' || feeders(buildings, b, rules).length > 0 ? 0 : LENS[b.lens].upkeep);

/** What they all burn tonight, but for those left dark. */
export const upkeep = (buildings: readonly Building[], rules: Rules = RULES): number =>
  buildings.reduce((sum, b) => sum + (b.dark ? 0 : burnOf(buildings, b, rules)), 0);
