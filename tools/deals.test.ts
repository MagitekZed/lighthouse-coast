import { CAMPAIGN } from '../src/game/maps';
import { DEALS } from '../src/game/maps/deals';
import { challengeOf } from '../src/game/deal';
import { newSession } from '../src/game/session';
import { buildWorld } from '../src/game/world';
import { look } from './deals';

// Whether bots still keep them is for `npm run solve deals <coast> listed`. This only finds a list that no longer fits its dealer.
describe.each(CAMPAIGN.map((m) => [m.id, m] as const))('the deals listed for %s', (id, map) => {
  const deals = DEALS[id]!.map((seed) => challengeOf(map, seed));
  const w = buildWorld(map);

  it('are none of them too safe, and wreck no ship out of sight', () => {
    expect(deals.map((d) => `${d.dealt!.seed} ${look(w, d).spoilt}`)).toEqual(DEALS[id]!.map((seed) => `${seed} null`));
  });

  it('can each be begun, and are all different', () => {
    for (const d of deals) {
      const s = newSession(d);
      expect([s.phase, s.oil, s.forecast.lanes]).toEqual(['day', map.startOil, []]);
    }
    expect(new Set(deals.map((d) => JSON.stringify(d.nights))).size).toBe(deals.length);
  });

  it('do not all ask the same: tides from every side on the first night and the last', () => {
    for (const n of [0, -1]) {
      const quarters = new Set(deals.map((d) => Math.floor(d.nights.at(n)!.currentDir / (Math.PI / 2))));
      expect(quarters.size).toBeGreaterThan(2);
    }
  });
});
