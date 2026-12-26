import type { Forecast } from '../game/forecast';
import { GIFTS, type GiftId } from '../game/gifts';
import { RULES, type Rules } from '../game/rules';
import { hold, lightLamps, newSession, type NightReport } from '../game/session';
import { at, building, coast, until } from '../game/testkit';
import { RUN } from '../game/tuning';
import type { NightDef } from '../game/types';
import { newRun, sentBy, tradeOf, type Account } from '../game/run';
import { settle, type Pledge } from '../game/stops';
import { TRADE_IDS, withTrade } from '../game/crew';
import {
  behindText, buoyText, burnText, compass, convoy, crewText, dawnText, nightsText, oathText, pledgeText, tradeText, endText, farewellText, forecastText, handText, mirrorText, nightText, pairText, priceText, quoteText, rehearsalText, takingsOf, tideText,
  tomorrowText, weatherText,
} from './words';

const forecast = (trouble: number, ships = 8): Forecast => ({ lanes: [], trouble, ships });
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
  });

  it('tells the worst news of the night first', () => {
    expect(dawnText(report({ lost: 1, scraped: 2 }), false, 4)).toContain('One ship foundered and put out a lantern. 4 lanterns still burn.');
    expect(dawnText(report({ lost: 4 }), false, 1)).toContain('Only one lantern still burns.');
    expect(dawnText(report({ scraped: 1, held: 9 }), false, 5)).toContain('pulled off the rocks');
    expect(dawnText(report({ held: 9 }), true, 5)).toBe('Every ship came in clean, with 9 seconds of your hand. A lantern is lit again.');
  });
});

describe('words that gifts change', () => {
  const having = (...ids: GiftId[]): Rules => ids.reduce<Rules>((r, id) => ({ ...r, ...GIFTS[id].rules }), RULES);

  it('never calls a blind chart safe', () => {
    const blind: Forecast = { lanes: [], trouble: 0, ships: 6, blind: true };
    expect(forecastText(blind)).toBe('The chart says nothing of tonight');
    expect(rehearsalText(blind, blind)).toBe('');
  });

  it('says what a refloated ship really paid', () => {
    const r = report({ scraped: 2 });
    expect(dawnText(r, false, 5)).toBe('Nobody was lost. 2 ships were pulled off the rocks and paid half.');
    expect(dawnText(r, false, 5, having('luck').scraped)).toContain('paid double.');
  });

  it('describes mirrors and bells as they now behave', () => {
    expect(mirrorText(RULES, true)).toBe('Throws light onward whenever a lamp strikes it.');
    expect(mirrorText(RULES, false)).toBe('No lamp reaches this spot, so the mirror stays dark.');
    expect(mirrorText(having('hall', 'afterglow'), true)).toBe('Throws light onward whenever a lamp or another mirror strikes it, and glows for 4 seconds after.');
    expect(mirrorText(having('hall'), false)).toContain('No light reaches');
    expect(buoyText(RULES, false)).toBe('Ships within earshot keep their course, even in fog.');
    expect(buoyText(having('bells'), true)).toContain('twice as far for 5 seconds');
    expect(buoyText(having('bells'), false)).toContain('No light reaches this spot');
    expect(weatherText('fog', RULES)).toContain('fall short');
    expect(weatherText('fog', having('great'))).not.toContain('fall short');
  });

  it('knows a pair when it sees one', () => {
    const rules = having('pair');
    const a = building('lamp', at(10, 5), 1);
    const b = building('lamp', at(20, 5), 1 + Math.PI);
    expect(pairText(a, [a, b], RULES)).toBeNull();
    expect(pairText(a, [a], rules)).toContain('No match yet');
    expect(pairText(a, [a, b], rules)).toBe('Matched with another lighthouse. Both reach a third further.');
    expect(pairText(a, [a, { ...b, counter: true }], having('pair', 'counter'))).toContain('turning the same way round');
    expect(pairText({ ...a, fuelled: false }, [a, b], rules)).toContain('no oil');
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
  });
});

describe('words for a run', () => {
  const books = (a: Partial<Account>): Account => ({ home: 9, lost: 0, fields: 0, unspent: 20, carried: 20, ...a } as Account);
  const built = (...kinds: ('lamp' | 'mirror' | 'buoy' | 'field')[]): { kind: 'lamp' | 'mirror' | 'buoy' | 'field' }[] => kinds.map((kind) => ({ kind }));

  it('says which coast and which night', () => {
    expect(nightText(newRun(1).session)).toBe('Coast 1 of 4, night 1 of 3');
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
    expect(priceText('mirror', all)).toBe('12');
    expect(quoteText({ cost: 0, path: [], jetty: false, newTrack: 0, refusal: null })).toBe('Free');
  });

  it('sums up a coast that may come next', () => {
    const leg = newRun(1).ways[3]![0]!;
    const { ships, oil } = tradeOf(leg);
    expect(tradeText(leg)).toBe(`${ships} ships, up to ${oil} oil`);
    expect(nightsText(leg.nights).match(/Night \d: \d+ ships, tide runs [a-z-]+, [a-z]+, (clear air|fog|gale)\./g)).toHaveLength(3);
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
    // The campaign has its own notes for this.
    expect(tomorrowText({ map: coast(), nightIndex: 0 })).toBeNull();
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
    expect(behindText(books({ unspent: 61, carried: 40 }), [])).toEqual([`21 oil stays on the quay. Only ${RUN.carry} of what you kept back can sail.`]);
  });

  it('takes its leave truthfully', () => {
    expect(farewellText(books({}))).toBe('9 ships came home by your light, and not one was lost.');
    expect(farewellText(books({ home: 0, lost: 1 }))).toBe('No ship came home. One was lost.');
    expect(farewellText(books({ home: 1, lost: 2 }))).toBe('1 ship came home by your light. 2 did not.');
  });

  it('names the coast a run was lost on', () => {
    const run = newRun(1);
    run.stage = 'over';
    run.session.phase = 'lost';
    run.session.reports.push(report({ lost: 5 }));
    expect(endText(run)).toBe('The last lantern went out at Two Clocks on night 1, which took 5 ships. The next watch will have other tides.');
  });
});
