import type { Forecast } from '../game/forecast';
import { GIFTS, type GiftId } from '../game/gifts';
import { RULES, type Rules } from '../game/rules';
import { beginDay, hold, lightLamps, newSession, place, setDark, type NightReport } from '../game/session';
import { at, building, coast, until } from '../game/testkit';
import { FIX_TIME, RUN, SHIP, TWIST } from '../game/tuning';
import type { NightDef } from '../game/types';
import { lastOf, newRun, sentBy, tradeOf, type Account } from '../game/run';
import { challengeOf } from '../game/deal';
import { CAMPAIGN } from '../game/maps';
import { CALDER } from '../game/maps/calder';
import { settle, type Pledge } from '../game/stops';
import { seaOf } from '../game/hours';
import { LASTS, TWISTS } from '../game/twists';
import { TRADE_IDS, withTrade } from '../game/crew';
import {
  BADGES, badgeLines, cleanAtStake, goneText, isWarning, spoiledText, verdictText,
  behindText, bonusText, extraText, waterText, isSafe, buoyText, burnText, DERELICT, compass, convoy, crewsText, crewText, dawnText, fedLamps, feedText, fieldText, flatBrief, flatText, lampText, nightsText, oathText, pledgeText, tradeText, endText, farewellText, forecastText, handText, mirrorText, nightWords, pairText, priceText, quoteText, rehearsalText, sparesText, takingsOf, tideText,
  tomorrowText, weatherText,
} from './words';

const forecast = (trouble: number, ships = 8, unknown = 0): Forecast => ({ lanes: [], trouble, ships, uncharted: unknown > 0 ? [1] : [], unknown, parts: [], liner: null });
const report = (r: Partial<NightReport>): NightReport => ({
  night: 0, home: 5, scraped: 0, lost: 0, earned: 25, harvest: 0, stipend: 10, sent: 0, quay: 0, held: 0, wrecks: [], ...r,
});
const night: NightDef = {
  ships: [{ lane: 0, kind: 'packet', count: 1 }, { lane: 0, kind: 'sloop', count: 2 }, { lane: 1, kind: 'sloop', count: 3 }],
  currentDir: Math.PI / 2, currentSpeed: 12, weather: 'clear',
};

describe('words', () => {
  it('names bearings in y-down radians, whatever the turn', () => {
    expect([0, Math.PI / 2, -Math.PI / 2, Math.PI * 5].map(compass)).toEqual(['east', 'south', 'north', 'west']);
  });

  it('never rounds a real risk down to safety', () => {
    expect(forecastText(forecast(0))).toBe('The coast can hold tonight');
    expect(forecastText(forecast(0.1))).toBe('One ship may need your hand');
    expect(forecastText(forecast(3.2))).toBe('3 of 8 ships in trouble without you');
  });

  it('weighs a ghost in the same words as the panel', () => {
    expect(rehearsalText(forecast(0), forecast(3))).toBe('Leaves no ship in trouble');
    expect(rehearsalText(forecast(0.2), forecast(0))).toBe('One ship may need your hand');
    expect(rehearsalText(forecast(2), forecast(3))).toBe('Leaves 2 in trouble');
    expect(rehearsalText(forecast(3), forecast(2))).toBe('Puts 3 in trouble, up from 2');
  });

  it('answers only for charted water, and says how many ships sail the rest', () => {
    const some = (trouble: number, unknown = 4): Forecast => forecast(trouble, 6, unknown);
    expect(forecastText(some(0))).toBe('No trouble on charted water. 4 more sail uncharted water.');
    expect(forecastText(some(0.1, 1))).toBe('One ship may need your hand. 1 more sails uncharted water.');
    expect(forecastText(some(2))).toBe('2 of 6 ships in trouble without you. 4 more sail uncharted water.');
    expect([some(0), some(2), forecast(2), forecast(0)].map(isSafe)).toEqual([false, false, false, true]);
    // Only trouble that the chart can name is printed as a warning.
    expect([some(0), some(2), forecast(2), forecast(0), forecast(0, 0, 4)].map(isWarning)).toEqual([false, true, true, false, false]);
    expect(rehearsalText(some(0), some(3))).toBe('Leaves no ship in trouble on charted water');
    expect(rehearsalText(some(0.2), some(0))).toBe('One ship may need your hand on charted water');
    expect(rehearsalText(some(3), some(2))).toBe('Puts 3 in trouble on charted water, up from 2');
  });

  it('says when the casks cannot feed every lamp', () => {
    expect(burnText(6, 6, 3)).toBe('The lamps will burn 6 oil');
    expect(burnText(6, 5, 3)).toContain('some will stay dark');
  });

  it('gathers a kind across lanes and counts the gale in the tide', () => {
    expect(convoy(night)).toEqual([{ kind: 'sloop', count: 5 }, { kind: 'packet', count: 1 }]);
    expect(tideText(night)).toBe('Tide runs south, steady');
    expect(tideText({ ...night, weather: 'gale' })).toBe('Tide runs south, strong');
  });

  it('gives the price with a refusal only when the price is the reason', () => {
    const q = { cost: 32, path: [], jetty: false, newTrack: 12 };
    expect(quoteText({ ...q, refusal: null })).toBe('32 oil with track');
    expect(quoteText({ ...q, refusal: 'oil' })).toBe('Not enough oil, this costs 32');
    expect(quoteText({ ...q, refusal: 'ridge' })).toBe('Too steep to build on');
    expect(quoteText({ ...q, refusal: 'deep' })).toBe('Buoys need shallow water');
  });

  it('tells the worst news of the night first', () => {
    expect(dawnText(report({ lost: 1, scraped: 2 }), false, 4)).toContain('One ship foundered and put out a lantern. 4 lanterns still burn.');
    expect(dawnText(report({ lost: 4 }), false, 1)).toContain('Only one lantern still burns.');
    expect(dawnText(report({ scraped: 1, held: 9 }), false, 5)).toContain('pulled off the rocks');
    expect(dawnText(report({ held: 9 }), true, 5)).toBe('Every ship came in clean, with 9 seconds of your hand. A lantern is lit again.');
  });
});

describe('words of a challenge', () => {
  const map = CAMPAIGN[1]!;
  const dealt = challengeOf(map, 1);
  const none = { challenges: {} };
  type Dared = Parameters<typeof badgeLines>[0];
  const at = (phase: Dared['phase'], lost: number[], more: Partial<Dared> = {}): Dared =>
    ({ map: dealt, phase, night: null, nightIndex: Math.max(0, lost.length - 1), reports: lost.map((n) => report({ lost: n })), twice: false, ...more });
  const lines = (s: Dared, had?: { kept: boolean; clean: boolean }): string[] => badgeLines(s, had).map((b) => `${b.owned ? '+' : '-'} ${b.so}: ${b.means}`);

  it('stands beside the night, and only there', () => {
    expect(nightWords(newSession(dealt)).join('')).toBe(`Challenge, night 1 of ${map.nights.length}`);
    expect(nightWords(newSession(map)).join('')).toBe(`Night 1 of ${map.nights.length}`);
  });

  it('gives each badge as earned, or says why it was not', () => {
    const [plain, clean] = BADGES.map((b) => b.means);
    expect(lines(at('won', [0, 0]))).toEqual([`+ Earned: ${plain}`, `+ Earned: ${clean}`]);
    expect(lines(at('won', [1, 0]))[1]).toBe('- Not this time: One ship was lost.');
    expect(lines(at('won', [1, 2]))[1]).toBe('- Not this time: 3 ships were lost.');
    expect(lines(at('won', [0, 0], { twice: true }))[1]).toBe('- Not this time: A night was played twice.');
    expect(lines(at('won', [1, 0], { twice: true }))[1]).toBe('- Not this time: One ship was lost, and a night was played twice.');
    // One that was earned before is still theirs.
    expect(lines(at('won', [1, 0]), { kept: true, clean: true })).toEqual([`+ Earned: ${plain}`, '+ Earned before: One ship was lost.']);
  });

  it('tells whoever has lost the coast what trying again can still bring', () => {
    expect(lines(at('lost', [0, 5]))).toEqual(['- Not yet: You can still keep the coast from here.', '- Not this time: 5 ships were lost. Only a new deal can earn it.']);
    expect(lines(at('lost', [5]), { kept: true, clean: false })[0]).toContain('+ Earned before');
  });

  it('warns that a night played twice costs the better badge only while that can still be had', () => {
    expect(cleanAtStake(at('night', [0]), none)).toBe(true);
    expect(cleanAtStake(at('night', [1]), none)).toBe(false);
    expect(cleanAtStake(at('night', [0], { twice: true }), none)).toBe(false);
    expect(cleanAtStake(at('night', [0], { night: { lost: 1 } as Dared['night'] }), none)).toBe(false);
    expect(cleanAtStake(at('night', [0]), { challenges: { [map.id]: { kept: true, clean: true } } })).toBe(false);
    expect(cleanAtStake({ ...at('night', [0]), map }, none)).toBe(false);
  });

  it('says on the way back to the morning that a ship lost tonight has cost it already', () => {
    const lost = at('night', [0], { night: { lost: 1 } as Dared['night'] });
    for (const s of [lost, at('day', [0], { twice: true }), at('lost', [5])]) expect(goneText(s, none)).toContain('True Eye is out of reach');
    for (const s of [at('night', [0]), { ...lost, map }]) expect(goneText(s, none)).toBe('');
    expect(goneText(lost, { challenges: { [map.id]: { kept: true, clean: true } } })).toBe('');
  });

  it('tells how many ships take each channel, where there is more than one, and never on another coast', () => {
    const said = (m: typeof map, ...ships: NightDef['ships']): string => verdictText({ map: m, def: { ...night, ships }, forecast: forecast(0, 0, 6), rules: RULES });
    expect(said(dealt, ...night.ships)).toBe('All uncharted: 3 ships in the Orrin Gate and 3 in Orrin Sound.');
    expect([said(dealt, night.ships[2]!), said(map, ...night.ships)]).toEqual(Array(2).fill('The chart says nothing of tonight'));
  });

  it('says at the dawn that costs it, and never again, that the better badge is gone', () => {
    expect(spoiledText(at('dawn', [0, 2], { night: { lost: 2 } as Dared['night'] }), none)).toContain('True Eye is out of reach');
    for (const s of [at('dawn', [0, 0]), at('dawn', [2, 0]), at('dawn', [2, 1]), at('dawn', [0, 2], { twice: true }), { ...at('dawn', [0, 2]), map }]) expect(spoiledText(s, none)).toBeNull();
  });
});

describe('words that gifts change', () => {
  const having = (...ids: GiftId[]): Rules => ids.reduce<Rules>((r, id) => ({ ...r, ...GIFTS[id].rules }), RULES);

  it('never calls a blind chart safe', () => {
    const blind = forecast(0, 0, 6);
    expect(isSafe(blind)).toBe(false);
    expect(forecastText(blind)).toBe('The chart says nothing of tonight');
    expect(rehearsalText(blind, blind)).toBe('');
  });

  it('says what a refloated ship really paid', () => {
    const r = report({ scraped: 2 });
    expect(dawnText(r, false, 5)).toBe('Nobody was lost. 2 ships were pulled off the rocks and paid half.');
    expect(dawnText(r, false, 5, having('luck'))).toContain('paid double.');
  });

  it('describes mirrors and bells as they now behave', () => {
    expect(mirrorText(RULES, true)).toBe('Throws light onward whenever a lamp strikes it.');
    expect(mirrorText(RULES, false)).toBe('No lamp reaches this spot, so the mirror stays dark.');
    expect(mirrorText(having('hall', 'afterglow'), true)).toBe('Throws light onward whenever a lamp or another mirror strikes it, and glows for 4 seconds after.');
    expect(mirrorText(having('hall'), false)).toContain('No light reaches');
    expect(buoyText(RULES, false)).toBe('Moored in shallow water. Ships within earshot keep their course, even in fog.');
    expect(buoyText(having('bells'), true)).toContain('twice as far for 5 seconds');
    expect(buoyText(having('bells'), false)).toContain('No light reaches this spot');
    expect(weatherText('fog', RULES)).toContain('fall short');
    expect(weatherText('fog', having('great'))).not.toContain('fall short');
    // Sea smoke lies over any weather, and the great light does not cross it.
    const smoke = { greatLight: false, turningReach: 0.7 };
    for (const w of ['clear', 'fog', 'gale'] as const) for (const greatLight of [false, true]) expect(weatherText(w, { ...smoke, greatLight })).toContain('sea smoke');
  });

  it('knows a pair when it sees one', () => {
    const rules = having('pair');
    const a = building('lamp', at(10, 5), 1);
    const b = building('lamp', at(20, 5), 1 + Math.PI);
    expect(pairText(a, [a, b], RULES)).toBeNull();
    expect(pairText(a, [a], rules)).toContain('No match yet');
    expect(pairText(a, [a, b], rules)).toBe('Matched with another lighthouse. Both reach a third further.');
    // On a night when lamps go out it lasts no longer than its match.
    expect(pairText(a, [a, b], rules, true)).toBe('Matched with another lighthouse. Both reach a third further while both burn.');
    expect(pairText(a, [a], rules, true)).toMatch(/both reach a third further while both burn\.$/);
    expect(pairText(a, [a, { ...b, counter: true }], having('pair', 'counter'))).toContain('turning the same way round');
    expect(pairText({ ...a, fuelled: false }, [a, b], rules)).toContain('no oil');
  });

  it('says what stands beside a field, and that it burns nothing', () => {
    const rules = having('fields');
    const a = building('lamp', at(10, 5), 1);
    const b = building('lamp', at(20, 5), 1, 'twin');
    const f = building('field', at(11, 5));
    expect([lampText(a, [a, f], RULES), fieldText(a, [a, f], RULES), feedText([f, a], RULES)]).toEqual(['Turns once every 8 seconds. Burns 2 oil a night.', null, null]);
    expect([lampText(a, [a, f], rules), fieldText(a, [a, f], rules)]).toEqual(['Turns once every 8 seconds. Burns no oil.', 'It stands beside a field, so it burns no oil, not even while you hold it.']);
    expect([lampText(b, [b, f], rules), fieldText(b, [b, f], rules)]).toEqual(['Turns once every 8 seconds. Burns 4 oil a night.', 'Beside a field it would burn no oil.']);
    // Of what is about to be built, which comes last.
    expect([feedText([a, f], rules), feedText([f, a], rules), feedText([f, b], rules), feedText([b, f], rules)])
      .toEqual(['The lighthouse beside it will burn no oil', 'Beside a field, so it burns no oil', null, null]);
    expect(feedText([a, building('lamp', at(12, 6)), f], rules)).toBe('The 2 lighthouses beside it will burn no oil');
    expect(fedLamps([a, b, f], rules)).toEqual([a]);
    // And of a field that stands.
    expect([sparesText(f, [a, b, f], RULES), sparesText(f, [b, f], rules), sparesText(f, [a, b, f], rules), sparesText(f, [a, b, f, building('lamp', at(12, 6))], rules)])
      .toEqual(['', '', 'The lighthouse beside it burns none.', 'The 2 lighthouses beside it burn none.']);
    expect([burnText(4, 9, 2, 1), burnText(0, 9, 1, 1), burnText(0, 9, 2, 2)])
      .toEqual(['The lamps will burn 4 oil, field lights none', 'Beside a field, the lamp burns no oil', 'Beside fields, the lamps burn no oil']);
  });

  it('gives the tide the strength it really has', () => {
    expect([tideText(night), tideText(night, having('siren'))]).toEqual(['Tide runs south, steady', 'Tide runs south, steady']);
    const swift = { ...night, currentSpeed: 14 };
    expect([tideText(swift), tideText(swift, having('siren'))]).toEqual(['Tide runs south, steady', 'Tide runs south, strong']);
    expect(nightsText([swift], having('siren'))).toContain('tide runs south, strong');
    const leg = newRun(1).ways[3]![0]!;
    expect(tradeText(leg, having('siren'))).toEqual([`${tradeOf(leg).ships} ships`, `up to ${2 * tradeOf(leg).oil} oil`]);
  });

  it('counts the seconds of hand, and the ones that come free', () => {
    const s = newSession(coast({ startOil: 12 }), 1);
    expect(handText(s)).toBe('no lamp to hold');
    s.buildings.push(building('lamp', at(20, 6)));
    expect(handText(s)).toBe('20 s of hand');
    s.rules = having('free');
    expect(handText(s)).toBe('20 s of hand, first 3 free');
    s.oil = 2;
    expect(handText(s)).toBe('first 3 s of hand free');
    lightLamps(s);
    until(s, 'night');
    hold(s, { x: 820, y: 500 });
    expect(handText(s)).toBe('0 s of hand, 3 free');

    const t = newSession(coast({ startOil: 12 }), 1);
    t.rules = having('fields');
    t.buildings.push(building('lamp', at(20, 6)), building('field', at(21, 6)));
    expect(handText(t)).toBe('24 s of hand, field lights free');
    lightLamps(t);
    until(t, 'night');
    hold(t, { x: 820, y: 500 });
    expect(handText(t)).toBe('24 s of hand, this lamp free');

    // With both gifts the free seconds are for the lamps that no field feeds.
    const both = newSession(coast({ startOil: 12 }), 1);
    both.rules = having('fields', 'free');
    both.buildings.push(building('lamp', at(20, 6)), building('field', at(21, 6)));
    expect(handText(both)).toBe('24 s of hand, field lights free');
    both.buildings.push(building('lamp', at(30, 6)));
    expect(handText(both)).toBe('20 s of hand, first 3 free, field lights always');
    both.oil = 2;
    expect(handText(both)).toBe('first 3 s of hand free, field lights always');
    lightLamps(both);
    until(both, 'night');
    expect(handText(both)).toBe('first 3 s of hand free, field lights always');
    hold(both, { x: 1200, y: 500 }, both.buildings[2]!.id);
    expect(handText(both)).toBe('0 s of hand, 3 free');
  });
});

describe('words for a run', () => {
  const books = (a: Partial<Account>): Account => ({ home: 9, lost: 0, fields: 0, unspent: 20, carried: 20, ...a } as Account);
  const built = (...kinds: ('lamp' | 'mirror' | 'buoy' | 'field')[]): { kind: 'lamp' | 'mirror' | 'buoy' | 'field' }[] => kinds.map((kind) => ({ kind }));

  it('says which coast and which night', () => {
    expect(nightWords(newRun(1).session)).toEqual(['Coast 1 of 4, ', 'night 1 of 3']);
  });

  it('asks in the tray what the coast will really charge', () => {
    const { rules } = newRun(1).session;
    expect(priceText('buoy', rules)).toBe(String(RUN.cost.buoy));
    expect(priceText('lamp', rules)).toBe('20 + track');
    expect(priceText('buoy', newSession(coast()).rules)).toBe('20');
  });

  it('asks nothing in the tray for what the crew brings', () => {
    const { rules } = newRun(1).session;
    const all = TRADE_IDS.reduce(withTrade, rules);
    expect([priceText('buoy', all), priceText('buoy', all, [building('buoy', at(20, 12))])]).toEqual(['free', String(RUN.cost.buoy)]);
    expect(priceText('mirror', all)).toBe(String(RULES.cost.mirror));
    expect(quoteText({ cost: 0, path: [], jetty: false, newTrack: 0, refusal: null })).toBe('Free');
  });

  it('sums up a coast that may come next', () => {
    const leg = newRun(1).ways[3]![0]!;
    const { ships, oil } = tradeOf(leg);
    expect(tradeText(leg)).toEqual([`${ships} ships`, `up to ${oil} oil`]);
    expect(nightsText(leg.nights).match(/Night \d: \d+ ships(, one of them the Great Ship)?, tide (runs [a-z-]+, [a-z]+|[a-z-]+, then [a-z-]+ and harder), (clear air|fog|gale)\./g)).toHaveLength(3);
  });

  it('says what each water means, and what it adds to every ship\'s pay', () => {
    expect([bonusText('fair'), bonusText('rough'), bonusText('uncharted')]).toEqual(['', `every ship brings ${RUN.waters.rough} more`, `every ship brings ${RUN.waters.uncharted} more`]);
    expect(waterText('rough')).toBe(`Worse weather, ${bonusText('rough')}`);
    // A siren coast pays the whole of it over again.
    expect(bonusText('uncharted', GIFTS.siren.rules as Rules)).toBe(`every ship brings ${RUN.waters.uncharted * GIFTS.siren.rules.payTimes!} more`);
  });

  it('counts the ships of each channel where nothing is charted yet, but not for whoever has given up their charts', () => {
    const { map } = newRun(1).session;
    const lane = (name: string) => ({ name, opens: 0, points: [] });
    const said = (rules: Rules, f = forecast(0, 0, 6)): string => verdictText({ map: { ...map, lanes: [lane('The Gate'), lane('The Sound')], run: { ...map.run!, water: 'uncharted' } }, def: night, forecast: f, rules });
    expect(said({ ...RULES, uncharted: 'unsailed' })).toBe('All uncharted: 3 ships in the Gate and 3 in the Sound.');
    expect(said({ ...RULES, uncharted: 'all' })).toBe('The chart says nothing of tonight');
    expect(said({ ...RULES, uncharted: 'unsailed' }, forecast(0, 3, 3))).toBe('No trouble on charted water. 3 more sail uncharted water.');
  });

  it('says what each trade is good for', () => {
    expect(crewText(['lampwrights'], ['great'])).toBe('');
    expect(crewText(['glaziers', 'bellfounders'], ['great'])).toBe('Glaziers: mirrors need no track. Bellfounders: the first bell buoy on each coast is free.');
  });

  it('keeps the terms of the man on the quay in sight for as long as they stand', () => {
    const at2 = (pledge: Pledge, ...touched: number[]) => {
      const { map } = newRun(1).session;
      const reports: NightReport[] = [];
      for (const scraped of touched) reports.push(report({ scraped, quay: settle(pledge, reports, { scraped, lost: 0 }) }));
      return { map: { ...map, run: { ...map.run!, pledge } }, reports, nightIndex: Math.max(0, touched.length - 1) };
    };
    expect(oathText(at2('back'))).toBe('He pays you 30 oil if no ship touches bottom on this coast\'s first two nights.');
    expect(pledgeText(at2('back', 0))).toBe('One more night without a scrape, and the man on the quay pays you 30 oil.');
    expect(pledgeText(at2('back', 0, 0))).toBe('The man on the quay pays you 30 oil.');
    expect([oathText(at2('back', 1)), pledgeText(at2('back', 1))]).toEqual([null, 'A ship touched bottom, so the man on the quay keeps your 15 oil.']);
    // That is said once.
    expect(pledgeText(at2('back', 1, 1))).toBeNull();
    expect(pledgeText(at2('back', 0, 0, 0))).toBeNull();
    expect(oathText(at2('advance'))).toContain('8 oil for each ship that touched bottom, 24 at most.');
    expect(oathText(at2('advance', 1))).toContain('and 16 more at most.');
    expect(oathText(at2('advance', 3))).toBeNull();
    // After his second dawn he is done, whatever came of it.
    expect([oathText(at2('advance', 1, 0)), oathText(at2('back', 0, 0))]).toEqual([null, null]);
    expect(oathText(newRun(1).session)).toBeNull();
  });

  it('tells the evening before of a new tide, foul weather and a lane that opens', () => {
    const lane = (name: string, opens: number) => ({ name, opens, points: [] });
    const nights = [night, { ...night, weather: 'fog' as const, currentDir: Math.PI }, { ...night, ships: night.ships.slice(0, 2) }];
    const map = { ...newRun(1).session.map, lanes: [lane('The Gate', 0), lane('The Sound', 1)], nights };
    expect(tomorrowText({ map, nightIndex: 0 })).toBe('Tomorrow: 6 ships, tide west, fog. The Sound opens.');
    expect(tomorrowText({ map, nightIndex: 1 })).toBe('Tomorrow: 3 ships, tide south.');
    expect(tomorrowText({ map, nightIndex: 2 })).toBeNull();
    // The campaign has its own notes for this, but a challenge has none.
    expect(tomorrowText({ map: coast(), nightIndex: 0 })).toBeNull();
    const { run: _run, ...here } = map;
    expect(tomorrowText({ map: { ...here, dealt: { from: 'test', seed: 1 } }, nightIndex: 0 })).toBe('Tomorrow: 6 ships, tide west, fog. The Sound opens.');
  });

  it('names a derelict among the ships, wherever they are told of', () => {
    const nights = [night, { ...night, ships: [...night.ships, { lane: 0, kind: 'derelict' as const, count: 1 }] }];
    const map = { ...newRun(1).session.map, lanes: [], nights };
    expect(tomorrowText({ map, nightIndex: 0 })).toBe('Tomorrow: 7 ships, one of them a derelict, tide south.');
    expect(nightsText(nights)).toContain('Night 2: 7 ships, one of them a derelict, tide runs south');
    expect(convoy(nights[1]!).at(-1)).toEqual({ kind: 'derelict', count: 1 });
    expect(DERELICT).toContain('half as long');
    expect(SHIP.derelict).toMatchObject({ pay: 0, keeps: 0.5, speed: SHIP.freighter.speed });
  });

  it('tells how the ship that was let go fared, and never that she paid', () => {
    const told = (r: Partial<NightReport>): string => dawnText(report(r), false, 4);
    expect(told({ lost: 1, derelict: 'lost' })).toMatch(/put out a lantern\. .* She was the ship you let go\.$/);
    expect(told({ lost: 3, derelict: 'lost' })).toMatch(/One of them was the ship you let go\.$/);
    expect(told({ lost: 1, derelict: 'home' })).toMatch(/The ship you let go came in too, with nobody aboard\.$/);
    expect(told({ scraped: 2, derelict: 'scraped' })).toBe('Nobody was lost. One ship was pulled off the rocks and paid half. The ship you let go was pulled off the rocks too, with nobody aboard.');
    expect(told({ scraped: 1, derelict: 'scraped' })).toBe('Every other ship came in clean. The ship you let go was pulled off the rocks, with nobody aboard.');
    expect(told({ held: 0, derelict: 'home' })).toBe('The coast kept itself while you watched. The ship you let go came in too, with nobody aboard.');
    expect(told({ lost: 1, scraped: 1, derelict: 'scraped' })).toMatch(/The ship you let go was pulled off the rocks, with nobody aboard\.$/);
    expect(told({ lost: 1, scraped: 2, derelict: 'scraped' })).toMatch(/The ship you let go was pulled off the rocks too, with nobody aboard\.$/);
    expect(told({ lost: 4, home: 1, derelict: 'home' })).toMatch(/The ship you let go came in, with nobody aboard\.$/);
    expect(told({ lost: 1 })).not.toContain('let go');
  });

  it('tells of the Great Ship before all others, by herself, and of the lanterns she put out', () => {
    const told = (r: Partial<NightReport>, lives = 4, rules = RULES): string => dawnText(report(r), false, lives, rules);
    expect(told({ lost: 1, liner: 'lost' }, 2)).toBe('The Great Ship foundered, and three lanterns went out with her. 2 lanterns still burn. The wreck is marked on the chart.');
    expect(told({ lost: 2, liner: 'lost' }, 1)).toContain('went out with her. One other ship foundered and put out a lantern. Only one lantern still burns.');
    expect(told({ lost: 3, liner: 'lost' })).toContain('2 other ships foundered, and each put out a lantern.');
    expect(told({ lost: 1, liner: 'home' })).toMatch(/^The Great Ship came in without a scrape\. One ship foundered and put out a lantern\./);
    expect(told({ held: 8, liner: 'home' })).toBe('The Great Ship came in without a scrape. Every other ship came in clean too, with 8 seconds of your hand.');
    expect(told({ scraped: 1, liner: 'scraped' })).toBe('The Great Ship ran aground, but she floated free, came in and paid half. Every other ship came in clean.');
    expect(told({ scraped: 2, liner: 'scraped' })).toContain('One ship was pulled off the rocks and paid half.');
    // Both can sail on one night.
    expect(told({ lost: 2, liner: 'lost', derelict: 'lost' })).toMatch(/The other ship was the one you let go\.$/);
    expect(told({ lost: 1, liner: 'home', derelict: 'lost' })).toMatch(/It was the ship you let go that foundered\.$/);
    expect(told({ scraped: 2, liner: 'scraped', derelict: 'scraped' })).toMatch(/Every other ship came in clean\. The ship you let go was pulled off the rocks too, with nobody aboard\.$/);
    // In quarantine there is no pay to have half of.
    expect(told({ scraped: 1 }, 4, { ...RULES, pay: 0, bonus: 0 })).toBe('Nobody was lost. One ship was pulled off the rocks.');
  });

  it('never makes a coast in quarantine look like one that forgot to pay', () => {
    const { session } = newRun(1);
    const s = { map: { ...session.map, run: { ...session.map.run!, twist: 'quarantine' as const } } };
    expect(takingsOf(s, report({ earned: 0, stipend: 0, sent: 4 }))).toEqual([['Ships and harbour, in quarantine', 0], ['Fields elsewhere', 4]]);
    expect(bonusText('uncharted', RULES, 'quarantine')).toBe('');
    // Whoever could have gone another way is told what it is worth to go this one.
    expect(extraText({ water: 'rough', twist: 'smoke', leg: 1 })).toBe(`${bonusText('rough')}, keeping it pays ${TWIST.pays[1]} oil more`);
    expect([extraText({ water: 'fair', twist: 'quarantine', leg: 1 }), extraText({ water: 'fair', twist: 'green', leg: 2 }), extraText({ water: 'fair', leg: 1 })]).toEqual(['', '', '']);
    const leg = { ...newRun(1).ways[1]![0]!, twist: 'quarantine' as const };
    expect(tradeText(leg)[1]).toBe(`${TWISTS.quarantine.kept} oil for keeping it`);
  });

  it('gives both tides of the Great Storm, and names the last night on the day before', () => {
    const last = { ...night, last: 'storm' as const };
    expect(tideText(last)).toBe('Tide south, then north and harder');
    expect(nightsText([last])).toContain(', tide south, then north and harder, clear air.');
    expect(tideText(last, RULES, seaOf(last, RULES, true))).toMatch(/^Tide runs north, [a-z]+$/);
    const { map } = newRun(1).session;
    const eve = (def: NightDef): string | null => tomorrowText({ map: { ...map, lanes: [], nights: [night, def] }, nightIndex: 0 });
    expect(eve(last)).toBe('Tomorrow comes the Great Storm: 6 ships, tide south until midnight and then north.');
    expect(eve({ ...night, last: 'ship', weather: 'fog', ships: [...night.ships, { lane: 0, kind: 'liner', count: 1 }, { lane: 0, kind: 'derelict', count: 1 }] }))
      .toBe('Tomorrow comes the Great Ship: 8 ships, two of them a derelict and the Great Ship, tide south, fog.');
    expect(nightWords({ map: { ...map, nights: [night, last] }, nightIndex: 1 })).toEqual(['Coast 1 of 4, ', 'the Great Storm']);
  });

  it('lists on a run only the fields that gave something', () => {
    const { session } = newRun(1);
    const kinds = (s: typeof session, r: Partial<NightReport>): string[] => takingsOf(s, report(r)).map(([k]) => k);
    expect(kinds(session, {})).toEqual(['Paid by ships', 'Harbour stipend']);
    expect(kinds(session, { sent: 4, harvest: 8 })).toEqual(['Paid by ships', 'Fields here', 'Fields elsewhere', 'Harbour stipend']);
    expect(kinds(newSession(coast()), {})).toEqual(['Paid by ships', 'From the fields', 'Harbour stipend']);
  });

  it('says what stays on a coast, and what becomes of it', () => {
    expect(behindText(books({}), [])).toEqual([]);
    expect(behindText(books({}), built('lamp'))).toEqual(['Your lighthouse stays to keep this coast.']);
    expect(behindText(books({ fields: 1 }), built('lamp', 'field', 'lamp', 'mirror', 'buoy'))).toEqual([
      'Your 2 lighthouses, 1 mirror and 1 bell buoy stay to keep this coast.', `The field goes on sending you ${sentBy(1)} oil every dawn.`,
    ]);
    expect(behindText(books({ unspent: 61, carried: 40 }), [])).toEqual([`21 oil is left behind. You can take only ${RUN.carry} unspent oil to the next coast.`]);
  });

  it('takes its leave truthfully', () => {
    expect(farewellText(books({}))).toBe('9 ships came home by your light, and not one was lost.');
    expect(farewellText(books({ home: 0, lost: 1 }))).toBe('No ship came home. One was lost.');
    expect(farewellText(books({ home: 1, lost: 2 }))).toBe('1 ship came home by your light. 2 did not.');
  });

  it('says how long green crews keep a course beside the usual', () => {
    expect(crewsText(FIX_TIME * TWIST.green.keeps)).toBe(`Crews keep course ${(FIX_TIME * TWIST.green.keeps).toFixed(1)} s instead of ${FIX_TIME}`);
  });

  it('never blames the Great Ship for the others, and accounts for every lantern', () => {
    const run = newRun(1);
    run.stage = 'over';
    // As if this were the last night of a run that ends with her.
    run.ways.at(-1)!.forEach((p) => Object.assign(p, { nights: p.nights.map((n) => ({ ...n, last: 'ship' })) }));
    const s = run.session = { ...run.session, phase: 'lost', def: { ...run.session.def, last: 'ship' } };
    const said = (r: Partial<NightReport>): string => { s.reports = [report(r)]; return endText(run); };
    expect(said({ lost: 3, liner: 'lost' })).toContain(' on the last night, when 3 ships were lost. One of them was the Great Ship, and her loss alone puts out three lanterns.');
    expect(said({ lost: 1, liner: 'lost' })).toContain(' on the last night, when 1 ship was lost. It was the Great Ship, and her loss alone puts out three lanterns.');
    expect(said({ lost: 1, liner: 'home' })).toContain('when 1 ship was lost. The Great Ship came in without a scrape, with all aboard.');
    expect(said({ lost: 5 })).toContain('when 5 ships were lost. The Great Ship was still out there.');
  });

  it('names the coast a run was lost on', () => {
    const run = newRun(1);
    run.stage = 'over';
    run.session.phase = 'lost';
    run.session.reports.push(report({ lost: 5 }));
    expect(endText(run)).toBe(`The last lantern went out at ${run.session.map.name} on night 1, which took 5 ships. ${LASTS[lastOf(run)].name} was still to come. The next watch will have other tides.`);
  });
});

describe('what a lamp\'s card says of flat water', () => {
  it('is how many nights it has burned, whether it is the one, and what the second patch on the chart means', () => {
    const s = newSession(CALDER);
    const said = (): string[] => s.buildings.filter((b) => b.kind === 'lamp').map((b) => flatText(s, b));
    const brief = (): (string | null)[] => s.buildings.filter((b) => b.kind === 'lamp').map((b) => flatBrief(s.buildings, b, s.rules));
    expect(said()).toEqual([
      'It has burned one night. Flat water lies by it tonight. Leave this one dark, and the water goes to the soft-edged patch on the chart.',
      'It has not burned for a night yet. Flat water lies by the lamp that has burned longest, 1 night. By this one it would lie at the soft-edged patch on the chart.',
    ]);
    expect(brief()).toEqual(['Flat water lies by it. It has burned one night.', 'It has not burned for a night yet.']);
    lightLamps(s);
    until(s, 'dawn');
    beginDay(s);
    expect(said()[0]).toMatch(/^It has burned 2 nights running\. Flat water lies by it tonight\./);
    setDark(s, s.buildings[0]!.id, true);
    expect(said()).toEqual([
      'Left dark tonight, so its count begins again. Flat water lies by the lamp that has burned longest, 1 night. Lit, it draws the water to the soft-edged patch on the chart.',
      'It has burned one night. Flat water lies by it tonight.',
    ]);
    expect(brief()).toEqual(['Left dark tonight.', 'Flat water lies by it. It has burned one night.']);
    for (const b of s.buildings) setDark(s, b.id, true);
    expect(said()[1]).toBe('Left dark tonight, so its count begins again. Lit, it draws the water to the soft-edged patch on the chart.');
    s.lives = 99;
    lightLamps(s);
    until(s, 'dawn');
    beginDay(s);
    // Left dark is not the same as new.
    expect(said()[0]).toMatch(/^It did not burn last night\./);
    s.oil = 99;
    const b = place(s, 'lamp', at(15, 23), 0)!;
    expect(flatText(s, b)).toMatch(/^It has not burned for a night yet\./);
    setDark(s, b.id, true);
    expect(flatText(s, b)).toMatch(/^Left dark tonight\. /);
  });

  it('is nothing where there is none', () => {
    const s = newSession({ ...CAMPAIGN[0]!, opensAtNight: false });
    expect(s.buildings.map((b) => [flatText(s, b), flatBrief(s.buildings, b, s.rules)])).toEqual([['', null]]);
  });
});
