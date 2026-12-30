// Where the shares by the forecast's crosses are printed: beside their own cross, never on each
// other, and off reefs, names and lanes as far as there is room.
import type { Box } from '../app/view';
import { sample, type Field } from './field';
import { laneDistance } from './lay';
import { clearOfNames, type Name } from './names';
import type { Cross } from './plan';
import { WORLD_H, WORLD_W } from '../game/tuning';
import type { World } from '../game/world';

/** `share` is in whole percent; x and y are the middle of the lettering. */
export interface ShareNote { readonly x: number; readonly y: number; readonly share: number }
/** World units: how high the letters are, how far a cross reaches, and how much of the chart's edge is out of sight. */
export interface ShareSize {
  readonly high: number;
  readonly cross: number;
  readonly rim: number;
  /** Room for each figure, as a part of its height. */
  readonly wide: number;
  /** What hides part of the chart, in world units. */
  readonly panels?: readonly Box[];
  /** Another mark that nothing may be printed on. */
  readonly taken?: Box | null;
}
const under = (x: number, y: number, hw: number, hh: number, p: Box): boolean => x + hw > p.x && x - hw < p.x + p.w && y + hh > p.y && y - hh < p.y + p.h;

/** Above, below, beside, then cornerwise: which way, and what part of the cross's reach has to be cleared each way. */
const AROUND = [[0, -1], [0, 1], [1, 0], [-1, 0], [0.6, -0.8], [-0.6, -0.8], [0.6, 0.8], [-0.6, 0.8]] as const;

export function placeShares(crosses: readonly Cross[], { high, wide, cross, rim, panels = [], taken = null }: ShareSize, w: World, f: Field, names: readonly Name[]): ShareNote[] {
  const placed: (ShareNote & { hw: number })[] = [];
  const hh = high * 0.42;
  // The worst are lettered first; one with no room left goes without, for the cross still says it all.
  for (const m of [...crosses].sort((a, b) => b.share - a.share)) {
    const share = Math.max(5, Math.round(m.share * 20) * 5);
    const hw = (`${share}%`.length * wide * high) / 2;
    let best: ShareNote | null = null;
    let least = Infinity;
    for (const [i, [ux, uy]] of AROUND.entries()) {
      const x = m.x + ux * (cross + 3) + Math.sign(ux) * hw;
      const y = m.y + uy * (cross + 3) + Math.sign(uy) * hh;
      if (x - hw < rim + 14 || x + hw > WORLD_W - rim - 14 || y - hh < rim + 14 || y + hh > WORLD_H - rim - 14) continue;
      if (placed.some((p) => Math.abs(p.x - x) < p.hw + hw + 5 && Math.abs(p.y - y) < hh * 2 + 4)) continue;
      if (crosses.some((c) => c !== m && Math.abs(c.x - x) < hw + cross && Math.abs(c.y - y) < hh + cross)) continue;
      if (taken && under(x, y, hw, hh, taken)) continue;
      let cost = i * 0.6 - (ux * Math.cos(m.away) + uy * Math.sin(m.away)) * 2;
      // Halfway to another cross it would be read as that one's.
      if (crosses.some((c) => c !== m && Math.abs(c.x - x) < hw + cross + 16 && Math.abs(c.y - y) < hh + cross / 2)) cost += 9;
      if (panels.some((p) => under(x, y, hw, hh, p))) cost += 60;
      for (const k of [-0.8, 0, 0.8]) {
        for (const q of [-0.8, 0.8]) {
          const px = x + k * hw;
          const py = y + q * hh;
          if (sample(f.reef, px, py) < 4) cost += 5;
          if (!clearOfNames(names, px, py, 2)) cost += 6;
          if (laneDistance(w, px, py) < 11) cost += 1.5;
          if (Math.abs(sample(f.land, px, py)) < 4) cost += 1;
        }
      }
      if (cost < least) {
        least = cost;
        best = { x, y, share };
      }
    }
    if (best) placed.push({ ...best, hw });
  }
  return placed;
}

/** Works them out again only when the forecast or the page changes. */
export class ShareCache {
  private crosses: readonly Cross[] | null = null;
  private key = '';
  private notes: ShareNote[] = [];
  get(crosses: readonly Cross[], size: ShareSize, w: World, f: Field, names: readonly Name[]): readonly ShareNote[] {
    const key = `${w.map.id} ${w.reefs.length} ${size.high} ${size.panels?.map((p) => `${p.x},${p.y}`).join(' ')} ${size.taken ? `${size.taken.x},${size.taken.y}` : ''} ${names.map((n) => `${n.x},${n.y}`).join(' ')}`;
    // The same forecast always comes with the same crosses: see `PlanCache`.
    if (crosses !== this.crosses || key !== this.key) {
      this.crosses = crosses;
      this.key = key;
      this.notes = placeShares(crosses, size, w, f, names);
    }
    return this.notes;
  }
}
