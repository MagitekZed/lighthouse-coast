// A quick stand-in for forecastNight, cheap enough to search with, and the search
// itself. The bots commit what it finds through the real session, whose own
// forecast stays the judge.
import type { Building, Cell, LensKind, NightDef, Vec2 } from '../src/game/types';
import {
  COLS, DRIFT_RAMP, ENTRY_FIX, FLAT, HULL, JETTY_COST, LAST, LENS, LOST_SPEED, MAX_LAMPS, MIRROR, OMEGA,
  PERIOD, PILOT, RECOVER, ROWS, SHIP, TAU,
} from '../src/game/tuning';
import { lineOfSight } from '../src/game/geometry';
import { lowReach, shineAmong, shineOf, spinOf } from '../src/game/light';
import type { Rules } from '../src/game/rules';
import { makeShip, nextFix, onChart, takeBearings, type Sea } from '../src/game/ships';
import { earshotOf } from '../src/game/signals';
import { entries, hoursOf, type Hour } from '../src/game/hours';
import { makeNight, nightOver, stepNight } from '../src/game/night';
import { forecastNight, type Forecast } from '../src/game/forecast';
import { basePrice, burnOf, feeders, needsTrack, quote, siteRefusal, trackCells, trackPrice } from '../src/game/build';
import { canUse, canWork, nightUpkeep, place, quoteAt, reachedByLamp, remove, setCounter, setDark, setFacing, setLens, type Session } from '../src/game/session';
import { berthOf, companyOf, hushed, inFlat, liesAt, type Flat } from '../src/game/flat';
import { cellAt, cellCentre, cellIndex, cellsOf, hazardDistance, laneAt, worksAt, type World } from '../src/game/world';

export interface Item {
  kind: Building['kind'];
  cell: Cell;
  facing: number;
  lens: LensKind;
  /** Lamps: turns against the clock. */
  counter?: boolean;
  /** Lamps: to be tied where it faces all night. One at most, and only by a keeper with a rope. */
  still?: boolean;
  /** Building id when it already stands. */
  id: number | null;
  /** Lamps, where there is flat water: as in `Building`. */
  dark?: boolean;
  nights?: number;
}

const STEP = 0.16;
const TURN = Math.round(PERIOD / STEP);
const S_STEP = 12;
const O_STEP = 6;
/**
 * How many steps off its lane a ship is followed. On a run the water may be strong enough to carry one that was
 * lit past the first rocks right across the chart, and onto others that a shorter table would never show.
 */
const FAR = { usual: 40, run: 100 };

interface LaneTable {
  readonly length: number;
  readonly cols: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly rock: Float32Array;
  readonly convoys: readonly { speed: number; keeps: number; count: number; lanterns: number }[];
}

/** Where the water carries whatever is lost, as long as it runs one way. */
interface Drift {
  readonly lanes: readonly LaneTable[];
  readonly speed: number;
  readonly sight: Map<number, Uint8Array[]>;
}
/** Seconds after she came in that a ship is in the thick of it: what hour it is then decides how she fares. */
const DEEP = 9;

/** One night's danger, tabulated by distance along the lane and drift off it. */
export class Chart {
  /** One for each way the water runs tonight. */
  private readonly drifts = new Map<string, Drift>();
  /** Steps off the lane in the table. */
  private readonly far: number;
  private readonly between = new Map<number, boolean>();

  constructor(private readonly w: World, private readonly def: NightDef, private readonly rules: Rules, private readonly berth: number, private readonly runs = 8) {
    this.far = w.map.run ? FAR.run : FAR.usual;
  }

  private drift(sea: Sea): Drift {
    const key = `${sea.currentX} ${sea.currentY}`;
    const known = this.drifts.get(key);
    if (known) return known;
    const { w, def, far } = this;
    const speed = Math.hypot(sea.currentX, sea.currentY);
    const ux = sea.currentX / speed;
    const uy = sea.currentY / speed;
    const lanes = w.lanes.flatMap((lane, li) => {
      const convoys = def.ships.filter((c) => c.lane === li && c.count > 0);
      if (convoys.length === 0) return [];
      const cols = Math.ceil(lane.length / S_STEP) + 1;
      const x = new Float32Array(cols * far);
      const y = new Float32Array(cols * far);
      const rock = new Float32Array(cols * far);
      for (let i = 0; i < cols; i++) {
        const p = laneAt(lane, i * S_STEP);
        for (let o = 0; o < far; o++) {
          const k = i * far + o;
          const to = { x: p.x + ux * o * O_STEP, y: p.y + uy * o * O_STEP };
          const at = sea.edged ? onChart(to) : to;
          x[k] = at.x;
          y[k] = at.y;
          rock[k] = hazardDistance(w, x[k]!, y[k]!);
        }
      }
      return [{ length: lane.length, cols, x, y, rock, convoys: convoys.map((c) => ({ speed: SHIP[c.kind].speed, keeps: SHIP[c.kind].keeps, count: c.count, lanterns: c.kind === 'liner' ? LAST.ship.lanterns : 1 })) }];
    });
    const made = { lanes, speed, sight: new Map<number, Uint8Array[]>() };
    this.drifts.set(key, made);
    return made;
  }

  private seen({ sight, lanes }: Drift, site: number, lane: number, k: number, x: number, y: number): boolean {
    if (this.w.occluders.length === 0) return true;
    let tables = sight.get(site);
    if (!tables) sight.set(site, tables = lanes.map((l) => new Uint8Array(l.x.length)));
    const t = tables[lane]!;
    if (t[k] === 0) {
      const c = cellCentre({ col: site % COLS, row: Math.floor(site / COLS) });
      t[k] = lineOfSight(c.x, c.y, x, y, this.w.occluders) ? 1 : 2;
    }
    return t[k] === 1;
  }

  /** A light as unit vectors for every moment of the turn, so the inner loop needs no trigonometry. */
  private light(b: Item, among: readonly Item[], hour?: Hour, id = -1): Beam {
    const { rules } = this;
    const known = (o: Item): Parameters<typeof shineAmong>[0] => ({ ...o, id: among.indexOf(o), fuelled: true });
    const full = shineAmong(known(b), rules.pairReach > 1 ? among.map(known) : [], this.def, rules);
    const shine = hour?.failing.get(id) === 'low' ? lowReach(full, this.def, rules) : full;
    const further = b.kind === 'lamp' ? hour?.reach ?? 1 : 1;
    const turn = b.kind === 'lamp' && !b.still ? spinOf(b) * OMEGA * STEP : 0;
    const cos = new Float32Array(TURN);
    const sin = new Float32Array(TURN);
    for (let k = 0; k < TURN; k++) {
      cos[k] = Math.cos(b.facing + turn * k);
      sin[k] = Math.sin(b.facing + turn * k);
    }
    return {
      ...worksAt(b.kind, b.cell), site: cellIndex(cellsOf(b.kind, b.cell).at(-1)!), cos, sin, twin: shine.beams === 2,
      edge: Math.cos(shine.halfArc) ** 2, reach: (shine.range * further) ** 2, grasp: (shine.grasp * further) ** 2, on: null, fed: feeders(among, b, rules).length > 0,
    };
  }

  /** Asked of the same few squares over and over, and dear to work out. */
  private clear(from: Beam, to: { x: number; y: number }): boolean {
    const k = from.site * COLS * ROWS + cellIndex(cellAt(to.x, to.y));
    let clear = this.between.get(k);
    if (clear === undefined) this.between.set(k, clear = lineOfSight(from.x, from.y, to.x, to.y, this.w.occluders));
    return clear;
  }

  /** The mirrors, and when a lamp strikes each of them, straight or by way of others. */
  private struck(items: readonly Item[], lamps: readonly Beam[]): Beam[] {
    const mirrors = items.filter((b) => b.kind === 'mirror').map((b) => {
      const m = this.light(b, items);
      const on = new Uint8Array(TURN);
      const by = lamps.filter((l) => this.clear(l, m));
      for (let k = 0; k < TURN; k++) if (by.some((l) => falls(l, m.x, m.y, k))) on[k] = 1;
      return { ...m, on };
    });
    if (!this.rules.chain) return mirrors;
    const links = mirrors.flatMap((m) => mirrors.filter((o) => o !== m && this.clear(o, m)).map((o) => ({ o, m })));
    for (let more = true; more;) {
      more = false;
      for (const { o, m } of links) {
        for (let k = 0; k < TURN; k++) {
          if (m.on[k] === 1 || !falls(o, m.x, m.y, k)) continue;
          m.on[k] = 1;
          more = true;
        }
      }
    }
    return mirrors;
  }

  /** Bells, and when each is heard further for having been struck by light. */
  private bells(items: readonly Item[], beams: readonly Beam[]): Bell[] {
    return items.filter((b) => b.kind === 'buoy').map((b) => {
      const at = cellCentre(b.cell);
      if (this.rules.wakes === 0) return { ...at, awake: null };
      const by = beams.filter((l) => this.clear(l, at));
      const lit = Uint8Array.from({ length: TURN }, (_, k) => (by.some((l) => falls(l, at.x, at.y, k)) ? 1 : 0));
      return { ...at, awake: lingering(lit, this.rules.wakes) };
    });
  }

  /**
   * Expected groundings, and a smoother score that also dislikes being lost near rock; and of those
   * groundings, the ones no hand could reach and the ones a hand could reach for nothing. A night that
   * changes is taken hour by hour, as if each went on for ever, and by how many ships are in the thick of it then.
   * `flat`: where flat water lies, if not by the lamp it would keep company with.
   */
  judge(all: readonly Item[], flat: Flat | null = liesAt(this.w, asLamps(all), this.rules.flat)): Judgement {
    const { w, def, rules } = this;
    const items = all.some((b) => b.dark) ? all.filter((b) => !b.dark) : all;
    const hours = hoursOf(w, items.map((b, id) => ({ ...b, id, ...worksAt(b.kind, b.cell), fuelled: true })), def, rules);
    if (hours.length === 1) return this.judgeIn(items, hours[0]!, flat);
    const { from, to } = entries(def);
    const sum = { ...NOTHING };
    hours.forEach((hour, i) => {
      const share = Math.max(0, Math.min(to, (hours[i + 1]?.from ?? Infinity) - DEEP) - Math.max(from, i === 0 ? 0 : hour.from - DEEP)) / (to - from);
      if (share === 0) return;
      const j = this.judgeIn(items, hour, flat);
      for (const k of ['trouble', 'score', 'hidden', 'eased'] as const) sum[k] += share * j[k];
    });
    return sum;
  }

  private judgeIn(all: readonly Item[], hour: Hour, flat: Flat | null): Judgement {
    // What strikes beyond flat water is often a sliver of the arrivals.
    const runs = flat ? this.runs * 2 : this.runs;
    const { far, rules: { crossFix, afterglow }, w: { harbour } } = this;
    const { fixTime } = hour.sea;
    const water = this.drift(hour.sea);
    const { speed: drift, lanes } = water;
    const items = all.filter((_, id) => hour.failing.get(id) !== 'out');
    const horn = Math.max(0, this.rules.horn - this.berth / 2) ** 2;
    const lamps = items.filter((b) => b.kind === 'lamp').map((b) => this.light(b, items, hour, all.indexOf(b)));
    const mirrors = this.struck(items, lamps);
    const buoys = this.bells(items, [...lamps, ...mirrors]);
    // Its afterglow guides ships, but strikes nothing else, so it comes in only here.
    const beams = [...lamps, ...(afterglow > 0 ? mirrors.map((m) => ({ ...m, on: lingering(m.on!, afterglow) })) : mirrors)];
    const [earshot, further] = [0, 1].map((awake) => (earshotOf({ awake }) - this.berth / 2) ** 2) as [number, number];
    const [ramp, slow, home, hull, spread] = [DRIFT_RAMP, 1 - LOST_SPEED, RECOVER, HULL + this.berth, ENTRY_FIX];

    let trouble = 0;
    let score = 0;
    let hidden = 0;
    let eased = 0;
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li]!;
      const end = lane.length - PILOT;
      for (const convoy of lane.convoys) {
        const weight = convoy.count / runs;
        for (let r = 0; r < runs; r++) {
          const from = Math.round((r / runs) * TURN);
          let s = 0, off = 0, fix = spread, lost = 0, back = false, grounded = 0, fear = 0;
          // Only cross bearings ask which lamps they are that light a ship.
          const crew = crossFix > 1 ? makeShip(this.w, 0, 'sloop', 0) : null;
          for (let k = from; s < end && k < from + 600; k++) {
            const i = Math.round(s / S_STEP) * far + Math.min(far - 1, Math.round(off / O_STEP));
            const x = lane.x[i]!;
            const y = lane.y[i]!;
            let lit = false;
            const calm = inFlat(flat, { x, y });
            if (!calm) for (const b of buoys) if (!hushed(flat, b) && (b.x - x) ** 2 + (b.y - y) ** 2 <= (b.awake?.[k % TURN] === 1 ? further : earshot)) lit = true;
            if (!calm && horn > 0 && k % TURN === 0 && (harbour.x - x) ** 2 + (harbour.y - y) ** 2 <= horn) lit = true;
            const by: number[] | null = crew && [];
            for (let n = 0; !calm && n < beams.length && (!lit || (by && n < lamps.length)); n++) {
              if (!falls(beams[n]!, x, y, k % TURN) || !this.seen(water, beams[n]!.site, li, i, x, y)) continue;
              lit = true;
              if (n < lamps.length) by?.push(n + 1);
            }
            if (crew) takeBearings(crew, by!, STEP);
            fix = nextFix(fix, lit, back, fixTime * convoy.keeps * (crew?.crossed ? crossFix : 1), STEP);
            lost = fix > 0 ? 0 : lost + STEP;
            const hold = Math.min(1, lost / ramp);
            if (hold > 0) off += calm ? 0 : drift * hold * STEP;
            else off = Math.max(0, off - home * (back ? 1.6 : 1) * STEP);
            s += convoy.speed * (1 - slow * hold) * (back ? 0.4 : 1) * STEP;
            const rock = lane.rock[Math.min(lane.cols - 1, Math.round(s / S_STEP)) * far + Math.min(far - 1, Math.round(off / O_STEP))]!;
            if (hold > 0 && rock < 60) fear += STEP;
            if (back) back = off >= 4 || rock < hull;
            else if (rock < hull && s < end) {
              grounded++;
              // Could any lamp be swung onto this spot by hand?
              const near = lamps.filter((l) => (x - l.x) ** 2 + (y - l.y) ** 2 <= l.grasp && this.seen(water, l.site, li, i, x, y));
              if (near.length === 0) hidden += weight * convoy.lanterns;
              else if (near.some((l) => l.fed)) eased += weight;
              back = true;
              fix = fixTime * convoy.keeps;
              lost = 0;
            }
          }
          trouble += weight * Math.min(1, grounded);
          score += weight * convoy.lanterns * (Math.min(1, grounded) + 0.25 * Math.max(0, grounded - 1) + 0.02 * fear);
        }
      }
    }
    return { trouble, score, hidden, eased };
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
  /** Squared cosine of the half arc, and squared range, by itself and in the hand. */
  readonly edge: number;
  readonly reach: number;
  readonly grasp: number;
  /** Mirrors: the moments of the turn at which a lamp strikes them. */
  readonly on: Uint8Array | null;
  /** Lamps: beside a field that spares it all oil. */
  readonly fed: boolean;
}
interface Bell {
  readonly x: number;
  readonly y: number;
  /** The moments of the turn at which it is heard further, where light can wake it. */
  readonly awake: Uint8Array | null;
}

/** Whatever is so at some moments of the turn, for some seconds longer each time. */
function lingering(on: Uint8Array, seconds: number): Uint8Array {
  const out = on.slice();
  const most = Math.round(seconds / STEP);
  // Twice round, so that what began before the turn did is there from its start.
  for (let k = 0, left = 0; k < 2 * TURN; k++) {
    left = on[k % TURN] === 1 ? most : left - 1;
    if (left > 0) out[k % TURN] = 1;
  }
  return out;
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
  /** What each further field planted today would bring in by the end, for a keeper who may plant them beside lamps. */
  readonly crops?: readonly number[];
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
    if (siteRefusal(s.world, s.buildings, kind, cell, s.rules)) return;
    const p = worksAt(kind, cell);
    if (lanes.some((l) => l.points.some((q, i) => i % 8 === 0 && Math.hypot(q.x - p.x, q.y - p.y) < reach))) out.push(cell);
  });
  return out;
}

// ── What a keeper makes of tonight ───────────────────────────────────────────
/** How wide a berth a keeper gives the rocks who has only the table to go by. */
const WARY = 8;
/**
 * How far out a keeper may be in judging by eye how long crews hold a course and how fast the tide runs, as shares,
 * and which way it sets: either way, and anew each day. The marks on charted lanes teach the eye, so it is far worse where there are none.
 */
const MISREAD = { some: { fix: 0.15, speed: 0, dir: 0 }, none: { fix: 0.4, speed: 0.3, dir: (20 / 360) * TAU } };
interface Misread { readonly fix: number; readonly speed: number; readonly dir: number }

export const standingNow = (s: Session): Item[] => s.buildings.filter((b) => b.kind !== 'field' || s.rules.fieldLights)
  .map((b) => ({ kind: b.kind, cell: b.cell, facing: b.facing, lens: b.lens, counter: b.counter ?? false, id: b.id, dark: b.dark ?? false, nights: b.nights ?? 0 }));

/** What tonight really holds on every lane, for the books: uncharted water hides it from the keeper, not from us. */
export const outlook = (s: Session): Forecast =>
  (s.forecast.uncharted.length > 0 ? forecastNight(s.world, s.buildings, s.def, s.rules) : s.forecast);

interface Judgement { readonly trouble: number; readonly score: number; readonly hidden: number; readonly eased: number }
const NOTHING: Judgement = { trouble: 0, score: 0, hidden: 0, eased: 0 };

/** Tonight's ships on charted water, or those on uncharted. Null if there are none. */
function shipsOn({ def, forecast: { uncharted } }: Session, charted: boolean): NightDef | null {
  const ships = def.ships.filter((c) => c.count > 0 && uncharted.includes(c.lane) !== charted);
  return ships.length > 0 ? { ...def, ships } : null;
}

/** Of uncharted water the forecast says nothing, so there a keeper has only the table, and judges by eye. */
function byEye(s: Session): Judgement {
  const def = shipsOn(s, false);
  return def ? new Chart(s.world, def, s.rules, WARY).judge(standingNow(s)) : NOTHING;
}

/** Is there trouble tonight that no hand could mend? */
export const outOfReach = (s: Session): boolean =>
  s.forecast.lanes.some((l) => l.marks.some((m) => !reachedByLamp(s, m.x, m.y))) || byEye(s).hidden > 0;

export interface Tie {
  readonly lamp: number;
  readonly facing: number;
  /** What it leaves in trouble. */
  readonly trouble: number;
}
const BEARINGS = 24;
/** Trouble a lamp must spare the coast to be tied up all night. */
const WORTH_TYING = 0.3;
/** How many of the likeliest are tried on real nights, and on how many. */
const TRIED = { ties: 2, nights: 3 };

/** Ships that strike on a real night with this lamp tied from the start, taken over a few of them. */
function tryTie(s: Session, { lamp, facing }: Omit<Tie, 'trouble'>): number {
  let struck = 0;
  for (let seed = 0; seed < TRIED.nights; seed++) {
    const n = makeNight(s.buildings, s.def, { seed, oil: 0, rules: s.rules });
    const e = n.emitters.find((x) => x.id === lamp)!;
    e.bearing = facing;
    n.lashed = { emitter: lamp, target: { x: e.x + Math.cos(facing) * e.reach, y: e.y + Math.sin(facing) * e.reach } };
    const ships = new Set<number>();
    while (!nightOver(n)) {
      stepNight(s.world, n, s.buildings, 1 / 20);
      for (const ev of n.events) if (ev.type === 'aground') ships.add(ev.ship);
      n.events = [];
    }
    struck += ships.size / TRIED.nights;
  }
  return struck;
}

/** The lamp best left tied from nightfall, and where; null when they all do better turning. */
export function bestTie(s: Session): Tie | null {
  const chart = new Chart(s.world, s.def, s.rules, WARY);
  const items = standingNow(s);
  const eye = s.forecast.uncharted.length > 0;
  const now = eye ? chart.judge(items).trouble : s.forecast.trouble;
  if (now < WORTH_TYING) return null;
  const ties = items.filter((b) => b.kind === 'lamp').flatMap((b) =>
    [b.facing, ...Array.from({ length: BEARINGS }, (_, k) => (k / BEARINGS) * TAU)].map((facing) =>
      ({ lamp: b.id!, facing, trouble: chart.judge(items.map((o) => (o === b ? { ...b, facing, still: true } : o))).trouble })));
  ties.sort((a, b) => a.trouble - b.trouble);
  // The table flatters whatever looks best on it, so a keeper who can see the chart makes sure.
  const sure = eye ? ties.slice(0, 1) : ties.slice(0, TRIED.ties).map((t) => ({ ...t, trouble: tryTie(s, t) }));
  const best = sure.sort((a, b) => a.trouble - b.trouble)[0];
  return best && best.trouble <= now - WORTH_TYING ? best : null;
}

/** Ships the keeper expects to strike tonight, once the lamp that is best tied has been. */
export function expected(s: Session): number {
  const tie = s.rules.lash ? bestTie(s) : null;
  if (tie) return tie.trouble;
  return s.forecast.trouble + byEye(s).trouble;
}

// ── By day ───────────────────────────────────────────────────────────────────
/**
 * Plan and build tonight. The search table is coarse, so when the session's own
 * forecast is worse than planned, plan again giving the rocks a wider berth
 * and trusting the bells less. If the table is still fooled, by a course that only just
 * holds from one flash to the next, the last pass counts on crews to forget sooner.
 * Nothing says that a plan for uncharted water was wrong, so where there is no other the first one has to stand.
 */
export function build(s: Session, style: Style, r: () => number): void {
  const eye = s.forecast.uncharted.length > 0;
  const most = MISREAD[shipsOn(s, true) ? 'some' : 'none'];
  const off = (most: number): number => (eye && most > 0 ? most * (r() * 2 - 1) : 0);
  const misread: Misread = { fix: off(most.fix), speed: off(most.speed), dir: off(most.dir) };
  for (const [berth, forget] of [[3, 0], [8, 0], [14, 0], [14, 0.4]] as const) {
    const planned = search(s, style, r, berth, forget, misread);
    if ((eye ? s.forecast.trouble : expected(s)) <= planned + 0.4) return;
  }
}

/** What else a plan may try, where the gifts make something of it. Without gifts there is nothing here. */
function tricksOf({ pairReach, counterTurn, crossFix, chain, wakes, lash }: Rules, r: () => number, toLane: (b: Item) => number): ((items: readonly Item[]) => void)[] {
  const pick = <T>(xs: readonly T[]): T | undefined => xs[Math.floor(r() * xs.length)];
  const of = (items: readonly Item[], ...kinds: Item['kind'][]): Item[] => items.filter((b) => kinds.includes(b.kind));
  const two = (act: (a: Item, b: Item) => void) => (items: readonly Item[]): void => {
    const a = pick(of(items, 'lamp'));
    const b = pick(of(items, 'lamp').filter((o) => o !== a));
    if (a && b) act(a, b);
  };
  const one = (act: (b: Item) => void) => (items: readonly Item[]): void => {
    const b = pick(of(items, 'lamp'));
    if (b) act(b);
  };
  /** Face the second as the first faces, or `off` from it, now and then after turning the first a little. */
  const follow = (off: number) => two((a, b) => {
    if (r() < 0.5) a.facing += (r() - 0.5) * 0.9;
    Object.assign(b, { facing: a.facing + off, counter: a.counter ?? false });
  });
  /** Set two lamps to light the same water at the same moment. */
  const meet = two((a, b) => {
    const at = toLane(a);
    const turned = spinOf(a) * (at - a.facing);
    const [from, to] = [worksAt('lamp', a.cell), worksAt('lamp', b.cell)];
    const far = 120 + r() * 300;
    b.facing = Math.atan2(from.y + Math.sin(at) * far - to.y, from.x + Math.cos(at) * far - to.x) - spinOf(b) * turned;
  });
  const passOn = (...to: Item['kind'][]) => (items: readonly Item[]): void => {
    const m = pick(of(items, 'mirror'));
    const next = pick(of(items, ...to).filter((o) => o !== m));
    if (!m || !next) return;
    const [a, b] = [worksAt(m.kind, m.cell), worksAt(next.kind, next.cell)];
    m.facing = Math.atan2(b.y - a.y, b.x - a.x);
  };
  const tie = (items: readonly Item[]): void => one((b) => {
    const still = !b.still;
    for (const o of items) o.still = false;
    Object.assign(b, { still, facing: still ? toLane(b) : b.facing });
  })(items);
  return [
    ...(pairReach > 1 ? [follow(Math.PI)] : []),
    ...(counterTurn ? [one((b) => { b.counter = !b.counter; }), follow(0)] : []),
    ...(crossFix > 1 ? [meet, follow(0)] : []),
    ...(chain ? [passOn('mirror')] : []),
    ...(wakes > 0 ? [passOn('buoy')] : []),
    ...(lash ? [tie] : []),
  ];
}
/** What a grounding still counts for where the hand that would mend it burns nothing. */
const EASED = 0.85;
/** How often the search tries one of those. */
const TRICK = 0.15;

/** What is worked out of a square but once. */
function remembered<T>(of: (cell: Cell) => T): (cell: Cell) => T {
  const known = new Map<number, T>();
  return (cell) => {
    const k = cellIndex(cell);
    if (!known.has(k)) known.set(k, of(cell));
    return known.get(k)!;
  };
}
/**
 * How many chains of mirrors are thought of, for the best of them to be worked on; how many times over while the night
 * still looks bad; and how many lamps, and then mirrors, are weighed for each place in one.
 */
const STRINGS = { each: 10, goes: 4, lamps: 30, mirrors: 60 };

/** As flat water sees them. What is still to be built is younger than all that stands, in the order it is planned. */
const asLamps = (items: readonly Item[]): Parameters<typeof companyOf>[0] =>
  items.map((b, i) => ({ kind: b.kind, ...worksAt(b.kind, b.cell), id: b.id ?? 1e6 + i, fuelled: true, dark: b.dark ?? false, nights: b.nights ?? 0 }));
/** Enough of a building to ask the game about. */
const asBuilt = (b: Item): Building => ({ ...b, id: 0, x: 0, y: 0, path: [], jetty: false, paid: 0, builtOn: 0, fuelled: true });

/**
 * Anneal, build the best plan found, and return the trouble it expects on charted water. `berth` and
 * `forget` are for that; what a keeper has to judge by eye always gets a wary berth, and may be misread.
 */
function search(s: Session, style: Style, r: () => number, berth: number, forget: number, misread: Misread): number {
  const w = s.world;
  const table = (def: NightDef | null, berth: number, forget: number): Chart | null =>
    def && new Chart(w, def, { ...s.rules, fixTime: s.rules.fixTime - forget }, berth);
  const charted = table(shipsOn(s, true), berth, forget);
  const hidden = shipsOn(s, false);
  const uncharted = table(hidden && { ...hidden, currentSpeed: hidden.currentSpeed * (1 + misread.speed), currentDir: hidden.currentDir + misread.dir }, WARY, s.rules.fixTime * misread.fix);
  const judge = (items: readonly Item[]): Judgement => {
    const [a, b] = [charted?.judge(items) ?? NOTHING, uncharted?.judge(items) ?? NOTHING];
    return { trouble: a.trouble + b.trouble, score: a.score + b.score, hidden: a.hidden + b.hidden, eased: a.eased + b.eased };
  };
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const { greatLight, lampReach, pairReach } = s.rules;
  const reach = greatLight ? Infinity : 420 * lampReach * pairReach;
  const crops = s.rules.fieldLights ? style.crops ?? [] : [];
  const pool = { lamp: sites(s, 'lamp', reach), mirror: sites(s, 'mirror', 420), buoy: sites(s, 'buoy', 70), field: crops.length > 0 ? sites(s, 'field', Infinity) : [] };
  // One that only passes light on may stand well back.
  const shore = s.rules.chain ? pool.mirror : sites(s, 'mirror', 240);
  const kinds = [...style.kinds, ...(crops.length > 0 ? ['field' as const] : [])].filter((k) => canUse(s, k) && (k === 'mirror' ? shore : pool[k]).length > 0);
  const lenses = (['standard', 'twin', 'long'] as const).filter((l) => l === 'standard' || canUse(s, l));
  const lanes = s.def.ships.map((c) => w.lanes[c.lane]!);
  const track = trackDistance(w, s.buildings);
  const old = new Map(s.buildings.map((b) => [b.id, b]));

  const gratis = s.rules.firstLens && !s.buildings.some((b) => b.freeLens);
  const cost = (items: readonly Item[]): number => {
    // The crew's free lens and bell go to the first that asks for one, and so in the order things are built below.
    let lens = gratis;
    let bells = s.buildings;
    return items.reduce((sum, b) => {
      const was = b.id === null ? undefined : old.get(b.id);
      const fitted = lens && b.lens !== 'standard' && (was?.lens ?? 'standard') === 'standard' ? 0 : LENS[b.lens].cost;
      if (fitted < LENS[b.lens].cost) lens = false;
      if (was) return sum + Math.max(0, fitted - LENS[was.lens].cost);
      const squares = track.get(cellIndex(b.cell));
      const lay = !needsTrack(b.kind, s.rules) ? 0 : squares === undefined ? JETTY_COST : trackPrice(squares);
      const base = basePrice(bells, b.kind, s.rules);
      if (b.kind === 'buoy' && base === 0) bells = [...bells, asBuilt(b)];
      return sum + base + lay + fitted;
    }, 0);
  };
  const burn = (items: readonly Item[]): number =>
    Math.max(0, items.reduce((n, b) => n + (b.dark ? 0 : burnOf(items, b, s.rules)), 0) - s.rules.upkeepOff);
  // A field pays its price back in time at best: what it earns over that is for the grower to think of.
  const crop = (items: readonly Item[]): number => items.filter((b) => b.kind === 'field' && b.id === null)
    .reduce((sum, b, i) => sum + Math.min(crops[i] ?? 0, cost([b])), 0);
  const legal = (items: readonly Item[], b: Item): boolean => items.every((o) => o === b
    || (!cellsOf(o.kind, o.cell).some((c) => cellsOf(b.kind, b.cell).some((d) => near(c, d) === 0)) && (o.kind !== 'lamp' || b.kind !== 'lamp' || near(o.cell, b.cell) >= 2)));
  const energy = (items: readonly Item[]): number => {
    const j = judge(items);
    return style.clockwork * (j.score - (1 - EASED) * j.eased) + (style.clockwork < 1 ? 1.5 * j.hidden : 0)
      + style.thrift * (cost(items) + 2 * burn(items) - crop(items));
  };
  const fresh = (): Item => {
    const kind = pick(kinds);
    const cell = pick(kind === 'mirror' ? shore : pool[kind]);
    return { kind, cell, facing: aim(kind, cell), lens: 'standard', id: null };
  };
  const toLane = ({ kind, cell }: Pick<Item, 'kind' | 'cell'>): number => {
    const at = worksAt(kind, cell);
    const lane = pick(lanes);
    const p = pick(lane.points);
    return Math.atan2(p.y - at.y, p.x - at.x);
  };
  const aim = (kind: Item['kind'], cell: Cell): number => (kind === 'mirror' ? toLane({ kind, cell }) : r() * TAU);
  /** Move one of today's lamps next to a field, or a field next to a lamp. */
  const beside = (items: readonly Item[]): void => {
    const mine = items.filter((b) => b.id === null && (b.kind === 'lamp' || b.kind === 'field'));
    const b = mine[Math.floor(r() * mine.length)];
    const to = items.filter((o) => o !== b && o.kind === (b?.kind === 'lamp' ? 'field' : 'lamp'));
    const by = to[Math.floor(r() * to.length)];
    const cells = b && by ? pool[b.kind].filter((c) => near(c, by.cell) === 1) : [];
    if (b && cells.length > 0) b.cell = pick(cells);
  };
  const seen = (a: Vec2, b: Vec2, range: number): boolean => Math.hypot(b.x - a.x, b.y - a.y) <= range && lineOfSight(a.x, a.y, b.x, b.y, w.occluders);
  const throws = shineOf('mirror', 'standard', s.def, s.rules).range;
  /** The water on tonight's lanes that a mirror here could light. */
  const overWater = remembered((cell) => {
    const at = worksAt('mirror', cell);
    return lanes.flatMap((l) => l.points.filter((p, i) => i % 8 === 0 && seen(at, p, throws)));
  });
  /** Where a mirror could stand that this one can strike, and light some water itself. */
  const struckBy = (from: Item): readonly Cell[] => {
    const { range } = shineAmong({ ...from, id: 0, fuelled: true }, [], s.def, s.rules);
    return fromHere(from.kind, range)(from.cell);
  };
  const reaches = new Map<string, (cell: Cell) => readonly Cell[]>();
  const fromHere = (kind: Item['kind'], range: number): (cell: Cell) => readonly Cell[] => {
    const key = `${kind} ${range}`;
    const known = reaches.get(key) ?? remembered((from) => {
      const at = worksAt(kind, from);
      return shore.filter((c) => near(c, from) > 0 && seen(at, worksAt('mirror', c), range) && overWater(c).length > 0);
    });
    reaches.set(key, known);
    return known;
  };
  /** Hand the light on: stand one more mirror where a lamp or another mirror can strike it, that one turned to do so. */
  const relay = (items: Item[]): void => {
    const from = items[Math.floor(r() * items.length)];
    if (from?.kind !== 'lamp' && from?.kind !== 'mirror') return;
    const within = struckBy(from);
    if (within.length === 0) return;
    const cell = pick(within);
    const a = worksAt(from.kind, from.cell);
    const b = worksAt('mirror', cell);
    // Seldom straight at it: the edge of a beam will do, and the rest of it lights the water beside.
    if (from.kind === 'mirror') from.facing = Math.atan2(b.y - a.y, b.x - a.x) + (r() * 2 - 1) * 0.9 * MIRROR.halfArc;
    const p = pick(overWater(cell));
    items.push({ kind: 'mirror', cell, facing: Math.atan2(p.y - b.y, p.x - b.x), lens: 'standard', id: null });
  };
  // The gift that makes mirrors do so on a run was weighed without this, and there it makes little odds.
  const relays = s.rules.chain && !w.map.run && kinds.includes('mirror');
  const tricks = [...tricksOf(s.rules, r, toLane), ...(s.rules.fieldLights ? [beside] : []), ...(relays ? [relay, relay] : [])];
  const mostLamps = Math.min(greatLight ? 1 : MAX_LAMPS, style.maxLamps);
  const most = crops.length + s.buildings.filter((b) => b.kind === 'field').length;

  const affords = (items: readonly Item[]): boolean => {
    const spend = cost(items);
    return spend === 0 || spend + burn(items) + style.reserve <= s.oil;
  };
  const allowed = (items: readonly Item[]): boolean => affords(items) && items.filter((b) => b.kind === 'lamp').length <= mostLamps
    && items.every((b) => b.id !== null || legal(items, b));
  /** Of so many ways to add to a plan, the one that does most good; null if none does any. */
  const added = (to: readonly Item[], ways: number, add: (items: Item[]) => void): Item[] | null => {
    let least = energy(to);
    let found: Item[] | null = null;
    // Most squares are out of the light's reach, and to find that out costs next to nothing.
    for (let i = 0, tried = 0; i < 12 * ways && tried < ways; i++) {
      const items = to.map((b) => ({ ...b }));
      add(items);
      if (items.length === to.length || !allowed(items)) continue;
      tried++;
      const e = energy(items);
      if (e < least) [least, found] = [e, items];
    }
    return found;
  };
  /** A lamp, and mirrors to hand its light on, chosen one after another: a chain does little until it is whole, so the search seldom finds one by itself. */
  const string = (): Item[] => {
    const lit = kinds.includes('lamp') && r() < 0.7 ? added(standing, STRINGS.lamps, (items) => items.push({ kind: 'lamp', cell: pick(pool.lamp), facing: r() * TAU, lens: 'standard', id: null })) : null;
    let items = lit ?? standing;
    for (let more = added(items, STRINGS.mirrors, relay); more; more = added(items, STRINGS.mirrors, relay)) items = more;
    return items;
  };

  const standing = standingNow(s);
  let best: readonly Item[] = standing;
  let bestE = energy(standing);
  const anneal = (start: readonly Item[], restarts: number): void => {
    let now = start;
    let e = energy(start);
    // A cold search can stick; while the chart is still bad, look again from the start.
    for (let n = 0, again = restarts; n < style.tries || (again > 0 && judge(best).trouble > 0.2); n++) {
      if (n === style.tries) {
        n = 0;
        again--;
        now = start;
        e = energy(start);
      }
      const heat = 0.35 * (1 - n / style.tries) ** 2 + 0.01;
      const next = now.map((b) => ({ ...b }));
      const trick = tricks.length > 0 && next.length > 0 && r() < TRICK ? pick(tricks) : null;
      trick?.(next);
      // Past every other move.
      const roll = trick ? Infinity : r();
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
      } else if (s.rules.flat !== 'none' && roll < 0.64 && next.some((b) => b.kind === 'lamp' && b.id !== null)) {
        const b = pick(next.filter((o) => o.kind === 'lamp' && o.id !== null));
        b.dark = !b.dark;
      } else if (roll < 0.7 && lenses.length > 1) {
        const lampsNow = next.filter((b) => b.kind === 'lamp');
        if (lampsNow.length > 0) {
          const b = pick(lampsNow);
          const was = b.id === null ? 'standard' : old.get(b.id)!.lens;
          b.lens = was === 'standard' ? pick(lenses) : was;
        }
      } else if (!trick && next.length > 0) {
        const b = pick(next);
        b.facing = r() < 0.4 ? aim(b.kind, b.cell) : b.facing + (r() - 0.5) * 0.9;
      }
      const lampCount = next.filter((b) => b.kind === 'lamp').length;
      if (lampCount > mostLamps && lampCount > now.filter((b) => b.kind === 'lamp').length) continue;
      if (next.filter((b) => b.kind === 'field').length > most) continue;
      if (!next.every((b) => b.id !== null || legal(next, b))) continue;
      // Whatever else the game says about buoys (it costs nothing to ask).
      const bells = next.filter((b) => b.kind === 'buoy').map(asBuilt);
      if (bells.some((b, i) => next.length > now.length && quote(w, bells.slice(0, i), Infinity, 'buoy', b.cell, s.rules).refusal)) continue;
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
  };
  anneal(standing, 2);
  if (relays) {
    for (let go = 0; go < STRINGS.goes && (go === 0 || judge(best).trouble > 0.2); go++) {
      const strings = Array.from({ length: STRINGS.each }, string).sort((a, b) => energy(a) - energy(b));
      anneal(strings[0]!, 0);
    }
    // Mirrors that light nothing are cheap enough to be left standing by the search.
    for (const b of best) {
      const without = best.filter((o) => o !== b);
      if (b.id === null && energy(without) < bestE) [best, bestE] = [without, energy(without)];
    }
  }

  for (const b of best) {
    if (b.id === null) continue;
    const was = old.get(b.id)!;
    if (was.lens !== b.lens) setLens(s, b.id, b.lens);
    if (was.facing !== b.facing) setFacing(s, b.id, b.facing);
    if (b.counter !== (was.counter ?? false)) setCounter(s, b.id, b.counter ?? false);
    if (Boolean(b.dark) !== Boolean(was.dark)) setDark(s, b.id, Boolean(b.dark));
  }
  for (const b of best) {
    if (b.id !== null) continue;
    const made = place(s, b.kind, b.cell, b.facing);
    if (made && b.lens !== 'standard') setLens(s, made.id, b.lens);
    if (made && b.counter) setCounter(s, made.id, true);
  }
  return charted?.judge(best).trouble ?? 0;
}


// ── Company for flat water ───────────────────────────────────────────────────
/** How many lamps at most are left dark in one night for the sake of the nights to come, and how many new places are weighed in full. */
const LULL = { dark: 3, places: 6 };
/** Trouble that a lamp built only to move it must spare the coast. */
const WORTH_KEEPING = 0.25;
/** What a night still to come counts for against tonight, for each one that lies between. */
const LATER = 0.8;
/** Trouble tonight that the game may show beyond what the table promised before a keeper thinks better of it. */
const REGRET = 0.4;

/** Every choice of so many of these or fewer. */
function* choices<T>(xs: readonly T[], most: number, from = 0): Generator<T[]> {
  yield [];
  if (most > 0) for (let i = from; i < xs.length; i++) for (const rest of choices(xs, most - 1, i + 1)) yield [xs[i]!, ...rest];
}

/**
 * Once tonight's coast is built, see which lamp flat water keeps company with, tonight and on the nights to come: leave lamps
 * dark, and build one more, where it pays to have it elsewhere. A keeper knows what sails tomorrow, for the channels are given out the day before.
 */
export function keepCompany(s: Session, style: Style): void {
  if (s.rules.flat === 'none' || !canWork(s)) return;
  const w = s.world;
  const tonight = new Chart(w, s.def, s.rules, WARY);
  const next = s.map.nights[s.nightIndex + 1];
  const later = next ? new Chart(w, { ...s.def, ships: next.ships }, s.rules, WARY) : null;
  const left = Math.max(0, s.map.nights.length - 1 - s.nightIndex);
  const weigh = (j: Judgement): number => style.clockwork * j.score + (style.clockwork < 1 ? 1.5 * j.hidden : 0);
  const before = standingNow(s);
  const all = before.map((b) => ({ ...b, dark: false }));
  /** What a night to come would cost with all of these burning and flat water by a lamp here. */
  const costs = new Map<string, number>();
  const ahead = (b: Pick<Item, 'kind' | 'cell'>): number => {
    const at = berthOf(w, worksAt(b.kind, b.cell));
    const key = at ? `${at.x},${at.y}` : '';
    let cost = costs.get(key);
    if (cost === undefined) costs.set(key, cost = later ? weigh(later.judge(all, at && { ...at, r: FLAT.radius })) : 0);
    return cost;
  };
  /** The nights to come, if one lamp after another is then left dark until the best of them is the one that has burned longest. */
  const toCome = (items: readonly Item[]): number => {
    if (left === 0) return 0;
    const lamps = items.filter((b) => b.kind === 'lamp').map((b, i) => ({ b, id: b.id ?? 1e6 + i, nights: b.dark ? 0 : (b.nights ?? 0) + 1 }));
    lamps.sort((a, b) => b.nights - a.nights || a.id - b.id);
    const [first] = lamps;
    if (!first) return 0;
    const now = ahead(first.b);
    return Math.min(...lamps.map(({ b }, wait) => {
      const then = ahead(b);
      let sum = 0;
      for (let n = 0; n < left; n++) sum += LATER ** (n + 1) * (n < wait ? now : then);
      return sum;
    }));
  };
  const burn = (items: readonly Item[]): number => items.reduce((n, b) => n + (b.dark ? 0 : burnOf(items, b, s.rules)), 0);
  const energy = (items: readonly Item[], spent: number): number =>
    weigh(tonight.judge(items)) + toCome(items) + style.thrift * (spent + 2 * burn(items));

  // One place for each piece of water, the cheapest to build at.
  const places = new Map<string, { item: Item; cost: number }>();
  const lamps = all.filter((b) => b.kind === 'lamp');
  if (left > 0 && canUse(s, 'lamp') && lamps.length < MAX_LAMPS) for (const cell of sites(s, 'lamp', Infinity)) {
    const { cost, refusal } = quoteAt(s, 'lamp', cell);
    if (refusal || cost + nightUpkeep(s) + LENS.standard.upkeep + style.reserve > s.oil) continue;
    const at = berthOf(w, worksAt('lamp', cell));
    const key = at ? `${at.x},${at.y}` : '';
    if (cost < (places.get(key)?.cost ?? Infinity)) places.set(key, { item: { kind: 'lamp', cell, facing: 0, lens: 'standard', id: null }, cost });
  }
  const likely = [...places.values()].map((p) => ({ ...p, worth: ahead(p.item) * left + style.thrift * p.cost })).sort((a, b) => a.worth - b.worth).slice(0, LULL.places);

  let best = { items: before as readonly Item[], e: energy(before, 0), built: null as Item | null };
  const old = lamps.filter((b) => (b.nights ?? 0) > 0);
  for (const put of [null, ...likely]) for (const dark of choices(old, LULL.dark)) {
    const items = [...all.map((b) => ({ ...b, dark: dark.some((d) => d.id === b.id) })), ...(put ? [put.item] : [])];
    const e = energy(items, put?.cost ?? 0) + (put ? WORTH_KEEPING : 0);
    if (e < best.e) best = { items, e, built: put?.item ?? null };
  }

  const was = expected(s);
  const hoped = tonight.judge(best.items).trouble - tonight.judge(before).trouble;
  const set = (items: readonly Item[]): void => { for (const b of items) if (b.id !== null && b.kind === 'lamp') setDark(s, b.id, Boolean(b.dark)); };
  const made = best.built && place(s, 'lamp', best.built.cell, best.built.facing);
  set(best.items);
  if (expected(s) <= was + Math.max(0, hoped) + REGRET) return;
  // The table was wrong about tonight. What was built today goes back for all that it cost.
  if (made) remove(s, made.id);
  set(before);
}
