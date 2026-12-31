// Flat water: which lamp it lies by, how it moves, and which bells fall silent near it. What it does to a ship is said in
// signals.ts (nothing reaches her) and ships.ts (nothing carries her off, and nothing breaks her up).
import type { Building, Vec2 } from './types';
import { FLAT, WORLD_H, WORLD_W } from './tuning';
import type { Rules } from './rules';
import { hazardDistance, type World } from './world';

type FlatRule = Rules['flat'];
export interface Flat extends Vec2 { readonly r: number }
/** Where it is called to, and how fast it comes. */
export interface Pull extends Vec2 { readonly v: number }

const within = (f: Flat, { x, y }: Vec2, r: number): boolean => (x - f.x) ** 2 + (y - f.y) ** 2 < r ** 2;
export const inFlat = (f: Flat | null, p: Vec2): boolean => f !== null && within(f, p, f.r);
/** Is a bell here silent? It falls quiet some way before the water reaches it. */
export const hushed = (f: Flat | null, bell: Vec2): boolean => f !== null && within(f, bell, f.r * FLAT.hush);

const STEP = 20;
/** The open water of a chart, and where it lies by each lantern already asked for. A world never changes. */
const known = new WeakMap<World, { readonly open: readonly Vec2[]; readonly berths: Map<string, Vec2 | null> }>();
/** Where it lies when it lies by a lamp here: the open water nearest to the lantern. */
export function berthOf(w: World, { x, y }: Vec2): Vec2 | null {
  let here = known.get(w);
  if (!here) {
    const open: Vec2[] = [];
    for (let py = STEP; py < WORLD_H; py += STEP) {
      for (let px = STEP; px < WORLD_W; px += STEP) if (hazardDistance(w, px, py) >= FLAT.room) open.push({ x: px, y: py });
    }
    known.set(w, (here = { open, berths: new Map() }));
  }
  const key = `${x},${y}`;
  const before = here.berths.get(key);
  if (before !== undefined) return before;
  let best: Vec2 | null = null;
  let least = Infinity;
  for (const p of here.open) {
    // Of two as near, the one on the harbour's side, so that a chart turned over is an exact mirror.
    const d = Math.hypot(p.x - x, p.y - y) + 1e-6 * Math.hypot(p.x - w.harbour.x, p.y - w.harbour.y);
    if (d < least) [best, least] = [p, d];
  }
  here.berths.set(key, best);
  return best;
}

type Lamp = Pick<Building, 'id' | 'kind' | 'x' | 'y' | 'fuelled' | 'dark' | 'nights'>;
/** The lamp it keeps company with tonight: of those that burn, the one that has burned the most nights running, or the oldest of several. */
export function companyOf<T extends Lamp>(all: readonly T[], rule: FlatRule): T | null {
  if (rule === 'none') return null;
  let best: T | null = null;
  for (const b of all) {
    if (b.kind !== 'lamp' || !b.fuelled || b.dark) continue;
    const more = best ? (b.nights ?? 0) - (best.nights ?? 0) : 1;
    if (more > 0 || (more === 0 && b.id < best!.id)) best = b;
  }
  return best;
}
/** Where it lies tonight, for as long as nobody takes up a light. */
export function liesAt(w: World, all: readonly Lamp[], rule: FlatRule): Flat | null {
  const by = companyOf(all, rule);
  const p = by && berthOf(w, by);
  return p && { ...p, r: FLAT.radius };
}
/** The lamps as they will stand tomorrow night, if nobody touches them: all of them burn again. */
export const tomorrow = <T extends Lamp>(all: readonly T[]): T[] => all.map((b) => ({ ...b, fuelled: true, dark: false }));

/** Toward a point, no faster than `v`. */
function toward(f: Flat, to: Vec2, v: number, dt: number): Flat {
  const d = Math.hypot(to.x - f.x, to.y - f.y);
  const k = d <= v * dt ? 1 : (v * dt) / d;
  return { r: f.r, x: f.x + (to.x - f.x) * k, y: f.y + (to.y - f.y) * k };
}

/** One step of the night: to where it is called, or slowly back to its lamp. */
export function moveFlat(w: World, f: Flat, berth: Vec2, pull: Pull | null, dt: number): Flat {
  if (!pull) return f.x === berth.x && f.y === berth.y ? f : toward(f, berth, FLAT.home, dt);
  // Led, it keeps off the land and slides along it.
  const to = toward(f, pull, pull.v, dt);
  const here = hazardDistance(w, f.x, f.y);
  const wet = (x: number, y: number): boolean => hazardDistance(w, x, y) > Math.min(FLAT.shore, here);
  return wet(to.x, to.y) ? to : wet(to.x, f.y) ? { ...f, x: to.x } : wet(f.x, to.y) ? { ...f, y: to.y } : f;
}

/** Where else it might lie tonight, by what may be done with one lamp: put it out, light it after all, or let it be the one that has burned longest. */
export interface Elsewhere { readonly at: Vec2; readonly when: 'dark' | 'lit' | 'longest' }
export function elsewhere(w: World, all: readonly Lamp[], b: Lamp, rule: FlatRule): Elsewhere | null {
  if (rule === 'none' || b.kind !== 'lamp') return null;
  const now = liesAt(w, all, rule);
  const other = (p: Vec2 | null): Vec2 | null => (p && !(now && p.x === now.x && p.y === now.y) ? { x: p.x, y: p.y } : null);
  // One that nobody can light tonight would not be lit by a word either.
  if (b.dark || b.fuelled) {
    const at = other(liesAt(w, all.map((x) => (x.id === b.id ? { ...x, dark: !b.dark, fuelled: Boolean(b.dark) } : x)), rule));
    if (at) return { at, when: b.dark ? 'lit' : 'dark' };
  }
  const at = other(berthOf(w, b));
  return at && { at, when: 'longest' };
}
