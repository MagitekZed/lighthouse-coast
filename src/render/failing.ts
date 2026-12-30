// Lamps that will not burn all night: for which part of it each is out or low, and where beside
// its tower there is room for the clock that says so.
import { angleDiff } from '../game/geometry';
import { lastLight, type Failing, type Hour } from '../game/hours';
import { CELL, WORLD_H, WORLD_W } from '../game/tuning';
import type { Building, NightDef, Vec2 } from '../game/types';
import { cellCentre, cellsOf, offSquare } from '../game/world';
import { beamAngles } from './beams';
import { clearOfNames, type Name } from './names';

/** From and to are shares of the night: 0 at dusk, 1 when the last ship is in. */
export interface Spell { readonly how: Failing; readonly from: number; readonly to: number }

/** By building id. */
export function spellsOf(hours: readonly Hour[], def: NightDef): Map<number, Spell> {
  const end = lastLight(def);
  const share = (t: number): number => Math.min(1, t / end);
  const out = new Map<number, Spell>();
  hours.forEach(({ from, failing }, i) => {
    const to = share(hours[i + 1]?.from ?? Infinity);
    for (const [id, how] of failing) out.set(id, { how, from: out.get(id)?.from ?? share(from), to });
  });
  return out;
}

/** Is there still something to say about this lamp, so far into the night? One that is out for good says it by itself. */
export const isDue = ({ from, to }: Spell, now: number): boolean => now < (to < 1 ? to : from);

type Lamp = Pick<Building, 'cell' | 'x' | 'y' | 'facing'>;
/** What it has to keep off. `laid` are points along tracks and jetties, `strikes` where the forecast has ships strike. */
interface Around {
  readonly built: readonly Pick<Building, 'kind' | 'cell'>[];
  readonly laid?: readonly Vec2[];
  readonly strikes?: readonly Vec2[];
  readonly names?: readonly Name[];
}
/** Room between the brackets round a cell and the clock. */
const GAP = 11;
/** About as far as a cross reaches, with the few steps out to sea it is printed at. */
const STRIKE = 26;
/**
 * The middle of a clock that reaches `r` from it: to one side of the tower, by its foot or by its lantern, off the
 * light it throws by day, whatever else is built, and the edge of the chart.
 */
export function clockSpot(lamp: Lamp, beams: number, r: number, { built, laid = [], strikes = [], names = [] }: Around): Vec2 {
  const foot = cellCentre(lamp.cell);
  const off = CELL / 2 + GAP + r;
  let best = foot;
  let least = Infinity;
  for (const [i, [side, y]] of ([[1, foot.y], [-1, foot.y], [1, lamp.y], [-1, lamp.y]] as const).entries()) {
    const p = { x: foot.x + side * off, y };
    let cost = i;
    const way = Math.atan2(p.y - lamp.y, p.x - lamp.x);
    const near = Math.min(...beamAngles(lamp.facing, beams).map((a) => Math.abs(angleDiff(a, way))));
    cost += near < 0.6 ? 40 * (1 - near / 0.6) + 10 : 0;
    // High on a tower at the top of the chart hangs the sign that says which way round it turns, and it hangs to the right.
    if (side > 0 && lamp.y < 90) cost += 8;
    if (p.x - r < 14 || p.x + r > WORLD_W - 14 || p.y - r < 14 || p.y + r > WORLD_H - 14) cost += 100;
    for (const b of built) {
      if (b.cell.col === lamp.cell.col && b.cell.row === lamp.cell.row) continue;
      const deep = r - Math.min(...cellsOf(b.kind, b.cell).map((c) => offSquare(c, p)));
      if (deep > 0) cost += 20 + deep;
    }
    if (laid.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < r + 9)) cost += 6;
    if (!clearOfNames(names, p.x, p.y, r)) cost += 5;
    // No word matters as much as where a ship is lost.
    if (strikes.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < r + STRIKE)) cost += 9;
    if (cost < least) [least, best] = [cost, p];
  }
  return best;
}
