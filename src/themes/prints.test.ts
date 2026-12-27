import type { Progress } from '../app/view';
import { CAMPAIGN } from '../game/maps';
import { allowedPrint, PRINTS, unlockedPrints } from './prints';

const kept = (n: number): Progress => ({
  marks: Object.fromEntries(CAMPAIGN.slice(0, n).map((m) => [m.id, { kept: true, allHome: false, clockwork: false, steadyHand: false }])),
  challenges: {},
  unlocked: n, bestNights: 0, bestHome: 0, underway: {}, resume: null, last: 'coast', watches: [], told: [],
});

describe('prints', () => {
  it('gives everybody Linocut, and the Sea Chart to whoever has kept every coast', () => {
    expect(unlockedPrints(kept(0))).toEqual(['linocut']);
    expect(unlockedPrints(kept(CAMPAIGN.length - 1))).toEqual(['linocut']);
    expect(unlockedPrints(kept(CAMPAIGN.length))).toEqual(['linocut', 'chart']);
  });
  it('does not count a coast that was only played', () => {
    const p = kept(CAMPAIGN.length);
    const id = CAMPAIGN[2]!.id;
    p.marks[id] = { ...p.marks[id]!, kept: false };
    expect(unlockedPrints(p)).toEqual(['linocut']);
  });
  it('falls back to Linocut for anything locked, unknown or missing', () => {
    for (const id of ['chart', 'engraved', '', undefined, null, 3]) expect(allowedPrint(id, kept(0))).toBe('linocut');
    expect(allowedPrint('chart', kept(CAMPAIGN.length))).toBe('chart');
    expect(allowedPrint('engraved', kept(CAMPAIGN.length))).toBe('linocut');
  });
  it('says how to earn whatever is not free', () => {
    for (const p of PRINTS) expect(p.earned(kept(0)) || p.earn.length > 0).toBe(true);
  });
});
