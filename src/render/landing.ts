// Whatever has no way to the harbour over land sends its goods by sea. The rules only say that
// it has a jetty; this finds the line down to the water, so that only the last stretch is
// built out over it and neighbours share one way out.
import { CELL, COLS } from '../game/tuning';
import type { Building, Cell, Vec2 } from '../game/types';
import { cellCentre, cellIndex, cellsOf, inBounds, type World } from '../game/world';
import type { Field } from './field';
import { seaward } from './lay';
import { cellOf } from './track';

export interface WayOut {
  /** From the building to where its line meets another's or comes down to the shore. */
  readonly path: readonly Cell[];
  /** Where its jetty begins; null when it shares a neighbour's. */
  readonly shore: Vec2 | null;
}

/** A jetty no longer than this may stand at the end of a line, from the middle of its cell. */
const LONGEST = CELL * 1.6;
const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** Straight lines look laid, not wandered. */
const BEND = 0.35;
/** Steps worth walking so that a jetty is not hidden behind a tower. */
const HIDDEN = 2;

/** Would a jetty from `p` out over the water lie behind this tower? One that begins at its foot and runs any other way is plain to see. */
function behind(tower: Cell, p: Vec2, angle: number, reach: number): boolean {
  const foot = cellCentre(tower);
  const x = p.x + Math.cos(angle) * reach - foot.x;
  const y = p.y + Math.sin(angle) * reach - foot.y;
  return Math.abs(x) < CELL * 0.7 && y < -CELL / 4 && y > -CELL * 2;
}

function find(w: World, f: Field, home: Cell, joined: ReadonlySet<number>, built: ReadonlySet<number>, towers: readonly Cell[]): WayOut {
  // One entry for each cell and each way of coming into it.
  const best = new Map<number, number>();
  const from = new Map<number, number>();
  const start = cellIndex(home) * 4;
  const open = [0, 1, 2, 3].map((d) => start + d);
  for (const s of open) best.set(s, 0);
  let goal = -1;
  let least = Infinity;
  while (open.length > 0) {
    let at = 0;
    for (let i = 1; i < open.length; i++) if (best.get(open[i]!)! < best.get(open[at]!)!) at = i;
    const cur = open.splice(at, 1)[0]!;
    const cost = best.get(cur)!;
    if (cost >= least) break;
    const k = Math.floor(cur / 4);
    const c = cellOf(k);
    const p = cellCentre(c);
    const { angle, reach } = seaward(f, p.x, p.y);
    const lost = towers.some((t) => behind(t, p, angle, reach)) ? HIDDEN : 0;
    const end = joined.has(k) ? cost : reach <= LONGEST ? cost + reach / CELL + lost : Infinity;
    if (end < least) {
      least = end;
      goal = cur;
    }
    SIDES.forEach(([dc, dr], d) => {
      const to = { col: c.col + dc, row: c.row + dr };
      const n = cellIndex(to);
      if (!inBounds(to) || w.ground[n] !== 'land') return;
      const next = cost + 1 + (d === cur % 4 || k * 4 === start ? 0 : BEND) + (built.has(n) && !joined.has(n) ? 2 : 0);
      const s = n * 4 + d;
      if (next >= (best.get(s) ?? Infinity)) return;
      if (!open.includes(s)) open.push(s);
      best.set(s, next);
      from.set(s, cur);
    });
  }
  // Too far inland for that: the jetty runs all the way, as the rules have it.
  if (goal < 0) return { path: [home], shore: cellCentre(home) };
  const path: Cell[] = [];
  for (let s: number | undefined = goal; s !== undefined; s = from.get(s)) path.unshift(cellOf(Math.floor(s / 4)));
  const last = path[path.length - 1]!;
  return { path, shore: joined.has(cellIndex(last)) ? null : cellCentre(last) };
}

type Landed = Pick<Building, 'kind' | 'cell' | 'jetty'>;
const known = new Map<string, readonly WayOut[]>();

/** One for each building that has a jetty, in the order they stand in the list. */
export function waysOut(w: World, f: Field, buildings: readonly Landed[]): readonly WayOut[] {
  if (!buildings.some((b) => b.jetty)) return [];
  const key = `${w.map.id} ${buildings.map((b) => `${b.kind[0]}${b.cell.row * COLS + b.cell.col}${b.jetty ? 'j' : ''}`).join(' ')}`;
  let ways = known.get(key);
  if (!ways) {
    const built = new Set(buildings.flatMap((b) => cellsOf(b.kind, b.cell).map(cellIndex)));
    const towers = buildings.filter((b) => b.kind === 'lamp').map((b) => b.cell);
    const joined = new Set<number>();
    ways = buildings.filter((b) => b.jetty).map((b) => {
      const way = find(w, f, b.cell, joined, built, towers);
      for (const c of way.path) joined.add(cellIndex(c));
      return way;
    });
    // What stands, and what is in hand over it.
    if (known.size > 7) known.clear();
    known.set(key, ways);
  }
  return ways;
}
