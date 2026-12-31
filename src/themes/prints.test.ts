import type { Progress } from '../app/view';
import { CAMPAIGN } from '../game/maps';
import { STOP_IDS } from '../game/stops';
import { allowedPrint, PRINTS, unlockedPrints } from './prints';

type Pictures = Readonly<Record<string, string>>;
/** The pictures alone: a whole theme brings the renderer with it. */
const STAMPS = import.meta.glob<Pictures>('./*/stamps.ts', { eager: true, import: 'STAMPS' });
const LEAVES = import.meta.glob<Pictures>('./*/leaves.ts', { eager: true, import: 'LEAVES' });
const SCENES = import.meta.glob<Pictures>('./*/scenes.ts', { eager: true, import: 'SCENES' });
const SHADERS = import.meta.glob<string>('./*/glsl.ts', { eager: true, query: '?raw', import: 'default' });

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
  it('leaves the Sea Chart with whoever had it before the campaign grew', () => {
    const p: Progress = { ...kept(CAMPAIGN.length - 1), printsSeen: ['chart'] };
    expect(unlockedPrints(p)).toEqual(['linocut', 'chart']);
    expect(allowedPrint('chart', p)).toBe('chart');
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
  it.each(PRINTS.map((p) => p.id))('has a stamp and a drawing for every coast in %s, and a scene for every stop', (id) => {
    const [stamps, leaves, scenes] = [STAMPS[`./${id}/stamps.ts`]!, LEAVES[`./${id}/leaves.ts`]!, SCENES[`./${id}/scenes.ts`]!];
    const coasts = CAMPAIGN.map((m) => m.id);
    expect(Object.keys(stamps).sort()).toEqual([...coasts].sort());
    expect(Object.keys(leaves).sort()).toEqual([...coasts].sort());
    expect(Object.keys(scenes).sort()).toEqual([...STOP_IDS].sort());
    const all = [stamps, leaves, scenes].flatMap((set) => Object.values(set));
    for (const art of all) expect(art).not.toMatch(/NaN|undefined|<text/);
    // Several are on the page at once, so what one refers to must not be found in another.
    const ids = all.flatMap((art) => [...art.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    expect(new Set(ids).size).toBe(ids.length);
  });
  // Both lie under the names on the chart, so a print cuts them into the water itself, and nothing else would notice one that does not.
  it.each(PRINTS.map((p) => p.id))('draws flat water in %s, and the place where it might lie instead', (id) => {
    for (const where of ['uFlat', 'uBerth']) expect(SHADERS[`./${id}/glsl.ts`]).toContain(`calmAt(w, ${where})`);
  });
  it('says how to earn whatever is not free', () => {
    for (const p of PRINTS) expect(p.earned(kept(0)) || p.earn.length > 0).toBe(true);
  });
});
