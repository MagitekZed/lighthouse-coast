// Which deals of a challenge are fair. Bots play each of them through the real session, on the very nights a
// player would get: only their own choices differ from try to try.
//   npx vite-node tools/solve.ts deals <mapId> [from] [count] [seedSet]
// Deals are tried from the seed `from` on, so that several ranges can run side by side. In its place may stand
// some seeds (`3,5,8`), or `listed` for all that are played now. Those found fair go into src/game/maps/deals.ts.
import { challengeOf, unlit } from '../src/game/deal';
import { CAMPAIGN } from '../src/game/maps';
import { DEALS } from '../src/game/maps/deals';
import { hash } from '../src/game/rng';
import { DEAL, DT } from '../src/game/tuning';
import type { Building, MapDef } from '../src/game/types';
import { buildWorld, type World } from '../src/game/world';
import { rulesOf } from '../src/game/rules';
import { beginDay, lightLamps, newSession, step } from '../src/game/session';
import { compass } from '../src/ui/words';
import type { Bot } from './bots';
import { aligned, mean, pct, share } from './figures';
import { play, vary, type Outcome } from './solve';

const TRIES = 6;
/** The keepers who try a deal, and which of them can see the forecast. */
const KEEPERS = [
  { name: 'builder', bot: 'builder', sees: false }, { name: 'hands', bot: 'hands', sees: false }, { name: 'sighted', bot: 'builder', sees: true },
] as const satisfies readonly { name: string; bot: Bot; sees: boolean }[];

/** What makes a deal no good before anyone plays it, and the share of each night's ships that would strike with nothing built. */
export function look(w: World, map: MapDef): { danger: number[]; spoilt: 'out of sight' | 'too safe' | null } {
  const nights = map.nights.map((def) => unlit(w, def, rulesOf(map)));
  return { danger: nights.map((n) => n.danger), spoilt: nights.some((n) => n.astray) ? 'out of sight' : nights.some((n) => n.danger < DEAL.danger) ? 'too safe' : null };
}

interface Trial { readonly keeper: string; readonly outcomes: readonly Outcome[] }

function trials(map: MapDef, seed: number, seedSet: number): Trial[] {
  const seen: MapDef = { ...map, rules: { ...map.rules, uncharted: 'none' } };
  return KEEPERS.map(({ name, bot, sees }) => ({
    keeper: name,
    outcomes: Array.from({ length: TRIES }, (_, i) => play(sees ? seen : map, bot, seed, {
      luck: hash(`${seedSet} ${i} ${seed}`),
      ...(bot === 'builder' ? vary(map, i) : { thrift: 0.01 }),
    })),
  }));
}

/** What a fair deal asks: how often each of those who judge by eye keeps it, how often one who sees keeps it and loses nobody, and in how many tries by eye it costs a ship. */
const FAIR = { eye: 0.6, seen: 0.8, clean: 0.5, costs: 2 };
const isClean = (o: Outcome): boolean => o.won && o.lost === 0;
function verdict([builder, hands, sighted]: readonly Trial[]): 'fair' | 'too hard' | 'too easy' {
  const byEye = [builder!, hands!];
  const can = byEye.every((t) => share(t.outcomes, (o) => o.won) >= FAIR.eye)
    && share(sighted!.outcomes, (o) => o.won) >= FAIR.seen && share(sighted!.outcomes, isClean) >= FAIR.clean;
  if (!can) return 'too hard';
  return byEye.flatMap((t) => t.outcomes).filter((o) => !isClean(o)).length >= FAIR.costs ? 'fair' : 'too easy';
}

const told = (map: MapDef): string => map.nights.map((n) => `${compass(n.currentDir)} ${n.currentSpeed.toFixed(0)}${n.weather === 'clear' ? '' : ` ${n.weather}`}`).join(', ');

export function tryDeals(coast: string, from: string, count: number, seedSet: number): void {
  const t = performance.now();
  const map = CAMPAIGN.find((m) => m.id === coast);
  if (!map) throw new Error(`Say which coast of the campaign: ${CAMPAIGN.map((m) => m.id).join(', ')}`);
  const seeds = from === 'listed' ? DEALS[coast]! : from.includes(',') ? from.split(',').map(Number) : Array.from({ length: count }, (_, i) => Number(from) + i);
  const w = buildWorld(map);
  const fair: number[] = [];
  const all: Trial[][] = [];
  const rows = seeds.map((seed) => {
    const deal = challengeOf(map, seed);
    const { danger, spoilt } = look(w, deal);
    const ts = spoilt ? KEEPERS.map(({ name }) => ({ keeper: name, outcomes: [] })) : trials(deal, seed, seedSet);
    const says = spoilt ?? verdict(ts);
    if (says === 'fair') fair.push(seed);
    all.push(ts);
    return [
      String(seed), says,
      ...ts.map(({ outcomes }) => outcomes.map((o) => (o.won ? String(o.lost) : 'x')).join(' ') || '-'),
      danger.map((d) => d.toFixed(1)).join(' '), deal.lanes.map((l) => (l.opens ?? 0) + 1).join(' '), told(deal),
    ];
  });
  const kept = KEEPERS.map(({ name }, k) => {
    const outcomes = all.flatMap((ts) => ts[k]!.outcomes);
    return `${name} kept ${(share(outcomes, (o) => o.won) * 100).toFixed(0)}% and lost ${mean(outcomes.map((o) => o.lost)).toFixed(1)}, nobody ${pct(share(outcomes, isClean))}`;
  });
  console.log([
    `${map.name}, deals ${seeds[0]} to ${seeds.at(-1)}, seed set ${seedSet}. Ships lost in each try, x where the coast was; share of ships in danger, unlit, each night; the night each lane opens`,
    ...aligned([['deal', '', ...KEEPERS.map((k) => k.name), 'danger', 'lanes', 'tide'], ...rows]),
    `  ${kept.join('; ')}`, `  fair: ${fair.length} of ${seeds.length}: ${fair.join(', ')}`,
    `${((performance.now() - t) / 1000).toFixed(0)} s`,
  ].join('\n'));
}

/** Ships lost, or null for a coast that was, when what a keeper had standing each night of one year stands through another. No hand touches a lamp. */
function replay(map: MapDef, seed: number, stood: readonly (readonly Building[])[]): number | null {
  const s = newSession(map, seed);
  for (const buildings of stood) {
    s.buildings = structuredClone(buildings) as Building[];
    s.oil = 1000;
    lightLamps(s);
    while (s.phase === 'dusk' || s.phase === 'night') step(s, DT);
    if (s.phase !== 'dawn') break;
    beginDay(s);
  }
  return s.phase === 'won' ? s.reports.reduce((n, x) => n + x.lost, 0) : null;
}

/**
 * How much of a winning answer carries over: every coast a sighted builder kept clean, stood night for night through
 * each of the other deals, and through other years of the campaign's own nights for comparison.
 */
export function compareDeals(coast: string, count: number, seedSet: number): void {
  const t = performance.now();
  const map = CAMPAIGN.find((m) => m.id === coast)!;
  const across = (years: readonly MapDef[]): string => {
    const seen = years.map((m, i): MapDef => ({ ...m, opensAtNight: false, rules: { ...m.rules, uncharted: 'none' }, dealt: m.dealt ?? { from: m.id, seed: 5000 + i } }));
    const answers = seen.flatMap((home) => {
      const { seed } = home.dealt!;
      for (let i = 0; i < 2 * TRIES; i++) {
        const o = play(home, 'builder', seed, { luck: hash(`${seedSet} ${i} ${seed}`), ...vary(map, i) });
        if (isClean(o)) return [{ home, stood: o.days.map((d) => d.stood) }];
      }
      return [];
    });
    const tries = answers.flatMap(({ home, stood }) => seen.filter((m) => m !== home).map((m) => replay(m, m.dealt!.seed, stood)));
    return `${answers.length} of ${years.length} kept clean; elsewhere clean ${pct(share(tries, (x) => x === 0))}, kept ${pct(share(tries, (x) => x !== null))}, of ${tries.length}`;
  };
  const all = DEALS[coast]!;
  const deals = all.filter((_, i) => i === 0 || Math.floor((i * count) / all.length) > Math.floor(((i - 1) * count) / all.length)).map((seed) => challengeOf(map, seed));
  console.log(`${map.name}\n  deals:    ${across(deals)}\n  campaign: ${across(deals.map(() => map))}\n${((performance.now() - t) / 1000).toFixed(0)} s`);
}
