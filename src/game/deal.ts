// Challenge mode: a coast of the campaign dealt afresh. The land, the rocks, the harbour, the tools and the
// oil it opens with are the coast's own, and so are how many ships sail each night, and of what kinds. Which
// channel opens when, how busy each is, the weather and the tide follow from the seed alone.
import type { Convoy, MapDef, NightDef, ShipKind, Vec2, Weather } from './types';
import { DEAL, SHIP, TAU, WORLD_H, WORLD_W } from './tuning';
import { hash, rng } from './rng';
import { forecastNight } from './forecast';
import { rulesOf, type Rules } from './rules';
import { buildWorld, type World } from './world';

/** Which coast a challenge was dealt from, and by what seed. Shoals and arrivals follow from the same one. */
export interface Dealt {
  readonly from: string;
  readonly seed: number;
}

export const challengeId = (coast: string): string => `${coast}-challenge`;
/** The coast that this chart is of, whoever sails it: a run, a challenge or the campaign itself. */
export const coastOf = ({ id, run, dealt }: Pick<MapDef, 'id' | 'run' | 'dealt'>): string => run?.from ?? dealt?.from ?? id;

function shuffled<T>(xs: readonly T[], r: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The first night on which ships use a lane. */
const firstUse = ({ nights }: MapDef, lane: number): number => nights.findIndex((n) => n.ships.some((c) => c.lane === lane));

/** Tonight's ships shared out between the open lanes: a few down each, and the rest mostly where it is busy. */
function shareOut(ships: readonly Convoy[], open: readonly number[], busy: readonly number[], r: () => number): Convoy[] {
  const all = shuffled(ships.flatMap((c) => Array.from({ length: c.count }, () => c.kind)), r);
  const sure = Math.min(DEAL.least, Math.floor(all.length / open.length)) * open.length;
  const drawn = (): number => {
    let at = r() * open.reduce((sum, i) => sum + busy[i]!, 0);
    return open.find((i) => (at -= busy[i]!) < 0) ?? open.at(-1)!;
  };
  const down = all.map((kind, i) => ({ kind, lane: i < sure ? open[i % open.length]! : drawn() }));
  return open.flatMap((lane) => (Object.keys(SHIP) as ShipKind[])
    .map((kind) => ({ lane, kind, count: down.filter((s) => s.lane === lane && s.kind === kind).length }))
    .filter((c) => c.count > 0));
}

/** What a night of rough weather may be: fog only where a coast has some answer to it, and time to have built one. */
function weathers({ nights, unlocks }: MapDef, r: () => number): Weather[] {
  // Weather the coast is known for is sure to come.
  const own = nights.find((n) => n.weather !== 'clear')?.weather;
  const foggy = unlocks.includes('long') || unlocks.includes('buoy');
  const rough = Array.from({ length: Math.ceil(nights.length * DEAL.rough) }, (_, i): Weather =>
    (i === 0 && own ? own : r() >= DEAL.chance ? 'clear' : foggy && r() < DEAL.fog ? 'fog' : 'gale'));
  const all: Weather[] = ['clear', ...shuffled([...rough, ...Array.from({ length: nights.length - 1 - rough.length }, (): Weather => 'clear')], r)];
  // Fog that comes too soon changes places with the first night on which it may come.
  const from = own === 'fog' ? Math.min(DEAL.fogFrom, nights.findIndex((n) => n.weather === 'fog')) : DEAL.fogFrom;
  all.forEach((was, i) => {
    const to = all.findIndex((x, k) => k >= from && x !== 'fog');
    if (was === 'fog' && i < from && to >= 0) [all[i], all[to]] = [all[to]!, was];
  });
  return all;
}

/**
 * What a night would do to a coast with nothing built on it: the share of the ships that would strike, and
 * whether any strikes, or drifts, where nobody can see her.
 */
export function unlit(w: World, def: NightDef, rules: Rules): { danger: number; astray: boolean } {
  const inside = ({ x, y }: Vec2): number => Math.min(x, y, WORLD_W - x, WORLD_H - y);
  const f = forecastNight(w, [], def, rules);
  return {
    danger: f.trouble / f.ships,
    astray: f.lanes.some((l) => l.marks.some((m) => inside(m) < DEAL.edge) || l.track.some((p) => inside(p) < -DEAL.edge)),
  };
}
/** Is there something to be done tonight, and all of it on the chart? */
export const isSound = (w: World, def: NightDef, rules: Rules): boolean => {
  const { danger, astray } = unlit(w, def, rules);
  return !astray && danger >= DEAL.danger;
};

export function challengeOf(map: MapDef, seed: number): MapDef {
  const r = rng(hash(`${map.id}:${seed}`));
  const id = challengeId(map.id);
  const order = shuffled(map.lanes.map((_, i) => i), r);
  const opens: number[] = [];
  map.lanes.map((_, i) => firstUse(map, i)).sort((a, b) => a - b).forEach((night, k) => { opens[order[k]!] = night; });
  const busy = map.lanes.map(() => 1 + r() * (DEAL.busier - 1));
  const weather = weathers(map, r);

  const { tide: harder = 1, stipend = 0 } = DEAL.coasts[map.id] ?? {};
  const w = buildWorld(map);
  const rules = rulesOf(map);
  let tide = r() * TAU;
  const nights: NightDef[] = [];
  map.nights.forEach((was, i) => {
    const open = map.lanes.flatMap((_, k) => (opens[k]! <= i ? [k] : []));
    const ships = shareOut(was.ships, open, busy, r);
    const calm = was.currentSpeed / (was.weather === 'gale' ? DEAL.gale : 1);
    const speed = calm * (1 + (r() * 2 - 1) * DEAL.stray) * (i > 0 ? harder : 1) * (weather[i] === 'gale' ? DEAL.gale : 1);
    const run = (dir: number): NightDef => ({ ships, weather: weather[i]!, currentDir: ((dir % TAU) + TAU) % TAU, currentSpeed: speed });
    const [least, most] = DEAL.turn;
    const turns = i > 0 && r() < DEAL.turns / (map.nights.length - 1);
    let next = turns ? tide + (r() < 0.5 ? -1 : 1) * (least + r() * (most - least)) : tide;
    // A tide that would carry everyone clear, or off the chart, is no tide to be tried by: it turns until one does.
    for (let n = 0; n < DEAL.tries && !isSound(w, run(next), rules); n++) next = r() * TAU;
    tide = next;
    nights.push(run(tide));
  });
  return {
    ...map, id, nights, lanes: map.lanes.map((l, i) => ({ ...l, opens: opens[i]! })),
    stipend: map.stipend + stipend,
    hints: [], opensAtNight: false, rules: { ...map.rules, uncharted: 'all' }, dealt: { from: map.id, seed },
  };
}
