// Watch Island: nights without end, each one announced a day ahead.
import type { Building, Convoy, MapDef, NightDef, ShipKind, Shoal } from './types';
import { HULL, MAX_SHOALS, PILOT, SHOALS_DOUBLE, SHOALS_FROM, TIRING, TIRING_FROM, WORLD_H, WORLD_W } from './tuning';
import { rng } from './rng';
import { rulesOf, type Rules } from './rules';
import { hazardDistance, laneAt, laneHeading, type World } from './world';
import type { Session } from './session';

export type BoonId = 'casks' | 'lantern' | 'patron' | 'crews' | 'wicks' | 'arms';
export interface Boon {
  readonly name: string;
  readonly text: string;
  /** What it does the moment it is taken. */
  readonly now?: (s: Session) => void;
  /** What it changes from then on. */
  readonly rules?: (r: Rules) => Partial<Rules>;
}
/** A gift taken, and the night whose dawn brought it. */
export interface Gift {
  readonly id: BoonId;
  readonly night: number;
}
export const BOONS: Readonly<Record<BoonId, Boon>> = {
  casks: { name: 'Salvaged casks', text: '+30 oil, now', now: (s) => { s.oil += 30; } },
  lantern: { name: 'A relit lantern', text: 'Regain one lost ship', now: (s) => { s.lives = Math.min(s.map.lives, s.lives + 1); } },
  patron: { name: 'A harbour patron', text: '+4 oil every dawn', rules: (r) => ({ stipend: r.stipend + 4 }) },
  crews: { name: 'Seasoned crews', text: 'Ships keep their course 0.4 seconds longer', rules: (r) => ({ fixTime: r.fixTime + 0.4 }) },
  wicks: { name: 'Finer wicks', text: 'Lamps burn 3 oil less each night', rules: (r) => ({ upkeepOff: r.upkeepOff + 3 }) },
  arms: { name: 'Strong arms', text: 'Holding a lamp costs a quarter less', rules: (r) => ({ handOil: Math.max(0.2, r.handOil * 0.75) }) },
};

/** The rules on this night: the coast's own, then what each morning and each gift has changed, in the order it happened. */
export function rulesFor(map: MapDef, gifts: readonly Gift[], night: number): Rules {
  let r = rulesOf(map);
  if (!map.endless) return r;
  for (let i = 0; i <= night; i++) {
    if (i >= TIRING_FROM) r = { ...r, fixTime: Math.max(0, r.fixTime - TIRING) };
    for (const g of gifts) if (g.night === i) r = { ...r, ...BOONS[g.id].rules?.(r) };
  }
  return r;
}

/** Two different gifts, the same two for the same coast and night. No lantern if none is out. */
export function boonsFor(seed: number, night: number, allLit = false): BoonId[] {
  const r = rng(seed * 31 + night);
  const all = (Object.keys(BOONS) as BoonId[]).filter((id) => !(allLit && id === 'lantern'));
  const a = all.splice(Math.floor(r() * all.length), 1)[0]!;
  return [a, all[Math.floor(r() * all.length)]!];
}

/**
 * What the sea has silted up overnight: a shoal beside a lane in use, on the side
 * tonight's current runs toward. It never blocks a lane, only narrows the margin,
 * so a coast that was solved yesterday has a new weak point today.
 */
export function risingShoals(
  w: World, def: NightDef, seed: number, night: number, already: number, buildings: readonly Building[],
): Shoal[] {
  if (night < SHOALS_FROM) return [];
  const r = rng(seed * 57 + night * 101);
  const want = Math.min(night >= SHOALS_DOUBLE ? 2 : 1, MAX_SHOALS - already);
  const lanes = [...new Set(def.ships.map((c) => c.lane))].map((i) => w.lanes[i]!);
  const out: Shoal[] = [];
  for (let tries = 0; tries < 400 && out.length < want; tries++) {
    const lane = lanes[Math.floor(r() * lanes.length)]!;
    const s = 200 + r() * (lane.length - PILOT - 320);
    const p = laneAt(lane, s);
    const across = laneHeading(lane, s) + Math.PI / 2;
    const side = Math.cos(across - def.currentDir) >= 0 ? 1 : -1;
    const radius = 15 + r() * 9;
    const off = (radius + 22 + r() * 16) * side;
    const x = Math.round(p.x + Math.cos(across) * off);
    const y = Math.round(p.y + Math.sin(across) * off);
    if (x < 60 || y < 80 || x > WORLD_W - 60 || y > WORLD_H - 60) continue;
    if (hazardDistance(w, x, y) < radius + 30) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 160)) continue;
    // Buoys, and lanterns that hang over the water.
    if (buildings.some((b) => Math.hypot(b.x - x, b.y - y) < radius + 30)) continue;
    if (w.lanes.some((l) => l.points.some((q) => Math.hypot(q.x - x, q.y - y) < radius + HULL + 12))) continue;
    out.push({ x, y, r: Math.round(radius), from: night });
  }
  return out;
}

export function endlessNight(map: MapDef, seed: number, i: number): NightDef {
  const r = rng(seed * 131 + i * 17);
  const open = map.lanes.map((l, k) => ({ k, opens: l.opens ?? 0 })).filter((l) => l.opens <= i);
  const count = Math.min(18, 6 + Math.floor(i * 0.6));
  const tally = new Map<string, number>();
  for (let n = 0; n < count; n++) {
    const lane = open[n % open.length]!.k;
    const roll = r();
    const kind: ShipKind = i >= 5 && roll < 0.2 ? 'freighter' : i >= 3 && roll < 0.42 ? 'packet' : 'sloop';
    tally.set(`${lane}:${kind}`, (tally.get(`${lane}:${kind}`) ?? 0) + 1);
  }
  const ships: Convoy[] = [...tally].map(([key, n]) => {
    const [lane, kind] = key.split(':');
    return { lane: Number(lane), kind: kind as ShipKind, count: n };
  });
  const base = map.nights[map.nights.length - 1]!;
  const over = i - map.nights.length + 1;
  // The tide turns every other night; from the sixth, every third night has weather.
  const ebb = i % 2 === 0 ? 0 : Math.PI;
  const weather = i >= 4 && (i + 1) % 3 === 0 ? (r() < 0.5 ? 'fog' : 'gale') : 'clear';
  return {
    ships,
    currentDir: base.currentDir + ebb + (r() - 0.5) * 0.7,
    currentSpeed: Math.min(26, base.currentSpeed + over * 0.35),
    weather,
  };
}
