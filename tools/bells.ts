// Where bots lay their bells: on which bank, or along the shore. A good coast has banks that are used most
// years, some years and hardly ever, so that seeing shallow water is no reason to build there.
import type { Building, MapDef } from '../src/game/types';
import { cellCentre } from '../src/game/world';
import { mean, pct, share } from './figures';

/** Which bank each circle belongs to: those that touch are one. */
export function banksOf({ banks = [] }: Pick<MapDef, 'banks'>): number[] {
  const of = banks.map((_, i) => i);
  for (let more = true; more;) {
    more = false;
    banks.forEach((a, i) => banks.forEach((b, j) => {
      if (of[j]! <= of[i]! || Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r) return;
      of[j] = of[i]!;
      more = true;
    }));
  }
  return of;
}

/** The first circle of the bank a bell lies on, or `shore`. Circles keep their places when a chart is turned over. */
export function moorings(map: Pick<MapDef, 'banks'>, built: readonly Building[]): (number | 'shore')[] {
  const of = banksOf(map);
  return built.filter((b) => b.kind === 'buoy').map(({ cell }) => {
    const p = cellCentre(cell);
    const i = (map.banks ?? []).findIndex((b) => Math.hypot(p.x - b.x, p.y - b.y) <= b.r);
    return i < 0 ? 'shore' : of[i]!;
  });
}

/** How often each bank had a bell at the end of a stay, and how many bells there were. */
export function bellLine(map: Pick<MapDef, 'banks'>, stays: readonly (readonly (number | 'shore')[])[]): string {
  const { banks = [] } = map;
  const each = [...new Set(banksOf(map))].map((i) => `${banks[i]!.x},${banks[i]!.y} ${pct(share(stays, (s) => s.includes(i)))}`);
  return `bells ${mean(stays.map((s) => s.length)).toFixed(2)} a stay; shore ${pct(share(stays, (s) => s.includes('shore')))}; banks: ${each.join(', ') || 'none'}`;
}
