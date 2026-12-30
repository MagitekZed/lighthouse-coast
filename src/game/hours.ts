// The hours of a night. Most nights are all of a piece. On some a rule changes part-way through: the
// tide turns, or lamps go out. This says when, and what holds in between. The night plays by it, the
// forecast sails its ships through it, and the chart, the dial and the bots read it, so none of them can disagree.
import type { Building, Emitter, NightDef } from './types';
import { ARRIVE, CROSSING, GALE_CURRENT, LAST, TWIST } from './tuning';
import { lineOfSight } from './geometry';
import { makeEmitters, shineAmong } from './light';
import { RULES, type Rules } from './rules';
import type { Sea } from './ships';
import { laneAt, type World } from './world';

/** A lamp that is out, or burns low: the only one on a coast never goes out altogether, so the hand always has something to hold. */
export type Failing = 'out' | 'low';

/** A part of a night in which nothing changes. */
export interface Hour {
  /** When it begins, in seconds of the night. */
  readonly from: number;
  readonly sea: Sea;
  /** Lamps that do not burn as they should, by building id. */
  readonly failing: ReadonlyMap<number, Failing>;
  /** How many times as far as usual every lamp reaches. */
  readonly reach: number;
}

/** Ships that take their turn with the others. The Great Ship keeps an hour of her own. */
const inTurn = (def: NightDef): number => def.ships.reduce((n, c) => n + (c.kind === 'liner' ? 0 : c.count), 0);
/** Seconds between one arrival and the next. */
export const gapOf = (def: NightDef): number => Math.max(ARRIVE.least, ARRIVE.gap - inTurn(def) * ARRIVE.closer);
/** Ships enter between these two moments, any one of them as likely at one as at another. */
export const entries = (def: NightDef): { readonly from: number; readonly to: number } => ({ from: ARRIVE.first, to: ARRIVE.first + inTurn(def) * gapOf(def) });
/** About when the last ship is in. What happens part-way through a night is reckoned by it, for the night itself lasts as long as it must. */
export const lastLight = (def: NightDef): number => entries(def).to + CROSSING;

/** The water tonight; `turned`, once the Great Storm has broken. */
export function seaOf(def: NightDef, rules: Rules = RULES, turned = false): Sea {
  const { turned: harder, fix } = LAST.storm;
  const v = def.currentSpeed * (def.weather === 'gale' ? GALE_CURRENT : 1) * rules.current * (turned ? -harder : 1);
  return {
    currentX: Math.cos(def.currentDir) * v, currentY: Math.sin(def.currentDir) * v, fixTime: rules.fixTime * (turned ? fix : 1),
    crossFix: rules.crossFix, edged: rules.current > 1 || def.last !== undefined,
  };
}

type Lamp = Parameters<typeof shineAmong>[0] & Pick<Building, 'x' | 'y'>;
/** How far apart along a channel its water is looked at, in world units. */
const LOOK = 24;
/** Worked out once for each place: it is asked again with every building that is only tried. A world never changes; where a shoal rises there is a new one. */
const known = new WeakMap<World, Map<string, number>>();
/** How much of tonight's channels a lamp could light, going round. */
function overlooks(w: World, def: NightDef, b: Lamp, all: readonly Lamp[], rules: Rules): number {
  const { range } = shineAmong(b, all, def, rules);
  const lanes = [...new Set(def.ships.filter((c) => c.count > 0).map((c) => c.lane))].sort();
  const key = [b.x, b.y, range, ...lanes].join();
  const here = known.get(w) ?? new Map<string, number>();
  known.set(w, here);
  const before = here.get(key);
  if (before !== undefined) return before;
  let seen = 0;
  for (const i of lanes) {
    const lane = w.lanes[i]!;
    for (let s = 0; s < lane.length; s += LOOK) {
      const p = laneAt(lane, s);
      if (Math.hypot(p.x - b.x, p.y - b.y) <= range && lineOfSight(b.x, b.y, p.x, p.y, w.occluders)) seen++;
    }
  }
  here.set(key, seen);
  return seen;
}

interface Spell { readonly lamp: number; readonly how: Failing; readonly from: number; readonly to: number }
/** Which lamps fail tonight, and when. It counts only channels, never ships, so it tells nothing of uncharted water. */
function spells(w: World, all: readonly Lamp[], def: NightDef, rules: Rules): Spell[] {
  const lamps = all.filter((b) => b.kind === 'lamp' && b.fuelled);
  if (lamps.length === 0 || (def.last !== 'dark' && !rules.badOil)) return [];
  const end = lastLight(def);
  const middle = { from: TWIST.badOil.from * end, to: TWIST.badOil.to * end };
  if (lamps.length === 1) return [{ lamp: lamps[0]!.id, how: 'low', ...middle }];
  if (def.last === 'dark') {
    const off = (b: Lamp): number => Math.hypot(b.x - w.harbour.x, b.y - w.harbour.y);
    const { first } = LAST.dark;
    return [...lamps].sort((a, b) => off(b) - off(a)).slice(0, -1)
      .map((b, k) => ({ lamp: b.id, how: 'out', from: (first + ((1 - first) * k) / (lamps.length - 1)) * end, to: Infinity }));
  }
  const most = lamps.map((b) => ({ b, sees: overlooks(w, def, b, all, rules) })).reduce((x, y) => (y.sees > x.sees ? y : x));
  return [{ lamp: most.b.id, how: 'out', ...middle }];
}

/** Tonight's hours, in order. There is always one, and on most nights only one. */
export function hoursOf(w: World, all: readonly Lamp[], def: NightDef, rules: Rules = RULES): Hour[] {
  const failing = spells(w, all, def, rules);
  const storm = def.last === 'storm' ? LAST.storm.at * lastLight(def) : Infinity;
  const turns = [0, storm, ...failing.flatMap((x) => [x.from, x.to])].filter(Number.isFinite);
  return [...new Set(turns)].sort((a, b) => a - b).map((from) => ({
    from, sea: seaOf(def, rules, from >= storm), reach: from >= storm ? LAST.storm.reach : 1,
    failing: new Map(failing.filter((x) => x.from <= from && from < x.to).map((x) => [x.lamp, x.how])),
  }));
}

/** Set lamps and mirrors to this hour, wherever they point. Those made for one hour of a night serve for all of them. */
export function setHour(emitters: readonly Emitter[], buildings: readonly Building[], def: NightDef, rules: Rules, hour: Hour): void {
  makeEmitters(buildings, def, rules, hour).forEach(({ on, reach, grasp }, i) => {
    const e = emitters[i]!;
    if (e.kind === 'lamp') e.on = on;
    Object.assign(e, { reach, grasp, range: e.held ? grasp : reach });
  });
}
