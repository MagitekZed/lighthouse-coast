import { forecastNight, type Forecast } from '../game/forecast';
import { lastLight } from '../game/hours';
import { GIFTS } from '../game/gifts';
import { makeNight, stepNight } from '../game/night';
import { RULES, type Rules } from '../game/rules';
import { at, building, coast } from '../game/testkit';
import { DT, LAST, TWIST } from '../game/tuning';
import type { Building, LastId, NightDef } from '../game/types';
import { buildWorld } from '../game/world';
import { failText, isRisky, lampName, linerText, newsReader, partCost, partName, partText, rimText, roundOf, sharesOf, whenText, wouldFailText } from './tonight';

const map = coast();
const world = buildWorld(map);
const night: NightDef = { ships: [{ lane: 0, kind: 'sloop', count: 10 }], currentDir: Math.PI / 2, currentSpeed: 12, weather: 'clear' };
const ending = (last: LastId): NightDef => ({ ...night, last });
const lamps = [building('lamp', at(8, 6), 1), building('lamp', at(20, 7), 2), building('lamp', at(30, 6), 3)];
const oil: Rules = { ...RULES, badOil: true };
const told = (built: readonly Building[], def: NightDef, rules = RULES): Forecast => forecastNight(world, built, def, rules);
const lines = (built: readonly Building[], def: NightDef, rules = RULES): string[] => {
  const f = told(built, def, rules);
  return [null, ...f.parts.keys()].map((i) => partText(f, i, built, def));
};

describe('a lamp by its place', () => {
  it('is named only by what tells it from the others', () => {
    const [w, m, e] = lamps as [Building, Building, Building];
    expect([lampName(w, [w, e]), lampName(w, lamps), lampName(e, lamps)]).toEqual(['your western lamp', 'your westernmost lamp', 'your easternmost lamp']);
    expect(lampName(w, [w])).toBe('your lamp');
    const level = building('lamp', at(20, 6), 2);
    expect(lampName(level, [w, level, e])).toBe('your middle lamp');
    expect(lampName(level, [w, level, e, building('lamp', at(14, 6), 1)])).toBe('one of your lamps');
    expect(lampName(m, [m, building('lamp', at(20, 12), 1)])).toBe('your northern lamp');
  });
});

describe('the parts of a night', () => {
  it('are the halves of the storm, with the tide of each', () => {
    const def = ending('storm');
    const f = told(lamps, def);
    expect(f.parts.map((_, i) => partName(f, i, lamps, def).join(''))).toEqual(['Before midnight', 'After midnight']);
    const [all, before, after] = lines(lamps, def);
    expect(all).toContain('At midnight the tide turns');
    expect(before).toBe('Before midnight the tide runs south.');
    expect(after).toContain('it runs north, and harder');
  });

  it('count the lamps that burn, and say which has gone out', () => {
    const f = told(lamps, night, oil);
    expect(f.parts.map((_, i) => partName(f, i, lamps, night).join(''))).toEqual(['3 lamps', '2 lamps', '3 lamps']);
    const [all, first, out, again] = lines(lamps, night, oil);
    expect(all).toMatch(/^Your .* lamp goes out for the middle third of the night\.$/);
    expect([first, again]).toEqual(['At first all 3 lamps burn.', expect.stringMatching(/ lamp burns again\.$/)]);
    expect(out).toMatch(/ lamp is out\. 2 lamps still burn\.$/);
  });

  it('never say that an only lamp goes out', () => {
    for (const [def, rules] of [[night, oil], [ending('dark'), RULES]] as const) {
      const one = [lamps[0]!];
      expect(lines(one, def, rules).join(' ')).not.toMatch(/out/);
      expect(failText(one[0]!, told(one, def, rules), def)).toBe('Tonight it burns low for the middle third of the night, because it is your only one.');
      const f = told(one, def, rules);
      expect(partName(f, 1, one, def)).toEqual(['Low', '']);
    }
  });

  it('grow darker one by one in the Long Dark, and every lamp says when its turn comes', () => {
    const def = ending('dark');
    const f = told(lamps, def);
    expect(f.parts.map((_, i) => partName(f, i, lamps, def).join(''))).toEqual(['3 lamps', '2 lamps', '1 lamp']);
    expect(lines(lamps, def).at(-1)).toMatch(/has gone out\. One lamp still burns\.$/);
    const said = lamps.map((b) => failText(b, f, def));
    expect(said.filter((t) => t?.includes('burns until dawn'))).toHaveLength(1);
    expect(said.filter((t) => t?.includes('and stays out'))).toHaveLength(2);
  });

  it('share out the ships in trouble so that they add up to the count for the whole night', () => {
    const split = (...parts: number[]) => ({ trouble: parts.reduce((a, n) => a + n, 0), parts: parts.map((trouble) => ({ trouble })) });
    expect(sharesOf(split(2.4, 2.4, 2.4))).toEqual([3, 2, 2]);
    expect(sharesOf(split(0.4, 0.4, 2.2))).toEqual([1, 0, 2]);
    expect(sharesOf(split(0.1, 0.05, 0))).toEqual([1, 0, 0]);
    expect(sharesOf(split(0, 0.005))).toEqual([0, 0]);
    const f = told(lamps, night, oil);
    const like = (...parts: number[]): Forecast => ({ ...f, ships: 9, trouble: split(...parts).trouble, parts: f.parts.map((p, i) => ({ ...p, trouble: parts[i]! })) });
    const costs = (x: Forecast): string[] => x.parts.map((_, i) => partCost(x, i));
    // What is too little to be counted is still no promise.
    expect(costs(like(0.4, 0.4, 2.2))).toEqual(['1 ship in trouble', 'One ship may need your hand', '2 ships in trouble']);
    expect(costs(like(0, 0.3, 0))).toEqual(['No trouble', 'One ship may need your hand', 'No trouble']);
    expect([0, 1, 2].map((i) => isRisky(like(0, 0.4, 2.2), i))).toEqual([false, true, true]);
  });

  it('promise nothing of uncharted water', () => {
    const none = forecastNight(world, lamps, night, oil, undefined, [0]);
    expect(none.parts.length).toBeGreaterThan(0);
    for (const i of none.parts.keys()) expect(partCost(none, i)).toBe('');
    expect(partCost({ ...none, ships: 3, unknown: 2 }, 0)).toBe('No trouble on charted water');
  });

  it('are none at all where nothing changes', () => {
    expect([told(lamps, night).parts.length, told([], night, oil).parts.length]).toEqual([0, 0]);
    expect(failText(lamps[0]!, told(lamps, night), night)).toBeNull();
  });
});

it('places a moment in the night as one would say it', () => {
  expect([0.1, 0.25, 0.34, 0.44, 0.5, 0.6, 0.75, 0.9].map(whenText)).toEqual(['early in the night', 'a quarter of the way through the night', 'a third of the way through the night',
    'before midnight', 'at midnight', 'after midnight', 'three quarters of the way through the night', 'late in the night']);
});

it('says where and when the Great Ship comes, and her odds, never as certain', () => {
  const def: NightDef = { ...ending('ship'), ships: [{ lane: 0, kind: 'liner', count: 1 }] };
  const there = { ...map, lanes: [{ ...map.lanes[0]!, name: 'The Sound' }] };
  const said = (liner: number | null): string | null => linerText({ liner }, { def, map: there });
  const comes = 'The Great Ship, by the Sound around midnight: ';
  expect([said(0), said(0.02), said(0.7), said(0.96), said(1), said(null)]).toEqual([`${comes}she can come in without you`, `${comes}1 in 10 she strikes without you`,
    `${comes}7 in 10 she strikes without you`, `${comes}9 in 10 she strikes without you`, `${comes}strikes unless you help her`, `${comes}that water is uncharted`]);
  expect(linerText({ liner: null }, { def: night, map })).toBeNull();
});

it('tells by night what has just changed, for a while and no longer', () => {
  const heard = (def: NightDef, rules: Rules): string[] => {
    const n = makeNight(lamps, def, { seed: 1, oil: 20, rules });
    const out: string[] = [];
    const read = newsReader();
    let shown = 0;
    while (n.t < lastLight(def)) {
      stepNight(world, n, lamps, DT);
      const now = read(n, lamps, 1);
      if (now) shown += DT;
      if (now && now !== out.at(-1)) out.push(now);
    }
    expect(shown).toBeLessThanOrEqual(8 * out.length);
    return out;
  };
  expect(heard(ending('storm'), RULES)).toEqual(['The tide has turned']);
  expect(heard(night, oil)).toEqual([expect.stringMatching(/^Your .* lamp is out$/), expect.stringMatching(/^Your .* lamp is lit$/)]);
  expect(heard(night, { ...RULES, ...GIFTS.great.rules })).toEqual([]);
});

it('tells when the Great Ship comes in sight and what becomes of her, but not again of a night taken up later', () => {
  const def: NightDef = { ...ending('ship'), ships: [{ lane: 0, kind: 'sloop', count: 6 }, { lane: 0, kind: 'liner', count: 1 }] };
  // On slack water nothing can happen to her.
  const n = makeNight(lamps, def, { seed: 3, oil: 0, rules: { ...RULES, current: 0 } });
  const read = newsReader();
  const heard: string[] = [];
  while (n.t < 400 && heard.length < 2) {
    stepNight(world, n, lamps, DT);
    const now = read(n, lamps, 1);
    if (now && now !== heard.at(-1)) heard.push(now);
  }
  expect(heard).toEqual(['The Great Ship is in sight', 'The Great Ship is home']);
  expect(newsReader()(n, lamps, 1)).toBeNull();
  n.liner = 'lost';
  expect(LAST.ship.lanterns).toBe(3);
  expect(read(n, lamps, 1)).toBe('The Great Ship is lost, and three lanterns with her');
});

it('says of a lamp in hand when it would go out, in words short enough for a phone', () => {
  const def = ending('dark');
  const f = told(lamps, def);
  const said = lamps.map((b) => wouldFailText(b, f, def)).filter(Boolean) as string[];
  expect(said).toHaveLength(2);
  expect(said).toContain('Would go out after a quarter of the night');
  for (const t of said) expect(t.length).toBeLessThan(50);
});

it('takes a night with something to wait for once round the dial by the hours it is reckoned in, and any other by its ships', () => {
  const at = (def: NightDef, rules = RULES): ReturnType<typeof roundOf> => {
    const n = makeNight(lamps, def, { seed: 2, oil: 0, rules });
    stepNight(world, n, lamps, DT);
    return roundOf(n, def);
  };
  const storm = at(ending('storm'));
  expect(storm.marks.map(storm.share)).toEqual([LAST.storm.at]);
  expect(storm.share(lastLight(night))).toBe(1);
  const bad = at(night, oil);
  expect(bad.marks.map((t) => bad.share(t).toFixed(3))).toEqual([TWIST.badOil.from, TWIST.badOil.to].map((x) => x.toFixed(3)));
  const def: NightDef = { ...ending('ship'), ships: [...night.ships, { lane: 0, kind: 'liner', count: 1 }] };
  const hers = at(def);
  expect([hers.marks.length, hers.sighted, hers.share(lastLight(def))]).toEqual([1, false, 1]);
  const plain = at(night);
  expect([plain.marks, plain.sighted, plain.share(1000)]).toEqual([[], undefined, 0.97]);
});

it('says what the marks on the dial stand for', () => {
  const hours = (def: NightDef, rules = RULES, built = lamps): Parameters<typeof rimText>[0] => told(built, def, rules).parts.map((p) => p.hour);
  expect([0, 1].map((k) => rimText(hours(ending('storm')), k))).toEqual([' The mark on the rim is midnight, when the tide turns.', ' The tide has turned.']);
  expect([0, 1, 2].map((k) => rimText(hours(ending('dark')), k))).toEqual([' 2 lamps will go out tonight, at the marks on the rim.', ' One lamp is out. 1 more will go out tonight, at the mark on the rim.', ' 2 lamps are out.']);
  expect(rimText(hours(night, oil), 1)).toBe(' A lamp is out until the second mark on the rim.');
  expect(rimText(hours(night, oil), 0)).toMatch(/a lamp goes out, and at the second it burns again\.$/);
  expect(rimText(hours(night, oil, [lamps[0]!]), 0)).toMatch(/a lamp burns low, and at the second it burns well again\.$/);
  expect(rimText([], 0)).toBe('');
  expect([rimText([], 0, false), rimText([], 0, true)]).toEqual([' The mark on the rim is when the Great Ship comes in sight.', ' The Great Ship has come in sight.']);
});
