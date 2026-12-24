// A quick stand-in for forecastNight, cheap enough to search with, and the search
// itself. The bots commit what it finds through the real session, whose own
// forecast stays the judge.
import type { Building, Cell, LensKind, NightDef } from '../src/game/types';
import {
  COLS, DRIFT_RAMP, ENTRY_FIX, HULL, JETTY_COST, LENS, LOST_SPEED, MAX_LAMPS, OMEGA,
  PERIOD, PILOT, RECOVER, ROWS, SHIP, TAU, BUOY_RADIUS,
} from '../src/game/tuning';
import { lineOfSight } from '../src/game/geometry';
import { shineOf } from '../src/game/light';
import type { Rules } from '../src/game/rules';
import { nextFix } from '../src/game/ships';
import { seaOf } from '../src/game/night';
import { quote, siteRefusal, trackCells, trackPrice } from '../src/game/build';
import { canUse, place, setFacing, setLens, type Session } from '../src/game/session';
import { cellCentre, cellIndex, cellsOf, hazardDistance, laneAt, worksAt, type World } from '../src/game/world';

export interface Item {
  kind: Building['kind'];
  cell: Cell;
  facing: number;
  lens: LensKind;
  /** Building id when it already stands. */
  id: number | null;
}

const STEP = 0.16;
const TURN = Math.round(PERIOD / STEP);
const S_STEP = 12;
const O_STEP = 6;
const O_MAX = 40;

interface LaneTable {
  readonly length: number;
  readonly cols: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly rock: Float32Array;
  readonly convoys: readonly { speed: number; count: number }[];
}

/** One night's danger, tabulated by distance along the lane and drift off it. */
export class Chart {
  private readonly lanes: LaneTable[];
  private readonly drift: number;
  private readonly sight = new Map<number, Uint8Array[]>();

  constructor(private readonly w: World, private readonly def: NightDef, private readonly rules: Rules, private readonly berth: number, private readonly runs = 8) {
    const sea = seaOf(def, rules);
    this.drift = Math.hypot(sea.currentX, sea.currentY);
    const ux = sea.currentX / this.drift;
    const uy = sea.currentY / this.drift;
    this.lanes = w.lanes.flatMap((lane, li) => {
      const convoys = def.ships.filter((c) => c.lane === li && c.count > 0);
      if (convoys.length === 0) return [];
      const cols = Math.ceil(lane.length / S_STEP) + 1;
      const x = new Float32Array(cols * O_MAX);
      const y = new Float32Array(cols * O_MAX);
      const rock = new Float32Array(cols * O_MAX);
      for (let i = 0; i < cols; i++) {
        const p = laneAt(lane, i * S_STEP);
        for (let o = 0; o < O_MAX; o++) {
          const k = i * O_MAX + o;
          x[k] = p.x + ux * o * O_STEP;
          y[k] = p.y + uy * o * O_STEP;
          rock[k] = hazardDistance(w, x[k]!, y[k]!);
        }
      }
      return [{ length: lane.length, cols, x, y, rock, convoys: convoys.map((c) => ({ speed: SHIP[c.kind].speed, count: c.count })) }];
    });
  }

  private seen(site: number, lane: number, k: number, x: number, y: number): boolean {
    if (this.w.occluders.length === 0) return true;
    let tables = this.sight.get(site);
    if (!tables) this.sight.set(site, tables = this.lanes.map((l) => new Uint8Array(l.x.length)));
    const t = tables[lane]!;
    if (t[k] === 0) {
      const c = cellCentre({ col: site % COLS, row: Math.floor(site / COLS) });
      t[k] = lineOfSight(c.x, c.y, x, y, this.w.occluders) ? 1 : 2;
    }
    return t[k] === 1;
  }

  /** A light as unit vectors for every moment of the turn, so the inner loop needs no trigonometry. */
  private light(b: Item): Beam {
    const shine = shineOf(b.kind, b.lens, this.def);
    const turn = b.kind === 'lamp' ? OMEGA * STEP : 0;
    const cos = new Float32Array(TURN);
    const sin = new Float32Array(TURN);
    for (let k = 0; k < TURN; k++) {
      cos[k] = Math.cos(b.facing + turn * k);
      sin[k] = Math.sin(b.facing + turn * k);
    }
    return {
      ...worksAt(b.kind, b.cell), site: cellIndex(cellsOf(b.kind, b.cell).at(-1)!), cos, sin, twin: shine.beams === 2,
      edge: Math.cos(shine.halfArc) ** 2, reach: shine.range ** 2, on: null,
    };
  }

  /** Expected groundings, and a smoother score that also dislikes being lost near rock. */
  judge(items: readonly Item[]): { trouble: number; score: number; hidden: number } {
    const { drift, runs, rules: { fixTime } } = this;
    const lamps = items.filter((b) => b.kind === 'lamp').map((b) => this.light(b));
    const mirrors = items.filter((b) => b.kind === 'mirror').map((b) => {
      const m = this.light(b);
      const on = new Uint8Array(TURN);
      const struck = lamps.filter((l) => lineOfSight(l.x, l.y, m.x, m.y, this.w.occluders));
      for (let k = 0; k < TURN; k++) if (struck.some((l) => falls(l, m.x, m.y, k))) on[k] = 1;
      return { ...m, on };
    });
    const beams = [...lamps, ...mirrors];
    const buoys = items.filter((b) => b.kind === 'buoy').map((b) => cellCentre(b.cell));
    const earshot = (BUOY_RADIUS - this.berth / 2) ** 2;
    const [ramp, slow, home, hull, spread] = [DRIFT_RAMP, 1 - LOST_SPEED, RECOVER, HULL + this.berth, ENTRY_FIX];

    let trouble = 0;
    let score = 0;
    let hidden = 0;
    for (let li = 0; li < this.lanes.length; li++) {
      const lane = this.lanes[li]!;
      const end = lane.length - PILOT;
      for (const convoy of lane.convoys) {
        const weight = convoy.count / runs;
        for (let r = 0; r < runs; r++) {
          const from = Math.round((r / runs) * TURN);
          let s = 0, off = 0, fix = spread, lost = 0, back = false, grounded = 0, fear = 0;
          for (let k = from; s < end && k < from + 600; k++) {
            const i = Math.round(s / S_STEP) * O_MAX + Math.min(O_MAX - 1, Math.round(off / O_STEP));
            const x = lane.x[i]!;
            const y = lane.y[i]!;
            let lit = false;
            for (const b of buoys) if ((b.x - x) ** 2 + (b.y - y) ** 2 <= earshot) lit = true;
            for (let n = 0; n < beams.length && !lit; n++) {
              lit = falls(beams[n]!, x, y, k % TURN) && this.seen(beams[n]!.site, li, i, x, y);
            }
            fix = nextFix(fix, lit, back, fixTime, STEP);
            lost = fix > 0 ? 0 : lost + STEP;
            const hold = Math.min(1, lost / ramp);
            if (hold > 0) off += drift * hold * STEP;
            else off = Math.max(0, off - home * (back ? 1.6 : 1) * STEP);
            s += convoy.speed * (1 - slow * hold) * (back ? 0.4 : 1) * STEP;
            const rock = lane.rock[Math.min(lane.cols - 1, Math.round(s / S_STEP)) * O_MAX + Math.min(O_MAX - 1, Math.round(off / O_STEP))]!;
            if (hold > 0 && rock < 60) fear += STEP;
            if (back) back = off >= 4 || rock < hull;
            else if (rock < hull && s < end) {
              grounded++;
              // Could any lamp be swung onto this spot by hand?
              if (!lamps.some((l) => (x - l.x) ** 2 + (y - l.y) ** 2 <= l.reach && this.seen(l.site, li, i, x, y))) hidden += weight;
              back = true;
              fix = fixTime;
              lost = 0;
            }
          }
          trouble += weight * Math.min(1, grounded);
          score += weight * (Math.min(1, grounded) + 0.25 * Math.max(0, grounded - 1) + 0.02 * fear);
        }
      }
    }
    return { trouble, score, hidden };
  }
}

interface Beam {
  readonly x: number;
  readonly y: number;
  /** The cell the light leaves from. */
  readonly site: number;
  readonly cos: Float32Array;
  readonly sin: Float32Array;
  readonly twin: boolean;
  /** Squared cosine of the half arc, and squared range. */
  readonly edge: number;
  readonly reach: number;
  /** Mirrors: the moments of the turn at which a lamp strikes them. */
  readonly on: Uint8Array | null;
}

/** Is the point inside the beam at moment k of the turn (shadow aside)? */
function falls(b: Beam, x: number, y: number, k: number): boolean {
  if (b.on && b.on[k] === 0) return false;
  const dx = x - b.x;
  const dy = y - b.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > b.reach) return false;
  const along = dx * b.cos[k]! + dy * b.sin[k]!;
  return (along > 0 || b.twin) && along * along >= b.edge * d2;
}

export interface Style {
  readonly kinds: readonly Building['kind'][];
  readonly maxLamps: number;
  /** Oil kept back at dusk, beyond the lamps' own. */
  readonly reserve: number;
  /** Trouble one oil is worth: how thrifty the keeper is. */
  readonly thrift: number;
  /** Weight of trouble the lamps leave, against trouble no hand could reach. */
  readonly clockwork: number;
  readonly tries: number;
}

const near = (a: Cell, b: Cell): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

/** Steps of new track from the harbour's network to every land cell. */
function trackDistance(w: World, buildings: readonly Building[]): Map<number, number> {
  const dist = new Map<number, number>();
  let edge = [...trackCells(w, buildings)];
  for (const k of edge) dist.set(k, 0);
  for (let d = 1; edge.length > 0; d++) {
    const next: number[] = [];
    for (const k of edge) {
      const col = k % COLS;
      for (const n of [col > 0 ? k - 1 : -1, col < COLS - 1 ? k + 1 : -1, k - COLS, k + COLS]) {
        if (n < 0 || n >= COLS * ROWS || dist.has(n) || w.ground[n] !== 'land') continue;
        dist.set(n, d);
        next.push(n);
      }
    }
    edge = next;
  }
  return dist;
}

/** Cells where this may stand and would work within `reach` of tonight's lanes. */
export function sites(s: Session, kind: Building['kind'], reach: number): Cell[] {
  const lanes = s.def.ships.map((c) => s.world.lanes[c.lane]!);
  const out: Cell[] = [];
  s.world.ground.forEach((_, k) => {
    const cell = { col: k % COLS, row: Math.floor(k / COLS) };
    if (siteRefusal(s.world, s.buildings, kind, cell)) return;
    const p = worksAt(kind, cell);
    if (lanes.some((l) => l.points.some((q, i) => i % 8 === 0 && Math.hypot(q.x - p.x, q.y - p.y) < reach))) out.push(cell);
  });
  return out;
}

/**
 * Plan and build tonight. The search table is coarse, so when the session's own
 * forecast is worse than planned, plan again giving the rocks a wider berth
 * and trusting the bells less. If the table is still fooled, by a course that only just
 * holds from one flash to the next, the last pass counts on crews to forget sooner.
 */
export function build(s: Session, style: Style, r: () => number): void {
  for (const [berth, forget] of [[3, 0], [8, 0], [14, 0], [14, 0.4]] as const) {
    const planned = search(s, style, r, berth, forget);
    if (s.forecast.trouble <= planned + 0.4) return;
  }
}

/** Anneal, build the best plan found, and return the trouble it expects. */
function search(s: Session, style: Style, r: () => number, berth: number, forget: number): number {
  const w = s.world;
  const chart = new Chart(w, s.def, { ...s.rules, fixTime: s.rules.fixTime - forget }, berth);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const pool = { lamp: sites(s, 'lamp', 420), mirror: sites(s, 'mirror', 420), buoy: sites(s, 'buoy', 70), field: [] };
  const shore = sites(s, 'mirror', 240);
  const kinds = style.kinds.filter((k) => canUse(s, k) && (k === 'mirror' ? shore : pool[k]).length > 0);
  const lenses = (['standard', 'twin', 'long'] as const).filter((l) => l === 'standard' || canUse(s, l));
  const lanes = s.def.ships.map((c) => w.lanes[c.lane]!);
  const track = trackDistance(w, s.buildings);
  const old = new Map(s.buildings.map((b) => [b.id, b]));

  const cost = (items: readonly Item[]): number => items.reduce((sum, b) => {
    const was = b.id === null ? undefined : old.get(b.id);
    if (was) return sum + Math.max(0, LENS[b.lens].cost - LENS[was.lens].cost);
    const squares = track.get(cellIndex(b.cell));
    const lay = b.kind === 'buoy' ? 0 : squares === undefined ? JETTY_COST : trackPrice(squares);
    return sum + s.rules.cost[b.kind] + lay + LENS[b.lens].cost;
  }, 0);
  const burn = (items: readonly Item[]): number =>
    Math.max(0, items.reduce((n, b) => n + (b.kind === 'lamp' ? LENS[b.lens].upkeep : 0), 0) - s.rules.upkeepOff);
  const legal = (items: readonly Item[], b: Item): boolean => items.every((o) => o === b
    || (!cellsOf(o.kind, o.cell).some((c) => cellsOf(b.kind, b.cell).some((d) => near(c, d) === 0)) && (o.kind !== 'lamp' || b.kind !== 'lamp' || near(o.cell, b.cell) >= 2)));
  const energy = (items: readonly Item[]): number => {
    const j = chart.judge(items);
    return style.clockwork * j.score + (style.clockwork < 1 ? 1.5 * j.hidden : 0)
      + style.thrift * (cost(items) + 2 * burn(items));
  };
  const fresh = (): Item => {
    const kind = pick(kinds);
    const cell = pick(kind === 'mirror' ? shore : pool[kind]);
    return { kind, cell, facing: aim(kind, cell), lens: 'standard', id: null };
  };
  const aim = (kind: Item['kind'], cell: Cell): number => {
    if (kind !== 'mirror') return r() * TAU;
    const at = worksAt(kind, cell);
    const lane = pick(lanes);
    const p = pick(lane.points);
    return Math.atan2(p.y - at.y, p.x - at.x);
  };

  const standing: Item[] = s.buildings.filter((b) => b.kind !== 'field')
    .map((b) => ({ kind: b.kind, cell: b.cell, facing: b.facing, lens: b.lens, id: b.id }));
  let best = standing;
  let bestE = energy(standing);
  let now = best;
  let e = bestE;
  // A cold search can stick; while the chart is still bad, look again from the start.
  for (let n = 0, again = 2; n < style.tries || (again > 0 && chart.judge(best).trouble > 0.2); n++) {
    if (n === style.tries) {
      n = 0;
      again--;
      now = standing;
      e = energy(standing);
    }
    const heat = 0.35 * (1 - n / style.tries) ** 2 + 0.01;
    const next = now.map((b) => ({ ...b }));
    const roll = r();
    const mine = next.filter((b) => b.id === null);
    if (kinds.length > 0 && (roll < 0.25 || next.length === 0)) {
      next.push(fresh());
    } else if (roll < 0.35 && mine.length > 0) {
      next.splice(next.indexOf(pick(mine)), 1);
    } else if (roll < 0.6 && mine.length > 0) {
      const b = pick(mine);
      const step = { col: b.cell.col + Math.floor(r() * 3) - 1, row: b.cell.row + Math.floor(r() * 3) - 1 };
      if (r() < 0.6 && pool[b.kind].some((c) => near(c, step) === 0)) b.cell = step;
      else Object.assign(b, fresh());
    } else if (roll < 0.7 && lenses.length > 1) {
      const lampsNow = next.filter((b) => b.kind === 'lamp');
      if (lampsNow.length > 0) {
        const b = pick(lampsNow);
        const was = b.id === null ? 'standard' : old.get(b.id)!.lens;
        b.lens = was === 'standard' ? pick(lenses) : was;
      }
    } else if (next.length > 0) {
      const b = pick(next);
      b.facing = r() < 0.4 ? aim(b.kind, b.cell) : b.facing + (r() - 0.5) * 0.9;
    }
    const lampCount = next.filter((b) => b.kind === 'lamp').length;
    if (lampCount > Math.min(MAX_LAMPS, style.maxLamps) && lampCount > now.filter((b) => b.kind === 'lamp').length) continue;
    if (!next.every((b) => b.id !== null || legal(next, b))) continue;
    // Whatever else the game says about buoys (it costs nothing to ask).
    const bells = next.filter((b) => b.kind === 'buoy').map((b) => ({ ...b, id: 0, x: 0, y: 0, path: [], jetty: false, paid: 0, builtOn: 0, fuelled: true }));
    if (bells.some((b, i) => next.length > now.length && quote(w, bells.slice(0, i), Infinity, 'buoy', b.cell).refusal)) continue;
    const spend = cost(next);
    if (spend > 0 && spend + burn(next) + style.reserve > s.oil) continue;
    const e2 = energy(next);
    if (e2 < e || r() < Math.exp((e - e2) / heat)) {
      now = next;
      e = e2;
      if (e < bestE) {
        best = now;
        bestE = e;
      }
    }
  }

  for (const b of best) {
    if (b.id === null) continue;
    const was = old.get(b.id)!;
    if (was.lens !== b.lens) setLens(s, b.id, b.lens);
    if (was.facing !== b.facing) setFacing(s, b.id, b.facing);
  }
  for (const b of best) {
    if (b.id !== null) continue;
    const made = place(s, b.kind, b.cell, b.facing);
    if (made && b.lens !== 'standard') setLens(s, made.id, b.lens);
  }
  return chart.judge(best).trouble;
}

