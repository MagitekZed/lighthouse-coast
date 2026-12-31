import { describe, expect, it } from 'vitest';
import { challengeId, challengeOf, coastOf, isSound } from './deal';
import { CAMPAIGN, LONG_WATCH, mapById } from './maps';
import { DEALS, drawDeal } from './maps/deals';
import { liesAt } from './flat';
import { chartOf, newRun } from './run';
import { DEAL, DT, GALE_CURRENT, SHIP } from './tuning';
import type { MapDef, NightDef, ShipKind } from './types';
import { rulesOf } from './rules';
import { badgesOf, beginDay, dawnSnapshot, hold, lightLamps, newSession, place, release, resumeSession, retryNight, saveSession, step, type Session } from './session';
import { at, coast, json, until } from './testkit';
import { buildWorld } from './world';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const kinds = (n: NightDef): Partial<Record<ShipKind, number>> => {
  const out: Partial<Record<ShipKind, number>> = {};
  for (const c of n.ships) out[c.kind] = (out[c.kind] ?? 0) + c.count;
  return out;
};
const firstUse = (m: MapDef, lane: number): number => m.nights.findIndex((n) => n.ships.some((c) => c.lane === lane));
const force = (n: NightDef): number => n.currentSpeed * (n.weather === 'gale' ? GALE_CURRENT : 1);
/** A coast that is kept whatever happens on it, with its tide set south again: out to open water, unless a rock lies that way. */
const easy = (over: Partial<MapDef> = {}): MapDef => {
  const map = coast({ lives: 99, ...over });
  return { ...challengeOf(map, 3), nights: map.nights };
};

describe.each(CAMPAIGN.map((m) => [m.id, m] as const))('dealing %s', (_, map) => {
  const deals = SEEDS.map((seed) => challengeOf(map, seed));

  it('follows from the seed alone, and leaves the campaign as it is', () => {
    const before = JSON.stringify(map);
    SEEDS.forEach((seed, i) => expect(challengeOf(map, seed)).toEqual(deals[i]));
    expect(JSON.stringify(map)).toBe(before);
    expect(new Set(deals.map((d) => JSON.stringify(d.nights))).size).toBe(SEEDS.length);
  });

  it('keeps the land, the harbour, the tools and the oil it opens with', () => {
    for (const d of deals) {
      const { id, nights, lanes, hints, opensAtNight, rules, dealt, stipend, ...same } = d;
      expect(map).toMatchObject(same);
      expect(id).toBe(challengeId(map.id));
      expect(stipend).toBe(map.stipend + (DEAL.coasts[map.id]!.stipend ?? 0));
      expect(stipend).toBeGreaterThan(3);
      expect(mapById(id)).toBeUndefined();
      expect([hints, opensAtNight, rules]).toEqual([[], false, { ...map.rules, uncharted: 'all' }]);
      expect(SEEDS).toContain(dealt!.seed);
      expect(nights).toHaveLength(map.nights.length);
      expect(lanes.map(({ name, points }) => ({ name, points }))).toEqual(map.lanes.map(({ name, points }) => ({ name, points })));
    }
  });

  it('sends the same ships each night, down every lane that is open and no other', () => {
    for (const d of deals) {
      expect(d.nights.map(kinds)).toEqual(map.nights.map(kinds));
      const opens = d.lanes.map((l) => l.opens!);
      expect([...opens].sort()).toEqual(map.lanes.map((_l, i) => firstUse(map, i)).sort());
      d.nights.forEach((n, i) => {
        const used = [...new Set(n.ships.map((c) => c.lane))].sort();
        expect(used).toEqual(opens.flatMap((o, lane) => (o <= i ? [lane] : [])));
        expect(new Set(n.ships.map((c) => `${c.lane} ${c.kind}`)).size).toBe(n.ships.length);
      });
    }
    if (map.lanes.length > 1) expect(new Set(deals.map((d) => d.lanes.map((l) => l.opens).join())).size).toBeGreaterThan(1);
  });

  it('begins in clear air, and brings no more rough nights than the coast can take', () => {
    const most = Math.ceil(map.nights.length * DEAL.rough);
    const own = map.nights.find((n) => n.weather !== 'clear')?.weather;
    for (const d of deals) {
      const rough = d.nights.filter((n) => n.weather !== 'clear');
      expect(d.nights[0]!.weather).toBe('clear');
      expect(rough.length).toBeLessThanOrEqual(most);
      if (own) expect(rough.some((n) => n.weather === own)).toBe(true);
      // Fog waits until there has been time to build against it, but where the coast is known for it.
      const first = own === 'fog' ? map.nights.findIndex((n) => n.weather === 'fog') : DEAL.fogFrom;
      expect(d.nights.slice(0, Math.min(first, DEAL.fogFrom)).every((n) => n.weather !== 'fog')).toBe(true);
      if (!map.unlocks.includes('long') && !map.unlocks.includes('buoy')) expect(rough.every((n) => n.weather === 'gale')).toBe(true);
    }
  });

  it('opens on a tide like the campaign\'s, and then runs it harder by as much as the coast can take', () => {
    const { tide = 1 } = DEAL.coasts[map.id]!;
    for (const d of deals) d.nights.forEach((n, i) => {
      const share = force(n) / force(map.nights[i]!) / (i > 0 ? tide : 1);
      expect(share).toBeGreaterThan(0.7);
      expect(share).toBeLessThan(1.4);
      // No water runs as fast as a ship sails.
      expect(force(n)).toBeLessThan(SHIP.sloop.speed);
    });
  });

  it('turns the tide in some years and not in others', () => {
    const turns = deals.filter((d) => new Set(d.nights.map((n) => n.currentDir)).size > 1).length;
    expect(turns).toBeGreaterThan(5);
    expect(turns).toBeLessThan(SEEDS.length);
  });

  it('leaves something to be done on every night, and all of it on the chart', () => {
    const w = buildWorld(map);
    for (const d of deals) for (const n of d.nights) expect(isSound(w, n, rulesOf(d))).toBe(true);
  });

  it('has deals to draw from, and never the same one twice running', () => {
    const all = DEALS[map.id]!;
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(24);
    for (const last of all) for (let x = 0; x < 1; x += 0.05) {
      const next = drawDeal(map.id, last, () => x);
      expect(next).not.toBe(last);
      expect(all).toContain(next);
    }
    expect(new Set(Array.from({ length: 100 }, (_x, i) => drawDeal(map.id, undefined, () => i / 100)))).toEqual(new Set(all));
  });
});

it('keeps flat water on The Oxbow, and the old lamps with the nights that it goes by', () => {
  const map = mapById('oxbow')!;
  const campaign = newSession(map);
  for (const seed of SEEDS) {
    const s = newSession(challengeOf(map, seed));
    expect([s.rules.flat, s.rules.uncharted]).toEqual(['company', 'all']);
    expect(s.buildings).toEqual(campaign.buildings);
    expect(s.buildings.map((b) => b.nights)).toEqual([5, 7, 6]);
    expect(liesAt(s.world, s.buildings, s.rules.flat)).toEqual(liesAt(campaign.world, campaign.buildings, 'company'));
  }
});

it('knows which coast any chart is of', () => {
  expect(coastOf(LONG_WATCH)).toBe(LONG_WATCH.id);
  expect(coastOf(challengeOf(CAMPAIGN[2]!, 5))).toBe(CAMPAIGN[2]!.id);
  const { ways } = newRun(4);
  expect(coastOf(chartOf({ ways, path: [0], leg: 0, accounts: [], answers: [] }))).toBe(ways[0]![0]!.coast);
});

describe('a challenge played', () => {
  const night = (s: Session): void => { lightLamps(s); until(s, 'dawn', 'won', 'lost'); };
  /** On to the last dawn. */
  const keep = (s: Session): Session => {
    for (;;) {
      night(s);
      if (s.phase !== 'dawn') return s;
      beginDay(s);
    }
  };

  it('draws its arrivals and shoals from the seed it was dealt by', () => {
    const map = CAMPAIGN.find((m) => m.shoals)!;
    const [a, b, c] = [5, 5, 6].map((seed) => {
      const s = newSession(challengeOf({ ...map, lives: 99 }, seed));
      expect(s.seed).toBe(seed);
      expect(s.forecast).toMatchObject({ lanes: [], uncharted: [...new Set(s.def.ships.map((c) => c.lane))], ships: 0 });
      night(s);
      const { arrivals } = s.night!;
      beginDay(s);
      expect(s.shoals.length).toBeGreaterThan(0);
      return JSON.stringify([arrivals, s.shoals]);
    });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('earns both badges when nobody is lost and no night is begun twice, and none of the marks of the campaign', () => {
    const s = newSession(easy());
    expect(badgesOf(s)).toBeNull();
    keep(s);
    expect(s.phase).toBe('won');
    expect(s.marks).toBeNull();
    expect(badgesOf(s)).toEqual({ kept: true, clean: true });
    const t = keep(newSession(coast({ lives: 99 }), 3));
    expect(t.marks).toMatchObject({ kept: true });
    expect(badgesOf(t)).toBeNull();
  });

  it('is not kept clean once a ship is lost', () => {
    const s = keep(newSession(easy({ reefs: [{ x: 600, y: 610, r: 90 }] })));
    expect(s.reports.some((r) => r.lost > 0)).toBe(true);
    expect(badgesOf(s)).toEqual({ kept: true, clean: false });
  });

  it('counts a night begun again, however that comes about, and carries it to the end', () => {
    const again = (s: Session): Session => resumeSession(s.map, json(saveSession(s)));
    const s = newSession(easy());
    // Before the lamps are lit, a day begun again costs nothing.
    place(s, 'lamp', at(20, 5));
    expect(retryNight(s).twice).toBe(false);
    expect(retryNight(again(s)).twice).toBe(false);
    lightLamps(s);
    expect([s.phase, s.twice]).toEqual(['dusk', false]);
    // From dusk on it does: at dusk, at sea, at dawn, and after the page was closed.
    const moments = [again(s)];
    until(s, 'night');
    for (let i = 0; i < 600; i++) step(s, DT);
    moments.push(again(s));
    until(s, 'dawn');
    moments.push(again(s), newSession(s.map, s.seed, json(dawnSnapshot(s))));
    for (const m of moments) {
      expect(m.twice).toBe(false);
      const t = retryNight(m);
      expect([t.phase, t.nightIndex, t.twice, t.dayStart.twice]).toEqual(['day', 0, true, true]);
      expect(again(t).twice).toBe(true);
      // Beginning the day again once more does not wash it off.
      expect(retryNight(t).twice).toBe(true);
    }
    const t = keep(again(retryNight(moments[1]!)));
    expect(badgesOf(t)).toEqual({ kept: true, clean: false });
    // The night that was played once is still played once.
    beginDay(s);
    expect([s.twice, s.dayStart.twice]).toEqual([false, false]);
    expect(badgesOf(keep(s))).toEqual({ kept: true, clean: true });
  });

  it('goes on step for step from the middle of any night', () => {
    /** Four seconds on some ship, then three off. */
    const steer = (s: Session): void => {
      const n = s.night!;
      const ship = n.ships.find((x) => x.state === 'aground') ?? n.ships.find((x) => x.state === 'sailing');
      if (n.t % 7 < 4 && ship) hold(s, { x: ship.x, y: ship.y });
      else release(s);
    };
    const watch = (s: Session, save: (i: number) => void): void => {
      for (let i = 0; s.phase === 'dusk' || s.phase === 'night'; i++) {
        save(i);
        if (s.phase === 'night') steer(s);
        step(s, DT);
      }
    };
    for (const map of CAMPAIGN) {
      const s = newSession(challengeOf({ ...map, startOil: 200, lives: 99 }, 7));
      for (let k = 0, lamps = 0; k < 1000 && lamps < 3; k += 7) if (place(s, 'lamp', at(k % 40, Math.floor(k / 40)), k)) lamps++;
      night(s);
      beginDay(s);
      lightLamps(s);
      const saved: string[] = [];
      watch(s, (i) => { if (i % 900 === 450) saved.push(JSON.stringify(saveSession(s))); });
      expect(saved.length).toBeGreaterThan(2);
      const end = JSON.stringify(saveSession(s));
      for (const x of saved) {
        const from = JSON.parse(x);
        const t = resumeSession(challengeOf({ ...map, startOil: 200, lives: 99 }, from.seed), from);
        expect(JSON.stringify(saveSession(t))).toBe(x);
        watch(t, () => {});
        expect(JSON.stringify(saveSession(t))).toBe(end);
      }
    }
  }, 60_000);
});
