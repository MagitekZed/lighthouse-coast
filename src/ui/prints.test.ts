import type { Progress } from '../app/view';
import { CAMPAIGN } from '../game/maps';
import { FIRST_PRINT, PRINTS } from '../themes/prints';
import { waitingPrints } from './prints';

const kept = (n: number, printsSeen?: Progress['printsSeen']): Progress => ({
  marks: Object.fromEntries(CAMPAIGN.slice(0, n).map((m) => [m.id, { kept: true, allHome: false, clockwork: false, steadyHand: false }])),
  challenges: {},
  unlocked: n, bestNights: 0, bestHome: 0, underway: {}, resume: null, last: 'coast', watches: [], told: [], ...(printsSeen && { printsSeen }),
});
const all = CAMPAIGN.length;

describe('prints waiting to be seen', () => {
  it('has none until one is earned, and never the one everybody starts with', () => {
    expect(waitingPrints(kept(0))).toEqual([]);
    expect(waitingPrints(kept(all - 1))).toEqual([]);
    expect(waitingPrints(kept(all)).map((p) => p.id)).not.toContain(FIRST_PRINT);
  });
  it('holds an earned print until it has been shown, even in a save from before there were prints', () => {
    const earned = PRINTS.filter((p) => p.id !== FIRST_PRINT && p.earned(kept(all))).map((p) => p.id);
    expect(earned.length).toBeGreaterThan(0);
    expect(waitingPrints(kept(all)).map((p) => p.id)).toEqual(earned);
    expect(waitingPrints(kept(all, earned))).toEqual([]);
  });
});
