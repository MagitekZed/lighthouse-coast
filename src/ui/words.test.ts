import type { Forecast } from '../game/forecast';
import type { NightReport } from '../game/session';
import type { NightDef } from '../game/types';
import { burnText, compass, convoy, dawnText, forecastText, quoteText, rehearsalText, tideText } from './words';

const forecast = (trouble: number, ships = 8): Forecast => ({ lanes: [], trouble, ships });
const report = (r: Partial<NightReport>): NightReport => ({
  night: 0, home: 5, scraped: 0, lost: 0, earned: 25, harvest: 0, stipend: 10, held: 0, wrecks: [], ...r,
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
